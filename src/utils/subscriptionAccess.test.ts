import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { and, eq, inArray, ne } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  assessments,
  chapters,
  classes,
  courses,
  lessonProgress,
  lessons,
  notifications,
  plans,
  profiles,
  subscriptions,
  subtopics,
} from '../db/schema.ts';
import { signSessionToken } from '../middleware/auth.ts';
import { createApp } from '../../server.ts';
import {
  getActiveSubscribedClassIds,
  hasClassEntitlement,
  isSubscriptionActive,
  normalizeSubscriptionStatus,
  resolvePlanPricing,
  signPlaybackToken,
  verifyPlaybackToken,
} from './entitlements.ts';
import {
  computeRazorpayPaymentSignature,
  computeRazorpayWebhookSignature,
  getRazorpayConfig,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from './razorpay.ts';

// ---------------------------------------------------------------------------
// 1. PURE UNIT TESTS: ENTITLEMENTS, PRICING & CRYPTO SIGNATURES
// ---------------------------------------------------------------------------
test('normalizeSubscriptionStatus & isSubscriptionActive handle lifecycle states accurately', () => {
  const future = new Date(Date.now() + 86400_000 * 10);
  const past = new Date(Date.now() - 86400_000);

  assert.equal(normalizeSubscriptionStatus('trialing'), 'ACTIVE');
  assert.equal(normalizeSubscriptionStatus('ACTIVE'), 'ACTIVE');
  assert.equal(normalizeSubscriptionStatus('canceled'), 'CANCELLED');
  assert.equal(normalizeSubscriptionStatus('suspended'), 'SUSPENDED');

  assert.equal(
    isSubscriptionActive({ studentId: 's1', classId: 'c5', status: 'ACTIVE', startsAt: new Date(), expiresAt: future }),
    true
  );
  assert.equal(
    isSubscriptionActive({ studentId: 's1', classId: 'c5', status: 'ACTIVE', startsAt: past, expiresAt: past }),
    false
  );
  assert.equal(
    isSubscriptionActive({ studentId: 's1', classId: 'c5', status: 'SUSPENDED', startsAt: new Date(), expiresAt: future }),
    false
  );
  assert.equal(
    isSubscriptionActive({ studentId: 's1', classId: null, status: 'ACTIVE', startsAt: new Date(), expiresAt: future }),
    false
  );
});

test('hasClassEntitlement strictly isolates subscriptions per classId', () => {
  const future = new Date(Date.now() + 86400_000 * 15);
  const past = new Date(Date.now() - 86400_000);
  const subs = [
    { studentId: 's1', classId: 'class-5', status: 'ACTIVE', startsAt: new Date(), expiresAt: future },
    { studentId: 's1', classId: 'class-4', status: 'EXPIRED', startsAt: past, expiresAt: past },
    { studentId: 's1', classId: 'class-7', status: 'SUSPENDED', startsAt: new Date(), expiresAt: future },
  ];

  assert.deepEqual(Array.from(getActiveSubscribedClassIds(subs)), ['class-5']);
  assert.equal(
    hasClassEntitlement({ roleName: 'student', subscriptions: subs, targetClassId: 'class-5' }).allowed,
    true
  );
  assert.equal(
    hasClassEntitlement({ roleName: 'student', subscriptions: subs, targetClassId: 'class-6' }).allowed,
    false
  );
  const expiredCheck = hasClassEntitlement({ roleName: 'student', subscriptions: subs, targetClassId: 'class-4' });
  assert.equal(expiredCheck.allowed, false);
  assert.match(expiredCheck.reason || '', /expired/i);

  const suspendedCheck = hasClassEntitlement({ roleName: 'student', subscriptions: subs, targetClassId: 'class-7' });
  assert.equal(suspendedCheck.allowed, false);

  // Public sample and admin/teacher bypass
  assert.equal(
    hasClassEntitlement({ roleName: 'student', subscriptions: [], targetClassId: 'class-6', isPublicSample: true }).allowed,
    true
  );
  assert.equal(
    hasClassEntitlement({ roleName: 'super_admin', subscriptions: [], targetClassId: 'class-6' }).allowed,
    true
  );
});

test('resolvePlanPricing resolves configured billing intervals and rejects invalid ones', () => {
  const plan = {
    id: 'p5',
    classId: 'c5',
    name: 'Class 5 Plan',
    priceInr: 499,
    monthlyPriceInr: 499,
    quarterlyPriceInr: 1299,
    annualPriceInr: 3999,
    durationDays: 30,
    trialDays: 7,
    isActive: true,
  };

  assert.deepEqual(resolvePlanPricing(plan, 'monthly'), {
    billingInterval: 'monthly',
    amountInr: 499,
    durationDays: 30,
    isTrial: false,
  });
  assert.deepEqual(resolvePlanPricing(plan, 'quarterly'), {
    billingInterval: 'quarterly',
    amountInr: 1299,
    durationDays: 90,
    isTrial: false,
  });
  assert.deepEqual(resolvePlanPricing(plan, 'annual'), {
    billingInterval: 'annual',
    amountInr: 3999,
    durationDays: 365,
    isTrial: false,
  });
  assert.deepEqual(resolvePlanPricing(plan, 'trial'), {
    billingInterval: 'trial',
    amountInr: 0,
    durationDays: 7,
    isTrial: true,
  });

  assert.throws(() => resolvePlanPricing({ ...plan, isActive: false }, 'monthly'), /inactive/i);
  assert.throws(() => resolvePlanPricing({ ...plan, trialDays: 0 }, 'trial'), /not available/i);
  assert.throws(() => resolvePlanPricing({ ...plan, quarterlyPriceInr: null }, 'quarterly'), /not configured/i);
});

test('signPlaybackToken & verifyPlaybackToken enforce lesson scoping and expiry', () => {
  const secret = 'test-playback-secret-123456';
  const token = signPlaybackToken({ userId: 'u1', lessonId: 'lesson-5', classId: 'class-5' }, secret, 60_000);

  const valid = verifyPlaybackToken(token, secret, 'lesson-5');
  assert.ok(valid);
  assert.equal(valid?.userId, 'u1');

  assert.equal(verifyPlaybackToken(token, secret, 'lesson-6'), null);
  assert.equal(verifyPlaybackToken(`${token}x`, secret, 'lesson-5'), null);

  const expiredToken = signPlaybackToken({ userId: 'u1', lessonId: 'lesson-5', classId: 'class-5' }, secret, -1000);
  assert.equal(verifyPlaybackToken(expiredToken, secret, 'lesson-5'), null);
});

test('Razorpay payment and webhook HMAC verification accept valid signatures and reject tampering', () => {
  const secret = 'rzp_test_secret_abc';
  const orderId = 'order_123';
  const paymentId = 'pay_456';
  const sig = computeRazorpayPaymentSignature(orderId, paymentId, secret);
  assert.equal(verifyRazorpayPaymentSignature(orderId, paymentId, sig, secret), true);
  assert.equal(verifyRazorpayPaymentSignature(orderId, 'pay_tampered', sig, secret), false);

  const webhookBody = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { order_id: orderId } } } });
  const whSig = computeRazorpayWebhookSignature(webhookBody, secret);
  assert.equal(verifyRazorpayWebhookSignature(webhookBody, whSig, secret), true);
  assert.equal(verifyRazorpayWebhookSignature(webhookBody, 'bad_sig', secret), false);
});

