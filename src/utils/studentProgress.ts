export type LearningStatus = 'Not Started' | 'In Progress' | 'Completed';

export interface ProgressLessonItem {
  id: string;
  chapterId: string;
  subtopicId: string | null;
  title: string;
  summary: string;
  durationSeconds: number;
  sortOrder: number;
  activityCount: number;
  completedActivityCount: number;
  completionPercent: number;
  isCompleted: boolean;
  lastPositionSeconds: number;
  status: LearningStatus;
  updatedAt: string | null;
}

export interface ProgressSubtopicItem {
  id: string;
  chapterId: string;
  subtopicNumber: string;
  title: string;
  description: string;
  sortOrder: number;
  totalLessons: number;
  completedLessons: number;
  completionPercent: number;
  status: LearningStatus;
  lessons: ProgressLessonItem[];
}

export interface ProgressAssessmentSummary {
  id: string;
  title: string;
  description: string;
  passingPercent: number;
  questionCount: number;
  bestSubmission: {
    scorePercent: number;
    passed: boolean;
    submittedAt?: string;
  } | null;
}

export interface ProgressUnitItem {
  id: string;
  unitNumber: number;
  title: string;
  description: string;
  courseId: string;
  courseTitle: string;
  classId: string;
  className: string;
  gradeNumber: number;
  subjectId: string;
  subjectName: string;
  sortOrder: number;
  totalSubtopics: number;
  completedSubtopics: number;
  totalLessons: number;
  completedLessons: number;
  completionPercent: number;
  status: LearningStatus;
  subtopics: ProgressSubtopicItem[];
  assessments: ProgressAssessmentSummary[];
}

export interface ProgressSubjectGroup {
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  subjectDescription: string;
  classId: string;
  className: string;
  gradeNumber: number;
  curriculumName: string | null;
  courseId: string;
  courseTitle: string;
  totalUnits: number;
  completedUnits: number;
  overallProgressPercent: number;
  units: ProgressUnitItem[];
}

export interface AssessmentPerformanceStats {
  attemptsCount: number;
  passedCount: number;
  averageScorePercent: number | null;
  bestScorePercent: number | null;
}

export interface OverallLearningSummary {
  totalUnits: number;
  completedUnits: number;
  totalSubtopics: number;
  completedSubtopics: number;
  totalLessons: number;
  completedLessons: number;
  overallProgressPercent: number;
  assessmentStats: AssessmentPerformanceStats;
  hasLearningHistory: boolean;
}

export interface RawLessonProgressInput {
  id: string;
  chapterId: string;
  subtopicId: string | null;
  title: string;
  summary: string;
  durationSeconds: number;
  sortOrder: number;
  activityCount: number;
  completedActivityCount: number;
  completionPercent: number;
  isCompleted: boolean;
  lastPositionSeconds: number;
  updatedAt?: Date | string | null;
}

export interface RawSubtopicInput {
  id: string;
  chapterId: string;
  title: string;
  description: string;
  sortOrder: number;
}

export interface RawUnitInput {
  id: string;
  unitNumber: number;
  title: string;
  description: string;
  courseId: string;
  courseTitle: string;
  classId: string;
  className: string;
  gradeNumber: number;
  subjectId: string;
  subjectName: string;
  sortOrder: number;
  subtopics: RawSubtopicInput[];
  lessons: RawLessonProgressInput[];
  assessments: ProgressAssessmentSummary[];
}

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function computeLessonStatus(input: {
  isCompleted: boolean;
  completionPercent: number;
  lastPositionSeconds: number;
  completedActivityCount: number;
}): LearningStatus {
  if (input.isCompleted || input.completionPercent >= 100) {
    return 'Completed';
  }
  if (
    input.completionPercent > 0 ||
    input.lastPositionSeconds > 0 ||
    input.completedActivityCount > 0
  ) {
    return 'In Progress';
  }
  return 'Not Started';
}

export function formatLessonWithProgress(raw: RawLessonProgressInput): ProgressLessonItem {
  const completionPercent = raw.isCompleted ? 100 : clampPercent(raw.completionPercent);
  const status = computeLessonStatus({
    isCompleted: raw.isCompleted,
    completionPercent,
    lastPositionSeconds: raw.lastPositionSeconds,
    completedActivityCount: raw.completedActivityCount,
  });

  return {
    id: raw.id,
    chapterId: raw.chapterId,
    subtopicId: raw.subtopicId,
    title: raw.title,
    summary: raw.summary,
    durationSeconds: raw.durationSeconds,
    sortOrder: raw.sortOrder,
    activityCount: Math.max(0, raw.activityCount),
    completedActivityCount: Math.max(0, raw.completedActivityCount),
    completionPercent,
    isCompleted: raw.isCompleted || completionPercent === 100,
    lastPositionSeconds: Math.max(0, raw.lastPositionSeconds),
    status,
    updatedAt: raw.updatedAt ? new Date(raw.updatedAt).toISOString() : null,
  };
}

