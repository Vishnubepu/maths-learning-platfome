/**
 * Hierarchical Course Management pure helper functions and dependency safety checks.
 */

export interface HierarchyEntity {
  id: string;
  sortOrder?: number;
  [key: string]: unknown;
}

export interface CurriculumItem {
  id: string;
  code: string;
  name: string;
  description?: string;
  isActive?: boolean;
}

export interface CourseItem {
  id: string;
  slug?: string;
  title: string;
  description?: string;
  curriculumId: string;
  classId: string;
  subjectId?: string;
  isPublished?: boolean;
  isFreeDemo?: boolean;
  sortOrder?: number;
}

export interface ChapterItem {
  id: string;
  courseId: string;
  title: string;
  description?: string;
  thumbnailUrl?: string;
  isPublished?: boolean;
  sortOrder?: number;
}

export interface SubtopicItem {
  id: string;
  chapterId: string;
  title: string;
  description?: string;
  isPublished?: boolean;
  sortOrder?: number;
}

export interface LessonItem {
  id: string;
  chapterId: string;
  subtopicId?: string | null;
  title: string;
  summary?: string;
  durationSeconds?: number;
  isFreePreview?: boolean;
  isPublished?: boolean;
  sortOrder?: number;
}

export interface VideoItem {
  id: string;
  lessonId: string;
  title: string;
  description?: string;
  provider?: string;
  videoUrl: string;
  thumbnailUrl?: string;
  durationSeconds?: number;
  isFreeDemo?: boolean;
  sortOrder?: number;
  isPublished?: boolean;
}

export interface ProfileItem {
  id: string;
  curriculumId?: string | null;
  selectedClassId?: string | null;
}

/**
 * Counts classes, chapters, and video lessons for a curriculum.
 */
export function countCurriculumStats(
  curriculumId: string,
  courses: CourseItem[],
  chapters: ChapterItem[],
  lessons: LessonItem[]
) {
  const linkedCourses = courses.filter((c) => c.curriculumId === curriculumId);
  const courseIds = new Set(linkedCourses.map((c) => c.id));
  const linkedChapters = chapters.filter((ch) => courseIds.has(ch.courseId));
  const chapterIds = new Set(linkedChapters.map((ch) => ch.id));
  const linkedLessons = lessons.filter((l) => chapterIds.has(l.chapterId));

  return {
    classCount: linkedCourses.length,
    chapterCount: linkedChapters.length,
    lessonCount: linkedLessons.length,
  };
}

/**
 * Counts chapters, subtopics, and lessons for a course.
 */
export function countCourseStats(
  courseId: string,
  chapters: ChapterItem[],
  subtopics: SubtopicItem[],
  lessons: LessonItem[]
) {
  const linkedChapters = chapters.filter((ch) => ch.courseId === courseId);
  const chapterIds = new Set(linkedChapters.map((ch) => ch.id));
  const linkedSubtopics = subtopics.filter((s) => chapterIds.has(s.chapterId));
  const linkedLessons = lessons.filter((l) => chapterIds.has(l.chapterId));

  return {
    chapterCount: linkedChapters.length,
    subtopicCount: linkedSubtopics.length,
    lessonCount: linkedLessons.length,
  };
}

/**
 * Counts subtopics and lessons for a chapter.
 */
export function countChapterStats(
  chapterId: string,
  subtopics: SubtopicItem[],
  lessons: LessonItem[]
) {
  const linkedSubtopics = subtopics.filter((s) => s.chapterId === chapterId);
  const linkedLessons = lessons.filter((l) => l.chapterId === chapterId);

  return {
    subtopicCount: linkedSubtopics.length,
    lessonCount: linkedLessons.length,
  };
}

/**
 * Counts videos for a subtopic.
 */
export function countSubtopicStats(
  subtopicId: string,
  lessons: LessonItem[],
  videos: VideoItem[]
) {
  const linkedLessons = lessons.filter((l) => l.subtopicId === subtopicId);
  const lessonIds = new Set(linkedLessons.map((l) => l.id));
  const linkedVideos = videos.filter((v) => lessonIds.has(v.lessonId));

  return {
    lessonCount: linkedLessons.length,
    videoCount: linkedVideos.length,
  };
}

/**
 * Validates whether an entity can be safely deleted without leaving orphaned children.
 */
