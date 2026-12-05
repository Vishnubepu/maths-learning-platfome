import React, { useState } from 'react';
import { X } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { ActiveAssessmentModal } from './types';

interface AssessmentModalProps {
  active: ActiveAssessmentModal;
  onClose: () => void;
  onSubmitted: () => Promise<void>;
}

export const AssessmentModal: React.FC<AssessmentModalProps> = ({
  active,
  onClose,
  onSubmitted,
}) => {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<{
    scorePercent: number;
    passed: boolean;
    correctCount: number;
    totalQuestions: number;
    feedback: Array<{ questionId: string; isCorrect: boolean; explanation: string }>;
  } | null>(null);

  const handleSubmit = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const answerArr = active.assessment.questions.map((_, idx) =>
        answers[idx] !== undefined ? answers[idx] : -1
      );
      const res = await apiFetch<{
        scorePercent: number;
        passed: boolean;
        correctCount: number;
        totalQuestions: number;
        feedback: Array<{ questionId: string; isCorrect: boolean; explanation: string }>;
      }>(`/api/assessments/${active.assessment.id}/submit`, {
        method: 'POST',
        body: JSON.stringify({ answers: answerArr }),
      });
      setResult(res);
      await onSubmitted();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to grade assessment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#171827]/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="assessment-modal-title"
    >
      <div className="w-full max-w-lg rounded-[28px] bg-white p-6 sm:p-7 shadow-2xl max-h-[90vh] overflow-y-auto space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#5269F5]">
              {active.classInfo?.name} · {active.chapter?.title}
            </p>
            <h3 id="assessment-modal-title" className="mt-1 font-display text-lg font-bold text-[#171827]">
              {active.assessment.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close assessment"
            className="rounded-xl p-1.5 text-[#5B5E76] hover:bg-[#F5F6FC]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
            {errorMsg}
          </div>
        )}

        {result ? (
          <div className="space-y-4">
            <div
              className={`rounded-2xl border p-4 text-sm ${
                result.passed
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                  : 'border-amber-200 bg-amber-50 text-amber-950'
              }`}
            >
              <p className="font-bold font-mono tabular-nums">
                Score: {result.scorePercent}% ({result.correctCount}/{result.totalQuestions} correct)
              </p>
              <p className="mt-1 text-xs">
                {result.passed
                  ? 'Assessment passed. Your progress has been saved.'
                  : 'Keep practicing and retake anytime.'}
              </p>
            </div>
            <div className="space-y-2.5 text-xs">
              {active.assessment.questions.map((q, idx) => {
                const fb = result.feedback[idx];
                return (
                  <div key={q.id} className="rounded-xl border border-[#E7E8F2] p-3.5">
                    <p className="font-semibold text-[#171827]">{q.prompt}</p>
                    <p
                      className={`mt-1 font-semibold ${
                        fb?.isCorrect ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {fb?.isCorrect ? 'Correct' : 'Incorrect'}
                    </p>
                    <p className="mt-0.5 text-[#5B5E76]">{fb?.explanation}</p>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-xl bg-[#5269F5] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#4157E3]"
            >
              Done
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {active.assessment.questions.map((q, idx) => (
              <div key={q.id} className="rounded-2xl border border-[#E7E8F2] p-4 space-y-2.5">
                <p className="text-sm font-semibold text-[#171827]">
                  {idx + 1}. {q.prompt}
                </p>
                <div className="space-y-1.5">
                  {q.options.map((opt, optIdx) => (
                    <label
                      key={opt}
                      className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs cursor-pointer transition-colors ${
                        answers[idx] === optIdx
                          ? 'border-[#5269F5] bg-[#F1F3FF] font-semibold text-[#171827]'
                          : 'border-[#E7E8F2] bg-white text-[#5B5E76] hover:bg-[#FAF9FF]'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`q-${q.id}`}
                        checked={answers[idx] === optIdx}
                        onChange={() => setAnswers((prev) => ({ ...prev, [idx]: optIdx }))}
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSubmit()}
              className="w-full rounded-xl bg-[#5269F5] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#4157E3] disabled:opacity-60"
            >
              {submitting ? 'Grading Assessment...' : 'Submit Assessment'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
