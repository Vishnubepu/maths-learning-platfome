import { and, desc, eq, inArray, isNotNull, lte } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  assessments,
  auditLogs,
  chapters,
  classes,
  courses,
  curricula,
  lessons,
  notifications,
  parentStudentLinks,
  payments,
  plans,
  profiles,
  subscriptionEvents,
  subscriptions,
  subtopics,
  videos,
  websiteSettings,
} from '../db/schema.ts';
import {
  createDefaultWebsiteSettingsMap,
  type WebsiteSectionKey,
  type WebsiteSettingsMap,
} from './adminPermissions.ts';
import {
  getActiveSubscribedClassIds,
  hasClassEntitlement,
  isExpiringSoon,
  normalizeSubscriptionStatus,
  resolvePlanPricing,
} from './entitlements.ts';

export const PUBLIC_SAMPLE_COURSE_SLUG = 'sample-interactive-preview';

export async function recordSubscriptionEvent(params: {
  subscriptionId: string;
  eventType: string;
  performedBy?: string | null;
  eventData?: Record<string, unknown>;
}) {
  await db.insert(subscriptionEvents).values({
    subscriptionId: params.subscriptionId,
    eventType: params.eventType,
    performedBy: params.performedBy ?? null,
    eventData: params.eventData ?? {},
  });

  await db
    .insert(auditLogs)
    .values({
      actorId: params.performedBy ?? null,
      action: params.eventType,
      entityType: 'subscription',
      entityId: params.subscriptionId,
      details: params.eventData ?? {},
    })
    .catch(() => {});
}

export async function createUserNotification(params: {
  targetProfileId: string;
  targetRole?: string;
  targetClassNumber?: number | null;
  title: string;
  body: string;
  channel?: string;
  createdBy?: string | null;
  notifyLinkedParents?: boolean;
}) {
  const {
    targetProfileId,
    targetRole = 'student',
    targetClassNumber = null,
    title,
    body,
    channel = 'in_app',
    createdBy = null,
    notifyLinkedParents = true,
  } = params;

  await db.insert(notifications).values({
    targetProfileId,
    targetRole,
    targetClassNumber,
    title,
    body,
    channel,
    createdBy,
  });

  if (notifyLinkedParents && targetRole === 'student') {
    const parentLinks = await db
      .select()
      .from(parentStudentLinks)
      .where(eq(parentStudentLinks.studentId, targetProfileId));

    for (const link of parentLinks) {
      await db.insert(notifications).values({
        targetProfileId: link.parentId,
        targetRole: 'parent',
        targetClassNumber,
        title,
        body,
        channel,
        createdBy,
      });
    }
  }
}

export async function syncExpiredSubscriptions(studentId?: string): Promise<number> {
  const now = new Date();
  const baseCond = and(
    inArray(subscriptions.status, ['ACTIVE', 'active', 'trialing']),
    lte(subscriptions.expiresAt, now),
    isNotNull(subscriptions.classId)
  );
  const whereClause = studentId ? and(baseCond, eq(subscriptions.studentId, studentId)) : baseCond;

  const expiredRows = await db.select().from(subscriptions).where(whereClause);
  if (expiredRows.length === 0) return 0;

  const classIds = Array.from(
    new Set(expiredRows.map((r) => r.classId).filter((id): id is string => Boolean(id)))
  );
  const classRows = classIds.length
    ? await db.select().from(classes).where(inArray(classes.id, classIds))
    : [];
  const classMap = new Map(classRows.map((c) => [c.id, c]));

  for (const sub of expiredRows) {
    await db
      .update(subscriptions)
      .set({ status: 'EXPIRED', updatedAt: now })
      .where(eq(subscriptions.id, sub.id));

    const cls = sub.classId ? classMap.get(sub.classId) : undefined;
    await recordSubscriptionEvent({
      subscriptionId: sub.id,
      eventType: 'SUBSCRIPTION_EXPIRED',
      performedBy: null,
      eventData: {
        classId: sub.classId,
        className: cls?.name ?? null,
        expiredAt: sub.expiresAt.toISOString(),
      },
    });

    await createUserNotification({
      targetProfileId: sub.studentId,
      targetRole: 'student',
      targetClassNumber: cls?.gradeNumber ?? null,
      title: `${cls?.name ?? 'Class'} Subscription Expired`,
      body: `Your ${cls?.name ?? 'Mathematics'} subscription expired on ${sub.expiresAt.toLocaleDateString('en-IN')}. Renew anytime to restore access while keeping all your learning history.`,
    });
  }

  return expiredRows.length;
}

