import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOverallStudentProgress,
  buildUnitProgress,
  computeAssessmentPerformance,
  computeLessonStatus,
  selectContinueLearningLesson,
  type RawUnitInput,
} from './studentProgress.ts';

function makeUnitInput(overrides: Partial<RawUnitInput> = {}): RawUnitInput {
  return {
    id: 'unit-1',
    unitNumber: 1,
    title: 'Unit 1: Fractions',
    description: 'Parts of a whole and equivalents',
    courseId: 'course-5',
    courseTitle: 'Class 5 Mathematics',
    classId: 'class-5',
    className: 'Class 5',
    gradeNumber: 5,
    subjectId: 'subj-math',
    subjectName: 'Mathematics',
    sortOrder: 1,
    subtopics: [
      {
        id: 'sub-1',
        chapterId: 'unit-1',
        title: 'Visual Fractions',
        description: 'Shaded regions and denominators',
        sortOrder: 1,
      },
      {
        id: 'sub-2',
        chapterId: 'unit-1',
        title: 'Equivalent Fractions',
        description: 'Scaling numerators and denominators',
        sortOrder: 2,
      },
    ],
    lessons: [
      {
        id: 'les-1',
        chapterId: 'unit-1',
        subtopicId: 'sub-1',
        title: 'Lesson 1.1: Pizza Halves',
        summary: 'Identify numerator and denominator',
        durationSeconds: 45,
        sortOrder: 1,
        activityCount: 3,
        completedActivityCount: 0,
        completionPercent: 0,
        isCompleted: false,
        lastPositionSeconds: 0,
      },
      {
        id: 'les-2',
        chapterId: 'unit-1',
        subtopicId: 'sub-2',
        title: 'Lesson 1.2: Fraction Bars',
        summary: 'Match equivalent fractions',
        durationSeconds: 45,
        sortOrder: 2,
        activityCount: 2,
        completedActivityCount: 0,
        completionPercent: 0,
        isCompleted: false,
        lastPositionSeconds: 0,
      },
    ],
    assessments: [],
    ...overrides,
  };
}

test('computeLessonStatus distinguishes Not Started, In Progress, and Completed accurately', () => {
  assert.equal(
    computeLessonStatus({
      isCompleted: false,
      completionPercent: 0,
      lastPositionSeconds: 0,
      completedActivityCount: 0,
    }),
    'Not Started'
  );
  assert.equal(
    computeLessonStatus({
      isCompleted: false,
      completionPercent: 0,
      lastPositionSeconds: 12,
      completedActivityCount: 0,
    }),
    'In Progress'
  );
  assert.equal(
    computeLessonStatus({
      isCompleted: false,
      completionPercent: 40,
      lastPositionSeconds: 12,
      completedActivityCount: 1,
    }),
    'In Progress'
  );
  assert.equal(
    computeLessonStatus({
      isCompleted: true,
      completionPercent: 100,
      lastPositionSeconds: 45,
      completedActivityCount: 3,
    }),
    'Completed'
  );
});

test('buildUnitProgress & buildOverallStudentProgress handle fresh student with zero history', () => {
  const unit = buildUnitProgress(makeUnitInput());
  assert.equal(unit.status, 'Not Started');
  assert.equal(unit.completionPercent, 0);
  assert.equal(unit.completedSubtopics, 0);
  assert.equal(unit.completedLessons, 0);
  assert.equal(unit.subtopics[0].subtopicNumber, '1.1');
  assert.equal(unit.subtopics[1].subtopicNumber, '1.2');

  const overall = buildOverallStudentProgress({ units: [unit], submissions: [], totalAnswersCount: 0 });
  assert.equal(overall.hasLearningHistory, false);
  assert.equal(overall.totalUnits, 1);
  assert.equal(overall.completedUnits, 0);
  assert.equal(overall.totalSubtopics, 2);
  assert.equal(overall.completedSubtopics, 0);
  assert.equal(overall.totalLessons, 2);
  assert.equal(overall.completedLessons, 0);
  assert.equal(overall.overallProgressPercent, 0);
  assert.equal(overall.assessmentStats.attemptsCount, 0);
  assert.equal(overall.assessmentStats.averageScorePercent, null);
});

