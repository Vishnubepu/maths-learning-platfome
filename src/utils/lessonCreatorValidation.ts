import { validateActivityAnswer, type ActivityType } from './activityValidator';

export interface ActivityTypeCatalogItem {
  value: ActivityType;
  label: string;
  shortLabel: string;
  supportsOptions: boolean;
  supportsMultipleQuestions: boolean;
}

export const ACTIVITY_TYPE_CATALOG: ActivityTypeCatalogItem[] = [
  { value: 'mcq', label: 'Multiple Choice Questions (MCQ)', shortLabel: 'MCQ', supportsOptions: true, supportsMultipleQuestions: true },
  { value: 'multiple_select', label: 'Multiple Select Questions', shortLabel: 'Multiple Select', supportsOptions: true, supportsMultipleQuestions: true },
  { value: 'fill_blanks', label: 'Fill in the Blanks', shortLabel: 'Fill Blanks', supportsOptions: false, supportsMultipleQuestions: true },
  { value: 'true_false', label: 'True / False', shortLabel: 'True / False', supportsOptions: false, supportsMultipleQuestions: true },
  { value: 'matching_pairs', label: 'Match the Following', shortLabel: 'Match Pairs', supportsOptions: false, supportsMultipleQuestions: false },
  { value: 'drag_drop', label: 'Drag and Drop', shortLabel: 'Drag & Drop', supportsOptions: false, supportsMultipleQuestions: false },
  { value: 'arrange_order', label: 'Ordering Questions', shortLabel: 'Ordering', supportsOptions: false, supportsMultipleQuestions: false },
  { value: 'short_answer', label: 'Short Answer', shortLabel: 'Short Answer', supportsOptions: false, supportsMultipleQuestions: true },
  { value: 'number_line', label: 'Interactive Number Line', shortLabel: 'Number Line', supportsOptions: false, supportsMultipleQuestions: false },
  { value: 'math_puzzle', label: 'Mathematics Problem Solving', shortLabel: 'Maths Problem', supportsOptions: false, supportsMultipleQuestions: true },
];

export interface DraftSubQuestion {
  id: string;
  prompt: string;
  activityType: 'mcq' | 'multiple_select' | 'fill_blanks' | 'true_false' | 'short_answer' | 'math_puzzle';
  options: Array<{ optionKey: string; label: string }>;
  correctAnswer: unknown;
}

export interface DraftTimelineActivity {
  localId: string;
  activityId?: string;
  interactionId?: string;
  title: string;
  activityType: ActivityType;
  timestampSeconds: number;
  instructions: string;
  question: string;
  options: Array<{ optionKey: string; label: string; isCorrect: boolean }>;
  config: Record<string, unknown>;
  correctAnswer: unknown;
  explanation: string;
  hint: string;
  points: number;
  maxRetries: number;
  isRequired: boolean;
  resumeMode: 'explicit_continue' | 'auto';
  preventForwardSeek: boolean;
  extraQuestions: DraftSubQuestion[];
}

export interface LessonCreatorPayload {
  lessonId?: string | null;
  title: string;
  description: string;
  classId: string;
  subjectId: string;
  chapterId: string;
  subtopicId: string;
  thumbnailUrl: string;
  durationSeconds: number;
  status: 'draft' | 'published';
  videoProvider: string;
  videoUrl: string;
  videoUploadComplete: boolean;
  activities: DraftTimelineActivity[];
}

