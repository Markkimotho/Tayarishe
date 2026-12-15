// Generic streaming-chat state machine shared by RegularChat, StudyAgent, and
// ProgrammingAssistant. Differences (endpoint, request body) are injected.

import { useCallback, useEffect, useRef, useState } from "react";
import { streamPost } from "../api/stream";
import type { ChatMessage, StreamEvent } from "../api/types";

export interface SendOptions {
  /** Endpoint to POST to, e.g. "/api/chat/stream". */
  endpoint: string;
  /** Build the request body from the user's text. */
  buildBody: (text: string) => unknown;
  /** Model label to stamp on the assistant message. */
  model?: string;
}

export interface StreamingChat {
  messages: ChatMessage[];
  streaming: boolean;
  send: (text: string, opts: SendOptions) => void;
  cancel: () => void;
  reset: () => void;
}

export function useStreamingChat(): StreamingChat {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [streaming, setStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const flushRef = useRef<(() => void) | null>(null);

  const cancel = useCallback(() => {
    flushRef.current?.();
    flushRef.current = null;
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
    setMessages((prev) =>
      prev.map((m) => (m.streaming ? { ...m, streaming: false, stopped: "cancelled" as const } : m)),
    );
  }, []);

  const reset = useCallback(() => {
    cancel();
    setMessages([]);
  }, [cancel]);

  const send = useCallback(
    (text: string, opts: SendOptions) => {
      const trimmed = text.trim();
      if (!trimmed || streaming || abortRef.current) return;

      const controller = new AbortController();
      abortRef.current = controller;
      setStreaming(true);

      setMessages((prev) => [
        ...prev,
        { role: "user", content: trimmed },
        {
          role: "assistant",
          content: "",
          streaming: true,
          model: opts.model,
          tools: [],
        },
      ]);

      const patchLast = (patch: (m: ChatMessage) => ChatMessage) =>
        setMessages((prev) => {
          const next = [...prev];
          const i = next.length - 1;
          if (i >= 0 && next[i].role === "assistant") next[i] = patch(next[i]);
          return next;
        });

      // At most one Markdown update per frame, even when SSE delivers a burst.
      let pending = '';
      let frame: number | undefined;
      const flush = () => {
        if (frame !== undefined) cancelAnimationFrame(frame);
        frame = undefined;
        const text = pending;
        pending = '';
        if (text && abortRef.current === controller) {
          patchLast(m => ({ ...m, content: m.content + text }));
        }
      };
      flushRef.current = flush;
      const onEvent = (ev: StreamEvent) => {
        if (abortRef.current !== controller) return;
        if (ev.type === 'done' || ev.type === 'error') flush();
        switch (ev.type) {
          case "token":
            pending += ev.text;
            frame ??= requestAnimationFrame(flush);
            break;
          case "sources":
            patchLast((m) => ({ ...m, sources: ev.sources }));
            break;
          case "tool":
            patchLast((m) => ({ ...m, tools: [...(m.tools ?? []), ev.name] }));
            break;
          case "questions":
            patchLast((m) => ({ ...m, questions: ev.questions }));
            break;
          case "error":
            patchLast(m => ({ ...m, streaming: false, content: m.content || ev.message, error: true, stopped: 'failed' }));
            setStreaming(false);
            flushRef.current = null;
            abortRef.current = null;
            controller.abort();
            break;
          case "done":
            patchLast((m) => ({ ...m, streaming: false }));
            setStreaming(false);
            flushRef.current = null;
            abortRef.current = null;
            break;
        }
      };

      const finishInterrupted = () => {
        if (abortRef.current !== controller) return;
        flush();
        patchLast(m => ({ ...m, streaming: false, error: true, stopped: 'interrupted',
          content: m.content || 'Connection interrupted. Please try again.' }));
        flushRef.current = null;
        abortRef.current = null;
        setStreaming(false);
      };
      streamPost(opts.endpoint, opts.buildBody(trimmed), {
        onEvent,
        signal: controller.signal,
      })?.then(finishInterrupted, finishInterrupted);
    },
    [streaming],
  );

  // Cancel any in-flight stream on unmount.
  useEffect(() => () => {
    abortRef.current?.abort();
    abortRef.current = null;
    flushRef.current?.();
    flushRef.current = null;
  }, []);

  return { messages, streaming, send, cancel, reset };
}
