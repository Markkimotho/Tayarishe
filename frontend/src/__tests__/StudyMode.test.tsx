import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { StudyMode } from "../sections/Flashcards/StudyMode";
import type { Flashcard } from "../api/types";

const cards: Flashcard[] = [
  { id: "1", front: "Q1", back: "A1", created_at: 0 },
  { id: "2", front: "Q2", back: "A2", created_at: 0 },
];

describe("StudyMode", () => {
  it("flips the card to reveal the answer (Space)", async () => {
    render(<StudyMode deckName="Deck" cards={cards} onExit={vi.fn()} />);
    // Both faces are in the DOM (3D flip); assert the flip-state attribute toggles.
    const flip = screen.getByRole("button", { name: /show answer/i });
    expect(flip).toHaveAttribute("data-flipped", "false");
    await userEvent.keyboard(" ");
    expect(
      screen.getByRole("button", { name: /show question/i }),
    ).toHaveAttribute("data-flipped", "true");
  });

  it("advances through cards and shows a completion score", async () => {
    render(<StudyMode deckName="Deck" cards={cards} onExit={vi.fn()} />);
    expect(screen.getByText(/1 \/ 2/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Got it" }));
    expect(screen.getByText(/2 \/ 2/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Got it" }));
    // Both marked "Got it" → 100%
    expect(screen.getByText("100%")).toBeInTheDocument();
    expect(screen.getByText(/knew 2 of 2/i)).toBeInTheDocument();
  });

  it("counts only known cards toward the score", async () => {
    render(<StudyMode deckName="Deck" cards={cards} onExit={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "Again" }));
    await userEvent.click(screen.getByRole("button", { name: "Got it" }));
    expect(screen.getByText("50%")).toBeInTheDocument();
  });

  it("exits via the back button", async () => {
    const onExit = vi.fn();
    render(<StudyMode deckName="Deck" cards={cards} onExit={onExit} />);
    await userEvent.click(screen.getByRole("button", { name: /exit/i }));
    expect(onExit).toHaveBeenCalledOnce();
  });
});

it("reviews only the missed cards and can return to the entire deck", async () => {
  render(<StudyMode deckName="Deck" cards={cards} onExit={vi.fn()} />);
  const first = screen.getByRole("button", { name: "Show answer" }).getAttribute("aria-describedby")!;
  const missed = document.getElementById(first)!.textContent!;
  await userEvent.click(screen.getByRole("button", { name: "Again" }));
  await userEvent.click(screen.getByRole("button", { name: "Got it" }));
  await userEvent.click(screen.getByRole("button", { name: "Review missed (1)" }));
  expect(screen.getByRole("button", { name: "Show answer" })).toHaveAccessibleDescription(missed);
  expect(screen.getByText(/1 \/ 1/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Got it" }));
  expect(screen.queryByRole("button", { name: /Review missed/ })).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Study again" }));
  expect(screen.getByText(/1 \/ 2/)).toBeInTheDocument();
});

it("ignores overlapping decisions and flips until the top card leaves", async () => {
  render(<StudyMode deckName="Deck" cards={cards} onExit={vi.fn()} />);
  const card = screen.getByRole("button", { name: "Show answer" });
  let release!: () => void;
  const finished = new Promise<void>(resolve => { release = resolve; });
  const animate = vi.fn(() => ({ finished, cancel: vi.fn() }));
  Object.defineProperty(card.parentElement, "animate", { value: animate });
  await userEvent.click(screen.getByRole("button", { name: "Again" }));
  await userEvent.click(screen.getByRole("button", { name: "Got it" }));
  await userEvent.click(card);
  await userEvent.keyboard("{ArrowRight}");
  expect(animate).toHaveBeenCalledTimes(1);
  expect(card).toHaveAttribute("data-flipped", "false");
  release();
  expect(await screen.findByText(/2 \/ 2 · known 0/)).toBeInTheDocument();
});