export function createDefaultActivityDraft(
  type: ActivityType = 'mcq',
  timestampSeconds = 10
): DraftTimelineActivity {
  const localId = `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const base: DraftTimelineActivity = {
    localId,
    title: '',
    activityType: type,
    timestampSeconds: Math.max(1, Math.floor(timestampSeconds)),
    instructions: 'Solve the question below.',
    question: '',
    options: [
      { optionKey: 'a', label: '', isCorrect: true },
      { optionKey: 'b', label: '', isCorrect: false },
      { optionKey: 'c', label: '', isCorrect: false },
      { optionKey: 'd', label: '', isCorrect: false },
    ],
    config: {},
    correctAnswer: 'a',
    explanation: '',
    hint: '',
    points: 25,
    maxRetries: 2,
    isRequired: true,
    resumeMode: 'explicit_continue',
    preventForwardSeek: true,
    extraQuestions: [],
  };

  switch (type) {
    case 'multiple_select':
      base.instructions = 'Select all correct answers.';
      base.options = [
        { optionKey: 'a', label: '', isCorrect: true },
        { optionKey: 'b', label: '', isCorrect: true },
        { optionKey: 'c', label: '', isCorrect: false },
        { optionKey: 'd', label: '', isCorrect: false },
      ];
      base.correctAnswer = ['a', 'b'];
      break;
    case 'true_false':
      base.instructions = 'Choose whether the statement is True or False.';
      base.options = [];
      base.correctAnswer = 'true';
      break;
    case 'fill_blanks':
      base.instructions = 'Type the missing value in the blank.';
      base.options = [];
      base.config = { prefix: '', suffix: '', placeholder: '?' };
      base.correctAnswer = '';
      break;
    case 'short_answer':
      base.instructions = 'Write a concise final answer.';
      base.options = [];
      base.config = { placeholder: 'Type your answer...' };
      base.correctAnswer = '';
      break;
    case 'math_puzzle':
      base.instructions = 'Solve the mathematics problem step by step and enter the final value.';
      base.options = [];
      base.config = { prefix: 'Answer =', suffix: '', placeholder: 'Value' };
      base.correctAnswer = '';
      break;
    case 'matching_pairs':
      base.instructions = 'Pair each item on the left with its match on the right.';
      base.options = [];
      base.config = {
        leftItems: ['1/2', '3/4'],
        rightItems: ['0.75', '0.5'],
      };
      base.correctAnswer = { '1/2': '0.5', '3/4': '0.75' };
      break;
    case 'drag_drop':
      base.instructions = 'Sort each card into the correct bucket.';
      base.options = [];
      base.config = {
        buckets: [
          { id: 'bucket_1', label: 'Group A' },
          { id: 'bucket_2', label: 'Group B' },
        ],
        items: ['Item 1', 'Item 2'],
      };
      base.correctAnswer = { bucket_1: ['Item 1'], bucket_2: ['Item 2'] };
      break;
    case 'arrange_order':
      base.instructions = 'Arrange the items in the correct order from top to bottom.';
      base.options = [];
      base.config = { initialItems: ['3/4', '1/4', '1/2'] };
      base.correctAnswer = ['1/4', '1/2', '3/4'];
      break;
    case 'number_line':
      base.instructions = 'Move the slider to the exact position on the number line.';
      base.options = [];
      base.config = { min: 0, max: 10, step: 0.5, tolerance: 0.25 };
      base.correctAnswer = 5;
      break;
    default:
      break;
  }

  return base;
}

export function validateActivityDraft(
  activity: DraftTimelineActivity,
  videoDurationSeconds?: number
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!activity.title.trim()) {
    errors.push('Activity title is required.');
  }
  if (!activity.question.trim()) {
    errors.push(`"${activity.title || 'Activity'}" needs a question or prompt.`);
  }
  if (!Number.isFinite(activity.timestampSeconds) || activity.timestampSeconds < 1) {
    errors.push(`"${activity.title || 'Activity'}" timestamp must be at least 1 second.`);
  }
  if (
    videoDurationSeconds &&
    videoDurationSeconds > 0 &&
    activity.timestampSeconds > videoDurationSeconds
  ) {
    errors.push(
      `"${activity.title || 'Activity'}" timestamp (${activity.timestampSeconds}s) exceeds video duration (${videoDurationSeconds}s).`
    );
  }
  if (!Number.isFinite(activity.points) || activity.points <= 0) {
    errors.push(`"${activity.title || 'Activity'}" marks/points must be greater than 0.`);
  }

  switch (activity.activityType) {
    case 'mcq': {
      const filled = activity.options.filter((o) => o.label.trim().length > 0);
      if (filled.length < 2) {
        errors.push(`"${activity.title || 'MCQ'}" requires at least 2 answer options.`);
      }
      const correctKey = String(activity.correctAnswer || '').trim().toLowerCase();
      if (!filled.some((o) => o.optionKey.toLowerCase() === correctKey)) {
        errors.push(`"${activity.title || 'MCQ'}" must select a valid correct option.`);
      }
      break;
    }
    case 'multiple_select': {
      const filled = activity.options.filter((o) => o.label.trim().length > 0);
      if (filled.length < 2) {
        errors.push(`"${activity.title || 'Multiple Select'}" requires at least 2 options.`);
      }
      const selected = Array.isArray(activity.correctAnswer)
        ? activity.correctAnswer.map((k) => String(k).toLowerCase())
        : [];
      const validKeys = new Set(filled.map((o) => o.optionKey.toLowerCase()));
      const validSelected = selected.filter((k) => validKeys.has(k));
      if (validSelected.length === 0) {
        errors.push(`"${activity.title || 'Multiple Select'}" must mark at least one correct option.`);
      }
      break;
    }
    case 'true_false': {
      const val = String(activity.correctAnswer || '').toLowerCase();
      if (val !== 'true' && val !== 'false') {
        errors.push(`"${activity.title || 'True/False'}" correct answer must be true or false.`);
      }
      break;
    }
    case 'fill_blanks':
    case 'short_answer':
    case 'math_puzzle': {
      const val = Array.isArray(activity.correctAnswer)
        ? activity.correctAnswer.join('').trim()
        : String(activity.correctAnswer ?? '').trim();
      if (!val) {
        errors.push(`"${activity.title || 'Activity'}" requires a correct answer.`);
      }
      break;
    }
    case 'number_line': {
      const min = Number(activity.config?.min ?? 0);
      const max = Number(activity.config?.max ?? 10);
      const ans = Number(activity.correctAnswer);
      if (!Number.isFinite(ans) || ans < min || ans > max) {
        errors.push(
          `"${activity.title || 'Number Line'}" correct value must fall between ${min} and ${max}.`
        );
      }
      break;
    }
    case 'matching_pairs': {
      const map = activity.correctAnswer as Record<string, string> | null;
      if (!map || typeof map !== 'object' || Object.keys(map).length < 2) {
        errors.push(`"${activity.title || 'Match the Following'}" requires at least 2 pairs.`);
      }
      break;
    }
    case 'drag_drop': {
      const buckets = (activity.config?.buckets as Array<{ id: string; label: string }>) || [];
      const items = (activity.config?.items as string[]) || [];
      if (buckets.length < 2 || items.length < 2) {
        errors.push(`"${activity.title || 'Drag & Drop'}" requires at least 2 buckets and 2 items.`);
      }
      break;
    }
    case 'arrange_order': {
      const order = Array.isArray(activity.correctAnswer) ? activity.correctAnswer : [];
      if (order.length < 2) {
        errors.push(`"${activity.title || 'Ordering'}" requires at least 2 items in sequence.`);
      }
      break;
    }
    default:
      break;
  }

  for (let i = 0; i < (activity.extraQuestions || []).length; i++) {
    const sub = activity.extraQuestions[i];
    if (!sub.prompt.trim()) {
      errors.push(`"${activity.title || 'Activity'}" extra question #${i + 2} is missing its prompt.`);
    }
    const subAns = Array.isArray(sub.correctAnswer)
      ? sub.correctAnswer.length > 0
      : String(sub.correctAnswer ?? '').trim().length > 0;
    if (!subAns) {
      errors.push(`"${activity.title || 'Activity'}" extra question #${i + 2} needs a correct answer.`);
    }
  }

  return { valid: errors.length === 0, errors };
}

