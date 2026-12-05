import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, ClipboardCheck, Lock } from 'lucide-react';
import { ApiError, apiFetch } from '../../lib/api';
import { StatusLabel } from './StatusLabel';
import type { ActiveAssessmentModal, UnitDetailResponse } from './types';

interface StudentUnitViewProps {
  unitId: string;
  onNavigate: (path: string) => void;
  onOpenAssessment: (modal: ActiveAssessmentModal) => void;
  refreshTick?: number;
}

export const StudentUnitView: React.FC<StudentUnitViewProps> = ({
  unitId,
  onNavigate,
  onOpenAssessment,
  refreshTick = 0,
}) => {
  const [data, setData] = useState<UnitDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lockedGrade, setLockedGrade] = useState<number | null>(null);

  const loadUnit = useCallback(async () => {
    setLoading(true);
    setError(null);
    setLockedGrade(null);
    try {
      const res = await apiFetch<UnitDetailResponse>(`/api/student/units/${unitId}`);
      setData(res);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (typeof err.payload.classNumber === 'number') {
          setLockedGrade(err.payload.classNumber);
        }
      } else {
        setError(err instanceof Error ? err.message : 'Unable to load unit.');
      }
    } finally {
      setLoading(false);
    }
  }, [unitId]);

  useEffect(() => {
    void loadUnit();
  }, [loadUnit, refreshTick]);

  const handleOpenUnitAssessment = async (assessmentId: string) => {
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
        <div className="h-6 w-32 animate-pulse rounded-lg bg-[#F1F0FF]" />
        <div className="h-36 animate-pulse rounded-[24px] bg-[#FAF9FF]" />
        <div className="grid gap-4 md:grid-cols-2">
          <div className="h-44 animate-pulse rounded-[24px] bg-[#FAF9FF]" />
          <div className="h-44 animate-pulse rounded-[24px] bg-[#FAF9FF]" />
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
          {lockedGrade ? `Class ${lockedGrade} Subscription Required` : 'Unit Unavailable'}
        </h1>
        <p className="mx-auto max-w-md text-sm text-[#5B5E76]">
          {error || 'This unit could not be loaded.'}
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
            onClick={() => onNavigate('/dashboard/learning')}
            className="rounded-xl border border-[#DCE0EE] bg-white px-4 py-2.5 text-sm font-semibold text-[#171827] hover:bg-[#F5F6FC]"
          >
            Back to Units
          </button>
        </div>
      </div>
    );
  }

  const { unit } = data;
  const barColor =
    unit.status === 'Completed'
      ? 'bg-emerald-500'
      : unit.status === 'In Progress'
      ? 'bg-[#5269F5]'
      : 'bg-[#D7DAEC]';

  return (
    <div className="space-y-8">
      <div>
        <button
          type="button"
          onClick={() => onNavigate('/dashboard/learning')}
          className="inline-flex items-center gap-2 rounded-xl border border-[#E4E6F2] bg-[#FAF9FF] px-3.5 py-2 text-xs font-semibold text-[#171827] hover:border-[#5269F5] hover:text-[#5269F5] transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Units
        </button>
      </div>

      {/* Unit Summary Header */}
      <section className="rounded-[24px] border border-[#E7E8F2] bg-[#FAF9FF] p-6 sm:p-8 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#5269F5]">
              {unit.className} · {unit.subjectName} · Unit {unit.unitNumber}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#171827]">
              {unit.title}
            </h1>
            <p className="max-w-2xl text-sm text-[#5B5E76] leading-relaxed">
              {unit.description}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <StatusLabel status={unit.status} />
            <span className="font-mono text-lg font-bold text-[#171827] tabular-nums">
              {unit.completionPercent}%
            </span>
          </div>
        </div>

        <div className="space-y-2 pt-1">
          <div className="h-2.5 w-full rounded-full bg-[#ECEEF8] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${barColor}`}
              style={{ width: `${unit.completionPercent}%` }}
            />
          </div>
          <p className="text-xs text-[#5B5E76] font-mono tabular-nums">
            {unit.completedSubtopics} of {unit.totalSubtopics} subtopics completed ·{' '}
            {unit.completedLessons} of {unit.totalLessons} lessons completed
          </p>
        </div>
      </section>

      {/* Subtopics Belonging ONLY to This Unit */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-lg font-bold text-[#171827]">
            Subtopics in Unit {unit.unitNumber}
          </h2>
          <p className="text-sm text-[#5B5E76]">
            Select a subtopic to open its interactive video lessons.
          </p>
        </div>

        {unit.subtopics.length === 0 ? (
          <div className="rounded-2xl border border-[#E7E8F2] bg-white p-6 text-sm text-[#5B5E76]">
            No subtopics have been published for this unit yet.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {unit.subtopics.map((st) => {
              const stBarColor =
                st.status === 'Completed'
                  ? 'bg-emerald-500'
                  : st.status === 'In Progress'
                  ? 'bg-[#5269F5]'
                  : 'bg-[#D7DAEC]';
              return (
                <article
                  key={st.id}
                  className="rounded-[24px] border border-[#E7E8F2] bg-white p-6 flex flex-col justify-between gap-5 shadow-[0_8px_24px_-16px_rgba(23,24,39,0.10)]"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-semibold text-[#5269F5]">
                        Subtopic {st.subtopicNumber}
                      </span>
                      <StatusLabel status={st.status} />
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-bold text-[#171827]">
                        {st.title}
                      </h3>
                      <p className="mt-1.5 text-sm text-[#5B5E76] leading-relaxed">
                        {st.description}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-[#5B5E76] font-mono tabular-nums">
                        <span>
                          {st.completedLessons} / {st.totalLessons} lessons completed
                        </span>
                        <span className="font-bold text-[#171827]">{st.completionPercent}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#ECEEF8] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${stBarColor}`}
                          style={{ width: `${st.completionPercent}%` }}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onNavigate(`/dashboard/unit/${unit.id}/subtopic/${st.id}`)}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#5269F5] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#4157E3] transition-colors"
                    >
                      <span>Open Subtopic</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Unit Assessment (if present) */}
      {unit.assessments.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-lg font-bold text-[#171827]">
            Unit Check-In Assessment
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {unit.assessments.map((ass) => (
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
                    {ass.bestSubmission ? ` · Best score: ${ass.bestSubmission.scorePercent}%` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleOpenUnitAssessment(ass.id)}
                  className="rounded-xl border border-[#DCE0EE] bg-[#FAF9FF] px-4 py-2 text-xs font-semibold text-[#171827] hover:border-[#5269F5] hover:text-[#5269F5] whitespace-nowrap shrink-0"
                >
                  {ass.bestSubmission ? 'Retake Assessment' : 'Take Assessment'}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
