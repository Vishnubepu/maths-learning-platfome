export interface BaseUser {
  id: string;
  fullName: string;
  email: string;
  roleName: string;
  isActive: boolean;
  classNumber?: number | null;
  selectedClassId?: string | null;
  curriculumId?: string | null;
  phone?: string | null;
  parentContact?: string | null;
}

export interface BaseSubscription {
  id: string;
  studentId: string;
  classId?: string | null;
  planId: string;
  status: string;
  billingInterval?: string;
  isTrial?: boolean;
  isComplimentary?: boolean;
  paymentId?: string | null;
  notes?: string | null;
  startsAt: string | Date;
  expiresAt: string | Date;
  autoRenew?: boolean;
}

export interface CategoryCountSummary {
  category: 'students' | 'faculty' | 'admins';
  title: string;
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  description: string;
}

export type SubscriptionFilterTab =
  | 'all'
  | 'active'
  | 'expired'
  | 'not_subscribed'
  | 'pending'
  | 'suspended';

export interface StudentSubscriptionSummary {
  hasSubscription: boolean;
  status: 'ACTIVE' | 'EXPIRED' | 'NOT_SUBSCRIBED' | 'PENDING' | 'SUSPENDED' | 'CANCELLED' | 'REFUNDED';
  planId: string | null;
  planName: string;
  startsAt: string | null;
  expiresAt: string | null;
  isComplimentary: boolean;
  billingInterval: string;
  paymentStatus: 'PAID' | 'COMPLIMENTARY' | 'PENDING' | 'REFUNDED' | 'NO_RECORD';
  subscriptionId: string | null;
  notes?: string | null;
}

export interface EnrichedStudentRow extends BaseUser {
  subscriptionSummary: StudentSubscriptionSummary;
  curriculumName?: string | null;
  className?: string | null;
}

/**
 * Normalizes subscription status string safely.
 */
export function normalizeStatus(raw: string | null | undefined): string {
  if (!raw) return 'NOT_SUBSCRIBED';
  const upper = raw.trim().toUpperCase();
  if (upper === 'TRIALING') return 'ACTIVE';
  return upper;
}

/**
 * Calculates dashboard cards summary for Students, Faculty, and Admins.
 */
export function calculateCategoryCounts(users: BaseUser[]): Record<'students' | 'faculty' | 'admins', CategoryCountSummary> {
  let studentTotal = 0;
  let studentActive = 0;
  let facultyTotal = 0;
  let facultyActive = 0;
  let adminTotal = 0;
  let adminActive = 0;

  for (const u of users) {
    const role = (u.roleName || '').toLowerCase();
    const isActive = Boolean(u.isActive);

    if (role === 'student') {
      studentTotal++;
      if (isActive) studentActive++;
    } else if (role === 'teacher' || role === 'faculty') {
      facultyTotal++;
      if (isActive) facultyActive++;
    } else if (role === 'super_admin' || role === 'admin' || role.includes('admin')) {
      adminTotal++;
      if (isActive) adminActive++;
    }
  }

  return {
    students: {
      category: 'students',
      title: 'Students',
      totalUsers: studentTotal,
      activeUsers: studentActive,
      inactiveUsers: studentTotal - studentActive,
      description: 'Learners enrolled across CBSE, Kerala State, and ICSE curricula.',
    },
    faculty: {
      category: 'faculty',
      title: 'Faculty & Teachers',
      totalUsers: facultyTotal,
      activeUsers: facultyActive,
      inactiveUsers: facultyTotal - facultyActive,
      description: 'Educators managing class syllabi, chapters, and student evaluations.',
    },
    admins: {
      category: 'admins',
      title: 'Administrators & Staff',
      totalUsers: adminTotal,
      activeUsers: adminActive,
      inactiveUsers: adminTotal - adminActive,
      description: 'Super Admins, content creators, and subscription coordinators.',
    },
  };
}

/**
 * Determines a student's effective subscription summary for a specific class.
 */