export function validateLessonForSave(
  payload: LessonCreatorPayload,
  targetStatus: 'draft' | 'published'
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!payload.title.trim()) {
    errors.push('Lesson title is required.');
  }
  if (!payload.classId) {
    errors.push('Class selection (Class 1–10) is required.');
  }
  if (!payload.chapterId) {
    errors.push('Chapter selection is required.');
  }

  // Timestamp collision checks apply to both draft and published lessons
  const sorted = [...payload.activities].sort((a, b) => a.timestampSeconds - b.timestampSeconds);
  for (let i = 1; i < sorted.length; i++) {
    if (Math.abs(sorted[i].timestampSeconds - sorted[i - 1].timestampSeconds) < 2) {
      errors.push(
        `Activities "${sorted[i - 1].title || 'Checkpoint'}" (${sorted[i - 1].timestampSeconds}s) and "${sorted[i].title || 'Checkpoint'}" (${sorted[i].timestampSeconds}s) must be at least 2 seconds apart.`
      );
    }
  }

  if (targetStatus === 'published') {
    if (!payload.subjectId) {
      errors.push('Subject selection is required before publishing.');
    }
    if (!payload.subtopicId) {
      errors.push('Subtopic selection is required before publishing.');
    }
    if (!payload.videoUploadComplete || !payload.videoUrl.trim()) {
      errors.push('A valid uploaded or studio video must be ready before publishing.');
    }
    if (!Number.isFinite(payload.durationSeconds) || payload.durationSeconds <= 0) {
      errors.push('Valid video duration must be detected before publishing.');
    }
    for (const act of sorted) {
      const actRes = validateActivityDraft(act, payload.durationSeconds);
      errors.push(...actRes.errors);
    }
  } else {
    // Draft still checks basic non-negative timestamp for any entered activity
    for (const act of sorted) {
      if (!act.title.trim() || !act.question.trim()) {
        errors.push(`Draft activity at ${act.timestampSeconds}s must include a title and question.`);
      }
      if (act.timestampSeconds < 1) {
        errors.push(`Activity "${act.title || 'Checkpoint'}" timestamp must be at least 1 second.`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

export function serializeActivityForPayload(act: DraftTimelineActivity) {
  const extraList = (act.extraQuestions || []).map((sq) => ({
    id: sq.id,
    prompt: sq.prompt.trim(),
    activityType: sq.activityType,
    options: sq.options,
    correctAnswer: sq.correctAnswer,
  }));

  const mergedConfig: Record<string, unknown> = {
    ...(act.config || {}),
  };
  if (extraList.length > 0) {
    mergedConfig.questions = [
      {
        id: `${act.localId}-q1`,
        prompt: act.question.trim(),
        activityType: act.activityType,
        options: act.options.map((o) => ({ optionKey: o.optionKey, label: o.label })),
        correctAnswer: act.correctAnswer,
      },
      ...extraList,
    ];
  } else {
    delete mergedConfig.questions;
  }

  return {
    activityId: act.activityId,
    interactionId: act.interactionId,
    title: act.title.trim(),
    activityType: act.activityType,
    timestampSeconds: Math.max(1, Math.floor(act.timestampSeconds)),
    instructions: act.instructions.trim() || 'Solve the question below.',
    question: act.question.trim(),
    config: mergedConfig,
    correctAnswer: act.correctAnswer,
    explanation: act.explanation.trim() || 'Review the visual concept explained in the video.',
    hint: act.hint.trim() || null,
    points: Math.max(5, Math.floor(Number(act.points || 25))),
    maxRetries: Math.max(0, Math.floor(Number(act.maxRetries ?? 2))),
    isRequired: Boolean(act.isRequired),
    resumeMode: act.resumeMode === 'auto' ? ('auto' as const) : ('explicit_continue' as const),
    preventForwardSeek: Boolean(act.preventForwardSeek),
    options:
      act.activityType === 'mcq' || act.activityType === 'multiple_select'
        ? act.options
            .filter((o) => o.label.trim().length > 0)
            .map((o) => {
              const selectedSet = Array.isArray(act.correctAnswer)
                ? new Set(act.correctAnswer.map((k) => String(k).toLowerCase()))
                : new Set([String(act.correctAnswer || '').toLowerCase()]);
              return {
                optionKey: o.optionKey,
                label: o.label.trim(),
                isCorrect: selectedSet.has(o.optionKey.toLowerCase()),
              };
            })
        : [],
  };
}

export function evaluatePreviewActivity(
  activity: {
    id: string;
    activityType: string;
    correctAnswer: unknown;
    points: number;
    maxRetries: number;
    config?: Record<string, unknown>;
    hint?: string | null;
    explanation?: string | null;
  },
  submittedAnswer: unknown,
  attemptNumber: number
) {
  const outcome = validateActivityAnswer(
    {
      id: activity.id,
      activityType: activity.activityType,
      correctAnswer: activity.correctAnswer,
      points: activity.points,
      maxRetries: activity.maxRetries,
      config: activity.config,
    },
    submittedAnswer,
    attemptNumber,
    false
  );
  const reveal = outcome.isCorrect || !outcome.canRetry;
  return {
    ...outcome,
    attemptNumber,
    hint: !outcome.isCorrect ? activity.hint ?? null : null,
    explanation: reveal ? activity.explanation ?? null : null,
  };
}

export interface LandingPreviewPayload {
  title: string;
  description: string;
  thumbnailUrl: string;
  durationSeconds: number;
  status: 'draft' | 'published';
  videoProvider: string;
  videoUrl: string;
  videoUploadComplete: boolean;
  activities: DraftTimelineActivity[];
}

export function isValidVideoSourceUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/videos/') && !trimmed.includes('..')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function validateLandingPreviewForSave(
  payload: LandingPreviewPayload,
  targetStatus: 'draft' | 'published'
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!payload.title.trim()) {
    errors.push('Landing video title is required.');
  }

  if (payload.videoUrl.trim() && !isValidVideoSourceUrl(payload.videoUrl)) {
    errors.push('Video URL must be a valid Studio MP4 path (/videos/...) or https:// URL.');
  }

  const sorted = [...payload.activities].sort((a, b) => a.timestampSeconds - b.timestampSeconds);
  for (let i = 1; i < sorted.length; i++) {
    if (Math.abs(sorted[i].timestampSeconds - sorted[i - 1].timestampSeconds) < 2) {
      errors.push(
        `Activities "${sorted[i - 1].title || 'Checkpoint'}" (${sorted[i - 1].timestampSeconds}s) and "${sorted[i].title || 'Checkpoint'}" (${sorted[i].timestampSeconds}s) must be at least 2 seconds apart.`
      );
    }
  }

  if (targetStatus === 'published') {
    if (!payload.videoUploadComplete || !payload.videoUrl.trim()) {
      errors.push('Upload a video, select a Studio MP4, or apply a valid video URL before publishing.');
    }
    if (!Number.isFinite(payload.durationSeconds) || payload.durationSeconds <= 0) {
      errors.push('Valid video duration must be detected before publishing.');
    }
    for (const act of sorted) {
      const actRes = validateActivityDraft(act, payload.durationSeconds);
      errors.push(...actRes.errors);
    }
  } else {
    for (const act of sorted) {
      if (!act.title.trim() || !act.question.trim()) {
        errors.push(`Draft activity at ${act.timestampSeconds}s must include a title and question.`);
      }
      if (act.timestampSeconds < 1) {
        errors.push(`Activity "${act.title || 'Checkpoint'}" timestamp must be at least 1 second.`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

