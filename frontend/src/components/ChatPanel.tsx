import {
  Fragment, memo,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import type { ChatMessage } from "../api/types";
import { MessageBubble } from "./MessageBubble";
import styles from "./ChatPanel.module.css";

const Bubble = memo(MessageBubble);

interface Props {
  messages: ChatMessage[];
  streaming: boolean;
  placeholder: string;
  onSend: (text: string) => void;
  onStop: () => void;
  onNew?: () => void;
  /** Shown when there are no messages yet. */
  empty?: ReactNode;
  /** Optional controls rendered above the input (e.g. mode toggle). */
  toolbar?: ReactNode;
}

export function ChatPanel({
  messages,
  streaming,
  placeholder,
  onSend,
  onStop,
  onNew,
  empty,
  toolbar,
}: Props) {
  const [text, setText] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const stopped = messages.at(-1)?.stopped;
  const labels = { cancelled: 'Response stopped', interrupted: 'Connection interrupted', failed: 'Response failed' };
  const scrollRef = useRef<HTMLDivElement>(null);

  const pinned = useRef(true);
  const [showLatest, setShowLatest] = useState(false);
  const jump = () => {
    pinned.current = true;
    setShowLatest(false);
    const el = scrollRef.current;
    el?.scrollTo?.({ top: el.scrollHeight });
  };
  useLayoutEffect(() => {
    if (!messages.length) {
      pinned.current = true;
      setShowLatest(false);
    } else if (pinned.current) {
      const el = scrollRef.current;
      el?.scrollTo?.({ top: el.scrollHeight });
    }
  }, [messages]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || streaming) return;
    pinned.current = true;
    setShowLatest(false);
    onSend(text);
    setText("");
  };

  return (
    <div className={styles.panel}>
      <span className="sr-only" role="status">{streaming ? "Generating response" : stopped ? labels[stopped] : messages.length ? "Response ready" : "Ready for your question"}</span>
      <div className={styles.scroll} ref={scrollRef} role="region" aria-label="Conversation"
        onScroll={({ currentTarget: el }) => {
          const nearEnd = el.scrollHeight - el.clientHeight - el.scrollTop <= 48;
          if (nearEnd !== pinned.current) {
            pinned.current = nearEnd;
            setShowLatest(!nearEnd);
          }
        }}>
        {messages.length === 0 && empty ? (
          <div className={styles.emptyWrap}>{empty}</div>
        ) : (
          <div className={styles.messages}>
            {messages.map((m, i) => (
              <Fragment key={i}>
                <Bubble message={m} />
                {m.stopped && messages[i - 1]?.role === 'user' && <div className={styles.recovery}>
                  <span>{labels[m.stopped]}. This reply is incomplete.</span>
                  <button type="button" disabled={streaming || !!text.trim()} onClick={() => {
                    setText(messages[i - 1].content);
                    input.current?.focus();
                  }}>Edit and retry</button>
                </div>}
              </Fragment>
            ))}
          </div>
        )}
      </div>

      {showLatest && messages.length > 0 && <div className={styles.jumpBar}>
        <button type="button" onClick={jump}>Latest reply ↓</button>
      </div>}
      <form className={styles.composer} onSubmit={submit}>
        {(toolbar || onNew) && <div className={styles.toolbar}>
          {toolbar}
          {onNew && messages.length > 0 && <button type="button" className={styles.newSession}
            disabled={streaming || !!text.trim()} onClick={onNew}>New session</button>}
        </div>}
        <div className={styles.inputRow}>
          <textarea ref={input}
            className={styles.input}
            value={text}
            placeholder={placeholder}
            rows={1}
            aria-label="Message"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit(e);
              }
            }}
          />
          {streaming ? (
            <button
              type="button"
              className={styles.stop}
              onClick={onStop}
              aria-label="Stop generating"
            >
              Stop
            </button>
          ) : (
            <button
              type="submit"
              className={styles.send}
              disabled={!text.trim()}
              aria-label="Send message"
            >
              Send
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
