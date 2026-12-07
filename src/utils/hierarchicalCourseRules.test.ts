import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canSafeDelete,
  computeClassPlanSyncState,
  countChapterStats,
  countCourseStats,
  countCurriculumStats,
  countSubtopicStats,
  isCourseEffectivelyPublic,
  reorderItemsLocally,
  resolveHierarchyVisibility,
} from './hierarchicalCourseRules';

test('countCurriculumStats aggregates linked classes, chapters, and lessons', () => {
  const courses = [
    { id: 'crs-1', curriculumId: 'curr-1', classId: 'cls-1', title: 'Math 1' },
    { id: 'crs-2', curriculumId: 'curr-1', classId: 'cls-2', title: 'Math 2' },
    { id: 'crs-3', curriculumId: 'curr-2', classId: 'cls-1', title: 'Science 1' },
  ];
  const chapters = [
    { id: 'ch-1', courseId: 'crs-1', title: 'Numbers' },
    { id: 'ch-2', courseId: 'crs-1', title: 'Addition' },
    { id: 'ch-3', courseId: 'crs-2', title: 'Fractions' },
    { id: 'ch-4', courseId: 'crs-3', title: 'Plants' },
  ];
  const lessons = [
    { id: 'lsn-1', chapterId: 'ch-1', title: 'Counting 1-10' },
    { id: 'lsn-2', chapterId: 'ch-1', title: 'Counting 10-20' },
    { id: 'lsn-3', chapterId: 'ch-3', title: 'Intro to halves' },
    { id: 'lsn-4', chapterId: 'ch-4', title: 'Leaves' },
  ];

  const stats = countCurriculumStats('curr-1', courses, chapters, lessons);
  assert.equal(stats.classCount, 2);
  assert.equal(stats.chapterCount, 3);
  assert.equal(stats.lessonCount, 3);
});

test('countCourseStats aggregates chapters, subtopics, and lessons accurately', () => {
  const chapters = [
    { id: 'ch-1', courseId: 'crs-1', title: 'Ch 1' },
    { id: 'ch-2', courseId: 'crs-1', title: 'Ch 2' },
  ];
  const subtopics = [
    { id: 'sub-1', chapterId: 'ch-1', title: 'Sub 1' },
    { id: 'sub-2', chapterId: 'ch-1', title: 'Sub 2' },
    { id: 'sub-3', chapterId: 'ch-2', title: 'Sub 3' },
  ];
  const lessons = [
    { id: 'l-1', chapterId: 'ch-1', subtopicId: 'sub-1', title: 'L1' },
    { id: 'l-2', chapterId: 'ch-1', subtopicId: 'sub-2', title: 'L2' },
  ];

  const stats = countCourseStats('crs-1', chapters, subtopics, lessons);
  assert.equal(stats.chapterCount, 2);
  assert.equal(stats.subtopicCount, 3);
  assert.equal(stats.lessonCount, 2);
});

test('countChapterStats and countSubtopicStats calculate counts cleanly', () => {
  const subtopics = [
    { id: 'sub-1', chapterId: 'ch-1', title: 'Sub 1' },
    { id: 'sub-2', chapterId: 'ch-1', title: 'Sub 2' },
  ];
  const lessons = [
    { id: 'l-1', chapterId: 'ch-1', subtopicId: 'sub-1', title: 'L1' },
    { id: 'l-2', chapterId: 'ch-1', subtopicId: 'sub-1', title: 'L2' },
  ];
  const videos = [
    { id: 'v-1', lessonId: 'l-1', title: 'V1', videoUrl: '/v1.mp4' },
    { id: 'v-2', lessonId: 'l-2', title: 'V2', videoUrl: '/v2.mp4' },
  ];

  const chStats = countChapterStats('ch-1', subtopics, lessons);
  assert.equal(chStats.subtopicCount, 2);
  assert.equal(chStats.lessonCount, 2);

  const subStats = countSubtopicStats('sub-1', lessons, videos);
  assert.equal(subStats.lessonCount, 2);
  assert.equal(subStats.videoCount, 2);
});

test('canSafeDelete blocks deleting entities with linked children and permits clean ones', () => {
  // Curriculum with courses
  const blockedCurr = canSafeDelete('curriculum', 'curr-1', {
    courses: [{ id: 'crs-1', curriculumId: 'curr-1', classId: 'cls-1', title: 'Math' }],
  });
  assert.equal(blockedCurr.canDelete, false);
  assert.equal(blockedCurr.childCount, 1);

  // Curriculum without courses
  const allowedCurr = canSafeDelete('curriculum', 'curr-clean', { courses: [] });
  assert.equal(allowedCurr.canDelete, true);
  assert.equal(allowedCurr.childCount, 0);

  // Course with chapters
  const blockedCourse = canSafeDelete('course', 'crs-1', {
    chapters: [{ id: 'ch-1', courseId: 'crs-1', title: 'Ch 1' }],
  });
  assert.equal(blockedCourse.canDelete, false);
  assert.equal(blockedCourse.childCount, 1);

  // Chapter with subtopics
  const blockedChapter = canSafeDelete('chapter', 'ch-1', {
    subtopics: [{ id: 'sub-1', chapterId: 'ch-1', title: 'Sub 1' }],
  });
  assert.equal(blockedChapter.canDelete, false);

  // Subtopic with lessons
  const blockedSub = canSafeDelete('subtopic', 'sub-1', {
    lessons: [{ id: 'l-1', chapterId: 'ch-1', subtopicId: 'sub-1', title: 'L1' }],
  });
  assert.equal(blockedSub.canDelete, false);

  // Video can be deleted safely
  const allowedVideo = canSafeDelete('video', 'vid-1', {});
  assert.equal(allowedVideo.canDelete, true);
});

