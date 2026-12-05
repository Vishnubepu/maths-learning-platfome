import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateLevelFromXp,
  calculateMaxAllowedSeekSeconds,
  findInteractionToTrigger,
  formatSeconds,
  getAgeBand,
  sanitizeSeekTarget,
  transitionVideoEngine,
  type TimelineInteraction,
} from './videoEngine';

const sampleInteractions: TimelineInteraction[] = [
  {
    id: 'i1',
    timestampSeconds: 5,
    isRequired: true,
    resumeMode: 'explicit_continue',
    preventForwardSeek: true,
    activityId: 'a1',
  },
  {
    id: 'i2',
    timestampSeconds: 15,
    isRequired: true,
    resumeMode: 'auto',
    preventForwardSeek: true,
    activityId: 'a2',
  },
];

test('formatSeconds renders MM:SS cleanly', () => {
  assert.equal(formatSeconds(0), '00:00');
  assert.equal(formatSeconds(65), '01:05');
  assert.equal(formatSeconds(900), '15:00');
});

test('getAgeBand maps classes 1-10 to early, middle, and senior bands', () => {
  assert.equal(getAgeBand(1), 'early');
  assert.equal(getAgeBand(3), 'early');
  assert.equal(getAgeBand(6), 'middle');
  assert.equal(getAgeBand(9), 'senior');
});

test('findInteractionToTrigger fires once and avoids duplicate triggers', () => {
  const first = findInteractionToTrigger(5.2, sampleInteractions, [], []);
  assert.equal(first?.id, 'i1');

  const duplicate = findInteractionToTrigger(5.5, sampleInteractions, [], ['i1']);
  assert.equal(duplicate, null);

  const completed = findInteractionToTrigger(5.5, sampleInteractions, ['i1'], []);
  assert.equal(completed, null);

  const second = findInteractionToTrigger(15.1, sampleInteractions, ['i1'], ['i1']);
  assert.equal(second?.id, 'i2');
});

test('sanitizeSeekTarget blocks skipping incomplete required activities but permits backward seek', () => {
  assert.equal(calculateMaxAllowedSeekSeconds(sampleInteractions, [], 45), 5);
  assert.equal(calculateMaxAllowedSeekSeconds(sampleInteractions, ['i1'], 45), 15);
  assert.equal(calculateMaxAllowedSeekSeconds(sampleInteractions, ['i1', 'i2'], 45), 45);

  const blocked = sanitizeSeekTarget(20, 2, sampleInteractions, [], 45);
  assert.equal(blocked.allowedTime, 5);
  assert.equal(blocked.blockedByInteraction?.id, 'i1');

  const backward = sanitizeSeekTarget(1, 10, sampleInteractions, ['i1'], 45);
  assert.equal(backward.allowedTime, 1);
  assert.equal(backward.blockedByInteraction, null);
});

test('video engine state machine transitions accurately', () => {
  let state = transitionVideoEngine('NOT_STARTED', { type: 'PLAY' });
  assert.equal(state, 'VIDEO_PLAYING');
  state = transitionVideoEngine(state, { type: 'TRIGGER_INTERACTION' });
  assert.equal(state, 'INTERACTION_PENDING');
  state = transitionVideoEngine(state, { type: 'START_ANSWERING' });
  assert.equal(state, 'ANSWERING');
  state = transitionVideoEngine(state, { type: 'SUBMIT_ANSWER' });
  assert.equal(state, 'FEEDBACK');
  state = transitionVideoEngine(state, { type: 'MARK_COMPLETED' });
  assert.equal(state, 'COMPLETED');
  state = transitionVideoEngine(state, { type: 'RESUME_VIDEO' });
  assert.equal(state, 'VIDEO_RESUMED');
});

test('calculateLevelFromXp computes consistent levels and progress', () => {
  const lvl1 = calculateLevelFromXp(0);
  assert.equal(lvl1.level, 1);
  assert.equal(lvl1.nextLevelXp, 50);

  const lvl2 = calculateLevelFromXp(50);
  assert.equal(lvl2.level, 2);
  assert.equal(lvl2.progressPercent, 0);
});