test('buildUnitProgress computes partial and full completion across subtopics and units', () => {
  const unit1 = buildUnitProgress(
    makeUnitInput({
      lessons: [
        {
          id: 'les-1',
          chapterId: 'unit-1',
          subtopicId: 'sub-1',
          title: 'Lesson 1.1',
          summary: 'Intro',
          durationSeconds: 45,
          sortOrder: 1,
          activityCount: 2,
          completedActivityCount: 2,
          completionPercent: 100,
          isCompleted: true,
          lastPositionSeconds: 45,
          updatedAt: '2026-12-01T10:00:00.000Z',
        },
        {
          id: 'les-2',
          chapterId: 'unit-1',
          subtopicId: 'sub-2',
          title: 'Lesson 1.2',
          summary: 'Practice',
          durationSeconds: 45,
          sortOrder: 2,
          activityCount: 2,
          completedActivityCount: 1,
          completionPercent: 50,
          isCompleted: false,
          lastPositionSeconds: 22,
          updatedAt: '2026-12-02T10:00:00.000Z',
        },
      ],
    })
  );

  assert.equal(unit1.status, 'In Progress');
  assert.equal(unit1.completedLessons, 1);
  assert.equal(unit1.completedSubtopics, 1);
  assert.equal(unit1.completionPercent, 75);
  assert.equal(unit1.subtopics[0].status, 'Completed');
  assert.equal(unit1.subtopics[1].status, 'In Progress');

  const unit2 = buildUnitProgress(
    makeUnitInput({
      id: 'unit-2',
      unitNumber: 2,
      title: 'Unit 2: Decimals',
      subtopics: [
        {
          id: 'sub-3',
          chapterId: 'unit-2',
          title: 'Tenths & Hundredths',
          description: 'Decimal grid',
          sortOrder: 1,
        },
      ],
      lessons: [
        {
          id: 'les-3',
          chapterId: 'unit-2',
          subtopicId: 'sub-3',
          title: 'Lesson 2.1',
          summary: 'Decimals',
          durationSeconds: 45,
          sortOrder: 1,
          activityCount: 1,
          completedActivityCount: 1,
          completionPercent: 100,
          isCompleted: true,
          lastPositionSeconds: 45,
        },
      ],
    })
  );

  assert.equal(unit2.status, 'Completed');
  assert.equal(unit2.completionPercent, 100);

  const overall = buildOverallStudentProgress({
    units: [unit1, unit2],
    submissions: [
      { scorePercent: 80, passed: true },
      { scorePercent: 100, passed: true },
    ],
    totalAnswersCount: 4,
  });

  assert.equal(overall.hasLearningHistory, true);
  assert.equal(overall.totalUnits, 2);
  assert.equal(overall.completedUnits, 1);
  assert.equal(overall.totalSubtopics, 3);
  assert.equal(overall.completedSubtopics, 2);
  assert.equal(overall.totalLessons, 3);
  assert.equal(overall.completedLessons, 2);
  assert.equal(overall.overallProgressPercent, 83);
  assert.deepEqual(overall.assessmentStats, {
    attemptsCount: 2,
    passedCount: 2,
    averageScorePercent: 90,
    bestScorePercent: 100,
  });

  const cont = selectContinueLearningLesson([unit1, unit2]);
  assert.ok(cont);
  assert.equal(cont.lessonId, 'les-2');
  assert.equal(cont.isResume, true);
  assert.equal(cont.unitId, 'unit-1');
  assert.equal(cont.subtopicId, 'sub-2');
});

test('selectContinueLearningLesson falls back to first unstarted lesson and returns null when all completed', () => {
  const unstartedUnit = buildUnitProgress(makeUnitInput());
  const firstPick = selectContinueLearningLesson([unstartedUnit]);
  assert.ok(firstPick);
  assert.equal(firstPick.lessonId, 'les-1');
  assert.equal(firstPick.isResume, false);

  const completedUnit = buildUnitProgress(
    makeUnitInput({
      subtopics: [
        { id: 'sub-1', chapterId: 'unit-1', title: 'S1', description: 'D1', sortOrder: 1 },
      ],
      lessons: [
        {
          id: 'les-1',
          chapterId: 'unit-1',
          subtopicId: 'sub-1',
          title: 'L1',
          summary: 'S',
          durationSeconds: 45,
          sortOrder: 1,
          activityCount: 1,
          completedActivityCount: 1,
          completionPercent: 100,
          isCompleted: true,
          lastPositionSeconds: 45,
        },
      ],
    })
  );
  assert.equal(selectContinueLearningLesson([completedUnit]), null);
});

test('computeAssessmentPerformance calculates counts, average, and best score', () => {
  assert.deepEqual(computeAssessmentPerformance([]), {
    attemptsCount: 0,
    passedCount: 0,
    averageScorePercent: null,
    bestScorePercent: null,
  });

  assert.deepEqual(
    computeAssessmentPerformance([
      { scorePercent: 50, passed: false },
      { scorePercent: 90, passed: true },
    ]),
    {
      attemptsCount: 2,
      passedCount: 1,
      averageScorePercent: 70,
      bestScorePercent: 90,
    }
  );
});
