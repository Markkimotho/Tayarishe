import { useEffect, useReducer, useRef, useState } from "react";
import { StudyExport } from '../../components/StudyExport';
import { api, ApiError } from "../../api/client";
import { useModelContext } from "../../context/ModelContext";
import { FeedbackCard } from "./FeedbackCard";
import { QuestionCard } from "./QuestionCard";
import { ResultsCard } from "./ResultsCard";
import { SetupPanel, type SetupValues } from "./SetupPanel";
import {
  initialState,
  quizReducer,
  scoreSummary,
  type QuizConfig,
} from "./quizReducer";
import sectionStyles from "../Section.module.css";
import styles from "./QuizPrep.module.css";

function normalize(text: string) {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function QuizPrep() {
  const { selected } = useModelContext();
  const [state, dispatch] = useReducer(quizReducer, initialState);
  const [plan, setPlan] = useState<(SetupValues & { model?: string }) | null>(null);
  const requested = plan?.n ?? 0;
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const cancel = () => {
    pending.current?.abort();
    pending.current = null;
    setGenerating(false);
  };
  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = async (v: SetupValues, append = false) => {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    const previous = append ? state.questions.map(q => q.question) : [];
    const model = append ? plan?.model : selected || undefined;
    setGenerating(true);
    setError(null);
    try {
      const questions = await api.quizGenerate({
        source: v.source, topic: v.topic,
        question_type: v.questionType,
        n: v.n - previous.length,
        exclude_questions: append ? previous : undefined,
        difficulty: v.difficulty,
        exam_type: v.examType,
        model,
      }, controller.signal);
      if (controller.signal.aborted) return;
      const seen = new Set(previous.map(normalize));
      const fresh = questions.filter(({ question }) => {
        const key = normalize(question);
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      }).slice(0, v.n - previous.length);
      if (!fresh.length) {
        setError(
          "No questions generated. Make sure your material covers this topic.",
        );
        return;
      }
      const config: QuizConfig = {
        topic: v.topic,
        questionType: v.questionType,
        difficulty: v.difficulty,
        examType: v.examType,
      };
      setPlan({ ...v, model });
      dispatch(append ? { type: "APPEND", questions: fresh } : { type: "START", questions: fresh, config });
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof ApiError ? e.message : "No new questions arrived. Check your connection.");
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setGenerating(false);
      }
    }
  };

  const submitAnswer = async (studentAnswer: string) => {
    const q = state.questions[state.idx];
    const correct = q.correct ?? q.sample_answer ?? "";
    const qType =
      q.type === "mixed" ? "short_answer" : q.type; // questions are concrete
    setSubmitting(true);
    setError(null);
    try {
      const result = await api.quizValidate({
        question: q.question,
        correct_answer: correct,
        student_answer: studentAnswer,
        question_type: qType,
        model: plan?.model,
      });
      dispatch({
        type: "SUBMIT",
        record: {
          questionIdx: state.idx,
          question: q.question,
          questionType: qType,
          studentAnswer,
          correctAnswer: String(correct),
          result,
        },
      });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not grade answer.");
    } finally {
      setSubmitting(false);
    }
  };

  const correctSoFar = scoreSummary(state.answers).correct;
  const current = state.questions[state.idx];
  const isLast = state.idx + 1 >= state.questions.length;

  return (
    <div className={sectionStyles.section}>
      <div className={styles.scroll}>
        <div className={styles.container}>
          {state.questions.length > 0 && state.questions.length < requested && <p role="status">
            {state.questions.length} of {requested} questions were ready. Only these count toward your score.
          </p>}
          {plan && state.questions.length > 0 && state.questions.length < requested && !generating &&
            <button className={styles.secondary} onClick={() => void generate(plan, true)}>
              Generate remaining {requested - state.questions.length} · may use credits
            </button>}
          {generating && <button className={styles.secondary} onClick={cancel}>
            Stop waiting · work already started may use credits
          </button>}
          {error && state.phase !== 'setup' && <div role="alert" className={styles.error}>{error}</div>}
          {state.questions.length > 0 && <StudyExport title={state.config?.topic || 'Practice exam'} questions={state.questions} />}
          {state.phase === "setup" && (
            <SetupPanel
              generating={generating}
              error={error}
              onGenerate={generate}
            />
          )}

          {state.phase === "question" && current && (
            <>
              <QuestionCard
                question={current}
                idx={state.idx}
                total={state.questions.length}
                correctSoFar={correctSoFar}
                submitting={submitting}
                onSubmit={submitAnswer}
              />

            </>
          )}

          {state.phase === "feedback" && state.lastResult && (
            <FeedbackCard
              result={state.lastResult}
              question={state.questions[state.idx]}
              isLast={isLast}
              onNext={() => dispatch({ type: "NEXT" })}
            />
          )}

          {state.phase === "results" && (
            <ResultsCard
              answers={state.answers}
              topic={state.config?.topic ?? ""}
              onRetake={() => dispatch({ type: "RETAKE" })}
              onNew={() => { cancel(); setPlan(null); setError(null); dispatch({ type: "RESET" }); }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
