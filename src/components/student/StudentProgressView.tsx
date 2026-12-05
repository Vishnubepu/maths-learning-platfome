import React from 'react';
import { ArrowRight, BookOpen, CheckCircle2, ClipboardCheck, Layers } from 'lucide-react';
import { UnitProgressChart } from './UnitProgressChart';
import type { StudentDashboardPayload } from './types';

interface StudentProgressViewProps {
  dashboard: StudentDashboardPayload;
  currentClassNumber: number;
  onNavigate: (path: string) => void;
  onOpenUnit: (unitId: string) => void;
}

export const StudentProgressView: React.FC<StudentProgressViewProps> = ({
  dashboard,
  currentClassNumber,
  onNavigate,
  onOpenUnit,
}) => {
  const { progressSummary, units, continueLesson, activeClassIds } = dashboard;
  const hasSubs = activeClassIds.length > 0;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#171827]">
          My Progress
        </h1>
        <p className="mt-1 text-sm text-[#5B5E76]">
          Track your completed units, subtopics, interactive lessons, and assessment scores.
        </p>
      </div>

      {/* Empty State when student has zero learning history yet */}
      {!progressSummary.hasLearningHistory && (
        <section className="rounded-[24px] border border-[#E7E8F2] bg-[#FAF9FF] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <h2 className="font-display text-xl font-bold text-[#171827]">
              Your learning journey starts here!
            </h2>
            <p className="text-sm text-[#5B5E76] max-w-xl leading-relaxed">
              {hasSubs
                ? 'Start your first interactive Mathematics lesson to see your progress graph and completed milestones grow.'
                : `Subscribe to Class ${currentClassNumber} Mathematics to unlock lessons and start tracking your learning progress.`}
            </p>
          </div>
          {hasSubs && continueLesson ? (
            <button
              type="button"
              onClick={() =>
                onNavigate(`/lesson/${continueLesson.lessonId}?from=${encodeURIComponent('/dashboard/progress')}`)
              }
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#5269F5] px-5 py-3 text-sm font-semibold text-white hover:bg-[#4157E3] whitespace-nowrap shrink-0"
            >
              <span>Start First Lesson</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate(`/subscriptions?class=${currentClassNumber}`)}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#5269F5] px-5 py-3 text-sm font-semibold text-white hover:bg-[#4157E3] whitespace-nowrap shrink-0"
            >
              <span>Subscribe to Class {currentClassNumber}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </section>
      )}

      {/* Real Summary Totals Grid */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E7E8F2] bg-white p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#5B5E76]">
            <Layers className="h-4 w-4 text-[#5269F5]" />
            <span>Total Units Completed</span>
          </div>
          <p className="font-mono text-2xl font-bold text-[#171827] tabular-nums">
            {progressSummary.completedUnits}
            <span className="text-sm font-medium text-[#5B5E76]">
              {' '}
              / {progressSummary.totalUnits}
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-[#E7E8F2] bg-white p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#5B5E76]">
            <BookOpen className="h-4 w-4 text-[#5269F5]" />
            <span>Total Subtopics Completed</span>
          </div>
          <p className="font-mono text-2xl font-bold text-[#171827] tabular-nums">
            {progressSummary.completedSubtopics}
            <span className="text-sm font-medium text-[#5B5E76]">
              {' '}
              / {progressSummary.totalSubtopics}
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-[#E7E8F2] bg-white p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#5B5E76]">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>Total Lessons Completed</span>
          </div>
          <p className="font-mono text-2xl font-bold text-[#171827] tabular-nums">
            {progressSummary.completedLessons}
            <span className="text-sm font-medium text-[#5B5E76]">
              {' '}
              / {progressSummary.totalLessons}
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-[#E7E8F2] bg-white p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#5B5E76]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#5269F5]" aria-hidden="true" />
            <span>Overall Learning Progress</span>
          </div>
          <p className="font-mono text-2xl font-bold text-[#171827] tabular-nums">
            {progressSummary.overallProgressPercent}%
          </p>
        </div>
      </section>

      {/* Assessment Performance (only real DB submissions) */}
      <section className="rounded-2xl border border-[#E7E8F2] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ClipboardCheck className="h-5 w-5 text-[#5269F5]" />
            <div>
              <h2 className="font-display text-base font-bold text-[#171827]">
                Assessment Performance
              </h2>
              <p className="text-xs text-[#5B5E76]">
                {progressSummary.assessmentStats.attemptsCount > 0
                  ? `${progressSummary.assessmentStats.attemptsCount} assessment attempt${
                      progressSummary.assessmentStats.attemptsCount === 1 ? '' : 's'
                    } recorded`
                  : 'No assessments attempted yet. Complete a unit quiz to see your score summary.'}
              </p>
            </div>
          </div>

          {progressSummary.assessmentStats.attemptsCount > 0 && (
            <div className="flex flex-wrap items-center gap-6 text-sm">
              <div>
                <p className="text-xs text-[#5B5E76]">Average Score</p>
                <p className="font-mono font-bold text-[#171827] tabular-nums">
                  {progressSummary.assessmentStats.averageScorePercent}%
                </p>
              </div>
              <div>
                <p className="text-xs text-[#5B5E76]">Best Score</p>
                <p className="font-mono font-bold text-emerald-700 tabular-nums">
                  {progressSummary.assessmentStats.bestScorePercent}%
                </p>
              </div>
              <div>
                <p className="text-xs text-[#5B5E76]">Passed</p>
                <p className="font-mono font-bold text-[#171827] tabular-nums">
                  {progressSummary.assessmentStats.passedCount} /{' '}
                  {progressSummary.assessmentStats.attemptsCount}
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Progress Graph by Unit */}
      {units.length > 0 && (
        <section className="space-y-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#171827]">
              Learning Progress by Unit
            </h2>
            <p className="text-sm text-[#5B5E76]">
              Click any unit bar or row to open its subtopics and lessons.
            </p>
          </div>
          <UnitProgressChart units={units} onOpenUnit={onOpenUnit} />
        </section>
      )}
    </div>
  );
};