export function computeSubtopicStatus(lessons: ProgressLessonItem[]): {
  status: LearningStatus;
  completionPercent: number;
  completedLessons: number;
} {
  if (lessons.length === 0) {
    return { status: 'Not Started', completionPercent: 0, completedLessons: 0 };
  }

  const completedLessons = lessons.filter((l) => l.status === 'Completed').length;
  const anyStarted = lessons.some((l) => l.status !== 'Not Started');
  const totalPct = lessons.reduce((acc, l) => acc + l.completionPercent, 0);
  const completionPercent = clampPercent(totalPct / lessons.length);

  if (completedLessons === lessons.length) {
    return { status: 'Completed', completionPercent: 100, completedLessons };
  }
  if (anyStarted) {
    return { status: 'In Progress', completionPercent, completedLessons };
  }
  return { status: 'Not Started', completionPercent: 0, completedLessons: 0 };
}

export function buildUnitProgress(rawUnit: RawUnitInput): ProgressUnitItem {
  const sortedSubtopics = [...rawUnit.subtopics].sort((a, b) => a.sortOrder - b.sortOrder);
  const formattedLessons = [...rawUnit.lessons]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map(formatLessonWithProgress);

  const subtopics: ProgressSubtopicItem[] = sortedSubtopics.map((st, idx) => {
    const stLessons = formattedLessons.filter((l) => l.subtopicId === st.id);
    const agg = computeSubtopicStatus(stLessons);
    return {
      id: st.id,
      chapterId: st.chapterId,
      subtopicNumber: `${rawUnit.unitNumber}.${idx + 1}`,
      title: st.title,
      description: st.description,
      sortOrder: st.sortOrder,
      totalLessons: stLessons.length,
      completedLessons: agg.completedLessons,
      completionPercent: agg.completionPercent,
      status: agg.status,
      lessons: stLessons,
    };
  });

  // Include any legacy lessons without a subtopicId if subtopics exist, or keep clean count
  const unassignedLessons = formattedLessons.filter(
    (l) => !l.subtopicId || !sortedSubtopics.some((s) => s.id === l.subtopicId)
  );
  if (unassignedLessons.length > 0 && subtopics.length > 0) {
    subtopics[0] = (() => {
      const merged = [...subtopics[0].lessons, ...unassignedLessons].sort(
        (a, b) => a.sortOrder - b.sortOrder
      );
      const agg = computeSubtopicStatus(merged);
      return {
        ...subtopics[0],
        totalLessons: merged.length,
        completedLessons: agg.completedLessons,
        completionPercent: agg.completionPercent,
        status: agg.status,
        lessons: merged,
      };
    })();
  }

  const allUnitLessons = subtopics.flatMap((s) => s.lessons);
  const totalLessons = allUnitLessons.length;
  const completedLessons = allUnitLessons.filter((l) => l.status === 'Completed').length;
  const totalSubtopics = subtopics.length;
  const completedSubtopics = subtopics.filter((s) => s.status === 'Completed').length;

  const completionPercent =
    totalLessons > 0
      ? clampPercent(
          allUnitLessons.reduce((sum, l) => sum + l.completionPercent, 0) / totalLessons
        )
      : 0;

  let status: LearningStatus = 'Not Started';
  if (totalLessons > 0 && completedLessons === totalLessons) {
    status = 'Completed';
  } else if (
    allUnitLessons.some((l) => l.status !== 'Not Started') ||
    subtopics.some((s) => s.status !== 'Not Started')
  ) {
    status = 'In Progress';
  }

  return {
    id: rawUnit.id,
    unitNumber: rawUnit.unitNumber,
    title: rawUnit.title,
    description: rawUnit.description,
    courseId: rawUnit.courseId,
    courseTitle: rawUnit.courseTitle,
    classId: rawUnit.classId,
    className: rawUnit.className,
    gradeNumber: rawUnit.gradeNumber,
    subjectId: rawUnit.subjectId,
    subjectName: rawUnit.subjectName,
    sortOrder: rawUnit.sortOrder,
    totalSubtopics,
    completedSubtopics,
    totalLessons,
    completedLessons,
    completionPercent,
    status,
    subtopics,
    assessments: rawUnit.assessments,
  };
}

