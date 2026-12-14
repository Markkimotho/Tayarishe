import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const apiMock = vi.hoisted(() => ({
  kbCount: vi.fn(),
  kbSources: vi.fn(),
  kbUpload: vi.fn(),
  kbScrape: vi.fn(),
  kbClear: vi.fn(),
  kbJobs: vi.fn(async () => ({ jobs: [] as import("../api/types").IngestionJob[] })),
}));
vi.mock("../api/client", () => ({ api: apiMock, ApiError: class extends Error {} }));

import { KnowledgeBaseProvider } from "../context/KnowledgeBaseContext";
import { KnowledgeBasePanel } from "../components/KnowledgeBasePanel";

function renderPanel() {
  return render(
    <KnowledgeBaseProvider>
      <KnowledgeBasePanel onClose={() => {}} />
    </KnowledgeBaseProvider>,
  );
}

afterEach(() => {
  Object.values(apiMock).forEach((m) => m.mockReset());
  apiMock.kbJobs.mockResolvedValue({ jobs: [] });
});

describe("KnowledgeBasePanel", () => {
  it("lists indexed files with chunk counts", async () => {
    apiMock.kbCount.mockResolvedValue({ count: 52 });
    apiMock.kbSources.mockResolvedValue({
      sources: [
        { source: "algo.pdf", chunks: 12, type: "pdf" },
        { source: "wikipedia.org", chunks: 40, type: "web" },
      ],
    });
    renderPanel();
    expect(await screen.findByText("algo.pdf")).toBeInTheDocument();
    expect(screen.getByText("wikipedia.org")).toBeInTheDocument();
    expect(screen.getByText("2 files · 52 chunks")).toBeInTheDocument();
  });

  it("shows an empty state when nothing is indexed", async () => {
    apiMock.kbCount.mockResolvedValue({ count: 0 });
    apiMock.kbSources.mockResolvedValue({ sources: [] });
    renderPanel();
    expect(await screen.findByText(/No files yet/)).toBeInTheDocument();
  });

  it("acknowledges a successful upload and refreshes the list", async () => {
    apiMock.kbCount
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValue({ count: 3 });
    apiMock.kbSources
      .mockResolvedValueOnce({ sources: [] })
      .mockResolvedValue({ sources: [{ source: "notes.pdf", chunks: 3, type: "pdf" }] });
    apiMock.kbUpload.mockResolvedValue({ chunks_added: 3, detail: "notes.pdf: 3 chunks" });

    const { container } = renderPanel();
    await screen.findByText(/No files yet/);

    const fileInput = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const file = new File(["%PDF"], "notes.pdf", { type: "application/pdf" });
    await userEvent.upload(fileInput, file);

    expect(await screen.findByText(/notes\.pdf: 3 chunks/)).toBeInTheDocument();
    expect(await screen.findByText("notes.pdf")).toBeInTheDocument();
    expect(apiMock.kbUpload).toHaveBeenCalledOnce();
  });

  it("scrapes a topic and shows acknowledgement", async () => {
    apiMock.kbCount.mockResolvedValue({ count: 0 });
    apiMock.kbSources.mockResolvedValue({ sources: [] });
    apiMock.kbScrape.mockResolvedValue({ chunks_added: 80, detail: "Added 80 chunks from web." });

    renderPanel();
    await screen.findByText(/No files yet/);

    await userEvent.type(
      screen.getByLabelText("Scrape a web topic"),
      "binary search",
    );
    await userEvent.click(screen.getByRole("button", { name: "Index" }));

    await waitFor(() =>
      expect(apiMock.kbScrape).toHaveBeenCalledWith("binary search", 3),
    );
    expect(await screen.findByText(/Added 80 chunks from web/)).toBeInTheDocument();
  });
});