export function resolveStudentSubscriptionSummary(
  studentId: string,
  classId: string,
  subscriptions: BaseSubscription[],
  planMap: Map<string, { id: string; name: string }>,
  now: Date = new Date()
): StudentSubscriptionSummary {
  // Find all subscriptions matching this student and this target class
  const classSubs = subscriptions
    .filter((s) => s.studentId === studentId && (!s.classId || s.classId === classId))
    .sort((a, b) => new Date(b.expiresAt).getTime() - new Date(a.expiresAt).getTime());

  if (classSubs.length === 0) {
    return {
      hasSubscription: false,
      status: 'NOT_SUBSCRIBED',
      planId: null,
      planName: 'None',
      startsAt: null,
      expiresAt: null,
      isComplimentary: false,
      billingInterval: 'none',
      paymentStatus: 'NO_RECORD',
      subscriptionId: null,
    };
  }

  // Find the primary subscription: prefer ACTIVE unexpired, then latest
  const activeUnexpired = classSubs.find((s) => {
    const st = normalizeStatus(s.status);
    const expTime = new Date(s.expiresAt).getTime();
    return st === 'ACTIVE' && expTime > now.getTime();
  });

  const chosen = activeUnexpired || classSubs[0];
  const expTime = new Date(chosen.expiresAt).getTime();
  let status: StudentSubscriptionSummary['status'] = 'NOT_SUBSCRIBED';

  const rawStatus = normalizeStatus(chosen.status);
  if (rawStatus === 'ACTIVE') {
    status = expTime > now.getTime() ? 'ACTIVE' : 'EXPIRED';
  } else if (rawStatus === 'EXPIRED') {
    status = 'EXPIRED';
  } else if (rawStatus === 'SUSPENDED') {
    status = 'SUSPENDED';
  } else if (rawStatus === 'PENDING') {
    status = 'PENDING';
  } else if (rawStatus === 'CANCELLED') {
    status = 'CANCELLED';
  } else if (rawStatus === 'REFUNDED') {
    status = 'REFUNDED';
  }

  const plan = planMap.get(chosen.planId);
  const planName = plan?.name || (chosen.isComplimentary ? 'Complimentary Access' : 'Class Plan');

  let paymentStatus: StudentSubscriptionSummary['paymentStatus'] = 'NO_RECORD';
  if (chosen.isComplimentary) {
    paymentStatus = 'COMPLIMENTARY';
  } else if (status === 'ACTIVE' || status === 'EXPIRED') {
    paymentStatus = 'PAID';
  } else if (status === 'PENDING') {
    paymentStatus = 'PENDING';
  } else if (status === 'REFUNDED') {
    paymentStatus = 'REFUNDED';
  }

  return {
    hasSubscription: true,
    status,
    planId: chosen.planId,
    planName,
    startsAt: chosen.startsAt ? new Date(chosen.startsAt).toISOString() : null,
    expiresAt: chosen.expiresAt ? new Date(chosen.expiresAt).toISOString() : null,
    isComplimentary: Boolean(chosen.isComplimentary),
    billingInterval: chosen.billingInterval || 'monthly',
    paymentStatus,
    subscriptionId: chosen.id,
    notes: chosen.notes || null,
  };
}

/**
 * Calculates curriculum-level stats: total registered students, active, expired, not subscribed.
 */
export function calculateCurriculumStudentStats(
  curriculumId: string,
  students: BaseUser[],
  subscriptions: BaseSubscription[],
  now: Date = new Date()
) {
  const curriculumStudents = students.filter(
    (s) => s.roleName === 'student' && s.curriculumId === curriculumId
  );

  let activeCount = 0;
  let expiredCount = 0;
  let pendingCount = 0;
  let suspendedCount = 0;
  let notSubscribedCount = 0;

  for (const st of curriculumStudents) {
    // Check if student has at least one active subscription
    const userSubs = subscriptions.filter((s) => s.studentId === st.id);
    const hasActive = userSubs.some((s) => {
      return (
        normalizeStatus(s.status) === 'ACTIVE' &&
        new Date(s.expiresAt).getTime() > now.getTime()
      );
    });

    if (hasActive) {
      activeCount++;
      continue;
    }

    const hasSuspended = userSubs.some((s) => normalizeStatus(s.status) === 'SUSPENDED');
    if (hasSuspended) {
      suspendedCount++;
      continue;
    }

    const hasPending = userSubs.some((s) => normalizeStatus(s.status) === 'PENDING');
    if (hasPending) {
      pendingCount++;
      continue;
    }

    const hasExpired = userSubs.some(
      (s) =>
        normalizeStatus(s.status) === 'EXPIRED' ||
        (normalizeStatus(s.status) === 'ACTIVE' && new Date(s.expiresAt).getTime() <= now.getTime())
    );
    if (hasExpired) {
      expiredCount++;
      continue;
    }

    notSubscribedCount++;
  }

  return {
    totalStudents: curriculumStudents.length,
    activeSubscribers: activeCount,
    expiredSubscribers: expiredCount,
    pendingSubscribers: pendingCount,
    suspendedSubscribers: suspendedCount,
    notSubscribed: notSubscribedCount,
  };
}