export async function emitExpiringSoonReminders(studentId?: string): Promise<void> {
  const now = new Date();
  const whereClause = studentId
    ? and(eq(subscriptions.studentId, studentId), inArray(subscriptions.status, ['ACTIVE', 'active', 'trialing']))
    : inArray(subscriptions.status, ['ACTIVE', 'active', 'trialing']);

  const activeRows = await db.select().from(subscriptions).where(whereClause);
  const soonRows = activeRows.filter((s) => s.classId && isExpiringSoon(s.expiresAt, now, 5));
  if (soonRows.length === 0) return;

  const subIds = soonRows.map((s) => s.id);
  const existingEvents = await db
    .select()
    .from(subscriptionEvents)
    .where(
      and(
        inArray(subscriptionEvents.subscriptionId, subIds),
        eq(subscriptionEvents.eventType, 'EXPIRING_SOON_REMINDER')
      )
    );
  const alreadyNotified = new Set(existingEvents.map((e) => e.subscriptionId));

  const classIds = Array.from(new Set(soonRows.map((r) => r.classId!)));
  const classRows = await db.select().from(classes).where(inArray(classes.id, classIds));
  const classMap = new Map(classRows.map((c) => [c.id, c]));

  for (const sub of soonRows) {
    if (alreadyNotified.has(sub.id)) continue;
    const cls = sub.classId ? classMap.get(sub.classId) : undefined;
    await recordSubscriptionEvent({
      subscriptionId: sub.id,
      eventType: 'EXPIRING_SOON_REMINDER',
      performedBy: null,
      eventData: { expiresAt: sub.expiresAt.toISOString() },
    });
    await createUserNotification({
      targetProfileId: sub.studentId,
      targetRole: 'student',
      targetClassNumber: cls?.gradeNumber ?? null,
      title: `Renewal Reminder: ${cls?.name ?? 'Class'} Expiring Soon`,
      body: `Your ${cls?.name ?? 'Mathematics'} plan expires on ${sub.expiresAt.toLocaleDateString('en-IN')}. Renew now to avoid interruption.`,
    });
  }
}

export async function getEffectiveSubscriptionsForUser(
  userProfile: typeof profiles.$inferSelect
): Promise<Array<typeof subscriptions.$inferSelect>> {
  if (userProfile.roleName === 'parent') {
    const links = await db
      .select()
      .from(parentStudentLinks)
      .where(eq(parentStudentLinks.parentId, userProfile.id));
    const childIds = links.map((l) => l.studentId);
    if (childIds.length === 0) return [];
    for (const cid of childIds) {
      await syncExpiredSubscriptions(cid);
    }
    return db
      .select()
      .from(subscriptions)
      .where(inArray(subscriptions.studentId, childIds))
      .orderBy(desc(subscriptions.expiresAt));
  }

  await syncExpiredSubscriptions(userProfile.id);
  await emitExpiringSoonReminders(userProfile.id);
  return db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.studentId, userProfile.id))
    .orderBy(desc(subscriptions.expiresAt));
}

export async function getActiveClassIdsForUser(
  userProfile: typeof profiles.$inferSelect
): Promise<Set<string>> {
  const subs = await getEffectiveSubscriptionsForUser(userProfile);
  return getActiveSubscribedClassIds(subs);
}

export function isStaffRole(roleName: string | null | undefined): boolean {
  return roleName === 'super_admin' || roleName === 'admin' || roleName === 'teacher';
}

export async function getWebsiteSettingsMap(): Promise<WebsiteSettingsMap> {
  const defaults = createDefaultWebsiteSettingsMap();
  try {
    const rows = await db.select().from(websiteSettings);
    for (const row of rows) {
      if (row.sectionKey in defaults) {
        defaults[row.sectionKey as WebsiteSectionKey] = Boolean(row.isEnabled);
      }
    }
  } catch {
    // Fallback to enabled defaults before initial table population
  }
  return defaults;
}

export async function isWebsiteSectionEnabled(sectionKey: WebsiteSectionKey): Promise<boolean> {
  const map = await getWebsiteSettingsMap();
  return map[sectionKey] !== false;
}

