import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ClipboardCheck, Clock, Lock, Play, Sparkles } from 'lucide-react';
import { ApiError, apiFetch } from '../../lib/api';
import { formatSeconds } from '../../utils/videoEngine';
import { StatusLabel } from './StatusLabel';
import type { ActiveAssessmentModal, SubtopicDetailResponse } from './types';

interface StudentSubtopicViewProps {
  unitId: string;
  subtopicId: string;
  onNavigate: (path: string) => void;
  onOpenAssessment: (modal: ActiveAssessmentModal) => void;
  refreshTick?: number;
}

export const StudentSubtopicView: React.FC<StudentSubtopicViewProps> = ({
  unitId,
  subtopicId,
  onNavigate,
  onOpenAssessment,
  refreshTick = 0,
}) => {
  const [data, setData] = useState<SubtopicDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lockedGrade, setLockedGrade] = useState<number | null>(null);

  const loadSubtopic = useCallback(async () => {
    setLoading(true);
    setError(null);
    setLockedGrade(null);
    try {
      const res = await apiFetch<SubtopicDetailResponse>(`/api/student/subtopics/${subtopicId}`);
      setData(res);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (typeof err.payload.classNumber === 'number') {
          setLockedGrade(err.payload.classNumber);
        }
      } else {
        setError(err instanceof Error ? err.message : 'Unable to load subtopic lessons.');
      }
    } finally {
      setLoading(false);
    }
  }, [subtopicId]);

  useEffect(() => {
    void loadSubtopic();
  }, [loadSubtopic, refreshTick]);

  const handleOpenAssessment = async (assessmentId: string) => {
    try {
      const res = await apiFetch<ActiveAssessmentModal>(`/api/assessments/${assessmentId}`);
      onOpenAssessment(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load assessment.');
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-6 w-36 animate-pulse rounded-lg bg-[#F1F0FF]" />
        <div className="h-32 animate-pulse rounded-[24px] bg-[#FAF9FF]" />
        <div className="space-y-3">
          <div className="h-28 animate-pulse rounded-[24px] bg-[#FAF9FF]" />
          <div className="h-28 animate-pulse rounded-[24px] bg-[#FAF9FF]" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-[24px] border border-[#E7E8F2] bg-[#FAF9FF] p-8 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="font-display text-xl font-bold text-[#171827]">
          {lockedGrade ? `Class ${lockedGrade} Subscription Required` : 'Subtopic Unavailable'}
        </h1>
        <p className="mx-auto max-w-md text-sm text-[#5B5E76]">
          {error || 'This subtopic could not be loaded.'}
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-1">
          {lockedGrade && (
            <button
              type="button"
              onClick={() => onNavigate(`/subscriptions?class=${lockedGrade}`)}
              className="rounded-xl bg-[#5269F5] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#4157E3]"
            >
              Subscribe to Class {lockedGrade}
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate(`/dashboard/unit/${unitId}`)}
            className="rounded-xl border border-[#DCE0EE] bg-white px-4 py-2.5 text-sm font-semibold text-[#171827] hover:bg-[#F5F6FC]"
          >
            Back to Unit
          </button>
        </div>
      </div>
    );
  }

  const { subtopic, unit, classInfo, subject, assessments } = data;
  const currentPath = `/dashboard/unit/${unit.id}/subtopic/${subtopic.id}`;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => onNavigate(`/dashboard/unit/${unit.id}`)}
          className="inline-flex items-center gap-2 rounded-xl border border-[#E4E6F2] bg-[#FAF9FF] px-3.5 py-2 text-xs font-semibold text-[#171827] hover:border-[#5269F5] hover:text-[#5269F5] transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Unit {unit.unitNumber}
        </button>
      </div>

      {/* Subtopic Header */}
      <section className="rounded-[24px] border border-[#E7E8F2] bg-[#FAF9FF] p-6 sm:p-8 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#5269F5]">
              {classInfo?.name || 'Class'} · {subject?.name || 'Mathematics'} · Unit {unit.unitNumber} · Subtopic{' '}
              {subtopic.subtopicNumber}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#171827]">
              {subtopic.title}
            </h1>
            <p className="max-w-2xl text-sm text-[#5B5E76] leading-relaxed">
              {subtopic.description}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <StatusLabel status={subtopic.status} />
            <span className="font-mono text-lg font-bold text-[#171827] tabular-nums">
              {subtopic.completionPercent}%
            </span>
          </div>
        </div>
      </section>

      {/* Accessible Published Lessons Belonging to This Subtopic */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-lg font-bold text-[#171827]">
            Interactive Video Lessons
          </h2>
          <p className="text-sm text-[#5B5E76]">
            Watch each recorded lesson and solve the interactive checkpoints that appear automatically.
          </p>
        </div>

        {subtopic.lessons.length === 0 ? (
          <div className="rounded-2xl border border-[#E7E8F2] bg-white p-6 text-sm text-[#5B5E76]">
            No published lessons are available in this subtopic yet.
          </div>
        ) : (
          <div className="space-y-4">
            {subtopic.lessons.map((lesson, idx) => {
              const ctaLabel =
                lesson.status === 'Completed'
                  ? 'Review Lesson'
                  : lesson.status === 'In Progress'
                  ? 'Resume Lesson'
                  : 'Start Lesson';
              return (
                <article
                  key={lesson.id}
                  className="rounded-[24px] border border-[#E7E8F2] bg-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5 shadow-[0_8px_24px_-16px_rgba(23,24,39,0.10)]"
                >
                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-xs font-semibold text-[#5269F5]">
                        Lesson {idx + 1}
                      </span>
                      <StatusLabel status={lesson.status} />
                    </div>
                    <h3 className="font-display text-lg font-bold text-[#171827]">
                      {lesson.title}
                    </h3>
                    <p className="text-sm text-[#5B5E76] leading-relaxed">
                      {lesson.summary}
                    </p>
                    <div className="pt-1 flex flex-wrap items-center gap-5 text-xs text-[#5B5E76] font-mono tabular-nums">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-[#5269F5]" />
                        {formatSeconds(lesson.durationSeconds)} video
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Sparkles className="h-3.5 w-3.5 text-[#5269F5]" />
                        {lesson.activityCount > 0
                          ? `${lesson.completedActivityCount}/${lesson.activityCount} checkpoints completed`
                          : 'Concept walkthrough'}
                      </span>
                      <span className="font-semibold text-[#171827]">
                        {lesson.completionPercent}% complete
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onNavigate(`/lesson/${lesson.id}?from=${encodeURIComponent(currentPath)}`)
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#5269F5] px-5 py-3 text-sm font-semibold text-white hover:bg-[#4157E3] shadow-[0_10px_24px_-10px_rgba(82,105,245,0.5)] whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>{ctaLabel}</span>
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Practice / Unit Assessment */}
      {assessments.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-lg font-bold text-[#171827]">
            Practice Assessment
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {assessments.map((ass) => (
              <div
                key={ass.id}
                className="rounded-[24px] border border-[#E7E8F2] bg-white p-5 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <ClipboardCheck className="h-4 w-4 text-[#5269F5]" />
                    <p className="font-display text-sm font-bold text-[#171827]">{ass.title}</p>
                  </div>
                  <p className="text-xs text-[#5B5E76] font-mono tabular-nums">
                    {ass.questionCount} questions · Pass at {ass.passingPercent}%
                    {ass.bestSubmission ? ` · Best: ${ass.bestSubmission.scorePercent}%` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleOpenAssessment(ass.id)}
                  className="rounded-xl border border-[#DCE0EE] bg-[#FAF9FF] px-4 py-2 text-xs font-semibold text-[#171827] hover:border-[#5269F5] hover:text-[#5269F5] whitespace-nowrap shrink-0"
                >
                  {ass.bestSubmission ? 'Retake Quiz' : 'Start Practice Quiz'}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
