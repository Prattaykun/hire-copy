'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import { getJobById, submitAssessment, Job } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { CheckCircle, Clock, ChevronLeft, ChevronRight, Send, AlertCircle } from 'lucide-react';

interface Question {
  id: string;
  question: string;
  type: 'text' | 'yes_no' | 'multiple_choice' | 'scale';
  required?: boolean;
  options?: string[];
}

const SECONDS_PER_QUESTION = 60;

export default function AssessmentPage() {
  const { jobId } = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, isLoading: isAuthLoading } = useAuth();

  const appId = searchParams.get('app_id');

  const [job, setJob] = useState<Job | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentQ, setCurrentQ] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [timeLeft, setTimeLeft] = useState(SECONDS_PER_QUESTION);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [timedOut, setTimedOut] = useState(false);

  // Auth guard
  useEffect(() => {
    if (!isAuthLoading && !user) {
      router.replace(`/login?returnUrl=/find-jobs/${jobId}/assessment?app_id=${appId}`);
    }
  }, [user, isAuthLoading, router, jobId, appId]);

  // Redirect guard – no app_id
  useEffect(() => {
    if (!isAuthLoading && !appId) {
      router.replace(`/find-jobs/${jobId}`);
    }
  }, [appId, isAuthLoading, router, jobId]);

  // Fetch job + questions
  useEffect(() => {
    if (!jobId || !appId) return;
    (async () => {
      try {
        const data = await getJobById(undefined, jobId as string);
        setJob(data);
        const qs: Question[] = (data as any).screening_questions || [];
        if (qs.length === 0) {
          router.replace('/my-applications');
          return;
        }
        setQuestions(qs);
      } catch {
        setError('Failed to load assessment. Please try again.');
      } finally {
        setLoading(false);
      }
    })();
  }, [jobId, appId, router]);

  const advanceOrSubmit = useCallback(
    (auto = false) => {
      if (auto) setTimedOut(true);
      if (currentQ < questions.length - 1) {
        setCurrentQ((q) => q + 1);
        setTimeLeft(SECONDS_PER_QUESTION);
        setTimedOut(false);
      } else {
        handleSubmit();
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentQ, questions.length]
  );

  // Countdown timer – resets when currentQ changes
  useEffect(() => {
    if (submitted || submitting || questions.length === 0) return;
    setTimeLeft(SECONDS_PER_QUESTION);
    setTimedOut(false);

    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          advanceOrSubmit(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentQ, submitted, submitting, questions.length]);

  const handleSubmit = async () => {
    if (submitting || submitted) return;
    setSubmitting(true);
    setError(null);

    const responses = questions.map((q) => ({
      question_id: q.id,
      question: q.question,
      type: q.type,
      answer: answers[q.id] ?? '',
    }));

    try {
      await submitAssessment(appId!, responses, user?.token);
      setSubmitted(true);
    } catch (e: any) {
      setError(e.message || 'Failed to submit assessment. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const currentQuestion = questions[currentQ];
  const progress = questions.length > 0 ? ((currentQ + 1) / questions.length) * 100 : 0;
  const isLast = currentQ === questions.length - 1;

  const timerColor =
    timeLeft > 30 ? 'text-emerald-400' : timeLeft > 10 ? 'text-amber-400' : 'text-red-400';
  const timerBg =
    timeLeft > 30 ? 'bg-emerald-500/20' : timeLeft > 10 ? 'bg-amber-500/20' : 'bg-red-500/20';

  // ── Loading ─────────────────────────────────────────────────────────────────
  if (loading || isAuthLoading) {
    return (
      <div className="fixed inset-0 bg-background flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error && !submitting) {
    return (
      <div className="fixed inset-0 bg-background flex flex-col items-center justify-center gap-4 p-6">
        <AlertCircle className="h-12 w-12 text-destructive" />
        <p className="text-lg font-medium text-center">{error}</p>
        <button
          onClick={() => router.push('/my-applications')}
          className="mt-2 px-5 py-2 rounded-lg bg-primary text-primary-foreground font-medium hover:opacity-90 transition-opacity"
        >
          Go to My Applications
        </button>
      </div>
    );
  }

  // ── Submitted / Success ──────────────────────────────────────────────────────
  if (submitted) {
    return (
      <div className="fixed inset-0 bg-background flex flex-col items-center justify-center gap-6 p-6 animate-in fade-in duration-500">
        <div className="w-20 h-20 rounded-full bg-emerald-500/15 flex items-center justify-center">
          <CheckCircle className="h-10 w-10 text-emerald-500" />
        </div>
        <div className="text-center space-y-2 max-w-md">
          <h2 className="text-2xl font-bold">Assessment Submitted!</h2>
          <p className="text-muted-foreground">
            Your responses are being evaluated by our AI. You'll see your score in{' '}
            <strong>My Applications</strong> shortly.
          </p>
        </div>
        <button
          onClick={() => router.push('/my-applications')}
          className="mt-4 px-6 py-3 rounded-lg bg-primary text-primary-foreground font-semibold hover:opacity-90 transition-opacity"
        >
          View My Applications
        </button>
      </div>
    );
  }

  // ── Exam ────────────────────────────────────────────────────────────────────
  return (
    <div className="fixed inset-0 bg-background flex flex-col overflow-hidden">
      {/* Top bar */}
      <div className="flex-shrink-0 border-b border-border bg-card/50 backdrop-blur px-6 py-3 flex items-center gap-4">
        <div className="flex-1">
          <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">
            {job?.title ?? 'Assessment'}
          </p>
          <p className="text-sm font-semibold text-foreground">
            Question {currentQ + 1} of {questions.length}
          </p>
        </div>

        {/* Timer */}
        <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full ${timerBg} transition-colors`}>
          <Clock className={`h-4 w-4 ${timerColor}`} />
          <span className={`text-sm font-bold tabular-nums ${timerColor}`}>
            {String(Math.floor(timeLeft / 60)).padStart(2, '0')}:
            {String(timeLeft % 60).padStart(2, '0')}
          </span>
        </div>
      </div>

      {/* Progress bar */}
      <div className="flex-shrink-0 h-1 bg-border">
        <div
          className="h-full bg-primary transition-all duration-500"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Question card */}
      <div className="flex-1 flex items-center justify-center p-6 overflow-y-auto">
        <div className="w-full max-w-2xl space-y-8 animate-in slide-in-from-bottom-4 fade-in duration-300">
          {/* Question number pill */}
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-primary/10 text-primary text-sm font-bold">
              {currentQ + 1}
            </span>
            {timedOut && (
              <span className="text-xs text-amber-500 font-medium flex items-center gap-1">
                <Clock className="h-3 w-3" /> Time&apos;s up — moving on
              </span>
            )}
          </div>

          {/* Question text */}
          <h2 className="text-xl sm:text-2xl font-semibold leading-snug text-foreground">
            {currentQuestion?.question}
          </h2>

          {/* Answer input */}
          <AnswerInput
            question={currentQuestion}
            value={answers[currentQuestion?.id] ?? ''}
            onChange={(val) =>
              setAnswers((prev) => ({ ...prev, [currentQuestion.id]: val }))
            }
          />

          {/* Navigation */}
          <div className="flex items-center justify-between pt-2">
            <button
              onClick={() => {
                if (currentQ > 0) {
                  setCurrentQ((q) => q - 1);
                  setTimeLeft(SECONDS_PER_QUESTION);
                  setTimedOut(false);
                }
              }}
              disabled={currentQ === 0}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-border text-sm font-medium hover:bg-accent disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </button>

            {isLast ? (
              <button
                onClick={() => handleSubmit()}
                disabled={submitting}
                className="flex items-center gap-2 px-6 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 disabled:opacity-60 disabled:cursor-not-allowed transition-opacity"
              >
                {submitting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin" />
                    Submitting…
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    Submit Assessment
                  </>
                )}
              </button>
            ) : (
              <button
                onClick={() => advanceOrSubmit(false)}
                className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 transition-opacity"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            )}
          </div>

          {error && (
            <p className="text-sm text-destructive flex items-center gap-2">
              <AlertCircle className="h-4 w-4 flex-shrink-0" />
              {error}
            </p>
          )}
        </div>
      </div>

      {/* Question dots */}
      <div className="flex-shrink-0 flex items-center justify-center gap-1.5 py-4 border-t border-border bg-card/30">
        {questions.map((q, i) => (
          <button
            key={q.id}
            onClick={() => {
              setCurrentQ(i);
              setTimeLeft(SECONDS_PER_QUESTION);
              setTimedOut(false);
            }}
            title={`Question ${i + 1}`}
            className={`w-2.5 h-2.5 rounded-full transition-all duration-200 ${
              i === currentQ
                ? 'bg-primary w-6'
                : answers[q.id]
                ? 'bg-primary/50'
                : 'bg-muted-foreground/30'
            }`}
          />
        ))}
      </div>
    </div>
  );
}

// ── Answer Input Component ───────────────────────────────────────────────────

interface AnswerInputProps {
  question: Question;
  value: string;
  onChange: (val: string) => void;
}

function AnswerInput({ question, value, onChange }: AnswerInputProps) {
  if (!question) return null;

  switch (question.type) {
    case 'yes_no':
      return (
        <div className="flex gap-4">
          {['Yes', 'No'].map((opt) => (
            <button
              key={opt}
              onClick={() => onChange(opt)}
              className={`flex-1 py-5 rounded-xl border-2 text-lg font-semibold transition-all duration-150 ${
                value === opt
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-border bg-card hover:border-primary/50 text-foreground'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      );

    case 'scale':
      return (
        <div className="space-y-3">
          <div className="flex justify-between text-xs text-muted-foreground px-1">
            <span>Not at all</span>
            <span>Absolutely</span>
          </div>
          <div className="flex gap-2 flex-wrap">
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                onClick={() => onChange(String(n))}
                className={`w-12 h-12 rounded-lg border-2 text-base font-semibold transition-all duration-150 ${
                  value === String(n)
                    ? 'border-primary bg-primary text-primary-foreground scale-105'
                    : 'border-border bg-card hover:border-primary/60 text-foreground'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      );

    case 'multiple_choice':
      if (question.options && question.options.length > 0) {
        return (
          <div className="space-y-3">
            {question.options.map((opt) => (
              <button
                key={opt}
                onClick={() => onChange(opt)}
                className={`w-full text-left px-5 py-4 rounded-xl border-2 text-base font-medium transition-all duration-150 ${
                  value === opt
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border bg-card hover:border-primary/50 text-foreground'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        );
      }
      // fallthrough to textarea if options are missing
      return (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Type your answer here…"
          rows={5}
          className="w-full rounded-xl border border-border bg-card px-4 py-3 text-base text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none transition"
          autoFocus
        />
      );

    case 'text':
    default:
      return (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Type your answer here…"
          rows={5}
          className="w-full rounded-xl border border-border bg-card px-4 py-3 text-base text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none transition"
          autoFocus
        />
      );
  }
}