export async function assertClassAccessForUser(params: {
  userProfile?: typeof profiles.$inferSelect;
  targetClassId: string;
  isPublicSample?: boolean;
  isFreePreviewLesson?: boolean;
}): Promise<{ allowed: boolean; statusCode: 200 | 401 | 403; reason?: string }> {
  const {
    userProfile,
    targetClassId,
    isPublicSample = false,
    isFreePreviewLesson = false,
  } = params;

  if (isPublicSample || isFreePreviewLesson) {
    return { allowed: true, statusCode: 200 };
  }

  if (!userProfile) {
    return {
      allowed: false,
      statusCode: 401,
      reason: 'Please sign in to access class lessons and activities.',
    };
  }

  if (isStaffRole(userProfile.roleName)) {
    return { allowed: true, statusCode: 200 };
  }

  const subs = await getEffectiveSubscriptionsForUser(userProfile);
  const check = hasClassEntitlement({
    roleName: userProfile.roleName,
    subscriptions: subs,
    targetClassId,
    isPublicSample: false,
  });

  if (!check.allowed) {
    return {
      allowed: false,
      statusCode: 403,
      reason: check.reason || 'An active subscription for this class is required.',
    };
  }

  return { allowed: true, statusCode: 200 };
}

export async function resolveLessonHierarchy(lessonId: string) {
  const [lesson] = await db.select().from(lessons).where(eq(lessons.id, lessonId)).limit(1);
  if (!lesson) return null;

  const [chapter] = await db.select().from(chapters).where(eq(chapters.id, lesson.chapterId)).limit(1);
  if (!chapter) return null;

  const [course] = await db.select().from(courses).where(eq(courses.id, chapter.courseId)).limit(1);
  if (!course) return null;

  const [classRows, curriculumRows, subtopicRows, videoRows] = await Promise.all([
    db.select().from(classes).where(eq(classes.id, course.classId)).limit(1),
    db.select().from(curricula).where(eq(curricula.id, course.curriculumId)).limit(1),
    lesson.subtopicId
      ? db.select().from(subtopics).where(eq(subtopics.id, lesson.subtopicId)).limit(1)
      : Promise.resolve([]),
    db.select().from(videos).where(eq(videos.lessonId, lesson.id)).limit(1),
  ]);

  return {
    lesson,
    subtopic: subtopicRows[0] ?? null,
    chapter,
    course,
    curriculum: curriculumRows[0] ?? null,
    classInfo: classRows[0] ?? null,
    video: videoRows[0] ?? null,
    isPublicSample: course.slug === PUBLIC_SAMPLE_COURSE_SLUG,
  };
}

export async function resolveAssessmentHierarchy(assessmentId: string) {
  const [assessment] = await db
    .select()
    .from(assessments)
    .where(eq(assessments.id, assessmentId))
    .limit(1);
  if (!assessment) return null;

  const [chapter] = await db
    .select()
    .from(chapters)
    .where(eq(chapters.id, assessment.chapterId))
    .limit(1);
  const [classInfo] = await db
    .select()
    .from(classes)
    .where(eq(classes.id, assessment.classId))
    .limit(1);

  const [course] = chapter
    ? await db.select().from(courses).where(eq(courses.id, chapter.courseId)).limit(1)
    : [];
  const [curriculum] = course
    ? await db.select().from(curricula).where(eq(curricula.id, course.curriculumId)).limit(1)
    : [];

  return {
    assessment,
    chapter: chapter ?? null,
    course: course ?? null,
    curriculum: curriculum ?? null,
    classInfo: classInfo ?? null,
  };
}