export function computeAssessmentPerformance(
  submissions: Array<{ scorePercent: number; passed: boolean }>
): AssessmentPerformanceStats {
  if (submissions.length === 0) {
    return {
      attemptsCount: 0,
      passedCount: 0,
      averageScorePercent: null,
      bestScorePercent: null,
    };
  }
  const sum = submissions.reduce((acc, s) => acc + clampPercent(s.scorePercent), 0);
  const best = submissions.reduce((max, s) => Math.max(max, clampPercent(s.scorePercent)), 0);
  const passedCount = submissions.filter((s) => s.passed).length;

  return {
    attemptsCount: submissions.length,
    passedCount,
    averageScorePercent: clampPercent(sum / submissions.length),
    bestScorePercent: best,
  };
}

export function buildOverallStudentProgress(params: {
  units: ProgressUnitItem[];
  submissions: Array<{ scorePercent: number; passed: boolean }>;
  totalAnswersCount?: number;
}): OverallLearningSummary {
  const { units, submissions, totalAnswersCount = 0 } = params;
  const allLessons = units.flatMap((u) => u.subtopics.flatMap((s) => s.lessons));
  const totalUnits = units.length;
  const completedUnits = units.filter((u) => u.status === 'Completed').length;
  const totalSubtopics = units.reduce((acc, u) => acc + u.totalSubtopics, 0);
  const completedSubtopics = units.reduce((acc, u) => acc + u.completedSubtopics, 0);
  const totalLessons = allLessons.length;
  const completedLessons = allLessons.filter((l) => l.status === 'Completed').length;

  const overallProgressPercent =
    totalLessons > 0
      ? clampPercent(
          allLessons.reduce((acc, l) => acc + l.completionPercent, 0) / totalLessons
        )
      : 0;

  const assessmentStats = computeAssessmentPerformance(submissions);
  const hasLessonActivity = allLessons.some((l) => l.status !== 'Not Started');
  const hasLearningHistory =
    hasLessonActivity || submissions.length > 0 || totalAnswersCount > 0;

  return {
    totalUnits,
    completedUnits,
    totalSubtopics,
    completedSubtopics,
    totalLessons,
    completedLessons,
    overallProgressPercent,
    assessmentStats,
    hasLearningHistory,
  };
}

export function selectContinueLearningLesson(
  units: ProgressUnitItem[]
): {
  lessonId: string;
  lessonTitle: string;
  unitId: string;
  unitTitle: string;
  subtopicId: string | null;
  subtopicTitle: string | null;
  courseTitle: string;
  className: string;
  completionPercent: number;
  lastPositionSeconds: number;
  isResume: boolean;
} | null {
  // 1. Prefer the most recently updated unfinished lesson that was already started
  const startedUnfinished: Array<{
    lesson: ProgressLessonItem;
    unit: ProgressUnitItem;
    subtopic: ProgressSubtopicItem;
    updatedMs: number;
  }> = [];

  for (const unit of units) {
    for (const subtopic of unit.subtopics) {
      for (const lesson of subtopic.lessons) {
        if (lesson.status === 'In Progress') {
          startedUnfinished.push({
            lesson,
            unit,
            subtopic,
            updatedMs: lesson.updatedAt ? new Date(lesson.updatedAt).getTime() : 0,
          });
        }
      }
    }
  }

  if (startedUnfinished.length > 0) {
    startedUnfinished.sort((a, b) => b.updatedMs - a.updatedMs);
    const pick = startedUnfinished[0];
    return {
      lessonId: pick.lesson.id,
      lessonTitle: pick.lesson.title,
      unitId: pick.unit.id,
      unitTitle: pick.unit.title,
      subtopicId: pick.subtopic.id,
      subtopicTitle: pick.subtopic.title,
      courseTitle: pick.unit.courseTitle,
      className: pick.unit.className,
      completionPercent: pick.lesson.completionPercent,
      lastPositionSeconds: pick.lesson.lastPositionSeconds,
      isResume: true,
    };
  }

  // 2. Otherwise pick the first not-started lesson in curriculum order
  for (const unit of units) {
    for (const subtopic of unit.subtopics) {
      const nextLesson = subtopic.lessons.find((l) => l.status === 'Not Started');
      if (nextLesson) {
        return {
          lessonId: nextLesson.id,
          lessonTitle: nextLesson.title,
          unitId: unit.id,
          unitTitle: unit.title,
          subtopicId: subtopic.id,
          subtopicTitle: subtopic.title,
          courseTitle: unit.courseTitle,
          className: unit.className,
          completionPercent: 0,
          lastPositionSeconds: 0,
          isResume: false,
        };
      }
    }
  }

  return null;
}