// ---------------------------------------------------------------------------
// 2. END-TO-END HTTP + DATABASE ACCESS CONTROL INTEGRATION TESTS
// ---------------------------------------------------------------------------
let server: http.Server;
let baseUrl = '';
const createdUserIds: string[] = [];
let originalClass5Plan: {
  id: string;
  priceInr: number;
  monthlyPriceInr: number | null;
  quarterlyPriceInr: number | null;
  annualPriceInr: number | null;
} | null = null;

interface SeedRefs {
  adminToken: string;
  curriculumId: string;
  classByGrade: Map<number, { id: string; name: string }>;
  planByGrade: Map<number, { id: string; monthlyPriceInr: number | null; priceInr: number }>;
  contentByGrade: Map<
    number,
    { courseId: string; chapterId: string; subtopicId: string | null; lessonId: string; assessmentId: string | null }
  >;
}

let refs: SeedRefs;

async function apiReq<T = any>(
  method: string,
  pathStr: string,
  options: { token?: string; body?: unknown; headers?: Record<string, string> } = {}
): Promise<{ status: number; data: T; text: string }> {
  const headers: Record<string, string> = {
    ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    ...(options.headers || {}),
  };
  const res = await fetch(`${baseUrl}${pathStr}`, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let data = {} as T;
  try {
    data = text ? (JSON.parse(text) as T) : ({} as T);
  } catch {
    data = {} as T;
  }
  return { status: res.status, data, text };
}

before(async () => {
  const app = await createApp({ attachFrontend: false });
  server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  baseUrl = `http://127.0.0.1:${addr.port}`;

  // Trigger lazy database seeding via public catalog
  const catalogRes = await apiReq<{
    curricula: Array<{ id: string }>;
    classes: Array<{ id: string; gradeNumber: number; name: string }>;
    plans: Array<{ id: string; classId: string; monthlyPriceInr: number | null; quarterlyPriceInr: number | null; annualPriceInr: number | null; priceInr: number }>;
  }>('GET', '/api/public/catalog');
  assert.equal(catalogRes.status, 200);

  const [adminProfile] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.roleName, 'super_admin'))
    .limit(1);
  assert.ok(adminProfile, 'Super admin seeded profile should exist');

  const adminToken = signSessionToken({
    profileId: adminProfile.id,
    uid: adminProfile.uid,
    email: adminProfile.email,
    roleName: adminProfile.roleName,
  });

  const classByGrade = new Map<number, { id: string; name: string }>();
  for (const cls of catalogRes.data.classes) {
    classByGrade.set(cls.gradeNumber, { id: cls.id, name: cls.name });
  }

  const planByGrade = new Map<number, { id: string; monthlyPriceInr: number | null; priceInr: number }>();
  for (const p of catalogRes.data.plans) {
    const cls = catalogRes.data.classes.find((c) => c.id === p.classId);
    if (cls) {
      planByGrade.set(cls.gradeNumber, p);
      if (cls.gradeNumber === 5) {
        originalClass5Plan = {
          id: p.id,
          priceInr: p.priceInr,
          monthlyPriceInr: p.monthlyPriceInr,
          quarterlyPriceInr: p.quarterlyPriceInr,
          annualPriceInr: p.annualPriceInr,
        };
      }
    }
  }

  const contentByGrade = new Map<
    number,
    { courseId: string; chapterId: string; subtopicId: string | null; lessonId: string; assessmentId: string | null }
  >();
  for (const grade of [4, 5, 6, 7]) {
    const cls = classByGrade.get(grade);
    assert.ok(cls, `Class ${grade} should exist`);
    const [crs] = await db
      .select()
      .from(courses)
      .where(and(eq(courses.classId, cls.id), eq(courses.isPublished, true), ne(courses.slug, 'sample-interactive-preview')))
      .limit(1);
    assert.ok(crs, `Course for Class ${grade} should exist`);
    const [ch] = await db.select().from(chapters).where(eq(chapters.courseId, crs.id)).limit(1);
    assert.ok(ch, `Chapter for Class ${grade} should exist`);
    const [st] = await db.select().from(subtopics).where(eq(subtopics.chapterId, ch.id)).limit(1);
    const [lsn] = await db.select().from(lessons).where(eq(lessons.chapterId, ch.id)).limit(1);
    assert.ok(lsn, `Lesson for Class ${grade} should exist`);
    const [ass] = await db.select().from(assessments).where(eq(assessments.classId, cls.id)).limit(1);
    contentByGrade.set(grade, {
      courseId: crs.id,
      chapterId: ch.id,
      subtopicId: st?.id ?? lsn.subtopicId ?? null,
      lessonId: lsn.id,
      assessmentId: ass?.id ?? null,
    });
  }

  refs = {
    adminToken,
    curriculumId: catalogRes.data.curricula[0].id,
    classByGrade,
    planByGrade,
    contentByGrade,
  };
});