/**
 * Calculates class-level stats for a given curriculum and class.
 */
export function calculateClassStudentStats(
  classId: string,
  gradeNumber: number,
  curriculumId: string,
  students: BaseUser[],
  subscriptions: BaseSubscription[],
  now: Date = new Date()
) {
  // A student belongs to this class if their selectedClassId matches or classNumber matches
  const classStudents = students.filter((s) => {
    if (s.roleName !== 'student') return false;
    if (s.curriculumId && s.curriculumId !== curriculumId) return false;
    if (s.selectedClassId) return s.selectedClassId === classId;
    return s.classNumber === gradeNumber;
  });

  let activeCount = 0;
  let expiredCount = 0;
  let pendingCount = 0;
  let suspendedCount = 0;
  let notSubscribedCount = 0;

  for (const st of classStudents) {
    // Look up this student's subscription specifically for this class
    const sub = subscriptions
      .filter((s) => s.studentId === st.id && (!s.classId || s.classId === classId))
      .sort((a, b) => new Date(b.expiresAt).getTime() - new Date(a.expiresAt).getTime())[0];

    if (!sub) {
      notSubscribedCount++;
      continue;
    }

    const norm = normalizeStatus(sub.status);
    const expTime = new Date(sub.expiresAt).getTime();

    if (norm === 'ACTIVE') {
      if (expTime > now.getTime()) {
        activeCount++;
      } else {
        expiredCount++;
      }
    } else if (norm === 'EXPIRED') {
      expiredCount++;
    } else if (norm === 'SUSPENDED') {
      suspendedCount++;
    } else if (norm === 'PENDING') {
      pendingCount++;
    } else {
      notSubscribedCount++;
    }
  }

  return {
    totalStudents: classStudents.length,
    activeSubscribers: activeCount,
    expiredSubscribers: expiredCount,
    pendingSubscribers: pendingCount,
    suspendedSubscribers: suspendedCount,
    notSubscribed: notSubscribedCount,
  };
}

/**
 * Filter students according to the selected subscription tab.
 */
export function filterStudentsByStatus<T extends { subscriptionSummary: StudentSubscriptionSummary }>(
  students: T[],
  filter: SubscriptionFilterTab
): T[] {
  if (filter === 'all') return students;

  return students.filter((s) => {
    const st = s.subscriptionSummary.status;
    switch (filter) {
      case 'active':
        return st === 'ACTIVE';
      case 'expired':
        return st === 'EXPIRED';
      case 'not_subscribed':
        return st === 'NOT_SUBSCRIBED';
      case 'pending':
        return st === 'PENDING';
      case 'suspended':
        return st === 'SUSPENDED';
      default:
        return true;
    }
  });
}

/**
 * Form validator for creating or editing students.
 */
export function validateStudentInput(input: {
  fullName?: string;
  email?: string;
  curriculumId?: string;
  classId?: string;
}): { isValid: boolean; error?: string } {
  if (!input.fullName || input.fullName.trim().length < 2) {
    return { isValid: false, error: 'Student full name must be at least 2 characters.' };
  }
  if (!input.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    return { isValid: false, error: 'A valid email address is required.' };
  }
  if (!input.curriculumId) {
    return { isValid: false, error: 'Please select a curriculum.' };
  }
  if (!input.classId) {
    return { isValid: false, error: 'Please select an assigned class.' };
  }
  return { isValid: true };
}

/**
 * Form validator for adding or editing subscriptions.
 */
export function validateSubscriptionInput(input: {
  studentId?: string;
  classId?: string;
  planId?: string;
  durationDays?: number;
}): { isValid: boolean; error?: string } {
  if (!input.studentId) return { isValid: false, error: 'Student is required.' };
  if (!input.classId) return { isValid: false, error: 'Class is required.' };
  if (!input.planId) return { isValid: false, error: 'Plan is required.' };
  if (typeof input.durationDays !== 'number' || input.durationDays <= 0) {
    return { isValid: false, error: 'Duration days must be a positive integer.' };
  }
  return { isValid: true };
}
