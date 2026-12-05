import type {
  OverallLearningSummary,
  ProgressAssessmentSummary,
  ProgressSubjectGroup,
  ProgressSubtopicItem,
  ProgressUnitItem,
} from '../../utils/studentProgress';

export interface DashboardSubscription {
  id: string;
  classId: string | null;
  status: string;
  billingInterval: string;
  isTrial: boolean;
  isComplimentary: boolean;
  expiresAt: string;
  daysRemaining: number;
  expiringSoon: boolean;
  classInfo: { id: string; gradeNumber: number; name: string } | null;
  plan: { id: string; name: string } | null;
}

export interface DashboardPayment {
  id: string;
  amountInr: number;
  billingInterval: string;
  status: string;
  receiptNumber: string | null;
  razorpayOrderId: string | null;
  createdAt: string;
  classInfo: { gradeNumber: number; name: string } | null;
  plan: { name: string } | null;
}

export interface ContinueLessonSummary {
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
}

export interface StudentDashboardPayload {
  continueLesson: ContinueLessonSummary | null;
  subjects: ProgressSubjectGroup[];
  units: ProgressUnitItem[];
  progressSummary: OverallLearningSummary;
  subscriptions: DashboardSubscription[];
  activeClassIds: string[];
  classes: Array<{
    id: string;
    gradeNumber: number;
    name: string;
    description: string;
    ageBand: string;
  }>;
  selectedClassInfo: { id: string; gradeNumber: number; name: string } | null;
  selectedClassHasActiveSub: boolean;
  emptyStateMessage: string | null;
  payments: DashboardPayment[];
}

export interface ActiveAssessmentModal {
  assessment: {
    id: string;
    title: string;
    description: string;
    passingPercent: number;
    questions: Array<{ id: string; prompt: string; options: string[] }>;
  };
  classInfo: { gradeNumber: number; name: string } | null;
  chapter: { title: string } | null;
}

export interface UnitDetailResponse {
  unit: ProgressUnitItem;
  course: { id: string; title: string; slug: string };
  classInfo: { id: string; gradeNumber: number; name: string } | null;
  subject: { id: string; name: string } | null;
}

export interface SubtopicDetailResponse {
  subtopic: ProgressSubtopicItem;
  unit: {
    id: string;
    unitNumber: number;
    title: string;
    description: string;
    completionPercent: number;
    status: 'Not Started' | 'In Progress' | 'Completed';
  };
  assessments: ProgressAssessmentSummary[];
  course: { id: string; title: string; slug: string };
  classInfo: { id: string; gradeNumber: number; name: string } | null;
  subject: { id: string; name: string } | null;
}