after(async () => {
  if (originalClass5Plan) {
    await db
      .update(plans)
      .set({
        priceInr: originalClass5Plan.priceInr,
        monthlyPriceInr: originalClass5Plan.monthlyPriceInr,
        quarterlyPriceInr: originalClass5Plan.quarterlyPriceInr,
        annualPriceInr: originalClass5Plan.annualPriceInr,
      })
      .where(eq(plans.id, originalClass5Plan.id));
  }
  if (createdUserIds.length > 0) {
    await db.delete(notifications).where(inArray(notifications.targetProfileId, createdUserIds));
    await db.delete(profiles).where(inArray(profiles.id, createdUserIds));
  }
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Class-wise subscription isolation, class switch guard, expiration lifecycle, and stream protection', async () => {
  const uniqueEmail = `test-class5-${Date.now()}-${crypto.randomBytes(3).toString('hex')}@veessquare.test`;
  const regRes = await apiReq<{ token: string; profile: { id: string; classNumber: number }; nextRoute: string }>(
    'POST',
    '/api/auth/register',
    {
      body: {
        fullName: 'Ananya Test Student',
        email: uniqueEmail,
        phone: '+91 9800011223',
        parentContact: '+91 9800099887',
        password: 'TestPassword123',
        classNumber: 5,
        curriculumId: refs.curriculumId,
        parentConsent: true,
      },
    }
  );
  assert.equal(regRes.status, 201);
  assert.equal(regRes.data.nextRoute, '/subscriptions?class=5');
  const studentId = regRes.data.profile.id;
  const studentToken = regRes.data.token;
  createdUserIds.push(studentId);

  const c5 = refs.contentByGrade.get(5)!;
  const c6 = refs.contentByGrade.get(6)!;
  const c7 = refs.contentByGrade.get(7)!;

  // 1. Freshly registered student has NO paid/trial entitlement yet
  const dashInitial = await apiReq<{ activeClassIds: string[]; courses: unknown[]; emptyStateMessage: string | null }>(
    'GET',
    '/api/student/dashboard',
    { token: studentToken }
  );
  assert.equal(dashInitial.status, 200);
  assert.deepEqual(dashInitial.data.activeClassIds, []);
  assert.deepEqual(dashInitial.data.courses, []);
  assert.equal(dashInitial.data.emptyStateMessage, 'Choose your class and start learning with Vees Square.');

  // 2. Unsubscribed student is blocked across Class 5, Class 6, raw /videos, and playback tokens
  assert.equal((await apiReq('GET', `/api/lessons/${c5.lessonId}`, { token: studentToken })).status, 403);
  assert.equal((await apiReq('GET', `/api/lessons/${c6.lessonId}`, { token: studentToken })).status, 403);
  assert.equal((await apiReq('GET', `/api/courses/${c5.courseId}/chapters`, { token: studentToken })).status, 403);
  assert.equal((await apiReq('GET', `/api/chapters/${c5.chapterId}/content`, { token: studentToken })).status, 403);
  if (c5.assessmentId) {
    assert.equal((await apiReq('GET', `/api/assessments/${c5.assessmentId}`, { token: studentToken })).status, 403);
  }
  assert.equal((await apiReq('GET', '/videos/fractions-lesson.mp4')).status, 403);
  assert.equal((await apiReq('GET', `/api/lessons/${c5.lessonId}/playback-token`, { token: studentToken })).status, 403);

  // Public standalone sample lesson remains accessible
  const demoLookup = await apiReq<{ lessonId: string }>('GET', '/api/public/demo-lesson');
  assert.equal(demoLookup.status, 200);
  const demoLessonRes = await apiReq('GET', `/api/lessons/${demoLookup.data.lessonId}`);
  assert.equal(demoLessonRes.status, 200);

  // 3. Reject client-supplied price tampering, then purchase Class 5 subscription
  const plan5 = refs.planByGrade.get(5)!;
  const tamperRes = await apiReq('POST', '/api/payments/create-order', {
    token: studentToken,
    body: { planId: plan5.id, billingInterval: 'monthly', amountInr: 1 },
  });
  assert.equal(tamperRes.status, 400);

  const order5 = await apiReq<{ orderId: string; amountInr: number }>('POST', '/api/payments/create-order', {
    token: studentToken,
    body: { planId: plan5.id, billingInterval: 'monthly' },
  });
  assert.equal(order5.status, 200);
  assert.equal(order5.data.amountInr, plan5.monthlyPriceInr ?? plan5.priceInr);

  const verify5 = await apiReq<{ verified: boolean; subscription: { status: string; classId: string } }>(
    'POST',
    '/api/payments/verify',
    {
      token: studentToken,
      body: { razorpayOrderId: order5.data.orderId, sandboxSimulate: true },
    }
  );
  assert.equal(verify5.status, 200);
  assert.equal(verify5.data.verified, true);
  assert.equal(verify5.data.subscription.status, 'ACTIVE');

  // Class 5 content, unit/subtopic drill-downs & signed video stream work; Class 6 remains strictly locked
  const c5Lesson = await apiReq<{ video: { videoUrl: string } }>('GET', `/api/lessons/${c5.lessonId}`, {
    token: studentToken,
  });
  assert.equal(c5Lesson.status, 200);
  assert.ok(c5Lesson.data.video.videoUrl.startsWith(`/api/videos/stream/${c5.lessonId}?token=`));
  assert.equal((await apiReq('GET', `/api/courses/${c5.courseId}/chapters`, { token: studentToken })).status, 200);
  const c5UnitRes = await apiReq<{ unit: { id: string; subtopics: Array<{ id: string }> } }>(
    'GET',
    `/api/student/units/${c5.chapterId}`,
    { token: studentToken }
  );
  assert.equal(c5UnitRes.status, 200);
  assert.ok(c5UnitRes.data.unit.subtopics.length >= 2);
  if (c5.subtopicId) {
    const c5SubRes = await apiReq<{ subtopic: { id: string; lessons: Array<{ id: string }> } }>(
      'GET',
      `/api/student/subtopics/${c5.subtopicId}`,
      { token: studentToken }
    );
    assert.equal(c5SubRes.status, 200);
    assert.ok(c5SubRes.data.subtopic.lessons.length >= 1);
  }

  if (c5.assessmentId) {
    const ass5 = await apiReq<{ assessment: { questions: unknown[] } }>('GET', `/api/assessments/${c5.assessmentId}`, {
      token: studentToken,
    });
    assert.equal(ass5.status, 200);
    const subAss5 = await apiReq<{ scorePercent: number }>('POST', `/api/assessments/${c5.assessmentId}/submit`, {
      token: studentToken,
      body: { answers: ass5.data.assessment.questions.map(() => 0) },
    });
    assert.equal(subAss5.status, 200);
  }

  // Stream token checks
  const streamRes = await fetch(`${baseUrl}${c5Lesson.data.video.videoUrl}`, {
    headers: { Range: 'bytes=0-63' },
  });
  assert.ok(streamRes.status === 200 || streamRes.status === 206);
  const extractedToken = new URL(`${baseUrl}${c5Lesson.data.video.videoUrl}`).searchParams.get('token')!;
  assert.equal((await apiReq('GET', `/api/videos/stream/${c6.lessonId}?token=${encodeURIComponent(extractedToken)}`)).status, 403);
  assert.equal((await apiReq('GET', `/api/videos/stream/${c5.lessonId}?token=tampered.token`)).status, 403);
  assert.equal((await apiReq('GET', `/api/videos/stream/${c5.lessonId}`)).status, 403);

  // Class 6 MUST still be 403 across lessons, chapters, units, subtopics, and assessments
  assert.equal((await apiReq('GET', `/api/lessons/${c6.lessonId}`, { token: studentToken })).status, 403);
  assert.equal((await apiReq('GET', `/api/courses/${c6.courseId}/chapters`, { token: studentToken })).status, 403);
  assert.equal((await apiReq('GET', `/api/student/units/${c6.chapterId}`, { token: studentToken })).status, 403);
  if (c6.subtopicId) {
    assert.equal((await apiReq('GET', `/api/student/subtopics/${c6.subtopicId}`, { token: studentToken })).status, 403);
  }
  if (c6.assessmentId) {
    assert.equal((await apiReq('GET', `/api/assessments/${c6.assessmentId}`, { token: studentToken })).status, 403);
  }

  // 4. Switching student class preference to Class 6 must NEVER unlock Class 6 or allow status tampering
  const tamperProfile = await apiReq('PATCH', '/api/auth/profile', {
    token: studentToken,
    body: { status: 'ACTIVE' },
  });
  assert.equal(tamperProfile.status, 403);

  const switchRes = await apiReq<{ profile: { classNumber: number } }>('PATCH', '/api/auth/profile', {
    token: studentToken,
    body: { classNumber: 6 },
  });
  assert.equal(switchRes.status, 200);
  assert.equal(switchRes.data.profile.classNumber, 6);

  assert.equal((await apiReq('GET', `/api/lessons/${c6.lessonId}`, { token: studentToken })).status, 403);
  assert.equal((await apiReq('GET', `/api/lessons/${c5.lessonId}`, { token: studentToken })).status, 200);

  const dashAfterSwitch = await apiReq<{ selectedClassHasActiveSub: boolean; activeClassIds: string[] }>(
    'GET',
    '/api/student/dashboard',
    { token: studentToken }
  );
  assert.equal(dashAfterSwitch.data.selectedClassHasActiveSub, false);
  assert.deepEqual(dashAfterSwitch.data.activeClassIds, [refs.classByGrade.get(5)!.id]);

  // 5. Purchasing Class 6 unlocks BOTH Class 5 and Class 6 simultaneously
  const plan6 = refs.planByGrade.get(6)!;
  const order6 = await apiReq<{ orderId: string }>('POST', '/api/payments/create-order', {
    token: studentToken,
    body: { planId: plan6.id, billingInterval: 'monthly' },
  });
  assert.equal(order6.status, 200);
  const verify6 = await apiReq('POST', '/api/payments/verify', {
    token: studentToken,
    body: { razorpayOrderId: order6.data.orderId, sandboxSimulate: true },
  });
  assert.equal(verify6.status, 200);

  assert.equal((await apiReq('GET', `/api/lessons/${c5.lessonId}`, { token: studentToken })).status, 200);
  assert.equal((await apiReq('GET', `/api/lessons/${c6.lessonId}`, { token: studentToken })).status, 200);

  // 6. Expiration lifecycle: save Class 5 progress, expire Class 5 in DB, verify Class 5 blocked & progress kept, Class 6 stays active
  const progSave = await apiReq('POST', `/api/lessons/${c5.lessonId}/progress`, {
    token: studentToken,
    body: { positionSeconds: 22, completed: false },
  });
  assert.equal(progSave.status, 200);

  const class5Id = refs.classByGrade.get(5)!.id;
  await db
    .update(subscriptions)
    .set({ expiresAt: new Date(Date.now() - 86400_000) })
    .where(and(eq(subscriptions.studentId, studentId), eq(subscriptions.classId, class5Id)));

  const expiredC5Lesson = await apiReq<{ error: string }>('GET', `/api/lessons/${c5.lessonId}`, {
    token: studentToken,
  });
  assert.equal(expiredC5Lesson.status, 403);
  assert.match(expiredC5Lesson.data.error, /expired/i);

  const [c5SubAfter] = await db
    .select()
    .from(subscriptions)
    .where(and(eq(subscriptions.studentId, studentId), eq(subscriptions.classId, class5Id)))
    .limit(1);
  assert.equal(c5SubAfter.status, 'EXPIRED');

  // Learning progress preserved despite expiry
  const [progRow] = await db
    .select()
    .from(lessonProgress)
    .where(and(eq(lessonProgress.studentId, studentId), eq(lessonProgress.lessonId, c5.lessonId)))
    .limit(1);
  assert.ok(progRow);
  assert.equal(progRow.lastPositionSeconds, 22);

  // Class 6 remains active!
  assert.equal((await apiReq('GET', `/api/lessons/${c6.lessonId}`, { token: studentToken })).status, 200);

  // 7. Student role is forbidden from Admin routes; Admin can update pricing, grant complimentary access, suspend, extend, and refund
  assert.equal((await apiReq('GET', '/api/admin/plans', { token: studentToken })).status, 403);
  assert.equal(
    (
      await apiReq('PATCH', `/api/admin/plans/${plan5.id}`, {
        token: studentToken,
        body: { monthlyPriceInr: 10 },
      })
    ).status,
    403
  );

  const updatePlanRes = await apiReq<{ plan: { monthlyPriceInr: number } }>('PATCH', `/api/admin/plans/${plan5.id}`, {
    token: refs.adminToken,
    body: { monthlyPriceInr: 549 },
  });
  assert.equal(updatePlanRes.status, 200);
  assert.equal(updatePlanRes.data.plan.monthlyPriceInr, 549);

  const class7Id = refs.classByGrade.get(7)!.id;
  const grantRes = await apiReq<{ subscription: { id: string; status: string } }>(
    'POST',
    '/api/admin/subscriptions/grant',
    {
      token: refs.adminToken,
      body: { studentId, classId: class7Id, durationDays: 14, notes: 'Scholarship grant' },
    }
  );
  assert.equal(grantRes.status, 201);
  const sub7Id = grantRes.data.subscription.id;
  assert.equal((await apiReq('GET', `/api/lessons/${c7.lessonId}`, { token: studentToken })).status, 200);

  await apiReq('POST', `/api/admin/subscriptions/${sub7Id}/suspend`, { token: refs.adminToken });
  assert.equal((await apiReq('GET', `/api/lessons/${c7.lessonId}`, { token: studentToken })).status, 403);

  await apiReq('POST', `/api/admin/subscriptions/${sub7Id}/extend`, {
    token: refs.adminToken,
    body: { extraDays: 30 },
  });
  assert.equal((await apiReq('GET', `/api/lessons/${c7.lessonId}`, { token: studentToken })).status, 200);

  await apiReq('POST', `/api/admin/subscriptions/${sub7Id}/refund`, { token: refs.adminToken });
  assert.equal((await apiReq('GET', `/api/lessons/${c7.lessonId}`, { token: studentToken })).status, 403);
});

