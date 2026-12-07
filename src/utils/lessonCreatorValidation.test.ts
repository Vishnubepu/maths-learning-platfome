import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTIVITY_TYPE_CATALOG,
  createDefaultActivityDraft,
  evaluatePreviewActivity,
  isValidVideoSourceUrl,
  serializeActivityForPayload,
  validateActivityDraft,
  validateLandingPreviewForSave,
  validateLessonForSave,
  type LandingPreviewPayload,
  type LessonCreatorPayload,
} from './lessonCreatorValidation';

test('catalog includes all 10 required interactive activity types', () => {
  const types = ACTIVITY_TYPE_CATALOG.map((item) => item.value);
  for (const required of [
    'mcq',
    'multiple_select',
    'fill_blanks',
    'true_false',
    'matching_pairs',
    'drag_drop',
    'arrange_order',
    'short_answer',
    'number_line',
    'math_puzzle',
  ]) {
    assert.ok(types.includes(required as never), `Missing type: ${required}`);
  }
});

test('validateLessonForSave rejects publishing incomplete lessons and accepts complete ones', () => {
  const act = createDefaultActivityDraft('mcq', 12);
  act.title = 'Fraction Check';
  act.question = 'What is 1/2 + 1/2?';
  act.options = [
    { optionKey: 'a', label: '1', isCorrect: true },
    { optionKey: 'b', label: '2', isCorrect: false },
  ];
  act.correctAnswer = 'a';

  const incomplete: LessonCreatorPayload = {
    title: 'Fractions Part 2',
    description: 'Intro to fractions',
    classId: 'c6',
    subjectId: 'math',
    chapterId: 'ch1',
    subtopicId: '',
    thumbnailUrl: '',
    durationSeconds: 45,
    status: 'published',
    videoProvider: 'html5_local',
    videoUrl: '',
    videoUploadComplete: false,
    activities: [act],
  };

  // Draft allowed even before subtopic & video upload completion
  const draftCheck = validateLessonForSave(incomplete, 'draft');
  assert.equal(draftCheck.valid, true);

  // Publish must fail without subtopic and uploaded video
  const pubCheck = validateLessonForSave(incomplete, 'published');
  assert.equal(pubCheck.valid, false);
  assert.ok(pubCheck.errors.some((e) => /subtopic/i.test(e)));
  assert.ok(pubCheck.errors.some((e) => /video/i.test(e)));

  const complete: LessonCreatorPayload = {
    ...incomplete,
    subtopicId: 'st1',
    videoUrl: '/videos/fractions-lesson.mp4',
    videoUploadComplete: true,
  };
  assert.equal(validateLessonForSave(complete, 'published').valid, true);
});

test('validateLessonForSave blocks activity timestamp beyond video duration and close collisions', () => {
  const a1 = createDefaultActivityDraft('true_false', 10);
  a1.title = 'Check 1';
  a1.question = '2 + 2 = 4';

  const a2 = createDefaultActivityDraft('true_false', 11);
  a2.title = 'Check 2';
  a2.question = '3 + 3 = 6';

  const payload: LessonCreatorPayload = {
    title: 'Sample',
    description: 'Desc',
    classId: 'c6',
    subjectId: 'math',
    chapterId: 'ch1',
    subtopicId: 'st1',
    thumbnailUrl: '',
    durationSeconds: 30,
    status: 'published',
    videoProvider: 'html5_local',
    videoUrl: '/videos/fractions-lesson.mp4',
    videoUploadComplete: true,
    activities: [a1, a2],
  };

  const clashRes = validateLessonForSave(payload, 'published');
  assert.equal(clashRes.valid, false);
  assert.ok(clashRes.errors.some((e) => /2 seconds apart/i.test(e)));

  a2.timestampSeconds = 40;
  const boundsRes = validateLessonForSave(payload, 'published');
  assert.equal(boundsRes.valid, false);
  assert.ok(boundsRes.errors.some((e) => /exceeds video duration/i.test(e)));
});

