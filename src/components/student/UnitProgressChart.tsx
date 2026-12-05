import React from 'react';
import type { ProgressUnitItem } from '../../utils/studentProgress';
import { StatusLabel } from './StatusLabel';

interface UnitProgressChartProps {
  units: ProgressUnitItem[];
  onOpenUnit: (unitId: string) => void;
}

export const UnitProgressChart: React.FC<UnitProgressChartProps> = ({ units, onOpenUnit }) => {
  if (units.length === 0) {
    return null;
  }

  return (
    <div className="space-y-6">
      {/* Clean SVG / Column Chart across units */}
      <div
        className="rounded-2xl border border-[#E7E8F2] bg-[#FAF9FF] p-5 sm:p-6"
        role="region"
        aria-label="Unit completion progress chart"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h3 className="font-display text-base font-bold text-[#171827]">
              Unit Completion Overview
            </h3>
            <p className="text-xs text-[#5B5E76]">
              Completion percentage across your active units
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-[#5B5E76]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" aria-hidden="true" />
              Completed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#5269F5]" aria-hidden="true" />
              In Progress
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#D7DAEC]" aria-hidden="true" />
              Not Started
            </span>
          </div>
        </div>

        {/* Visual Vertical Column Graph (responsive) */}
        <div className="relative pt-4">
          <div className="grid gap-4 items-end min-h-[180px]" style={{ gridTemplateColumns: `repeat(${Math.max(1, units.length)}, minmax(0, 1fr))` }}>
            {units.map((u) => {
              const barColor =
                u.status === 'Completed'
                  ? 'bg-emerald-500'
                  : u.status === 'In Progress'
                  ? 'bg-[#5269F5]'
                  : 'bg-[#D7DAEC]';
              const heightPct = Math.max(8, u.completionPercent);
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => onOpenUnit(u.id)}
                  className="group flex flex-col items-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5269F5] rounded-xl p-1.5 hover:bg-white transition-colors"
                  aria-label={`Open Unit ${u.unitNumber}: ${u.title} (${u.completionPercent}% complete)`}
                >
                  <span className="font-mono text-xs font-bold text-[#171827] tabular-nums">
                    {u.completionPercent}%
                  </span>
                  <div className="w-full max-w-[56px] h-32 rounded-xl bg-[#ECEEF8] flex items-end overflow-hidden p-1">
                    <div
                      className={`w-full rounded-lg transition-all duration-300 ${barColor}`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className="text-xs font-semibold text-[#171827] group-hover:text-[#5269F5]">
                    Unit {u.unitNumber}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Horizontal Detailed Unit Breakdown */}
      <div className="space-y-3">
        {units.map((u) => {
          const barColor =
            u.status === 'Completed'
              ? 'bg-emerald-500'
              : u.status === 'In Progress'
              ? 'bg-[#5269F5]'
              : 'bg-[#D7DAEC]';
          return (
            <button
              key={u.id}
              type="button"
              onClick={() => onOpenUnit(u.id)}
              className="w-full text-left rounded-2xl border border-[#E7E8F2] bg-white p-4 sm:p-5 hover:border-[#5269F5]/60 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5269F5]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#5269F5]">
                    {u.className} · {u.subjectName} · Unit {u.unitNumber}
                  </p>
                  <p className="mt-0.5 font-display text-sm sm:text-base font-bold text-[#171827] truncate">
                    {u.title}
                  </p>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <StatusLabel status={u.status} />
                  <span className="font-mono text-sm font-bold text-[#171827] tabular-nums">
                    {u.completionPercent}%
                  </span>
                </div>
              </div>

              <div className="mt-3 h-2 w-full rounded-full bg-[#ECEEF8] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                  style={{ width: `${u.completionPercent}%` }}
                />
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs text-[#5B5E76] font-mono tabular-nums">
                <span>
                  {u.completedSubtopics}/{u.totalSubtopics} subtopics completed
                </span>
                <span>
                  {u.completedLessons}/{u.totalLessons} lessons completed
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
