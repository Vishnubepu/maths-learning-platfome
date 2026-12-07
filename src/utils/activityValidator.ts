export type ActivityType =
  | 'mcq'
  | 'multiple_select'
  | 'fill_blanks'
  | 'true_false'
  | 'matching_pairs'
  | 'drag_drop'
  | 'arrange_order'
  | 'short_answer'
  | 'number_line'
  | 'math_puzzle'
  | 'interactive_geometry'
  | 'mini_challenge';

export interface SubQuestionDefinition {
  id: string;
  prompt: string;
  activityType: ActivityType | string;
  options?: Array<{ optionKey: string; label: string }>;
  correctAnswer: unknown;
  config?: Record<string, unknown>;
}

export interface ActivityDefinition {
  id: string;
  activityType: ActivityType | string;
  correctAnswer: unknown;
  points: number;
  maxRetries: number;
  config?: Record<string, unknown>;
}

export interface ValidationOutcome {
  isCorrect: boolean;
  xpAwarded: number;
  canRetry: boolean;
}

function normalizeString(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function parseNumericFractionOrFloat(raw: unknown): number | null {
  const str = String(raw ?? '').trim();
  if (!str) return null;
  if (/^-?\d+\s*\/\s*\d+$/.test(str)) {
    const [numStr, denStr] = str.split('/');
    const den = Number(denStr);
    if (den === 0) return null;
    return Number(numStr) / den;
  }
  const num = Number(str);
  return Number.isFinite(num) ? num : null;
}

function validateSingleAnswer(
  activityType: string,
  expected: unknown,
  submittedAnswer: unknown,
  config?: Record<string, unknown>
): boolean {
  switch (activityType) {
    case 'mcq':
    case 'true_false':
    case 'interactive_geometry':
    case 'mini_challenge': {
      return normalizeString(submittedAnswer) === normalizeString(expected);
    }

    case 'multiple_select': {
      if (!Array.isArray(expected) || !Array.isArray(submittedAnswer)) return false;
      const expSet = Array.from(new Set(expected.map(normalizeString).filter(Boolean))).sort();
      const subSet = Array.from(new Set(submittedAnswer.map(normalizeString).filter(Boolean))).sort();
      return (
        expSet.length > 0 &&
        expSet.length === subSet.length &&
        expSet.every((val, idx) => val === subSet[idx])
      );
    }

    case 'short_answer': {
      const acceptedList: unknown[] = Array.isArray(config?.acceptedAnswers)
        ? (config?.acceptedAnswers as unknown[])
        : Array.isArray(expected)
        ? expected
        : [expected];
      const nSub = parseNumericFractionOrFloat(submittedAnswer);
      const normSub = normalizeString(submittedAnswer);
      if (!normSub) return false;

      return acceptedList.some((candidate) => {
        const nExp = parseNumericFractionOrFloat(candidate);
        if (nExp !== null && nSub !== null) {
          return Math.abs(nExp - nSub) < 1e-4;
        }
        return normSub === normalizeString(candidate);
      });
    }

    case 'fill_blanks':
    case 'math_puzzle': {
      if (Array.isArray(expected) && Array.isArray(submittedAnswer)) {
        return (
          expected.length === submittedAnswer.length &&
          expected.every((exp, i) => {
            const sub = submittedAnswer[i];
            const nExp = parseNumericFractionOrFloat(exp);
            const nSub = parseNumericFractionOrFloat(sub);
            if (nExp !== null && nSub !== null) {
              return Math.abs(nExp - nSub) < 1e-4;
            }
            return normalizeString(sub) === normalizeString(exp);
          })
        );
      }
      const nExp = parseNumericFractionOrFloat(expected);
      const nSub = parseNumericFractionOrFloat(submittedAnswer);
      if (nExp !== null && nSub !== null) {
        return Math.abs(nExp - nSub) < 1e-4;
      }
      return normalizeString(submittedAnswer) === normalizeString(expected);
    }

    case 'number_line': {
      const tolerance = Number(config?.tolerance ?? 0.25);
      const nExp = parseNumericFractionOrFloat(expected);
      const nSub = parseNumericFractionOrFloat(submittedAnswer);
      return nExp !== null && nSub !== null && Math.abs(nExp - nSub) <= tolerance;
    }

    case 'arrange_order': {
      if (Array.isArray(expected) && Array.isArray(submittedAnswer)) {
        return (
          expected.length === submittedAnswer.length &&
          expected.every((exp, idx) => normalizeString(submittedAnswer[idx]) === normalizeString(exp))
        );
      }
      return false;
    }

    case 'drag_drop': {
      if (
        expected &&
        typeof expected === 'object' &&
        !Array.isArray(expected) &&
        submittedAnswer &&
        typeof submittedAnswer === 'object' &&
        !Array.isArray(submittedAnswer)
      ) {
        const expRecord = expected as Record<string, unknown>;
        const subRecord = submittedAnswer as Record<string, unknown>;
        const expKeys = Object.keys(expRecord);
        return (
          expKeys.length > 0 &&
          expKeys.every((key) => {
            const expVal = expRecord[key];
            const subVal = subRecord[key];
            if (Array.isArray(expVal) && Array.isArray(subVal)) {
              const s1 = [...expVal].map(normalizeString).sort();
              const s2 = [...subVal].map(normalizeString).sort();
              return s1.length === s2.length && s1.every((v, idx) => v === s2[idx]);
            }
            return normalizeString(subVal) === normalizeString(expVal);
          })
        );
      }
      return false;
    }

    case 'matching_pairs': {
      if (
        expected &&
        typeof expected === 'object' &&
        submittedAnswer &&
        typeof submittedAnswer === 'object'
      ) {
        const expMap = expected as Record<string, string>;
        const subMap = submittedAnswer as Record<string, string>;
        const keys = Object.keys(expMap);
        return (
          keys.length > 0 &&
          keys.every((k) => normalizeString(subMap[k]) === normalizeString(expMap[k]))
        );
      }
      return false;
    }

    default:
      return normalizeString(submittedAnswer) === normalizeString(expected);
  }
}

export function validateActivityAnswer(
  activity: ActivityDefinition,
  submittedAnswer: unknown,
  attemptNumber: number,
  alreadyCompleted: boolean
): ValidationOutcome {
  let isCorrect = false;
  const subQuestions = Array.isArray(activity.config?.questions)
    ? (activity.config?.questions as SubQuestionDefinition[])
    : null;

  if (subQuestions && subQuestions.length > 0) {
    const submittedList = Array.isArray(submittedAnswer)
      ? submittedAnswer
      : submittedAnswer &&
        typeof submittedAnswer === 'object' &&
        Array.isArray((submittedAnswer as { answers?: unknown[] }).answers)
      ? (submittedAnswer as { answers: unknown[] }).answers
      : null;

    const primaryValid = validateSingleAnswer(
      activity.activityType,
      activity.correctAnswer,
      submittedList ? submittedList[0] : submittedAnswer,
      activity.config
    );

    if (submittedList && submittedList.length >= subQuestions.length + 1) {
      isCorrect =
        primaryValid &&
        subQuestions.every((sq, idx) =>
          validateSingleAnswer(
            sq.activityType || activity.activityType,
            sq.correctAnswer,
            submittedList[idx + 1],
            sq.config
          )
        );
    } else if (submittedList && submittedList.length === subQuestions.length) {
      isCorrect = subQuestions.every((sq, idx) =>
        validateSingleAnswer(
          sq.activityType || activity.activityType,
          sq.correctAnswer,
          submittedList[idx],
          sq.config
        )
      );
    } else {
      isCorrect = false;
    }
  } else {
    isCorrect = validateSingleAnswer(
      activity.activityType,
      activity.correctAnswer,
      submittedAnswer,
      activity.config
    );
  }

  let xpAwarded = 0;
  if (isCorrect && !alreadyCompleted) {
    if (attemptNumber <= 1) {
      xpAwarded = activity.points;
    } else {
      xpAwarded = Math.max(5, Math.round(activity.points * 0.7));
    }
  }

  const canRetry = !isCorrect && attemptNumber <= activity.maxRetries;

  return { isCorrect, xpAwarded, canRetry };
}