test('validateActivityDraft validates multiple_select & serializeActivityForPayload packs extra questions', () => {
  const ms = createDefaultActivityDraft('multiple_select', 8);
  ms.title = 'Select Prime Numbers';
  ms.question = 'Select all prime numbers:';
  ms.options = [
    { optionKey: 'a', label: '2', isCorrect: true },
    { optionKey: 'b', label: '4', isCorrect: false },
    { optionKey: 'c', label: '5', isCorrect: true },
  ];
  ms.correctAnswer = ['a', 'c'];
  ms.extraQuestions = [
    {
      id: 'q2',
      prompt: 'Next prime after 5?',
      activityType: 'short_answer',
      options: [],
      correctAnswer: '7',
    },
  ];

  assert.equal(validateActivityDraft(ms, 60).valid, true);
  const serialized = serializeActivityForPayload(ms);
  assert.ok(Array.isArray(serialized.config.questions));
  assert.equal((serialized.config.questions as unknown[]).length, 2);
});

test('evaluatePreviewActivity validates preview answers with hint and explanation', () => {
  const wrong = evaluatePreviewActivity(
    {
      id: 'prev-1',
      activityType: 'short_answer',
      correctAnswer: '12',
      points: 20,
      maxRetries: 2,
      hint: 'Multiply 3 by 4',
      explanation: '3 × 4 = 12',
    },
    '10',
    1
  );
  assert.equal(wrong.isCorrect, false);
  assert.equal(wrong.canRetry, true);
  assert.equal(wrong.hint, 'Multiply 3 by 4');
  assert.equal(wrong.explanation, null);

  const right = evaluatePreviewActivity(
    {
      id: 'prev-1',
      activityType: 'short_answer',
      correctAnswer: '12',
      points: 20,
      maxRetries: 2,
      hint: 'Multiply 3 by 4',
      explanation: '3 × 4 = 12',
    },
    '12',
    2
  );
  assert.equal(right.isCorrect, true);
  assert.equal(right.explanation, '3 × 4 = 12');
});

test('isValidVideoSourceUrl allows studio /videos paths and https URLs, rejecting unsafe schemes', () => {
  assert.equal(isValidVideoSourceUrl('/videos/fractions-lesson.mp4'), true);
  assert.equal(isValidVideoSourceUrl('https://cdn.example.com/lesson.mp4'), true);
  assert.equal(isValidVideoSourceUrl('/videos/../secret.mp4'), false);
  assert.equal(isValidVideoSourceUrl('javascript:alert(1)'), false);
  assert.equal(isValidVideoSourceUrl('data:text/html,hi'), false);
  assert.equal(isValidVideoSourceUrl(''), false);
});

test('validateLandingPreviewForSave validates landing preview without requiring classId or subtopicId', () => {
  const act = createDefaultActivityDraft('true_false', 10);
  act.title = 'Quick Check';
  act.question = '1/2 = 2/4';

  const validPayload: LandingPreviewPayload = {
    title: 'Interactive Preview: Visual Fractions',
    description: 'Try interactive checkpoints on the landing page.',
    thumbnailUrl: '/src/assets/images/instructor_math_studio_1796469964825.jpg',
    durationSeconds: 45,
    status: 'published',
    videoProvider: 'html5_local',
    videoUrl: '/videos/fractions-lesson.mp4',
    videoUploadComplete: true,
    activities: [act],
  };

  assert.equal(validateLandingPreviewForSave(validPayload, 'published').valid, true);

  const unsafeUrlPayload: LandingPreviewPayload = {
    ...validPayload,
    videoUrl: 'javascript:alert(1)',
  };
  const unsafeRes = validateLandingPreviewForSave(unsafeUrlPayload, 'published');
  assert.equal(unsafeRes.valid, false);
  assert.ok(unsafeRes.errors.some((e) => /Video URL/i.test(e)));
});

