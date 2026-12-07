import test from 'node:test';
import assert from 'node:assert/strict';
import { validateActivityAnswer } from './activityValidator';

test('validates MCQ and awards full XP on first attempt, reduced on retry', () => {
  const mcq = {
    id: 'a1',
    activityType: 'mcq',
    correctAnswer: 'b',
    points: 30,
    maxRetries: 2,
  };
  const wrong = validateActivityAnswer(mcq, 'a', 1, false);
  assert.equal(wrong.isCorrect, false);
  assert.equal(wrong.xpAwarded, 0);
  assert.equal(wrong.canRetry, true);

  const retryRight = validateActivityAnswer(mcq, 'B', 2, false);
  assert.equal(retryRight.isCorrect, true);
  assert.equal(retryRight.xpAwarded, 21);

  const alreadyDone = validateActivityAnswer(mcq, 'b', 1, true);
  assert.equal(alreadyDone.isCorrect, true);
  assert.equal(alreadyDone.xpAwarded, 0);
});

test('validates multiple_select regardless of selection order', () => {
  const ms = {
    id: 'ms1',
    activityType: 'multiple_select',
    correctAnswer: ['a', 'c'],
    points: 40,
    maxRetries: 2,
  };
  assert.equal(validateActivityAnswer(ms, ['c', 'A'], 1, false).isCorrect, true);
  assert.equal(validateActivityAnswer(ms, ['a'], 1, false).isCorrect, false);
  assert.equal(validateActivityAnswer(ms, ['a', 'b', 'c'], 1, false).isCorrect, false);
});

test('validates short_answer with numeric equivalence and case normalization', () => {
  const saText = {
    id: 'sa1',
    activityType: 'short_answer',
    correctAnswer: 'Equilateral Triangle',
    points: 25,
    maxRetries: 2,
  };
  assert.equal(validateActivityAnswer(saText, '  equilateral   triangle ', 1, false).isCorrect, true);
  assert.equal(validateActivityAnswer(saText, 'Scalene', 1, false).isCorrect, false);

  const saNum = {
    id: 'sa2',
    activityType: 'short_answer',
    correctAnswer: '1/2',
    points: 25,
    maxRetries: 2,
  };
  assert.equal(validateActivityAnswer(saNum, '0.5', 1, false).isCorrect, true);
});

test('validates multi-question activity bundle accurately', () => {
  const multi = {
    id: 'mq1',
    activityType: 'mcq',
    correctAnswer: 'a',
    points: 50,
    maxRetries: 2,
    config: {
      questions: [
        { id: 'q1', prompt: 'Q1', activityType: 'mcq', correctAnswer: 'a' },
        { id: 'q2', prompt: 'Q2', activityType: 'fill_blanks', correctAnswer: '12' },
      ],
    },
  };
  assert.equal(validateActivityAnswer(multi, ['a', '12'], 1, false).isCorrect, true);
  assert.equal(validateActivityAnswer(multi, ['a', '10'], 1, false).isCorrect, false);
});

test('validates fill_blanks including fraction equivalence', () => {
  const fill = {
    id: 'a2',
    activityType: 'fill_blanks',
    correctAnswer: '9',
    points: 20,
    maxRetries: 2,
  };
  assert.equal(validateActivityAnswer(fill, ' 9 ', 1, false).isCorrect, true);

  const frac = {
    id: 'a2b',
    activityType: 'fill_blanks',
    correctAnswer: '3/4',
    points: 20,
    maxRetries: 2,
  };
  assert.equal(validateActivityAnswer(frac, '0.75', 1, false).isCorrect, true);
});

test('validates drag_drop, matching_pairs, arrange_order, and number_line', () => {
  const dragDrop = {
    id: 'a3',
    activityType: 'drag_drop',
    correctAnswer: {
      proper: ['2/5', '3/8'],
      improper: ['7/4', '9/5'],
    },
    points: 30,
    maxRetries: 2,
  };
  assert.equal(
    validateActivityAnswer(
      dragDrop,
      { proper: ['3/8', '2/5'], improper: ['9/5', '7/4'] },
      1,
      false
    ).isCorrect,
    true
  );

  const matching = {
    id: 'a4',
    activityType: 'matching_pairs',
    correctAnswer: { '1/2': '0.5', '1/4': '0.25', '3/4': '0.75' },
    points: 25,
    maxRetries: 2,
  };
  assert.equal(
    validateActivityAnswer(matching, { '1/2': '0.5', '1/4': '0.25', '3/4': '0.75' }, 1, false)
      .isCorrect,
    true
  );

  const order = {
    id: 'a5',
    activityType: 'arrange_order',
    correctAnswer: ['1/4', '1/2', '3/4'],
    points: 25,
    maxRetries: 2,
  };
  assert.equal(validateActivityAnswer(order, ['1/4', '1/2', '3/4'], 1, false).isCorrect, true);
  assert.equal(validateActivityAnswer(order, ['1/2', '1/4', '3/4'], 1, false).isCorrect, false);

  const numberLine = {
    id: 'a6',
    activityType: 'number_line',
    correctAnswer: 7,
    config: { min: 0, max: 10, tolerance: 0.25 },
    points: 20,
    maxRetries: 2,
  };
  assert.equal(validateActivityAnswer(numberLine, 7.1, 1, false).isCorrect, true);
  assert.equal(validateActivityAnswer(numberLine, 6.2, 1, false).isCorrect, false);
});
