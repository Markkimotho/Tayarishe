import { GraduationCap, PencilRuler, ClipboardCheck, Bot, SquareCode, MessagesSquare, Layers, BookOpen, CircleUserRound } from "lucide-react";
import type { ReactNode } from "react";

export type SectionId =
  | "prepare"
  | "quiz"
  | "agent"
  | "code"
  | "chat"
  | "cards"
  | "drawings"
  | "guide"
  | "account";

export interface SectionDef {
  id: SectionId;
  path: string;
  label: string;
  blurb: string;
  icon: ReactNode;
}

export const SECTIONS: SectionDef[] = [
  { id: "prepare", path: "/prepare", label: "Preparation Coach", blurb: "Learn, practise, interview, and review weak areas.", icon: <GraduationCap size={20} aria-hidden /> },
  { id: 'drawings', path: '/drawings', label: 'Drawing reviews', blurb: 'Submit and review visual answers.', icon: <PencilRuler size={20} aria-hidden /> },
  {
    id: "quiz",
    path: "/quiz",
    label: "Quiz Prep",
    blurb: "Generate and take quizzes from your material.",
    icon: <ClipboardCheck size={20} aria-hidden />,
  },
  {
    id: "agent",
    path: "/agent",
    label: "Study Agent",
    blurb: "An AI tutor that can search, quiz, and explain.",
    icon: <Bot size={20} aria-hidden />,
  },
  {
    id: "code",
    path: "/code",
    label: "Programming Assistant",
    blurb: "A coding companion for any language or stack.",
    icon: <SquareCode size={20} aria-hidden />,
  },
  {
    id: "chat",
    path: "/chat",
    label: "Regular Chat",
    blurb: "Ask questions grounded in your documents.",
    icon: <MessagesSquare size={20} aria-hidden />,
  },
  {
    id: "cards",
    path: "/flashcards",
    label: "Flashcards",
    blurb: "Create, generate, and study flashcards.",
    icon: <Layers size={20} aria-hidden />,
  },
  {
    id: "guide",
    path: "/guide",
    label: "Guide",
    blurb: "Study walkthroughs, feature help, and troubleshooting.",
    icon: <BookOpen size={20} aria-hidden />,
  },
  { id: "account", path: "/account", label: "Account", blurb: "Credits, purchases and account settings.", icon: <CircleUserRound size={20} aria-hidden /> },
];

export function sectionForPath(pathname: string): SectionDef {
  return SECTIONS.find((s) => pathname.startsWith(s.path)) ?? SECTIONS[0];
}
