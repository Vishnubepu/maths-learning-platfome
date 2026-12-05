export type VideoEngineState =
  | 'NOT_STARTED'
  | 'VIDEO_PLAYING'
  | 'INTERACTION_PENDING'
  | 'ANSWERING'
  | 'FEEDBACK'
  | 'COMPLETED'
  | 'VIDEO_RESUMED';

export type AgeBand = 'early' | 'middle' | 'senior';

export interface TimelineInteraction {
  id: string;
  timestampSeconds: number;
  isRequired: boolean;
  resumeMode: 'auto' | 'explicit_continue';
  preventForwardSeek: boolean;
  activityId: string;
}

export function getAgeBand(classNumber: number | null | undefined): AgeBand {
  const grade = Number(classNumber || 6);
  if (grade <= 3) return 'early';
  if (grade <= 7) return 'middle';
  return 'senior';
}

export function formatSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function calculateMaxAllowedSeekSeconds(
  interactions: TimelineInteraction[],
  completedIds: string[],
  durationSeconds: number
): number {
  const completedSet = new Set(completedIds);
  const sorted = [...interactions].sort((a, b) => a.timestampSeconds - b.timestampSeconds);
  for (const item of sorted) {
    if (item.isRequired && item.preventForwardSeek && !completedSet.has(item.id)) {
      return item.timestampSeconds;
    }
  }
  return Math.max(0, durationSeconds);
}

/**
 * Finds the next interaction that should trigger at `currentTimeSeconds`.
 * Prevents duplicate triggers for completed or already-triggered interactions.
 */
export function findInteractionToTrigger(
  currentTimeSeconds: number,
  interactions: TimelineInteraction[],
  completedIds: string[],
  sessionTriggeredIds: string[]
): TimelineInteraction | null {
  const completedSet = new Set(completedIds);
  const triggeredSet = new Set(sessionTriggeredIds);
  const sorted = [...interactions].sort((a, b) => a.timestampSeconds - b.timestampSeconds);

  for (const item of sorted) {
    if (completedSet.has(item.id) || triggeredSet.has(item.id)) {
      continue;
    }
    // Trigger when playback reaches or passes the timestamp
    if (currentTimeSeconds >= item.timestampSeconds && currentTimeSeconds - item.timestampSeconds <= 2.5) {
      return item;
    }
    // If a required interaction was passed (e.g. seek/frame skip), catch it immediately
    if (item.isRequired && currentTimeSeconds > item.timestampSeconds) {
      return item;
    }
  }
  return null;
}

export function sanitizeSeekTarget(
  requestedTimeSeconds: number,
  currentTimeSeconds: number,
  interactions: TimelineInteraction[],
  completedIds: string[],
  durationSeconds: number
): { allowedTime: number; blockedByInteraction: TimelineInteraction | null } {
  const clamped = Math.max(0, Math.min(requestedTimeSeconds, durationSeconds));
  // Backward seek is always permitted
  if (clamped <= currentTimeSeconds) {
    return { allowedTime: clamped, blockedByInteraction: null };
  }

  const completedSet = new Set(completedIds);
  const sorted = [...interactions].sort((a, b) => a.timestampSeconds - b.timestampSeconds);
  for (const item of sorted) {
    if (item.isRequired && item.preventForwardSeek && !completedSet.has(item.id)) {
      if (clamped > item.timestampSeconds) {
        return { allowedTime: item.timestampSeconds, blockedByInteraction: item };
      }
    }
  }
  return { allowedTime: clamped, blockedByInteraction: null };
}

export function transitionVideoEngine(
  currentState: VideoEngineState,
  event:
    | { type: 'PLAY' }
    | { type: 'PAUSE' }
    | { type: 'TRIGGER_INTERACTION' }
    | { type: 'START_ANSWERING' }
    | { type: 'SUBMIT_ANSWER' }
    | { type: 'MARK_COMPLETED' }
    | { type: 'RESUME_VIDEO' }
    | { type: 'RESET' }
): VideoEngineState {
  switch (event.type) {
    case 'PLAY':
      if (
        currentState === 'NOT_STARTED' ||
        currentState === 'VIDEO_RESUMED' ||
        currentState === 'COMPLETED'
      ) {
        return 'VIDEO_PLAYING';
      }
      return currentState;
    case 'PAUSE':
      if (currentState === 'VIDEO_PLAYING' || currentState === 'VIDEO_RESUMED') {
        return 'NOT_STARTED';
      }
      return currentState;
    case 'TRIGGER_INTERACTION':
      return 'INTERACTION_PENDING';
    case 'START_ANSWERING':
      if (currentState === 'INTERACTION_PENDING' || currentState === 'FEEDBACK') {
        return 'ANSWERING';
      }
      return currentState;
    case 'SUBMIT_ANSWER':
      if (currentState === 'INTERACTION_PENDING' || currentState === 'ANSWERING') {
        return 'FEEDBACK';
      }
      return currentState;
    case 'MARK_COMPLETED':
      return 'COMPLETED';
    case 'RESUME_VIDEO':
      return 'VIDEO_RESUMED';
    case 'RESET':
      return 'NOT_STARTED';
    default:
      return currentState;
  }
}

export function calculateLevelFromXp(totalXp: number): {
  level: number;
  title: string;
  currentLevelFloorXp: number;
  nextLevelXp: number;
  progressPercent: number;
} {
  const safeXp = Math.max(0, Math.floor(totalXp));
  const level = Math.floor(Math.sqrt(safeXp / 50)) + 1;
  const currentLevelFloorXp = (level - 1) * (level - 1) * 50;
  const nextLevelXp = level * level * 50;
  const span = Math.max(1, nextLevelXp - currentLevelFloorXp);
  const progressPercent = Math.min(100, Math.round(((safeXp - currentLevelFloorXp) / span) * 100));

  const titles = [
    'Number Explorer',
    'Pattern Seeker',
    'Fraction Finder',
    'Ratio Navigator',
    'Geometry Builder',
    'Equation Solver',
    'Proof Architect',
    'Mathematics Master',
  ];
  const title = titles[Math.min(level - 1, titles.length - 1)];

  return { level, title, currentLevelFloorXp, nextLevelXp, progressPercent };
}
