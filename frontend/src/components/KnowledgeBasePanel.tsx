import { useEffect, useRef, useState } from "react";
import { useKnowledgeBase } from "../context/KnowledgeBaseContext";
import { Spinner } from "./Spinner";
import styles from "./KnowledgeBasePanel.module.css";
import { ApiError } from '../api/client';

type Status = { kind: "ok" | "err" | "pending"; text: string } | null;

export function KnowledgeBasePanel({ onClose }: { onClose: () => void }) {
  const { jobs, sources, count, busy, stale, retry, upload, scrape, clear, refresh } =
    useKnowledgeBase();
  const fileRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [topic, setTopic] = useState("");
  const [status, setStatus] = useState<Status>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panelRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    const onClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        closeRef.current();
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
      previous?.focus();
    };
  }, []);

  const onFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setStatus(null);
    try {
      const detail = await upload(Array.from(files));
      setStatus({ kind: detail.startsWith("Queued") ? "pending" : "ok", text: detail });
    } catch (error) {
      setStatus({ kind: "err", text: error instanceof ApiError ? error.message : "Upload status unknown. Check recent jobs before trying again." });
      await refresh();
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  const onScrape = async () => {
    if (!topic.trim()) return;
    setStatus(null);
    try {
      const detail = await scrape(topic.trim());
      setStatus({ kind: detail.startsWith("Queued") ? "pending" : "ok", text: detail });
      setTopic("");
    } catch {
      setStatus({ kind: "err", text: "Scrape failed." });
    }
  };

  const onClear = async () => {
    try {
      await clear();
      setStatus({ kind: "ok", text: "Knowledge base cleared." });
    } catch {
      setStatus({ kind: "err", text: "Could not confirm the clear. Refresh your notes before trying again." });
      await refresh();
    }
  };

  return (
    <div className={styles.panel} ref={panelRef} role="dialog" aria-label="Knowledge base">
      <div className={styles.header}>
        <span className={styles.title}>Knowledge base</span>
        <span className={styles.count}>
          {sources.length} file{sources.length !== 1 ? "s" : ""} · {count} chunks
        </span>
      </div>
      {stale && <div role="status">
        <p>Notes may be out of date. Check your connection and refresh.</p>
        <button type="button" className={styles.secondary} onClick={() => void refresh()}>Refresh notes</button>
      </div>}
      {jobs?.length > 0 && <details open><summary>Recent ingestion jobs</summary>
        {jobs.map(job => <div key={job.id}><p>{job.source || job.id.slice(0, 8)} · {job.state === 'completed'
          ? (job.result?.chunks_added ?? 0) > 0 ? `${job.result?.chunks_added} new chunks indexed` : 'No new text indexed. Check existing files or try a clearer copy.'
          : job.state}</p>
          {job.state === 'failed' && <p role="alert">{job.error || 'Indexing failed.'}</p>}
          {job.state === 'failed' && <button onClick={async () => {
            try { await retry(job.id); }
            catch { setStatus({ kind: 'err', text: 'Could not retry this job. Check your permissions and connection.' }); }
          }}>Retry ingestion {job.source}</button>}
        </div>)}
      </details>}

      <div className={styles.actions}>
        <input
          ref={fileRef}
          type="file"
          accept="application/pdf,image/*"
          multiple
          hidden
          onChange={(e) => onFiles(e.target.files)}
        />
        <button
          type="button"
          className={styles.primary}
          onClick={() => fileRef.current?.click()}
          disabled={busy}
        >
          Upload PDF or image
        </button>
        <div className={styles.scrapeRow}>
          <input
            className={styles.scrapeInput}
            placeholder="Scrape a web topic…"
            value={topic}
            aria-label="Scrape a web topic"
            onChange={(e) => setTopic(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && onScrape()}
          />
          <button
            type="button"
            className={styles.secondary}
            onClick={onScrape}
            disabled={busy || !topic.trim()}
          >
            Index
          </button>
        </div>
      </div>

      {busy && (
        <div className={styles.working}>
          <Spinner label="Indexing…" />
        </div>
      )}

      {status && (
        <div
          className={status.kind === "ok" ? styles.ok : status.kind === "err" ? styles.err : undefined}
          role="status"
        >
          {status.kind === "ok" ? "✓ " : status.kind === "err" ? "✗ " : ""}
          {status.text}
        </div>
      )}

      <div className={styles.listWrap}>
        {sources.length === 0 ? (
          <div className={styles.empty}>
            {stale ? 'Unable to verify indexed files.' : 'No files yet. Upload a PDF or scrape a topic to build your knowledge base.'}
          </div>
        ) : (
          <ul className={styles.list}>
            {sources.map((s) => (
              <li key={s.source} className={styles.item}>
                <span className={styles.badge} data-type={s.type}>
                  {s.type === "web" ? "web" : s.type === "image" ? "img" : "pdf"}
                </span>
                <span className={styles.name} title={s.source}>
                  {s.source}
                </span>
                <span className={styles.chunks}>{s.chunks}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {sources.length > 0 && (
        <button
          type="button"
          className={styles.clear}
          onClick={onClear}
          disabled={busy}
        >
          Clear knowledge base
        </button>
      )}
    </div>
  );
}
