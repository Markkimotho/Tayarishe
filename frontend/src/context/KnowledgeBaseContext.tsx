import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api } from "../api/client";
import type { KBSource, IngestResponse, IngestionJob } from "../api/types";

interface KBState {
  jobs: IngestionJob[];
  count: number;
  sources: KBSource[];
  busy: boolean;
  stale: boolean;
  retry: (id: string) => Promise<void>;
  refresh: () => Promise<void>;
  upload: (files: File[]) => Promise<string>;
  scrape: (topic: string, numResults?: number) => Promise<string>;
  clear: () => Promise<void>;
}

const KBContext = createContext<KBState | null>(null);

export function KnowledgeBaseProvider({ children }: { children: ReactNode }) {
  const [jobs, setJobs] = useState<IngestionJob[]>([]);
  const [count, setCount] = useState(0);
  const [sources, setSources] = useState<KBSource[]>([]);
  const [busy, setBusy] = useState(false);

  const [stale, setStale] = useState(false);
  const revision = useRef(0);
  const inFlight = useRef<Promise<void> | null>(null);
  const load = useCallback(async () => {
    const snapshot = revision.current;
    try {
      const [{ count }, { sources }, queued] = await Promise.all([
        api.kbCount(),
        api.kbSources(),
        api.kbJobs(),
      ]);
      if (snapshot !== revision.current) return;
      setStale(false);
      setCount(count);
      setSources(sources);
      setJobs(queued.jobs);
    } catch {
      if (snapshot === revision.current) setStale(true);
    }
  }, []);

  const refresh = useCallback(() => {
    if (inFlight.current) return inFlight.current;
    const request = load().finally(() => {
      if (inFlight.current === request) inFlight.current = null;
    });
    inFlight.current = request;
    return request;
  }, [load]);
  const afterWrite = useCallback(async () => {
    // A pre-write read cannot replace an acknowledged upload or resurrect
    // cleared files. Start a fresh read even if that request has stalled.
    revision.current++;
    inFlight.current = null;
    await refresh();
  }, [refresh]);

  // Keep accepted jobs visible even if the next status request fails. The shared
  // poller follows the whole batch without a blocking loop per file.
  const acknowledge = useCallback((result: IngestResponse | { jobs: IngestionJob[] }) => {
    if (!('jobs' in result)) {
      if (!result.chunks_added) throw new Error('No new text indexed. Check existing files or try a clearer copy.');
      return result.detail || `Added ${result.chunks_added} chunks.`;
    }
    if (!result.jobs.length) throw new Error('No jobs accepted. Check your files and retry.');
    const ids = new Set(result.jobs.map(job => job.id));
    setJobs(previous => [...result.jobs, ...previous.filter(job => !ids.has(job.id))]);
    return 'Queued for indexing. Check each result before starting practice.';
  }, []);

  const upload = useCallback(
    async (files: File[]) => {
      setBusy(true);
      try {
        const detail = acknowledge(await api.kbUpload(files));
        await afterWrite();
        return detail;
      } finally {
        setBusy(false);
      }
    },
    [acknowledge, afterWrite],
  );

  const scrape = useCallback(
    async (topic: string, numResults = 3) => {
      setBusy(true);
      try {
        const detail = acknowledge(await api.kbScrape(topic, numResults));
        await afterWrite();
        return detail;
      } finally {
        setBusy(false);
      }
    },
    [acknowledge, afterWrite],
  );

  const retry = useCallback(async (id: string) => {
    const job = await api.kbRetryJob(id);
    acknowledge({ jobs: [job] });
    await afterWrite();
  }, [acknowledge, afterWrite]);

  const clear = useCallback(async () => {
    setBusy(true);
    try {
      await api.kbClear();
      setSources([]);
      setCount(0);
      setJobs([]);
      await afterWrite();
    } finally {
      setBusy(false);
    }
  }, [afterWrite]);

  useEffect(() => {
    const visible = () => { if (!document.hidden && navigator.onLine !== false) void refresh(); };
    visible();
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('online', visible);
    window.addEventListener('focus', visible);
    return () => {
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('online', visible);
      window.removeEventListener('focus', visible);
    };
  }, [refresh]);

  const pending = jobs.some(j => j.state === 'pending' || j.state === 'running');
  useEffect(() => {
    if (busy) return;
    const timer = window.setInterval(() => { if (!document.hidden && navigator.onLine !== false) void refresh(); }, pending ? 5000 : 120000);
    return () => clearInterval(timer);
  }, [refresh, pending, busy]);

  const value = useMemo(
    () => ({ jobs, count, sources, busy: busy || pending, stale, retry, refresh, upload, scrape, clear }),
    [jobs, count, sources, busy, pending, stale, retry, refresh, upload, scrape, clear],
  );

  return <KBContext.Provider value={value}>{children}</KBContext.Provider>;
}

export function useKnowledgeBase(): KBState {
  const ctx = useContext(KBContext);
  if (!ctx) throw new Error("useKnowledgeBase must be used within KnowledgeBaseProvider");
  return ctx;
}

/** General-knowledge practice can also run outside the knowledge-base provider. */
export function useNoteSources() {
  return useContext(KBContext)?.sources ?? [];
}
