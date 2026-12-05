import React from 'react';
import { CheckCircle2, Circle, PlayCircle } from 'lucide-react';
import type { LearningStatus } from '../../utils/studentProgress';

interface StatusLabelProps {
  status: LearningStatus;
}

export const StatusLabel: React.FC<StatusLabelProps> = ({ status }) => {
  if (status === 'Completed') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Completed</span>
      </span>
    );
  }
  if (status === 'In Progress') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5269F5] whitespace-nowrap">
        <PlayCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>In Progress</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5B5E76] whitespace-nowrap">
      <Circle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>Not Started</span>
    </span>
  );
};