export function canSafeDelete(
  entityType: 'curriculum' | 'course' | 'chapter' | 'subtopic' | 'video',
  entityId: string,
  data: {
    courses?: CourseItem[];
    chapters?: ChapterItem[];
    subtopics?: SubtopicItem[];
    lessons?: LessonItem[];
    profiles?: ProfileItem[];
  }
): { canDelete: boolean; childCount: number; message?: string } {
  const { courses = [], chapters = [], subtopics = [], lessons = [], profiles = [] } = data;

  if (entityType === 'curriculum') {
    const linkedCourses = courses.filter((c) => c.curriculumId === entityId);
    if (linkedCourses.length > 0) {
      return {
        canDelete: false,
        childCount: linkedCourses.length,
        message: `Cannot delete curriculum: ${linkedCourses.length} class course(s) belong to it. Remove all classes first.`,
      };
    }
    const linkedProfiles = profiles.filter((p) => p.curriculumId === entityId);
    if (linkedProfiles.length > 0) {
      return {
        canDelete: false,
        childCount: linkedProfiles.length,
        message: `Cannot delete curriculum: ${linkedProfiles.length} student profile(s) are enrolled in it.`,
      };
    }
    return { canDelete: true, childCount: 0 };
  }

  if (entityType === 'course') {
    const linkedChapters = chapters.filter((ch) => ch.courseId === entityId);
    if (linkedChapters.length > 0) {
      return {
        canDelete: false,
        childCount: linkedChapters.length,
        message: `Cannot delete class: ${linkedChapters.length} chapter(s) exist under this class. Remove all chapters first.`,
      };
    }
    return { canDelete: true, childCount: 0 };
  }

  if (entityType === 'chapter') {
    const linkedSubtopics = subtopics.filter((s) => s.chapterId === entityId);
    if (linkedSubtopics.length > 0) {
      return {
        canDelete: false,
        childCount: linkedSubtopics.length,
        message: `Cannot delete chapter: ${linkedSubtopics.length} subtopic(s) exist. Remove subtopics first.`,
      };
    }
    const directLessons = lessons.filter((l) => l.chapterId === entityId);
    if (directLessons.length > 0) {
      return {
        canDelete: false,
        childCount: directLessons.length,
        message: `Cannot delete chapter: ${directLessons.length} direct lesson(s) exist. Remove lessons first.`,
      };
    }
    return { canDelete: true, childCount: 0 };
  }

  if (entityType === 'subtopic') {
    const linkedLessons = lessons.filter((l) => l.subtopicId === entityId);
    if (linkedLessons.length > 0) {
      return {
        canDelete: false,
        childCount: linkedLessons.length,
        message: `Cannot delete subtopic: ${linkedLessons.length} video lesson(s) belong to it. Remove videos first.`,
      };
    }
    return { canDelete: true, childCount: 0 };
  }

  // Videos can be deleted directly
  return { canDelete: true, childCount: 0 };
}

/**
 * Swaps two items in an array and reassigns 1-based sortOrder.
 */
export function reorderItemsLocally<T extends { id: string; sortOrder?: number }>(
  items: T[],
  currentIndex: number,
  direction: 'up' | 'down'
): T[] {
  if (currentIndex < 0 || currentIndex >= items.length) return items;
  const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
  if (targetIndex < 0 || targetIndex >= items.length) return items;

  const copy = [...items];
  const [removed] = copy.splice(currentIndex, 1);
  copy.splice(targetIndex, 0, removed);

  return copy.map((item, idx) => ({
    ...item,
    sortOrder: idx + 1,
  }));
}

export const PUBLIC_SAMPLE_PREVIEW_SLUG = 'sample-interactive-preview';

/**
 * Determines whether a course is effectively public (both its parent curriculum is active
 * and the course itself is published).
 */
export function isCourseEffectivelyPublic(
  course: Pick<CourseItem, 'curriculumId' | 'isPublished' | 'slug'>,
  curricula: Array<Pick<CurriculumItem, 'id' | 'isActive'>>
): boolean {
  if (course.slug === PUBLIC_SAMPLE_PREVIEW_SLUG) return false;
  if (course.isPublished === false) return false;
  const parentCurriculum = curricula.find((c) => c.id === course.curriculumId);
  if (!parentCurriculum) return false;
  return parentCurriculum.isActive !== false;
}

/**
 * Computes effective public visibility for any node in the 5-level hierarchy,
 * returning both whether the node is visible to students/public and any blocking ancestor label.
 */
export function resolveHierarchyVisibility(params: {
  curriculum?: Pick<CurriculumItem, 'isActive'> | null;
  course?: Pick<CourseItem, 'isPublished'> | null;
  chapter?: Pick<ChapterItem, 'isPublished'> | null;
  subtopic?: Pick<SubtopicItem, 'isPublished'> | null;
  lesson?: Pick<LessonItem, 'isPublished'> | null;
  video?: Pick<VideoItem, 'isPublished'> | null;
}): {
  effectivelyPublic: boolean;
  blockedBy: 'curriculum' | 'course' | 'chapter' | 'subtopic' | 'lesson' | 'video' | null;
} {
  if (params.curriculum && params.curriculum.isActive === false) {
    return { effectivelyPublic: false, blockedBy: 'curriculum' };
  }
  if (params.course && params.course.isPublished === false) {
    return { effectivelyPublic: false, blockedBy: 'course' };
  }
  if (params.chapter && params.chapter.isPublished === false) {
    return { effectivelyPublic: false, blockedBy: 'chapter' };
  }
  if (params.subtopic && params.subtopic.isPublished === false) {
    return { effectivelyPublic: false, blockedBy: 'subtopic' };
  }
  if (params.lesson && params.lesson.isPublished === false) {
    return { effectivelyPublic: false, blockedBy: 'lesson' };
  }
  if (params.video && params.video.isPublished === false) {
    return { effectivelyPublic: false, blockedBy: 'video' };
  }
  return { effectivelyPublic: true, blockedBy: null };
}

/**
 * Given a classId, all courses, and all curricula, computes whether the linked class subscription plan
 * should be Public (active) or Private (inactive) and which course IDs belong in allowedCourseIds.
 */
export function computeClassPlanSyncState(params: {
  classId: string;
  courses: Array<Pick<CourseItem, 'id' | 'classId' | 'curriculumId' | 'isPublished' | 'slug'>>;
  curricula: Array<Pick<CurriculumItem, 'id' | 'isActive'>>;
}): { shouldBeActive: boolean; allowedCourseIds: string[] } {
  const { classId, courses, curricula } = params;
  const activeCourseIds = courses
    .filter((c) => c.classId === classId && isCourseEffectivelyPublic(c, curricula))
    .map((c) => c.id);

  return {
    shouldBeActive: activeCourseIds.length > 0,
    allowedCourseIds: activeCourseIds,
  };
}