test('reorderItemsLocally reorders elements and recalculates sortOrder', () => {
  const items = [
    { id: 'a', sortOrder: 1 },
    { id: 'b', sortOrder: 2 },
    { id: 'c', sortOrder: 3 },
  ];

  // Move 'b' up
  const movedUp = reorderItemsLocally(items, 1, 'up');
  assert.deepEqual(movedUp.map((i) => i.id), ['b', 'a', 'c']);
  assert.deepEqual(movedUp.map((i) => i.sortOrder), [1, 2, 3]);

  // Move top item up does nothing
  const topUp = reorderItemsLocally(items, 0, 'up');
  assert.deepEqual(topUp.map((i) => i.id), ['a', 'b', 'c']);

  // Move 'a' down
  const movedDown = reorderItemsLocally(items, 0, 'down');
  assert.deepEqual(movedDown.map((i) => i.id), ['b', 'a', 'c']);

  // Move bottom item down does nothing
  const botDown = reorderItemsLocally(items, 2, 'down');
  assert.deepEqual(botDown.map((i) => i.id), ['a', 'b', 'c']);
});

test('computeClassPlanSyncState marks plan Private when CBSE Class 1 becomes Private and Public when restored', () => {
  const curricula = [
    { id: 'cbse', isActive: true },
    { id: 'kerala', isActive: true },
  ];
  const courses = [
    { id: 'cbse-c1', classId: 'cls-1', curriculumId: 'cbse', isPublished: true, slug: 'class-1-cbse' },
    { id: 'kerala-c2', classId: 'cls-2', curriculumId: 'kerala', isPublished: true, slug: 'class-2-kerala' },
  ];

  // Initially CBSE Class 1 is Public -> Plan should be Active
  assert.deepEqual(computeClassPlanSyncState({ classId: 'cls-1', courses, curricula }), {
    shouldBeActive: true,
    allowedCourseIds: ['cbse-c1'],
  });

  // Make CBSE Class 1 Private -> Class 1 Plan must automatically become Private
  const afterPrivateCourse = courses.map((c) =>
    c.id === 'cbse-c1' ? { ...c, isPublished: false } : c
  );
  assert.deepEqual(
    computeClassPlanSyncState({ classId: 'cls-1', courses: afterPrivateCourse, curricula }),
    {
      shouldBeActive: false,
      allowedCourseIds: [],
    }
  );

  // Make CBSE Curriculum Private while Class 1 course flag stays true -> Class 1 Plan also becomes Private
  const afterPrivateCurriculum = curricula.map((cur) =>
    cur.id === 'cbse' ? { ...cur, isActive: false } : cur
  );
  assert.deepEqual(
    computeClassPlanSyncState({ classId: 'cls-1', courses, curricula: afterPrivateCurriculum }),
    {
      shouldBeActive: false,
      allowedCourseIds: [],
    }
  );
  // Kerala Class 2 stays Public
  assert.deepEqual(
    computeClassPlanSyncState({ classId: 'cls-2', courses, curricula: afterPrivateCurriculum }),
    {
      shouldBeActive: true,
      allowedCourseIds: ['kerala-c2'],
    }
  );
});

test('isCourseEffectivelyPublic excludes sample course and respects curriculum status', () => {
  const curricula = [{ id: 'cbse', isActive: true }, { id: 'icse', isActive: false }];
  assert.equal(
    isCourseEffectivelyPublic(
      { curriculumId: 'cbse', isPublished: true, slug: 'class-1' },
      curricula
    ),
    true
  );
  assert.equal(
    isCourseEffectivelyPublic(
      { curriculumId: 'icse', isPublished: true, slug: 'class-8' },
      curricula
    ),
    false
  );
  assert.equal(
    isCourseEffectivelyPublic(
      { curriculumId: 'cbse', isPublished: true, slug: 'sample-interactive-preview' },
      curricula
    ),
    false
  );
});

test('resolveHierarchyVisibility identifies nearest private ancestor across all 5 levels', () => {
  assert.deepEqual(
    resolveHierarchyVisibility({
      curriculum: { isActive: true },
      course: { isPublished: true },
      chapter: { isPublished: true },
      subtopic: { isPublished: true },
      lesson: { isPublished: true },
      video: { isPublished: true },
    }),
    { effectivelyPublic: true, blockedBy: null }
  );

  assert.deepEqual(
    resolveHierarchyVisibility({
      curriculum: { isActive: false },
      course: { isPublished: true },
      chapter: { isPublished: true },
      subtopic: { isPublished: true },
      lesson: { isPublished: true },
    }),
    { effectivelyPublic: false, blockedBy: 'curriculum' }
  );

  assert.deepEqual(
    resolveHierarchyVisibility({
      curriculum: { isActive: true },
      course: { isPublished: true },
      chapter: { isPublished: true },
      subtopic: { isPublished: false },
      lesson: { isPublished: true },
    }),
    { effectivelyPublic: false, blockedBy: 'subtopic' }
  );
});

