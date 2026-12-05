export type ActivityType =
  | 'mcq'
  | 'true_false'
  | 'drag_drop'
  | 'fill_blanks'
  | 'matching_pairs'
  | 'arrange_order'
  | 'number_line'
  | 'math_puzzle'
  | 'interactive_geometry'
  | 'mini_challenge';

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

export function validateActivityAnswer(
  activity: ActivityDefinition,
  submittedAnswer: unknown,
  attemptNumber: number,
  alreadyCompleted: boolean
): ValidationOutcome {
  let isCorrect = false;
  const expected = activity.correctAnswer;

  switch (activity.activityType) {
    case 'mcq':
    case 'true_false':
    case 'interactive_geometry':
    case 'mini_challenge': {
      isCorrect = normalizeString(submittedAnswer) === normalizeString(expected);
      break;
    }

    case 'fill_blanks':
    case 'math_puzzle': {
      if (Array.isArray(expected) && Array.isArray(submittedAnswer)) {
        isCorrect =
          expected.length === submittedAnswer.length &&
          expected.every((exp, i) => {
            const sub = submittedAnswer[i];
            const nExp = parseNumericFractionOrFloat(exp);
            const nSub = parseNumericFractionOrFloat(sub);
            if (nExp !== null && nSub !== null) {
              return Math.abs(nExp - nSub) < 1e-4;
            }
            return normalizeString(sub) === normalizeString(exp);
          });
      } else {
        const nExp = parseNumericFractionOrFloat(expected);
        const nSub = parseNumericFractionOrFloat(submittedAnswer);
        if (nExp !== null && nSub !== null) {
          isCorrect = Math.abs(nExp - nSub) < 1e-4;
        } else {
          isCorrect = normalizeString(submittedAnswer) === normalizeString(expected);
        }
      }
      break;
    }

    case 'number_line': {
      const tolerance = Number(activity.config?.tolerance ?? 0.25);
      const nExp = parseNumericFractionOrFloat(expected);
      const nSub = parseNumericFractionOrFloat(submittedAnswer);
      isCorrect = nExp !== null && nSub !== null && Math.abs(nExp - nSub) <= tolerance;
      break;
    }

    case 'arrange_order': {
      if (Array.isArray(expected) && Array.isArray(submittedAnswer)) {
        isCorrect =
          expected.length === submittedAnswer.length &&
          expected.every((exp, idx) => normalizeString(submittedAnswer[idx]) === normalizeString(exp));
      }
      break;
    }

    case 'drag_drop': {
      // Expected shape: Record<string, string[]> (bucket -> itemIds) or Record<string, string> (itemId -> bucket)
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
        isCorrect =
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
          });
      }
      break;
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
        isCorrect =
          keys.length > 0 &&
          keys.every((k) => normalizeString(subMap[k]) === normalizeString(expMap[k]));
      }
      break;
    }

    default: {
      isCorrect = normalizeString(submittedAnswer) === normalizeString(expected);
    }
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
