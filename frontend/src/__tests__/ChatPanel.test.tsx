import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ChatPanel } from "../components/ChatPanel";
import type { ChatMessage } from "../api/types";

describe("ChatPanel", () => {
  it("shows the empty state when there are no messages", () => {
    render(
      <ChatPanel
        messages={[]}
        streaming={false}
        placeholder="Ask…"
        onSend={vi.fn()}
        onStop={vi.fn()}
        empty={<div>Get started</div>}
      />,
    );
    expect(screen.getByText("Get started")).toBeInTheDocument();
  });

  it("renders user and assistant messages", () => {
    const messages: ChatMessage[] = [
      { role: "user", content: "hello" },
      { role: "assistant", content: "hi there", model: "qwen2.5:7b" },
    ];
    render(
      <ChatPanel
        messages={messages}
        streaming={false}
        placeholder="Ask…"
        onSend={vi.fn()}
        onStop={vi.fn()}
      />,
    );
    expect(screen.getByText("hello")).toBeInTheDocument();
    expect(screen.getByText("hi there")).toBeInTheDocument();
  });

  it("sends on submit and clears the input", async () => {
    const onSend = vi.fn();
    render(
      <ChatPanel
        messages={[]}
        streaming={false}
        placeholder="Ask…"
        onSend={onSend}
        onStop={vi.fn()}
      />,
    );
    const input = screen.getByLabelText("Message");
    await userEvent.type(input, "what is recursion?");
    await userEvent.click(screen.getByRole("button", { name: /send message/i }));
    expect(onSend).toHaveBeenCalledWith("what is recursion?");
    expect((input as HTMLTextAreaElement).value).toBe("");
  });

  it("submits on Enter (without Shift)", async () => {
    const onSend = vi.fn();
    render(
      <ChatPanel
        messages={[]}
        streaming={false}
        placeholder="Ask…"
        onSend={onSend}
        onStop={vi.fn()}
      />,
    );
    const input = screen.getByLabelText("Message");
    await userEvent.type(input, "hi{Enter}");
    expect(onSend).toHaveBeenCalledWith("hi");
  });

  it("shows a Stop button while streaming and calls onStop", async () => {
    const onStop = vi.fn();
    render(
      <ChatPanel
        messages={[{ role: "assistant", content: "...", streaming: true }]}
        streaming
        placeholder="Ask…"
        onSend={vi.fn()}
        onStop={onStop}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: /stop generating/i }));
    expect(onStop).toHaveBeenCalledOnce();
  });
});

it('leaves a reader in place mid-answer and follows again on request', async () => {
  const panel = (content: string) => <ChatPanel messages={[{ role: 'assistant', content }]}
    streaming placeholder="Ask" onSend={vi.fn()} onStop={vi.fn()} />;
  const { rerender } = render(panel('Hello'));
  const scroller = screen.getByRole('region', { name: 'Conversation' });
  Object.defineProperties(scroller, { scrollHeight: { value: 900 }, clientHeight: { value: 300 } });
  scroller.scrollTo = vi.fn();
  fireEvent.scroll(scroller, { target: { scrollTop: 250 } });
  rerender(panel('Hello there'));
  expect(scroller.scrollTo).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: /Latest reply/ }));
  expect(scroller.scrollTo).toHaveBeenCalledWith({ top: 900 });
  rerender(panel('Hello there again'));
  expect(scroller.scrollTo).toHaveBeenCalledTimes(2);
});

it.each(['interrupted', 'failed', 'cancelled'] as const)('recovers a %s response without overwriting a draft or paying again', async stopped => {
  const onSend = vi.fn(), onNew = vi.fn();
  render(<ChatPanel messages={[{ role: 'user', content: 'Original question' }, { role: 'assistant', content: 'Partial', stopped }]}
    streaming={false} placeholder="Ask" onSend={onSend} onNew={onNew} onStop={vi.fn()} />);
  expect(screen.getByRole('status')).not.toHaveTextContent('Response ready');
  expect(screen.getByText('Partial')).toBeVisible();
  const input = screen.getByLabelText('Message');
  await userEvent.type(input, 'draft');
  const edit = screen.getByRole('button', { name: 'Edit and retry' });
  expect(edit).toBeDisabled();
  expect(screen.getByRole('button', { name: 'New session' })).toBeDisabled();
  await userEvent.clear(input);
  await userEvent.click(edit);
  expect(input).toHaveValue('Original question');
  expect(input).toHaveFocus();
  expect(onSend).not.toHaveBeenCalled();
});
