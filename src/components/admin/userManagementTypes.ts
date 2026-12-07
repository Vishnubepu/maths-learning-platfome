import type { CategoryCountSummary, StudentSubscriptionSummary } from '../../utils/userManagementRules';

export interface DirectoryCurriculum {
  id: string;
  code: string;
  name: string;
  description: string;
  isActive: boolean;
}

export interface DirectoryClass {
  id: string;
  gradeNumber: number;
  name: string;
  ageBand: string;
  description: string;
  isActive: boolean;
}

export interface DirectoryCourse {
  id: string;
  title: string;
  classId: string;
  curriculumId: string;
  className: string | null;
  curriculumName: string | null;
}

export interface DirectoryPlan {
  id: string;
  classId: string | null;
  code: string;
  name: string;
  description: string;
  billingCycle: string;
  billingInterval: string;
  priceInr: number;
  monthlyPriceInr: number | null;
  quarterlyPriceInr: number | null;
  annualPriceInr: number | null;
  durationDays: number;
  trialDays: number;
  isActive: boolean;
}

export interface DirectorySubscription {
  id: string;
  studentId: string;
  classId: string | null;
  className: string | null;
  planId: string;
  status: string;
  billingInterval: string;
  isTrial: boolean;
  isComplimentary: boolean;
  paymentId: string | null;
  notes: string | null;
  startsAt: string;
  expiresAt: string;
  autoRenew: boolean;
}

export interface DirectoryRole {
  id: string;
  name: string;
  description: string;
  permissions: string[];
}

export interface DirectoryAdminCategory {
  id: string;
  name: string;
  description: string;
  permissions: string[];
}

export interface DirectoryTeacherAssignment {
  id: string;
  teacherId: string;
  courseId: string;
  classId: string | null;
  courseTitle: string;
  className: string | null;
}

export interface DirectoryPayment {
  id: string;
  studentId: string;
  planId: string;
  classId: string | null;
  subscriptionId: string | null;
  amountInr: number;
  currency: string;
  status: string;
  receiptNumber: string | null;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  createdAt: string;
}

export interface DirectoryAuditLog {
  id: string;
  actorId: string | null;
  actorName: string;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  details: Record<string, unknown> | null;
  createdAt: string;
}

export interface DirectoryUser {
  id: string;
  uid: string;
  email: string;
  phone: string | null;
  parentContact: string | null;
  fullName: string;
  roleId: string | null;
  roleName: string;
  adminCategoryId: string | null;
  classNumber: number | null;
  selectedClassId: string | null;
  curriculumId: string | null;
  curriculumName: string | null;
  curriculumCode: string | null;
  className: string | null;
  isActive: boolean;
  createdAt: string;
  xp: { totalXp: number; currentLevel: number; streakDays: number } | null;
  subscription: DirectorySubscription | null;
  subscriptions: DirectorySubscription[];
}

export interface EnrichedDirectoryStudent extends DirectoryUser {
  subscriptionSummary: StudentSubscriptionSummary;
}

export interface UsersDirectoryPayload {
  users: DirectoryUser[];
  curricula: DirectoryCurriculum[];
  classes: DirectoryClass[];
  courses: DirectoryCourse[];
  plans: DirectoryPlan[];
  subscriptions: DirectorySubscription[];
  roles: DirectoryRole[];
  adminCategories: DirectoryAdminCategory[];
  teacherAssignments: DirectoryTeacherAssignment[];
  payments: DirectoryPayment[];
  recentLogs: DirectoryAuditLog[];
  summary: Record<'students' | 'faculty' | 'admins', CategoryCountSummary>;
}