it('shows independent results for a mixed queue without promising that blank pages are ready', async () => {
  apiMock.kbCount.mockResolvedValue({ count: 1 });
  apiMock.kbSources.mockResolvedValue({ sources: [] });
  apiMock.kbJobs.mockResolvedValue({ jobs: [
    { id: 'a', source: 'scan.pdf', state: 'failed', error: 'No readable text.' },
    { id: 'b', source: 'blank.pdf', state: 'completed', result: { chunks_added: 0 } },
    { id: 'c', source: 'notes.pdf', state: 'completed', result: { chunks_added: 1 } },
  ] });
  renderPanel();
  expect(await screen.findByRole('alert')).toHaveTextContent('No readable text.');
  expect(screen.getByText(/blank.pdf · No new text indexed/)).toBeInTheDocument();
  expect(screen.getByText(/notes.pdf · 1 new chunks indexed/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Retry ingestion scan.pdf' })).toBeEnabled();
});

it('retains the last successful snapshot, reports stale data and retries', async () => {
  apiMock.kbCount.mockResolvedValue({ count: 2 });
  apiMock.kbSources.mockResolvedValue({ sources: [{ source: 'saved.pdf', chunks: 2 }] });
  renderPanel();
  await screen.findByText('saved.pdf');
  apiMock.kbSources.mockRejectedValueOnce(new Error('offline'));
  window.dispatchEvent(new Event('focus'));
  const retry = await screen.findByRole('button', { name: 'Refresh notes' });
  expect(screen.getByText('saved.pdf')).toBeVisible();
  apiMock.kbSources.mockResolvedValue({ sources: [{ source: 'new.pdf', chunks: 2 }] });
  await userEvent.click(retry);
  expect(await screen.findByText('new.pdf')).toBeVisible();
  expect(screen.queryByText(/may be out of date/)).toBeNull();
});

it('coalesces events and polls only visible online work at five seconds, with idle discovery at two minutes', async () => {
  const { act } = await import('@testing-library/react');
  vi.useFakeTimers();
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
  apiMock.kbCount.mockResolvedValue({ count: 0 });
  apiMock.kbSources.mockResolvedValue({ sources: [] });
  const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  try {
    renderPanel();
    await tick(119999);
    expect(apiMock.kbJobs).toHaveBeenCalledTimes(1);
    apiMock.kbJobs.mockResolvedValue({ jobs: [{ id: 'remote', state: 'running', source: 'other.pdf' }] });
    await tick(1);
    expect(screen.getByText(/other.pdf · running/)).toBeVisible();
    await tick(15000);
    expect(apiMock.kbJobs).toHaveBeenCalledTimes(5);
    hidden.mockReturnValue(true);
    await tick(60000);
    hidden.mockReturnValue(false);
    online.mockReturnValue(false);
    await tick(60000);
    expect(apiMock.kbJobs).toHaveBeenCalledTimes(5);
    online.mockReturnValue(true);
    apiMock.kbJobs.mockResolvedValue({ jobs: [] });
    await act(async () => {
      window.dispatchEvent(new Event('online'));
      window.dispatchEvent(new Event('focus'));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await tick(10000);
    for (const request of [apiMock.kbJobs, apiMock.kbCount, apiMock.kbSources]) expect(request).toHaveBeenCalledTimes(6);
  } finally {
    hidden.mockRestore();
    online.mockRestore();
    vi.useRealTimers();
  }
});

it('discards a read begun before a successful clear, even when the follow-up fails', async () => {
  const { act } = await import('@testing-library/react');
  const old = { sources: [{ source: 'gone.pdf', chunks: 2 }] };
  apiMock.kbCount.mockResolvedValue({ count: 2 });
  apiMock.kbSources.mockResolvedValue(old);
  renderPanel();
  await screen.findByText('gone.pdf');
  let release!: () => void;
  apiMock.kbSources.mockReturnValueOnce(new Promise(resolve => { release = () => resolve(old); }))
    .mockRejectedValueOnce(new Error('offline'));
  window.dispatchEvent(new Event('focus'));
  await userEvent.click(screen.getByRole('button', { name: 'Clear knowledge base' }));
  expect(await screen.findByText(/Knowledge base cleared/)).toBeVisible();
  await act(async () => release());
  expect(screen.queryByText('gone.pdf')).toBeNull();
  expect(screen.getByRole('button', { name: 'Refresh notes' })).toBeEnabled();
});