export async function activatePaidSubscriptionIdempotently(params: {
  paymentId: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  webhookEventId?: string;
  actorId?: string | null;
}) {
  const now = new Date();
  const [paymentRow] = await db
    .select()
    .from(payments)
    .where(eq(payments.id, params.paymentId))
    .limit(1);

  if (!paymentRow) {
    throw new Error('Payment record not found.');
  }

  // Idempotent guard: already verified & linked to a subscription
  if (paymentRow.status === 'PAID' && paymentRow.subscriptionId) {
    const [existingSub] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.id, paymentRow.subscriptionId))
      .limit(1);
    const [plan] = await db.select().from(plans).where(eq(plans.id, paymentRow.planId)).limit(1);
    return {
      alreadyProcessed: true,
      payment: paymentRow,
      subscription: existingSub ?? null,
      plan: plan ?? null,
    };
  }

  const [plan] = await db.select().from(plans).where(eq(plans.id, paymentRow.planId)).limit(1);
  if (!plan) {
    throw new Error('Subscription plan not found.');
  }

  const targetClassId = paymentRow.classId ?? plan.classId;
  if (!targetClassId) {
    throw new Error('Plan is missing its associated class.');
  }

  const [classInfo] = await db.select().from(classes).where(eq(classes.id, targetClassId)).limit(1);
  const pricing = resolvePlanPricing(plan, paymentRow.billingInterval);

  // Check for an existing ACTIVE subscription for THIS specific (studentId, classId) only
  const existingClassSubs = await db
    .select()
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.studentId, paymentRow.studentId),
        eq(subscriptions.classId, targetClassId)
      )
    )
    .orderBy(desc(subscriptions.expiresAt));

  const activeExisting = existingClassSubs.find(
    (s) =>
      normalizeSubscriptionStatus(s.status) === 'ACTIVE' &&
      new Date(s.expiresAt).getTime() > now.getTime()
  );

  let activeSubscription: typeof subscriptions.$inferSelect;
  let eventType = 'SUBSCRIPTION_ACTIVATED';

  if (activeExisting) {
    // Extend ONLY this class's subscription without altering any other class subscriptions
    const baseMs = Math.max(now.getTime(), new Date(activeExisting.expiresAt).getTime());
    const extendedExpiry = new Date(baseMs + pricing.durationDays * 86400_000);
    const [updatedSub] = await db
      .update(subscriptions)
      .set({
        planId: plan.id,
        status: 'ACTIVE',
        billingInterval: pricing.billingInterval,
        isTrial: false,
        paymentId: paymentRow.id,
        expiresAt: extendedExpiry,
        updatedAt: now,
      })
      .where(eq(subscriptions.id, activeExisting.id))
      .returning();
    activeSubscription = updatedSub;
    eventType = 'SUBSCRIPTION_RENEWED';
  } else {
    const expiresAt = new Date(now.getTime() + pricing.durationDays * 86400_000);
    const [createdSub] = await db
      .insert(subscriptions)
      .values({
        studentId: paymentRow.studentId,
        classId: targetClassId,
        planId: plan.id,
        status: 'ACTIVE',
        billingInterval: pricing.billingInterval,
        isTrial: pricing.isTrial,
        isComplimentary: false,
        paymentId: paymentRow.id,
        startsAt: now,
        expiresAt,
        autoRenew: pricing.billingInterval === 'monthly',
        updatedAt: now,
      })
      .returning();
    activeSubscription = createdSub;
  }

  const [updatedPayment] = await db
    .update(payments)
    .set({
      status: 'PAID',
      classId: targetClassId,
      subscriptionId: activeSubscription.id,
      razorpayPaymentId: params.razorpayPaymentId ?? paymentRow.razorpayPaymentId,
      razorpaySignature: params.razorpaySignature ?? paymentRow.razorpaySignature,
      webhookEventId: params.webhookEventId ?? paymentRow.webhookEventId,
      verifiedAt: now,
      updatedAt: now,
    })
    .where(eq(payments.id, paymentRow.id))
    .returning();

  await recordSubscriptionEvent({
    subscriptionId: activeSubscription.id,
    eventType,
    performedBy: params.actorId ?? paymentRow.studentId,
    eventData: {
      paymentId: updatedPayment.id,
      razorpayOrderId: updatedPayment.razorpayOrderId,
      razorpayPaymentId: updatedPayment.razorpayPaymentId,
      classId: targetClassId,
      className: classInfo?.name ?? null,
      billingInterval: pricing.billingInterval,
      amountInr: updatedPayment.amountInr,
      expiresAt: activeSubscription.expiresAt.toISOString(),
    },
  });

  await createUserNotification({
    targetProfileId: paymentRow.studentId,
    targetRole: 'student',
    targetClassNumber: classInfo?.gradeNumber ?? null,
    title: `${classInfo?.name ?? 'Class'} Subscription Activated`,
    body: `Payment ₹${updatedPayment.amountInr} verified (Receipt ${updatedPayment.receiptNumber || updatedPayment.razorpayOrderId}). Your ${classInfo?.name ?? ''} Mathematics access is active until ${activeSubscription.expiresAt.toLocaleDateString('en-IN')}.`,
    createdBy: params.actorId ?? null,
  });

  return {
    alreadyProcessed: false,
    payment: updatedPayment,
    subscription: activeSubscription,
    plan,
    classInfo: classInfo ?? null,
  };
}