test('Payment failures keep access locked and Razorpay webhooks verify signatures idempotently', async () => {
  const uniqueEmail = `test-webhook-${Date.now()}-${crypto.randomBytes(3).toString('hex')}@veessquare.test`;
  const regRes = await apiReq<{ token: string; profile: { id: string } }>('POST', '/api/auth/register', {
    body: {
      fullName: 'Karthik Webhook Test',
      email: uniqueEmail,
      password: 'TestPassword123',
      classNumber: 4,
      curriculumId: refs.curriculumId,
      parentConsent: true,
    },
  });
  assert.equal(regRes.status, 201);
  const studentId = regRes.data.profile.id;
  const studentToken = regRes.data.token;
  createdUserIds.push(studentId);

  const plan4 = refs.planByGrade.get(4)!;
  const c4 = refs.contentByGrade.get(4)!;

  // Invalid signature attempt fails with 400 and does NOT unlock Class 4
  const badOrder = await apiReq<{ orderId: string }>('POST', '/api/payments/create-order', {
    token: studentToken,
    body: { planId: plan4.id, billingInterval: 'monthly' },
  });
  const badVerify = await apiReq('POST', '/api/payments/verify', {
    token: studentToken,
    body: {
      razorpayOrderId: badOrder.data.orderId,
      razorpayPaymentId: 'pay_fake',
      razorpaySignature: 'invalid_sig',
    },
  });
  assert.equal(badVerify.status, 400);
  assert.equal((await apiReq('GET', `/api/lessons/${c4.lessonId}`, { token: studentToken })).status, 403);

  // Explicit gateway failure records FAILED and leaves access locked
  const failOrder = await apiReq<{ orderId: string }>('POST', '/api/payments/create-order', {
    token: studentToken,
    body: { planId: plan4.id, billingInterval: 'monthly' },
  });
  const failRes = await apiReq<{ activated: boolean }>('POST', '/api/payments/fail', {
    token: studentToken,
    body: { razorpayOrderId: failOrder.data.orderId, reason: 'Insufficient funds' },
  });
  assert.equal(failRes.status, 200);
  assert.equal(failRes.data.activated, false);
  assert.equal((await apiReq('GET', `/api/lessons/${c4.lessonId}`, { token: studentToken })).status, 403);

  // Valid order completed via verified webhook + idempotent replay
  const whOrder = await apiReq<{ orderId: string; amountPaise: number }>('POST', '/api/payments/create-order', {
    token: studentToken,
    body: { planId: plan4.id, billingInterval: 'monthly' },
  });
  const webhookPayload = JSON.stringify({
    event: 'payment.captured',
    payload: {
      payment: {
        entity: {
          id: `pay_wh_${Date.now()}`,
          order_id: whOrder.data.orderId,
          amount: whOrder.data.amountPaise,
        },
      },
    },
  });

  // Bad webhook signature rejected
  const badWh = await apiReq('POST', '/api/payments/webhook', {
    headers: { 'x-razorpay-signature': 'tampered', 'x-razorpay-event-id': 'evt_1' },
    body: JSON.parse(webhookPayload),
  });
  assert.equal(badWh.status, 400);

  // Valid webhook signature activates subscription
  const rzp = getRazorpayConfig();
  const validWhSig = computeRazorpayWebhookSignature(webhookPayload, rzp.webhookSecret);
  const eventId = `evt_test_${Date.now()}`;

  const rawRes1 = await fetch(`${baseUrl}/api/payments/webhook`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-razorpay-signature': validWhSig,
      'x-razorpay-event-id': eventId,
    },
    body: webhookPayload,
  });
  assert.equal(rawRes1.status, 200);
  const whData1 = (await rawRes1.json()) as { received: boolean; activated: boolean };
  assert.equal(whData1.activated, true);
  assert.equal((await apiReq('GET', `/api/lessons/${c4.lessonId}`, { token: studentToken })).status, 200);

  // Replay exact same webhook event -> idempotent: true and only 1 Class 4 subscription exists
  const rawRes2 = await fetch(`${baseUrl}/api/payments/webhook`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-razorpay-signature': validWhSig,
      'x-razorpay-event-id': eventId,
    },
    body: webhookPayload,
  });
  assert.equal(rawRes2.status, 200);
  const whData2 = (await rawRes2.json()) as { received: boolean; idempotent: boolean };
  assert.equal(whData2.idempotent, true);

  const subsForStudent = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.studentId, studentId));
  assert.equal(subsForStudent.length, 1);
});
