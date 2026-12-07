import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { and, asc, desc, eq, gte, inArray, ne, sql } from 'drizzle-orm';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import {
  achievements,
  activities,
  activityOptions,
  adminCategories,
  assessments,
  assessmentSubmissions,
  auditLogs,
  chapters,
  classes,
  contactInquiries,
  courses,
  curricula,
  dailyMissions,
  lessonProgress,
  lessons,
  notificationReads,
  notifications,
  parentStudentLinks,
  payments,
  plans,
  profiles,
  roles,
  studentAchievements,
  studentAnswers,
  studentXp,
  subjects,
  subscriptionEvents,
  subscriptions,
  subtopics,
  teacherAssignments,
  videoInteractions,
  videos,
  websiteSettings,
} from './src/db/schema.ts';
import { ensureSeedData } from './src/db/seed.ts';
import {
  getSessionSecret,
  hashPassword,
  optionalAuth,
  rateLimit,
  requireAdminPermission,
  requireAnyAdminPermission,
  requireAuth,
  requireRole,
  resolveProfilePermissions,
  resolveUserFromToken,
  signSessionToken,
  verifyPassword,
  type AuthRequest,
} from './src/middleware/auth.ts';
import {
  ADMIN_PERMISSIONS,
  ALL_ADMIN_PERMISSION_KEYS,
  WEBSITE_SECTIONS,
  buildClassStudentStats,
  type StudentRosterRecord,
  type WebsiteSectionKey,
} from './src/utils/adminPermissions.ts';
import { validateActivityAnswer } from './src/utils/activityValidator.ts';
import {
  getActiveSubscribedClassIds,
  isExpiringSoon,
  normalizeSubscriptionStatus,
  resolvePlanPricing,
  signPlaybackToken,
  verifyPlaybackToken,
} from './src/utils/entitlements.ts';
import {
  getRazorpayConfig,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from './src/utils/razorpay.ts';
import {
  activatePaidSubscriptionIdempotently,
  assertClassAccessForUser,
  createUserNotification,
  getActiveClassIdsForUser,
  getEffectiveSubscriptionsForUser,
  getWebsiteSettingsMap,
  isStaffRole,
  isWebsiteSectionEnabled,
  PUBLIC_SAMPLE_COURSE_SLUG,
  recordSubscriptionEvent,
  resolveAssessmentHierarchy,
  resolveLessonHierarchy,
  syncExpiredSubscriptions,
} from './src/utils/subscriptionLifecycle.ts';
import {
  buildOverallStudentProgress,
  buildUnitProgress,
  selectContinueLearningLesson,
  type ProgressSubjectGroup,
  type ProgressUnitItem,
} from './src/utils/studentProgress.ts';
import { calculateLevelFromXp, getAgeBand } from './src/utils/videoEngine.ts';
import {
  isValidVideoSourceUrl,
  serializeActivityForPayload,
  validateLandingPreviewForSave,
  validateLessonForSave,
  type DraftTimelineActivity,
  type LandingPreviewPayload,
  type LessonCreatorPayload,
} from './src/utils/lessonCreatorValidation.ts';
import { calculateCategoryCounts } from './src/utils/userManagementRules.ts';
import {
  computeClassPlanSyncState,
  isCourseEffectivelyPublic,
  resolveHierarchyVisibility,
} from './src/utils/hierarchicalCourseRules.ts';

dotenv.config();

function getVideoHostingConfig() {
  const bunnyConfigured = Boolean(process.env.BUNNY_STREAM_API_KEY && process.env.BUNNY_LIBRARY_ID);
  const muxConfigured = Boolean(process.env.MUX_TOKEN_ID && process.env.MUX_TOKEN_SECRET);
  return {
    activeProvider: bunnyConfigured ? 'bunny_stream' : muxConfigured ? 'mux' : 'html5_local',
    bunnyConfigured,
    muxConfigured,
    maxUploadMb: 250,
    acceptedVideoTypes: ['video/mp4', 'video/webm', 'video/quicktime'],
  };
}

function streamRangeVideoFile(req: express.Request, res: express.Response, filePath: string) {
  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const range = req.headers.range;
  const ext = path.extname(filePath).toLowerCase();
  const contentType =
    ext === '.webm' ? 'video/webm' : ext === '.mov' ? 'video/quicktime' : 'video/mp4';

  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', contentType);

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    if (Number.isNaN(start) || start < 0 || start >= fileSize || end >= fileSize || end < start) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
      return;
    }
    const chunkSize = end - start + 1;
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
    res.setHeader('Content-Length', String(chunkSize));
    fs.createReadStream(filePath, { start, end }).pipe(res);
    return;
  }

  res.setHeader('Content-Length', String(fileSize));
  fs.createReadStream(filePath).pipe(res);
}

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const ALLOW_DEMO_AUTH = process.env.ALLOW_DEMO_AUTH === 'true';

interface RawBodyRequest extends AuthRequest {
  rawBody?: Buffer;
}

function sanitizeProfile(p: typeof profiles.$inferSelect) {
  const { passwordHash: _removed, ...rest } = p;
  return rest;
}

async function buildAuthProfilePayload(p: typeof profiles.$inferSelect) {
  const resolved = await resolveProfilePermissions(p);
  return {
    ...sanitizeProfile(p),
    permissions: resolved.permissions,
    adminCategory: resolved.adminCategory,
  };
}

async function writeAuditLog(
  actorId: string | null,
  action: string,
  entityType: string,
  entityId: string | null,
  details?: Record<string, unknown>
) {
  try {
    await db.insert(auditLogs).values({
      actorId,
      action,
      entityType,
      entityId,
      details: details ?? {},
    });
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}

async function syncPlansVisibilityForClassIds(
  classIds: string[],
  actorId?: string | null
): Promise<Array<{ id: string; name: string; classId: string | null; isActive: boolean }>> {
  const uniqueClassIds = Array.from(new Set(classIds.filter(Boolean)));
  if (uniqueClassIds.length === 0) return [];

  const [allCurricula, allCourses, matchingPlans] = await Promise.all([
    db.select().from(curricula),
    db.select().from(courses).where(ne(courses.slug, PUBLIC_SAMPLE_COURSE_SLUG)),
    db.select().from(plans).where(inArray(plans.classId, uniqueClassIds)),
  ]);

  const syncedPlans: Array<{ id: string; name: string; classId: string | null; isActive: boolean }> = [];
  for (const plan of matchingPlans) {
    if (!plan.classId) continue;
    const syncState = computeClassPlanSyncState({
      classId: plan.classId,
      courses: allCourses,
      curricula: allCurricula,
    });

    const prevAllowed = JSON.stringify(plan.allowedCourseIds ?? []);
    const nextAllowed = JSON.stringify(syncState.allowedCourseIds);

    if (plan.isActive !== syncState.shouldBeActive || prevAllowed !== nextAllowed) {
      const [updatedPlan] = await db
        .update(plans)
        .set({
          isActive: syncState.shouldBeActive,
          allowedCourseIds: syncState.allowedCourseIds,
          updatedAt: new Date(),
        })
        .where(eq(plans.id, plan.id))
        .returning();

      await writeAuditLog(actorId ?? null, 'SYNC_PLAN_VISIBILITY', 'plan', plan.id, {
        classId: plan.classId,
        previousIsActive: plan.isActive,
        nextIsActive: syncState.shouldBeActive,
        allowedCourseIds: syncState.allowedCourseIds,
      });

      syncedPlans.push({
        id: updatedPlan.id,
        name: updatedPlan.name,
        classId: updatedPlan.classId,
        isActive: updatedPlan.isActive,
      });
    } else {
      syncedPlans.push({
        id: plan.id,
        name: plan.name,
        classId: plan.classId,
        isActive: plan.isActive,
      });
    }
  }

  return syncedPlans;
}

function isLessonPubliclyVisible(
  hierarchy: NonNullable<Awaited<ReturnType<typeof resolveLessonHierarchy>>>
): boolean {
  if (hierarchy.isPublicSample) {
    return (
      hierarchy.chapter.isPublished !== false &&
      (!hierarchy.subtopic || hierarchy.subtopic.isPublished !== false) &&
      hierarchy.lesson.isPublished !== false &&
      (!hierarchy.video || hierarchy.video.isPublished !== false)
    );
  }
  return resolveHierarchyVisibility({
    curriculum: hierarchy.curriculum,
    course: hierarchy.course,
    chapter: hierarchy.chapter,
    subtopic: hierarchy.subtopic,
    lesson: hierarchy.lesson,
    video: hierarchy.video,
  }).effectivelyPublic;
}

async function evaluateAndAwardAchievements(studentId: string, newTotalXp: number, streakDays: number) {
  const allAchievements = await db.select().from(achievements);
  const existingRows = await db
    .select()
    .from(studentAchievements)
    .where(eq(studentAchievements.studentId, studentId));
  const earnedIds = new Set(existingRows.map((r) => r.achievementId));

  const answers = await db
    .select()
    .from(studentAnswers)
    .where(eq(studentAnswers.studentId, studentId));
  const correctCount = answers.filter((a) => a.isCorrect).length;

  const completedLessons = await db
    .select()
    .from(lessonProgress)
    .where(and(eq(lessonProgress.studentId, studentId), eq(lessonProgress.isCompleted, true)));

  const newlyUnlocked: (typeof achievements.$inferSelect)[] = [];
  let bonusXp = 0;

  for (const ach of allAchievements) {
    if (earnedIds.has(ach.id)) continue;
    const criteria = (ach.criteria || {}) as Record<string, number>;
    let met = false;
    if (criteria.answersRequired && answers.length >= criteria.answersRequired) met = true;
    if (criteria.correctAnswersRequired && correctCount >= criteria.correctAnswersRequired) met = true;
    if (criteria.lessonsRequired && completedLessons.length >= criteria.lessonsRequired) met = true;
    if (criteria.streakDays && streakDays >= criteria.streakDays) met = true;

    if (met) {
      await db
        .insert(studentAchievements)
        .values({ studentId, achievementId: ach.id })
        .onConflictDoNothing();
      newlyUnlocked.push(ach);
      bonusXp += ach.xpBonus;
    }
  }

  if (bonusXp > 0) {
    const updatedXp = newTotalXp + bonusXp;
    const lvl = calculateLevelFromXp(updatedXp).level;
    await db
      .update(studentXp)
      .set({ totalXp: updatedXp, currentLevel: lvl, updatedAt: new Date() })
      .where(eq(studentXp.studentId, studentId));
  }

  return { newlyUnlocked, bonusXp };
}

export async function createApp(options: { attachFrontend?: boolean } = {}) {
  const { attachFrontend = true } = options;
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        (req as RawBodyRequest).rawBody = buf;
      },
    })
  );

  // Block unauthenticated direct static MP4 bypass; all playback goes through signed /api/videos/stream/:lessonId
  app.use('/videos', (_req, res) => {
    res.status(403).json({
      error: 'Direct video downloads are disabled. Please sign in and use an active class subscription.',
    });
  });

  // Safe static serving for uploaded lesson thumbnail images only
  app.get('/uploads/thumbnails/:filename', (req, res) => {
    const safeName = path.basename(String(req.params.filename || ''));
    const ext = path.extname(safeName).toLowerCase();
    if (!['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
      res.status(404).end();
      return;
    }
    const thumbDir = path.resolve(process.cwd(), 'public', 'uploads', 'thumbnails');
    const targetPath = path.resolve(thumbDir, safeName);
    if (!targetPath.startsWith(thumbDir + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).end();
      return;
    }
    res.sendFile(targetPath);
  });

  // Lazy seed middleware on /api/*
  app.use('/api', async (_req, res, next) => {
    try {
      await ensureSeedData();
      next();
    } catch (err) {
      console.error('Database initialization error:', err);
      res.status(503).json({ error: 'Database service is initializing. Please retry shortly.' });
    }
  });

  // ---------------------------------------------------------------------------
  // 1. PUBLIC CATALOG, DEMO & CONTACT ROUTES
  // ---------------------------------------------------------------------------
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'vees-square', timestamp: new Date().toISOString() });
  });

  app.get('/api/public/website-settings', async (_req, res) => {
    try {
      const settings = await getWebsiteSettingsMap();
      const rows = await db.select().from(websiteSettings);
      const rowMap = new Map(rows.map((r) => [r.sectionKey, r]));
      res.json({
        settings,
        sections: WEBSITE_SECTIONS.map((def) => ({
          ...def,
          isEnabled: settings[def.sectionKey] !== false,
          updatedAt: rowMap.get(def.sectionKey)?.updatedAt ?? null,
        })),
      });
    } catch (err) {
      console.error('Public website settings failed:', err);
      res.status(500).json({ error: 'Unable to load website visibility settings.' });
    }
  });

  app.get('/api/public/catalog', async (_req, res) => {
    try {
      const visibility = await getWebsiteSettingsMap();
      const [allCurricula, allClasses, allSubjects, allCourses, allPlans, allChapters, allSubtopics, allLessons] =
        await Promise.all([
          db.select().from(curricula).where(eq(curricula.isActive, true)).orderBy(asc(curricula.name)),
          db.select().from(classes).orderBy(asc(classes.gradeNumber)),
          db.select().from(subjects).where(eq(subjects.isActive, true)),
          db
            .select()
            .from(courses)
            .where(and(eq(courses.isPublished, true), ne(courses.slug, PUBLIC_SAMPLE_COURSE_SLUG)))
            .orderBy(asc(courses.sortOrder)),
          db.select().from(plans).where(eq(plans.isActive, true)).orderBy(asc(plans.priceInr)),
          db.select().from(chapters).where(eq(chapters.isPublished, true)),
          db.select().from(subtopics).where(eq(subtopics.isPublished, true)),
          db.select().from(lessons).where(eq(lessons.isPublished, true)),
        ]);

      const classMap = new Map(allClasses.map((c) => [c.id, c]));
      const currMap = new Map(allCurricula.map((c) => [c.id, c]));
      const subMap = new Map(allSubjects.map((s) => [s.id, s]));

      const visibleCourses = allCourses.filter((course) => currMap.has(course.curriculumId));
      const publishedSubtopicIds = new Set(allSubtopics.map((s) => s.id));
      const chapterCourseMap = new Map(allChapters.map((ch) => [ch.id, ch.courseId]));
      const courseChapterCounts = new Map<string, number>();
      const courseLessonCounts = new Map<string, number>();

      for (const ch of allChapters) {
        courseChapterCounts.set(ch.courseId, (courseChapterCounts.get(ch.courseId) || 0) + 1);
      }
      for (const lsn of allLessons) {
        if (lsn.subtopicId && !publishedSubtopicIds.has(lsn.subtopicId)) continue;
        const cId = chapterCourseMap.get(lsn.chapterId);
        if (cId) {
          courseLessonCounts.set(cId, (courseLessonCounts.get(cId) || 0) + 1);
        }
      }

      const enrichedCourses = visibility.courses
        ? visibleCourses.map((course) => ({
            ...course,
            classInfo: classMap.get(course.classId) || null,
            curriculumInfo: currMap.get(course.curriculumId) || null,
            subjectInfo: subMap.get(course.subjectId) || null,
            chapterCount: courseChapterCounts.get(course.id) || 0,
            lessonCount: courseLessonCounts.get(course.id) || 0,
          }))
        : [];

      const enrichedPlans = visibility.pricing_plans
        ? allPlans
            .filter((p) => p.classId !== null)
            .map((p) => ({
              ...p,
              classInfo: p.classId ? classMap.get(p.classId) || null : null,
            }))
            .sort((a, b) => (a.classInfo?.gradeNumber ?? 99) - (b.classInfo?.gradeNumber ?? 99))
        : [];

      res.json({
        visibility,
        curricula: allCurricula,
        classes: allClasses,
        subjects: allSubjects,
        courses: enrichedCourses,
        plans: enrichedPlans,
      });
    } catch (err) {
      console.error('Public catalog failed:', err);
      res.status(500).json({ error: 'Unable to load course catalog right now.' });
    }
  });

  app.get('/api/public/courses/:slug', async (req, res) => {
    try {
      if (!(await isWebsiteSectionEnabled('courses'))) {
        res.status(403).json({
          error: 'Courses catalog is currently hidden by administrator.',
          sectionDisabled: true,
        });
        return;
      }

      const [course] = await db
        .select()
        .from(courses)
        .where(eq(courses.slug, req.params.slug))
        .limit(1);
      if (!course || course.slug === PUBLIC_SAMPLE_COURSE_SLUG || !course.isPublished) {
        res.status(404).json({ error: 'Course not found' });
        return;
      }

      const [classInfo] = await db.select().from(classes).where(eq(classes.id, course.classId)).limit(1);
      const [curriculumInfo] = await db
        .select()
        .from(curricula)
        .where(eq(curricula.id, course.curriculumId))
        .limit(1);
      if (!curriculumInfo || !curriculumInfo.isActive) {
        res.status(404).json({ error: 'Course not found' });
        return;
      }
      const [subjectInfo] = await db
        .select()
        .from(subjects)
        .where(eq(subjects.id, course.subjectId))
        .limit(1);

      const courseChapters = await db
        .select()
        .from(chapters)
        .where(and(eq(chapters.courseId, course.id), eq(chapters.isPublished, true)))
        .orderBy(asc(chapters.sortOrder));

      const chapterIds = courseChapters.map((c) => c.id);
      const [chapterLessons, chapterSubtopics] = chapterIds.length
        ? await Promise.all([
            db
              .select()
              .from(lessons)
              .where(and(inArray(lessons.chapterId, chapterIds), eq(lessons.isPublished, true)))
              .orderBy(asc(lessons.sortOrder)),
            db
              .select()
              .from(subtopics)
              .where(and(inArray(subtopics.chapterId, chapterIds), eq(subtopics.isPublished, true)))
              .orderBy(asc(subtopics.sortOrder)),
          ])
        : [[], []];

      const publishedSubtopicIds = new Set(chapterSubtopics.map((s) => s.id));
      const visibleLessons = chapterLessons.filter(
        (l) => !l.subtopicId || publishedSubtopicIds.has(l.subtopicId)
      );

      const lessonIds = visibleLessons.map((l) => l.id);
      const interactions = lessonIds.length
        ? await db.select().from(videoInteractions).where(inArray(videoInteractions.lessonId, lessonIds))
        : [];

      const interactionCountByLesson = new Map<string, number>();
      for (const inter of interactions) {
        interactionCountByLesson.set(
          inter.lessonId,
          (interactionCountByLesson.get(inter.lessonId) || 0) + 1
        );
      }

      res.json({
        course: {
          ...course,
          classInfo,
          curriculumInfo,
          subjectInfo,
        },
        chapters: courseChapters.map((ch) => ({
          ...ch,
          subtopics: chapterSubtopics.filter((s) => s.chapterId === ch.id),
          lessons: visibleLessons
            .filter((l) => l.chapterId === ch.id)
            .map((l) => ({
              id: l.id,
              title: l.title,
              summary: l.summary,
              durationSeconds: l.durationSeconds,
              isFreePreview: l.isFreePreview,
              subtopicId: l.subtopicId,
              interactionCount: interactionCountByLesson.get(l.id) || 0,
            })),
        })),
      });
    } catch (err) {
      console.error('Course detail fetch failed:', err);
      res.status(500).json({ error: 'Failed to load course details' });
    }
  });

  app.get('/api/public/demo-lesson', async (_req, res) => {
    try {
      if (!(await isWebsiteSectionEnabled('free_demo_videos'))) {
        res.status(403).json({
          error: 'Free demo videos are currently disabled by administrator.',
          sectionDisabled: true,
        });
        return;
      }
      const [course] = await db
        .select()
        .from(courses)
        .where(eq(courses.slug, PUBLIC_SAMPLE_COURSE_SLUG))
        .limit(1);
      if (!course) {
        res.status(404).json({ error: 'Demo lesson not available' });
        return;
      }
      const [chapter] = await db
        .select()
        .from(chapters)
        .where(eq(chapters.courseId, course.id))
        .orderBy(asc(chapters.sortOrder))
        .limit(1);
      if (!chapter) {
        res.status(404).json({ error: 'Demo chapter not available' });
        return;
      }
      const [lesson] = await db
        .select()
        .from(lessons)
        .where(eq(lessons.chapterId, chapter.id))
        .orderBy(asc(lessons.sortOrder))
        .limit(1);

      if (!lesson || !lesson.isPublished) {
        res.status(403).json({
          error: 'Landing preview video is currently hidden by administrator.',
          sectionDisabled: true,
        });
        return;
      }

      res.json({ lessonId: lesson.id, courseSlug: course.slug });
    } catch (err) {
      console.error('Demo lesson lookup failed:', err);
      res.status(500).json({ error: 'Failed to load demo lesson' });
    }
  });

  app.post('/api/public/contact', rateLimit(15, 60_000), async (req, res) => {
    try {
      if (!(await isWebsiteSectionEnabled('contact_us'))) {
        res.status(403).json({
          error: 'Contact form submissions are currently disabled by administrator.',
          sectionDisabled: true,
        });
        return;
      }
      const { name, email, classInterest, message } = req.body ?? {};
      if (!name || !email || !message) {
        res.status(400).json({ error: 'Name, email, and message are required.' });
        return;
      }
      const emailStr = String(email).trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailStr)) {
        res.status(400).json({ error: 'Please provide a valid email address.' });
        return;
      }
      const [saved] = await db
        .insert(contactInquiries)
        .values({
          name: String(name).trim().slice(0, 120),
          email: emailStr.slice(0, 160),
          classInterest: classInterest ? String(classInterest).slice(0, 60) : null,
          message: String(message).trim().slice(0, 2000),
        })
        .returning();

      res.status(201).json({ inquiry: saved, message: 'Thank you. Our academic team will reply within 24 hours.' });
    } catch (err) {
      console.error('Contact form error:', err);
      res.status(500).json({ error: 'Failed to submit inquiry.' });
    }
  });

  // ---------------------------------------------------------------------------
  // 2. AUTHENTICATION & PROFILE ROUTES
  // ---------------------------------------------------------------------------
  app.post('/api/auth/register', rateLimit(25, 60_000), async (req, res) => {
    try {
      const {
        fullName,
        email,
        phone,
        parentContact,
        password,
        classNumber,
        curriculumId,
        parentConsent,
      } = req.body ?? {};
      const cleanName = String(fullName || '').trim();
      const rawEmail = String(email || '').trim().toLowerCase();
      const cleanPhone = String(phone || '').trim();
      const cleanParentContact = String(parentContact || '').trim();
      const rawPassword = String(password || '');
      const grade = Number(classNumber || 6);

      if (cleanName.length < 2) {
        res.status(400).json({ error: 'Please enter the student full name.' });
        return;
      }
      if (!rawEmail && !cleanPhone) {
        res.status(400).json({ error: 'Please provide an email address or phone number.' });
        return;
      }
      if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (cleanPhone && cleanPhone.replace(/\D/g, '').length < 8) {
        res.status(400).json({ error: 'Please enter a valid phone number.' });
        return;
      }
      if (rawPassword.length < 8) {
        res.status(400).json({ error: 'Password must be at least 8 characters long.' });
        return;
      }
      if (!Number.isInteger(grade) || grade < 1 || grade > 10) {
        res.status(400).json({ error: 'Class must be between Class 1 and Class 10.' });
        return;
      }
      if (!parentConsent) {
        res.status(400).json({ error: 'Parent or guardian consent is required for student accounts.' });
        return;
      }

      const cleanEmail =
        rawEmail || `phone-${cleanPhone.replace(/\D/g, '')}@student.veessquare.local`;

      const existing = await db.select().from(profiles).where(eq(profiles.email, cleanEmail)).limit(1);
      if (existing[0]) {
        res.status(409).json({ error: 'An account with this email or phone already exists.' });
        return;
      }

      const [studentRole] = await db.select().from(roles).where(eq(roles.name, 'student')).limit(1);
      const [selectedCls] = await db
        .select()
        .from(classes)
        .where(eq(classes.gradeNumber, grade))
        .limit(1);

      let resolvedCurrId = curriculumId as string | undefined;
      if (!resolvedCurrId) {
        const [defaultCurr] = await db.select().from(curricula).limit(1);
        resolvedCurrId = defaultCurr?.id;
      }

      // IMPORTANT: Create account ONLY. Never grant paid or trial class access before verified payment or authorized trial selection.
      const [created] = await db
        .insert(profiles)
        .values({
          uid: `local-${crypto.randomUUID()}`,
          email: cleanEmail,
          phone: cleanPhone || null,
          parentContact: cleanParentContact || null,
          fullName: cleanName,
          roleId: studentRole?.id,
          roleName: 'student',
          classNumber: grade,
          selectedClassId: selectedCls?.id ?? null,
          curriculumId: resolvedCurrId,
          ageGroup: getAgeBand(grade),
          parentConsent: true,
          passwordHash: hashPassword(rawPassword),
        })
        .returning();

      await db.insert(studentXp).values({
        studentId: created.id,
        totalXp: 0,
        currentLevel: 1,
        streakDays: 1,
        lastActiveDate: new Date().toISOString().slice(0, 10),
      });

      await createUserNotification({
        targetProfileId: created.id,
        targetRole: 'student',
        targetClassNumber: grade,
        title: `Welcome to Vees Square, ${cleanName}`,
        body: `Your Class ${grade} student account is ready. Choose a Class ${grade} subscription plan to unlock lessons, activities, and assessments.`,
        notifyLinkedParents: false,
      });

      const token = signSessionToken({
        profileId: created.id,
        uid: created.uid,
        email: created.email,
        roleName: created.roleName,
      });

      res.status(201).json({
        token,
        profile: sanitizeProfile(created),
        nextRoute: `/subscriptions?class=${grade}`,
      });
    } catch (err) {
      console.error('Register error:', err);
      res.status(500).json({ error: 'Registration failed. Please try again.' });
    }
  });

  app.post('/api/auth/login', rateLimit(25, 60_000), async (req, res) => {
    try {
      const { email, password } = req.body ?? {};
      const cleanEmail = String(email || '').trim().toLowerCase();
      const rawPassword = String(password || '');

      if (!cleanEmail || !rawPassword) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }

      const [found] = await db.select().from(profiles).where(eq(profiles.email, cleanEmail)).limit(1);
      if (!found || !found.passwordHash || !verifyPassword(rawPassword, found.passwordHash)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }
      if (!found.isActive) {
        res.status(403).json({ error: 'This account has been deactivated.' });
        return;
      }

      const token = signSessionToken({
        profileId: found.id,
        uid: found.uid,
        email: found.email,
        roleName: found.roleName,
      });
      res.json({ token, profile: sanitizeProfile(found) });
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'Unable to sign in.' });
    }
  });

  app.post('/api/auth/firebase', rateLimit(25, 60_000), async (req, res) => {
    try {
      const { idToken } = req.body ?? {};
      if (!idToken || typeof idToken !== 'string') {
        res.status(400).json({ error: 'Missing Firebase ID token.' });
        return;
      }
      const profile = await resolveUserFromToken(idToken);
      if (!profile) {
        res.status(401).json({ error: 'Could not verify Google sign-in token.' });
        return;
      }
      const token = signSessionToken({
        profileId: profile.id,
        uid: profile.uid,
        email: profile.email,
        roleName: profile.roleName,
      });
      res.json({ token, profile: sanitizeProfile(profile) });
    } catch (err) {
      console.error('Firebase auth error:', err);
      res.status(500).json({ error: 'Firebase authentication failed.' });
    }
  });

  app.get('/api/auth/demo-accounts', async (_req, res) => {
    if (!ALLOW_DEMO_AUTH) {
      res.json({ enabled: false, accounts: [] });
      return;
    }
    const demoRows = await db
      .select({
        id: profiles.id,
        email: profiles.email,
        fullName: profiles.fullName,
        roleName: profiles.roleName,
        classNumber: profiles.classNumber,
      })
      .from(profiles)
      .where(sql`${profiles.uid} LIKE 'demo-%'`)
      .orderBy(asc(profiles.roleName), asc(profiles.classNumber));
    res.json({ enabled: true, accounts: demoRows });
  });

  app.post('/api/auth/demo-login', rateLimit(30, 60_000), async (req, res) => {
    if (!ALLOW_DEMO_AUTH) {
      res.status(403).json({ error: 'Development demo login is disabled in production.' });
      return;
    }
    const { email } = req.body ?? {};
    if (!email) {
      res.status(400).json({ error: 'Demo account email required.' });
      return;
    }
    const [found] = await db
      .select()
      .from(profiles)
      .where(and(eq(profiles.email, String(email).toLowerCase()), sql`${profiles.uid} LIKE 'demo-%'`))
      .limit(1);
    if (!found) {
      res.status(404).json({ error: 'Demo account not found.' });
      return;
    }
    const token = signSessionToken({
      profileId: found.id,
      uid: found.uid,
      email: found.email,
      roleName: found.roleName,
    });
    res.json({ token, profile: sanitizeProfile(found), devMode: true });
  });

  app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
    res.json({ profile: sanitizeProfile(req.userProfile!) });
  });

  app.patch('/api/auth/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = req.userProfile!;
      const body = (req.body ?? {}) as Record<string, unknown>;

      // Block privilege / subscription tampering from profile endpoint
      if (
        body.roleName !== undefined ||
        body.status !== undefined ||
        body.expiresAt !== undefined ||
        body.subscriptionStatus !== undefined
      ) {
        res.status(403).json({ error: 'Forbidden: cannot modify role or subscription status.' });
        return;
      }

      const { fullName, phone, parentContact, classNumber, curriculumId, avatarConfig } = body;
      const updates: Partial<typeof profiles.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (fullName && String(fullName).trim().length >= 2) {
        updates.fullName = String(fullName).trim().slice(0, 100);
      }
      if (phone !== undefined) {
        updates.phone = phone ? String(phone).trim().slice(0, 30) : null;
      }
      if (parentContact !== undefined) {
        updates.parentContact = parentContact ? String(parentContact).trim().slice(0, 30) : null;
      }
      if (classNumber !== undefined && classNumber !== null) {
        const grade = Number(classNumber);
        if (Number.isInteger(grade) && grade >= 1 && grade <= 10) {
          // Changing class preference NEVER unlocks subscription access for the new class
          const [cls] = await db
            .select()
            .from(classes)
            .where(eq(classes.gradeNumber, grade))
            .limit(1);
          updates.classNumber = grade;
          updates.selectedClassId = cls?.id ?? null;
          updates.ageGroup = getAgeBand(grade);
        }
      }
      if (curriculumId) {
        updates.curriculumId = String(curriculumId);
      }
      if (avatarConfig && typeof avatarConfig === 'object') {
        const ac = avatarConfig as Record<string, unknown>;
        updates.avatarConfig = {
          style: String(ac.style || 'owl'),
          accent: String(ac.accent || '#2563EB'),
          frame: String(ac.frame || 'indigo'),
        };
      }
      const [updated] = await db
        .update(profiles)
        .set(updates)
        .where(eq(profiles.id, user.id))
        .returning();
      res.json({ profile: sanitizeProfile(updated) });
    } catch (err) {
      console.error('Update profile error:', err);
      res.status(500).json({ error: 'Failed to update profile.' });
    }
  });

  // ---------------------------------------------------------------------------
  // 3. CLASS-GATED COURSES, CHAPTERS, SUBTOPICS, ASSESSMENTS & INTERACTIVE VIDEO ENGINE
  // ---------------------------------------------------------------------------
  app.get('/api/courses/:courseId/chapters', requireAuth, async (req: AuthRequest, res) => {
    try {
      const [course] = await db
        .select()
        .from(courses)
        .where(eq(courses.id, req.params.courseId))
        .limit(1);
      if (!course) {
        res.status(404).json({ error: 'Course not found.' });
        return;
      }

      const staff = isStaffRole(req.userProfile?.roleName);
      if (!staff) {
        const [curriculumRow] = await db
          .select()
          .from(curricula)
          .where(eq(curricula.id, course.curriculumId))
          .limit(1);
        if (!course.isPublished || !curriculumRow?.isActive) {
          res.status(403).json({ error: 'This course is currently private.' });
          return;
        }
      }

      const access = await assertClassAccessForUser({
        userProfile: req.userProfile,
        targetClassId: course.classId,
        isPublicSample: course.slug === PUBLIC_SAMPLE_COURSE_SLUG,
      });
      if (!access.allowed) {
        res.status(access.statusCode).json({
          error: access.reason,
          requiresSubscription: true,
          classId: course.classId,
        });
        return;
      }

      const courseChapters = await db
        .select()
        .from(chapters)
        .where(
          staff
            ? eq(chapters.courseId, course.id)
            : and(eq(chapters.courseId, course.id), eq(chapters.isPublished, true))
        )
        .orderBy(asc(chapters.sortOrder));
      const chIds = courseChapters.map((c) => c.id);

      const [chSubtopics, chLessons, chAssessments] = chIds.length
        ? await Promise.all([
            db
              .select()
              .from(subtopics)
              .where(
                staff
                  ? inArray(subtopics.chapterId, chIds)
                  : and(inArray(subtopics.chapterId, chIds), eq(subtopics.isPublished, true))
              )
              .orderBy(asc(subtopics.sortOrder)),
            db
              .select()
              .from(lessons)
              .where(
                staff
                  ? inArray(lessons.chapterId, chIds)
                  : and(inArray(lessons.chapterId, chIds), eq(lessons.isPublished, true))
              )
              .orderBy(asc(lessons.sortOrder)),
            db
              .select()
              .from(assessments)
              .where(
                staff
                  ? inArray(assessments.chapterId, chIds)
                  : and(inArray(assessments.chapterId, chIds), eq(assessments.isPublished, true))
              ),
          ])
        : [[], [], []];

      const publishedSubIds = new Set(chSubtopics.map((s) => s.id));
      const visibleLessons = staff
        ? chLessons
        : chLessons.filter((l) => !l.subtopicId || publishedSubIds.has(l.subtopicId));

      res.json({
        course,
        chapters: courseChapters.map((ch) => ({
          ...ch,
          subtopics: chSubtopics.filter((s) => s.chapterId === ch.id),
          lessons: visibleLessons.filter((l) => l.chapterId === ch.id),
          assessments: chAssessments
            .filter((a) => a.chapterId === ch.id)
            .map((a) => ({
              id: a.id,
              title: a.title,
              description: a.description,
              passingPercent: a.passingPercent,
              questionCount: a.questions.length,
            })),
        })),
      });
    } catch (err) {
      console.error('Course chapters error:', err);
      res.status(500).json({ error: 'Failed to load chapters.' });
    }
  });

  app.get('/api/chapters/:chapterId/content', requireAuth, async (req: AuthRequest, res) => {
    try {
      const [chapter] = await db
        .select()
        .from(chapters)
        .where(eq(chapters.id, req.params.chapterId))
        .limit(1);
      if (!chapter) {
        res.status(404).json({ error: 'Chapter not found.' });
        return;
      }
      const [course] = await db
        .select()
        .from(courses)
        .where(eq(courses.id, chapter.courseId))
        .limit(1);
      if (!course) {
        res.status(404).json({ error: 'Course not found.' });
        return;
      }

      const staff = isStaffRole(req.userProfile?.roleName);
      if (!staff) {
        const [curriculumRow] = await db
          .select()
          .from(curricula)
          .where(eq(curricula.id, course.curriculumId))
          .limit(1);
        if (!chapter.isPublished || !course.isPublished || !curriculumRow?.isActive) {
          res.status(403).json({ error: 'This chapter is currently private.' });
          return;
        }
      }

      const access = await assertClassAccessForUser({
        userProfile: req.userProfile,
        targetClassId: course.classId,
        isPublicSample: course.slug === PUBLIC_SAMPLE_COURSE_SLUG,
      });
      if (!access.allowed) {
        res.status(access.statusCode).json({
          error: access.reason,
          requiresSubscription: true,
          classId: course.classId,
        });
        return;
      }

      const [chSubtopics, chLessons, chAssessments] = await Promise.all([
        db
          .select()
          .from(subtopics)
          .where(
            staff
              ? eq(subtopics.chapterId, chapter.id)
              : and(eq(subtopics.chapterId, chapter.id), eq(subtopics.isPublished, true))
          )
          .orderBy(asc(subtopics.sortOrder)),
        db
          .select()
          .from(lessons)
          .where(
            staff
              ? eq(lessons.chapterId, chapter.id)
              : and(eq(lessons.chapterId, chapter.id), eq(lessons.isPublished, true))
          )
          .orderBy(asc(lessons.sortOrder)),
        db
          .select()
          .from(assessments)
          .where(
            staff
              ? eq(assessments.chapterId, chapter.id)
              : and(eq(assessments.chapterId, chapter.id), eq(assessments.isPublished, true))
          ),
      ]);

      const publishedSubIds = new Set(chSubtopics.map((s) => s.id));
      const visibleLessons = staff
        ? chLessons
        : chLessons.filter((l) => !l.subtopicId || publishedSubIds.has(l.subtopicId));

      res.json({
        chapter,
        course,
        subtopics: chSubtopics,
        lessons: visibleLessons,
        assessments: chAssessments.map((a) => ({
          id: a.id,
          title: a.title,
          description: a.description,
          passingPercent: a.passingPercent,
          questionCount: a.questions.length,
        })),
      });
    } catch (err) {
      console.error('Chapter content error:', err);
      res.status(500).json({ error: 'Failed to load chapter content.' });
    }
  });

  // Strict subscription-gated Student Unit Details (Unit -> Subtopics -> Lessons summary)
  app.get('/api/student/units/:unitId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = req.userProfile!;
      const staff = isStaffRole(user.roleName);
      const [chapter] = await db
        .select()
        .from(chapters)
        .where(eq(chapters.id, req.params.unitId))
        .limit(1);
      if (!chapter || (!staff && !chapter.isPublished)) {
        res.status(404).json({ error: 'Unit not found.' });
        return;
      }

      const [course] = await db
        .select()
        .from(courses)
        .where(eq(courses.id, chapter.courseId))
        .limit(1);
      const [curriculumRow] = course
        ? await db.select().from(curricula).where(eq(curricula.id, course.curriculumId)).limit(1)
        : [];
      if (!course || (!staff && (!course.isPublished || !curriculumRow?.isActive))) {
        res.status(404).json({ error: 'Course not found.' });
        return;
      }

      const [cls] = await db.select().from(classes).where(eq(classes.id, course.classId)).limit(1);
      const access = await assertClassAccessForUser({
        userProfile: user,
        targetClassId: course.classId,
        isPublicSample: course.slug === PUBLIC_SAMPLE_COURSE_SLUG,
      });
      if (!access.allowed) {
        res.status(access.statusCode).json({
          error: access.reason,
          requiresSubscription: true,
          classId: course.classId,
          classNumber: cls?.gradeNumber ?? null,
        });
        return;
      }

      const [subj] = await db.select().from(subjects).where(eq(subjects.id, course.subjectId)).limit(1);
      const courseChapters = await db
        .select()
        .from(chapters)
        .where(
          staff
            ? eq(chapters.courseId, course.id)
            : and(eq(chapters.courseId, course.id), eq(chapters.isPublished, true))
        )
        .orderBy(asc(chapters.sortOrder));
      const unitIndex = Math.max(0, courseChapters.findIndex((c) => c.id === chapter.id));

      const [chSubtopics, rawChLessons, chAssessments] = await Promise.all([
        db
          .select()
          .from(subtopics)
          .where(
            staff
              ? eq(subtopics.chapterId, chapter.id)
              : and(eq(subtopics.chapterId, chapter.id), eq(subtopics.isPublished, true))
          )
          .orderBy(asc(subtopics.sortOrder)),
        db
          .select()
          .from(lessons)
          .where(
            staff
              ? eq(lessons.chapterId, chapter.id)
              : and(eq(lessons.chapterId, chapter.id), eq(lessons.isPublished, true))
          )
          .orderBy(asc(lessons.sortOrder)),
        db
          .select()
          .from(assessments)
          .where(
            staff
              ? eq(assessments.chapterId, chapter.id)
              : and(eq(assessments.chapterId, chapter.id), eq(assessments.isPublished, true))
          ),
      ]);

      const publishedSubIds = new Set(chSubtopics.map((s) => s.id));
      const chLessons = staff
        ? rawChLessons
        : rawChLessons.filter((l) => !l.subtopicId || publishedSubIds.has(l.subtopicId));

      const lessonIds = chLessons.map((l) => l.id);
      const assessmentIds = chAssessments.map((a) => a.id);

      const [interactionsRows, progressRows, answerRows, submissionRows] = await Promise.all([
        lessonIds.length
          ? db.select().from(videoInteractions).where(inArray(videoInteractions.lessonId, lessonIds))
          : [],
        lessonIds.length
          ? db
              .select()
              .from(lessonProgress)
              .where(and(eq(lessonProgress.studentId, user.id), inArray(lessonProgress.lessonId, lessonIds)))
          : [],
        lessonIds.length
          ? db
              .select()
              .from(studentAnswers)
              .where(and(eq(studentAnswers.studentId, user.id), inArray(studentAnswers.lessonId, lessonIds)))
          : [],
        assessmentIds.length
          ? db
              .select()
              .from(assessmentSubmissions)
              .where(
                and(
                  eq(assessmentSubmissions.studentId, user.id),
                  inArray(assessmentSubmissions.assessmentId, assessmentIds)
                )
              )
          : [],
      ]);

      const progByLesson = new Map(progressRows.map((p) => [p.lessonId, p]));
      const bestSubByAssessment = new Map<string, typeof assessmentSubmissions.$inferSelect>();
      for (const s of submissionRows) {
        const prev = bestSubByAssessment.get(s.assessmentId);
        if (!prev || s.scorePercent > prev.scorePercent) {
          bestSubByAssessment.set(s.assessmentId, s);
        }
      }

      const unit = buildUnitProgress({
        id: chapter.id,
        unitNumber: unitIndex + 1,
        title: chapter.title,
        description: chapter.description,
        courseId: course.id,
        courseTitle: course.title,
        classId: course.classId,
        className: cls?.name ?? 'Class',
        gradeNumber: cls?.gradeNumber ?? 6,
        subjectId: course.subjectId,
        subjectName: subj?.name ?? 'Mathematics',
        sortOrder: chapter.sortOrder,
        subtopics: chSubtopics,
        lessons: chLessons.map((l) => {
          const prog = progByLesson.get(l.id);
          const lessonInterCount = interactionsRows.filter((vi) => vi.lessonId === l.id).length;
          const completedInterIds = new Set<string>(prog?.completedInteractionIds ?? []);
          for (const ans of answerRows) {
            if (ans.lessonId === l.id && ans.isCorrect && ans.interactionId) {
              completedInterIds.add(ans.interactionId);
            }
          }
          return {
            id: l.id,
            chapterId: l.chapterId,
            subtopicId: l.subtopicId,
            title: l.title,
            summary: l.summary,
            durationSeconds: l.durationSeconds,
            sortOrder: l.sortOrder,
            activityCount: lessonInterCount,
            completedActivityCount: completedInterIds.size,
            completionPercent: prog?.completionPercent ?? 0,
            isCompleted: prog?.isCompleted ?? false,
            lastPositionSeconds: prog?.lastPositionSeconds ?? 0,
            updatedAt: prog?.updatedAt ?? null,
          };
        }),
        assessments: chAssessments.map((a) => {
          const best = bestSubByAssessment.get(a.id);
          return {
            id: a.id,
            title: a.title,
            description: a.description,
            passingPercent: a.passingPercent,
            questionCount: a.questions.length,
            bestSubmission: best
              ? {
                  scorePercent: best.scorePercent,
                  passed: best.passed,
                  submittedAt: best.submittedAt.toISOString(),
                }
              : null,
          };
        }),
      });

      res.json({
        unit,
        course,
        classInfo: cls ?? null,
        subject: subj ?? null,
      });
    } catch (err) {
      console.error('Student unit detail error:', err);
      res.status(500).json({ error: 'Failed to load unit details.' });
    }
  });

  // Strict subscription-gated Student Subtopic Details (Subtopic -> Accessible Published Lessons)
  app.get('/api/student/subtopics/:subtopicId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = req.userProfile!;
      const staff = isStaffRole(user.roleName);
      const [sub] = await db
        .select()
        .from(subtopics)
        .where(eq(subtopics.id, req.params.subtopicId))
        .limit(1);
      if (!sub || (!staff && !sub.isPublished)) {
        res.status(404).json({ error: 'Subtopic not found.' });
        return;
      }

      const [chapter] = await db
        .select()
        .from(chapters)
        .where(eq(chapters.id, sub.chapterId))
        .limit(1);
      if (!chapter || (!staff && !chapter.isPublished)) {
        res.status(404).json({ error: 'Unit not found.' });
        return;
      }

      const [course] = await db
        .select()
        .from(courses)
        .where(eq(courses.id, chapter.courseId))
        .limit(1);
      const [curriculumRow] = course
        ? await db.select().from(curricula).where(eq(curricula.id, course.curriculumId)).limit(1)
        : [];
      if (!course || (!staff && (!course.isPublished || !curriculumRow?.isActive))) {
        res.status(404).json({ error: 'Course not found.' });
        return;
      }

      const [cls] = await db.select().from(classes).where(eq(classes.id, course.classId)).limit(1);
      const access = await assertClassAccessForUser({
        userProfile: user,
        targetClassId: course.classId,
        isPublicSample: course.slug === PUBLIC_SAMPLE_COURSE_SLUG,
      });
      if (!access.allowed) {
        res.status(access.statusCode).json({
          error: access.reason,
          requiresSubscription: true,
          classId: course.classId,
          classNumber: cls?.gradeNumber ?? null,
        });
        return;
      }

      const [subj] = await db.select().from(subjects).where(eq(subjects.id, course.subjectId)).limit(1);
      const [courseChapters, chSubtopics, rawChLessons, chAssessments] = await Promise.all([
        db
          .select()
          .from(chapters)
          .where(
            staff
              ? eq(chapters.courseId, course.id)
              : and(eq(chapters.courseId, course.id), eq(chapters.isPublished, true))
          )
          .orderBy(asc(chapters.sortOrder)),
        db
          .select()
          .from(subtopics)
          .where(
            staff
              ? eq(subtopics.chapterId, chapter.id)
              : and(eq(subtopics.chapterId, chapter.id), eq(subtopics.isPublished, true))
          )
          .orderBy(asc(subtopics.sortOrder)),
        db
          .select()
          .from(lessons)
          .where(
            staff
              ? eq(lessons.chapterId, chapter.id)
              : and(eq(lessons.chapterId, chapter.id), eq(lessons.isPublished, true))
          )
          .orderBy(asc(lessons.sortOrder)),
        db
          .select()
          .from(assessments)
          .where(
            staff
              ? eq(assessments.chapterId, chapter.id)
              : and(eq(assessments.chapterId, chapter.id), eq(assessments.isPublished, true))
          ),
      ]);

      const publishedSubIds = new Set(chSubtopics.map((s) => s.id));
      const chLessons = staff
        ? rawChLessons
        : rawChLessons.filter((l) => !l.subtopicId || publishedSubIds.has(l.subtopicId));

      const unitIndex = Math.max(0, courseChapters.findIndex((c) => c.id === chapter.id));
      const lessonIds = chLessons.map((l) => l.id);
      const assessmentIds = chAssessments.map((a) => a.id);

      const [interactionsRows, progressRows, answerRows, submissionRows] = await Promise.all([
        lessonIds.length
          ? db.select().from(videoInteractions).where(inArray(videoInteractions.lessonId, lessonIds))
          : [],
        lessonIds.length
          ? db
              .select()
              .from(lessonProgress)
              .where(and(eq(lessonProgress.studentId, user.id), inArray(lessonProgress.lessonId, lessonIds)))
          : [],
        lessonIds.length
          ? db
              .select()
              .from(studentAnswers)
              .where(and(eq(studentAnswers.studentId, user.id), inArray(studentAnswers.lessonId, lessonIds)))
          : [],
        assessmentIds.length
          ? db
              .select()
              .from(assessmentSubmissions)
              .where(
                and(
                  eq(assessmentSubmissions.studentId, user.id),
                  inArray(assessmentSubmissions.assessmentId, assessmentIds)
                )
              )
          : [],
      ]);

      const progByLesson = new Map(progressRows.map((p) => [p.lessonId, p]));
      const bestSubByAssessment = new Map<string, typeof assessmentSubmissions.$inferSelect>();
      for (const s of submissionRows) {
        const prev = bestSubByAssessment.get(s.assessmentId);
        if (!prev || s.scorePercent > prev.scorePercent) {
          bestSubByAssessment.set(s.assessmentId, s);
        }
      }

      const unit = buildUnitProgress({
        id: chapter.id,
        unitNumber: unitIndex + 1,
        title: chapter.title,
        description: chapter.description,
        courseId: course.id,
        courseTitle: course.title,
        classId: course.classId,
        className: cls?.name ?? 'Class',
        gradeNumber: cls?.gradeNumber ?? 6,
        subjectId: course.subjectId,
        subjectName: subj?.name ?? 'Mathematics',
        sortOrder: chapter.sortOrder,
        subtopics: chSubtopics,
        lessons: chLessons.map((l) => {
          const prog = progByLesson.get(l.id);
          const lessonInterCount = interactionsRows.filter((vi) => vi.lessonId === l.id).length;
          const completedInterIds = new Set<string>(prog?.completedInteractionIds ?? []);
          for (const ans of answerRows) {
            if (ans.lessonId === l.id && ans.isCorrect && ans.interactionId) {
              completedInterIds.add(ans.interactionId);
            }
          }
          return {
            id: l.id,
            chapterId: l.chapterId,
            subtopicId: l.subtopicId,
            title: l.title,
            summary: l.summary,
            durationSeconds: l.durationSeconds,
            sortOrder: l.sortOrder,
            activityCount: lessonInterCount,
            completedActivityCount: completedInterIds.size,
            completionPercent: prog?.completionPercent ?? 0,
            isCompleted: prog?.isCompleted ?? false,
            lastPositionSeconds: prog?.lastPositionSeconds ?? 0,
            updatedAt: prog?.updatedAt ?? null,
          };
        }),
        assessments: chAssessments.map((a) => {
          const best = bestSubByAssessment.get(a.id);
          return {
            id: a.id,
            title: a.title,
            description: a.description,
            passingPercent: a.passingPercent,
            questionCount: a.questions.length,
            bestSubmission: best
              ? {
                  scorePercent: best.scorePercent,
                  passed: best.passed,
                  submittedAt: best.submittedAt.toISOString(),
                }
              : null,
          };
        }),
      });

      const targetSubtopic = unit.subtopics.find((s) => s.id === sub.id);
      if (!targetSubtopic) {
        res.status(404).json({ error: 'Subtopic not found inside unit.' });
        return;
      }

      res.json({
        subtopic: targetSubtopic,
        unit: {
          id: unit.id,
          unitNumber: unit.unitNumber,
          title: unit.title,
          description: unit.description,
          completionPercent: unit.completionPercent,
          status: unit.status,
        },
        assessments: unit.assessments,
        course,
        classInfo: cls ?? null,
        subject: subj ?? null,
      });
    } catch (err) {
      console.error('Student subtopic detail error:', err);
      res.status(500).json({ error: 'Failed to load subtopic lessons.' });
    }
  });

  app.get('/api/lessons/:lessonId/playback-token', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const hierarchy = await resolveLessonHierarchy(req.params.lessonId);
      if (!hierarchy) {
        res.status(404).json({ error: 'Lesson not found.' });
        return;
      }

      const isStaff =
        req.userProfile && isStaffRole(req.userProfile.roleName);

      if (!isStaff && !isLessonPubliclyVisible(hierarchy)) {
        res.status(403).json({ error: 'This lesson is currently private or not yet published.' });
        return;
      }

      const access = await assertClassAccessForUser({
        userProfile: req.userProfile,
        targetClassId: hierarchy.course.classId,
        isPublicSample: hierarchy.isPublicSample,
      });
      if (!access.allowed) {
        res.status(access.statusCode).json({
          error: access.reason,
          requiresSubscription: true,
          classId: hierarchy.course.classId,
          classNumber: hierarchy.classInfo?.gradeNumber ?? null,
        });
        return;
      }

      const playbackToken = signPlaybackToken(
        {
          userId: req.userProfile?.id || 'public-sample',
          lessonId: hierarchy.lesson.id,
          classId: hierarchy.course.classId,
        },
        getSessionSecret(),
        15 * 60_000
      );

      res.json({
        token: playbackToken,
        streamUrl: `/api/videos/stream/${hierarchy.lesson.id}?token=${encodeURIComponent(playbackToken)}`,
        expiresInSeconds: 900,
      });
    } catch (err) {
      console.error('Playback token error:', err);
      res.status(500).json({ error: 'Unable to issue playback token.' });
    }
  });

  app.get('/api/videos/stream/:lessonId', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const token = String(req.query.token || '');
      const payload = verifyPlaybackToken(token, getSessionSecret(), req.params.lessonId);
      if (!payload) {
        res.status(403).json({ error: 'Invalid or expired video playback token.' });
        return;
      }

      const hierarchy = await resolveLessonHierarchy(req.params.lessonId);
      if (!hierarchy) {
        res.status(404).json({ error: 'Lesson not found.' });
        return;
      }

      let tokenUser: typeof profiles.$inferSelect | null = null;
      if (payload.userId !== 'public-sample') {
        const [found] = await db
          .select()
          .from(profiles)
          .where(eq(profiles.id, payload.userId))
          .limit(1);
        tokenUser = found ?? null;
      }

      const isStaffToken = tokenUser && isStaffRole(tokenUser.roleName);

      if (!isStaffToken && !isLessonPubliclyVisible(hierarchy)) {
        res.status(403).json({ error: 'This lesson is currently private and unavailable to students.' });
        return;
      }

      if (!hierarchy.isPublicSample) {
        if (!tokenUser || !tokenUser.isActive) {
          res.status(403).json({ error: 'Invalid playback session.' });
          return;
        }
        const access = await assertClassAccessForUser({
          userProfile: tokenUser,
          targetClassId: hierarchy.course.classId,
          isPublicSample: false,
        });
        if (!access.allowed) {
          res.status(403).json({ error: access.reason });
          return;
        }
      }

      const [video] = await db
        .select()
        .from(videos)
        .where(eq(videos.lessonId, hierarchy.lesson.id))
        .limit(1);
      if (!video) {
        res.status(404).json({ error: 'Video not found.' });
        return;
      }

      if (/^https?:\/\//i.test(video.videoUrl)) {
        res.redirect(302, video.videoUrl);
        return;
      }

      const relPath = video.videoUrl.replace(/^\/+/, '');
      const filePath = path.resolve(process.cwd(), 'public', relPath);
      const publicVideosDir = path.resolve(process.cwd(), 'public', 'videos');
      if (!filePath.startsWith(publicVideosDir + path.sep) || !fs.existsSync(filePath)) {
        res.status(404).json({ error: 'Video stream source unavailable.' });
        return;
      }

      streamRangeVideoFile(req, res, filePath);
    } catch (err) {
      console.error('Video stream error:', err);
      res.status(500).json({ error: 'Failed to stream lesson video.' });
    }
  });

  app.get('/api/lessons/:lessonId', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const hierarchy = await resolveLessonHierarchy(req.params.lessonId);
      if (!hierarchy) {
        res.status(404).json({ error: 'Lesson not found' });
        return;
      }

      const { lesson, chapter, course, classInfo, isPublicSample } = hierarchy;
      const user = req.userProfile;
      const isStaffUser = user && isStaffRole(user.roleName);

      if (!isStaffUser && !isLessonPubliclyVisible(hierarchy)) {
        res.status(403).json({
          error: 'This lesson is currently private and not available to students.',
          classId: course.classId,
          classNumber: classInfo?.gradeNumber ?? null,
        });
        return;
      }

      const access = await assertClassAccessForUser({
        userProfile: user,
        targetClassId: course.classId,
        isPublicSample,
      });

      if (!access.allowed) {
        res.status(access.statusCode).json({
          error: access.reason,
          requiresSubscription: true,
          classId: course.classId,
          classNumber: classInfo?.gradeNumber ?? null,
          className: classInfo?.name ?? null,
          courseTitle: course.title,
        });
        return;
      }

      const [video] = await db
        .select()
        .from(videos)
        .where(eq(videos.lessonId, lesson.id))
        .limit(1);

      const interactions = await db
        .select()
        .from(videoInteractions)
        .where(eq(videoInteractions.lessonId, lesson.id))
        .orderBy(asc(videoInteractions.timestampSeconds));

      const activityIds = interactions.map((i) => i.activityId);
      const actRows = activityIds.length
        ? await db.select().from(activities).where(inArray(activities.id, activityIds))
        : [];
      const optRows = activityIds.length
        ? await db
            .select()
            .from(activityOptions)
            .where(inArray(activityOptions.activityId, activityIds))
            .orderBy(asc(activityOptions.sortOrder))
        : [];

      const isStaff = user && (user.roleName === 'super_admin' || user.roleName === 'teacher');

      const actMap = new Map(
        actRows.map((a) => [
          a.id,
          {
            id: a.id,
            title: a.title,
            activityType: a.activityType,
            instructions: a.instructions,
            question: a.question,
            config: a.config,
            hint: a.hint,
            difficulty: a.difficulty,
            points: a.points,
            maxRetries: a.maxRetries,
            timeLimitSeconds: a.timeLimitSeconds,
            options: optRows
              .filter((o) => o.activityId === a.id)
              .map((o) => ({ id: o.id, optionKey: o.optionKey, label: o.label })),
            ...(isStaff ? { correctAnswer: a.correctAnswer, explanation: a.explanation } : {}),
          },
        ])
      );

      let progressRow: typeof lessonProgress.$inferSelect | null = null;
      let previousAnswers: (typeof studentAnswers.$inferSelect)[] = [];
      if (user) {
        const [prog] = await db
          .select()
          .from(lessonProgress)
          .where(and(eq(lessonProgress.studentId, user.id), eq(lessonProgress.lessonId, lesson.id)))
          .limit(1);
        progressRow = prog ?? null;
        previousAnswers = await db
          .select()
          .from(studentAnswers)
          .where(and(eq(studentAnswers.studentId, user.id), eq(studentAnswers.lessonId, lesson.id)));
      }

      const [rawSiblingLessons, publishedChapterSubtopics] = await Promise.all([
        db
          .select()
          .from(lessons)
          .where(
            isStaffUser
              ? eq(lessons.chapterId, chapter.id)
              : and(eq(lessons.chapterId, chapter.id), eq(lessons.isPublished, true))
          )
          .orderBy(asc(lessons.sortOrder)),
        isStaffUser
          ? Promise.resolve([])
          : db
              .select()
              .from(subtopics)
              .where(and(eq(subtopics.chapterId, chapter.id), eq(subtopics.isPublished, true))),
      ]);
      const publishedSubSet = new Set(publishedChapterSubtopics.map((s) => s.id));
      const siblingLessons = isStaffUser
        ? rawSiblingLessons
        : rawSiblingLessons.filter((l) => !l.subtopicId || publishedSubSet.has(l.subtopicId));

      const playbackToken = signPlaybackToken(
        {
          userId: user?.id || 'public-sample',
          lessonId: lesson.id,
          classId: course.classId,
        },
        getSessionSecret(),
        15 * 60_000
      );

      res.json({
        lesson,
        chapter,
        course,
        classInfo,
        siblingLessons,
        video: video
          ? {
              ...video,
              videoUrl: `/api/videos/stream/${lesson.id}?token=${encodeURIComponent(playbackToken)}`,
            }
          : null,
        interactions: interactions.map((inter) => ({
          ...inter,
          activity: actMap.get(inter.activityId) || null,
        })),
        progress: progressRow,
        previousAnswers,
      });
    } catch (err) {
      console.error('Lesson load failed:', err);
      res.status(500).json({ error: 'Unable to load interactive lesson.' });
    }
  });

  app.post(
    '/api/lessons/:lessonId/interactions/:interactionId/submit',
    optionalAuth,
    async (req: AuthRequest, res) => {
      try {
        const { lessonId, interactionId } = req.params;
        const { submittedAnswer } = req.body ?? {};
        const user = req.userProfile;

        const hierarchy = await resolveLessonHierarchy(lessonId);
        if (!hierarchy) {
          res.status(404).json({ error: 'Lesson not found.' });
          return;
        }
        const isStaff = user && isStaffRole(user.roleName);
        if (!isStaff && !isLessonPubliclyVisible(hierarchy)) {
          res.status(403).json({ error: 'Private or draft lessons cannot be submitted by students.' });
          return;
        }
        const access = await assertClassAccessForUser({
          userProfile: user,
          targetClassId: hierarchy.course.classId,
          isPublicSample: hierarchy.isPublicSample,
        });
        if (!access.allowed) {
          res.status(access.statusCode).json({ error: access.reason, requiresSubscription: true });
          return;
        }

        const [interaction] = await db
          .select()
          .from(videoInteractions)
          .where(and(eq(videoInteractions.id, interactionId), eq(videoInteractions.lessonId, lessonId)))
          .limit(1);
        if (!interaction) {
          res.status(404).json({ error: 'Video interaction not found.' });
          return;
        }

        const [activity] = await db
          .select()
          .from(activities)
          .where(eq(activities.id, interaction.activityId))
          .limit(1);
        if (!activity) {
          res.status(404).json({ error: 'Activity not found.' });
          return;
        }

        let attemptNumber = 1;
        let alreadyCompleted = false;

        if (user) {
          const priorAttempts = await db
            .select()
            .from(studentAnswers)
            .where(
              and(
                eq(studentAnswers.studentId, user.id),
                eq(studentAnswers.lessonId, lessonId),
                eq(studentAnswers.interactionId, interactionId)
              )
            );
          attemptNumber = priorAttempts.length + 1;
          alreadyCompleted = priorAttempts.some((a) => a.isCorrect);
        }

        const outcome = validateActivityAnswer(
          {
            id: activity.id,
            activityType: activity.activityType,
            correctAnswer: activity.correctAnswer,
            points: activity.points,
            maxRetries: activity.maxRetries,
            config: activity.config,
          },
          submittedAnswer,
          attemptNumber,
          alreadyCompleted
        );

        let totalXp = 0;
        let levelInfo = calculateLevelFromXp(0);
        let newlyUnlocked: (typeof achievements.$inferSelect)[] = [];

        if (user) {
          await db.insert(studentAnswers).values({
            studentId: user.id,
            lessonId,
            interactionId,
            activityId: activity.id,
            submittedAnswer: submittedAnswer ?? null,
            isCorrect: outcome.isCorrect,
            attemptNumber,
            xpAwarded: outcome.xpAwarded,
          });

          const allInteractions = await db
            .select()
            .from(videoInteractions)
            .where(eq(videoInteractions.lessonId, lessonId));

          const [existingProg] = await db
            .select()
            .from(lessonProgress)
            .where(and(eq(lessonProgress.studentId, user.id), eq(lessonProgress.lessonId, lessonId)))
            .limit(1);

          const completedSet = new Set<string>(existingProg?.completedInteractionIds ?? []);
          if (outcome.isCorrect || !outcome.canRetry) {
            completedSet.add(interactionId);
          }
          const completedArr = Array.from(completedSet);
          const pct = allInteractions.length
            ? Math.min(100, Math.round((completedArr.length / allInteractions.length) * 100))
            : 100;

          await db
            .insert(lessonProgress)
            .values({
              studentId: user.id,
              lessonId,
              lastPositionSeconds: interaction.timestampSeconds,
              completedInteractionIds: completedArr,
              completionPercent: pct,
              isCompleted: pct === 100,
              updatedAt: new Date(),
            })
            .onConflictDoUpdate({
              target: [lessonProgress.studentId, lessonProgress.lessonId],
              set: {
                completedInteractionIds: completedArr,
                completionPercent: pct,
                isCompleted: pct === 100,
                updatedAt: new Date(),
              },
            });

          const [xpRow] = await db
            .select()
            .from(studentXp)
            .where(eq(studentXp.studentId, user.id))
            .limit(1);

          const prevXp = xpRow?.totalXp ?? 0;
          totalXp = prevXp + outcome.xpAwarded;
          levelInfo = calculateLevelFromXp(totalXp);
          const today = new Date().toISOString().slice(0, 10);
          let streakDays = xpRow?.streakDays ?? 1;
          if (xpRow?.lastActiveDate && xpRow.lastActiveDate !== today) {
            streakDays += 1;
          }

          await db
            .insert(studentXp)
            .values({
              studentId: user.id,
              totalXp,
              currentLevel: levelInfo.level,
              streakDays,
              lastActiveDate: today,
              updatedAt: new Date(),
            })
            .onConflictDoUpdate({
              target: studentXp.studentId,
              set: {
                totalXp,
                currentLevel: levelInfo.level,
                streakDays,
                lastActiveDate: today,
                updatedAt: new Date(),
              },
            });

          const achRes = await evaluateAndAwardAchievements(user.id, totalXp, streakDays);
          newlyUnlocked = achRes.newlyUnlocked;
          totalXp += achRes.bonusXp;
          levelInfo = calculateLevelFromXp(totalXp);
        }

        const revealSolution = outcome.isCorrect || !outcome.canRetry;
        res.json({
          isCorrect: outcome.isCorrect,
          xpAwarded: outcome.xpAwarded,
          canRetry: outcome.canRetry,
          attemptNumber,
          hint: !outcome.isCorrect ? activity.hint : null,
          explanation: revealSolution ? activity.explanation : null,
          correctAnswer: revealSolution ? activity.correctAnswer : null,
          totalXp,
          levelInfo,
          newlyUnlocked,
        });
      } catch (err) {
        console.error('Submit answer error:', err);
        res.status(500).json({ error: 'Unable to validate activity answer.' });
      }
    }
  );

  app.post('/api/lessons/:lessonId/progress', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = req.userProfile!;
      const { lessonId } = req.params;
      const hierarchy = await resolveLessonHierarchy(lessonId);
      if (!hierarchy) {
        res.status(404).json({ error: 'Lesson not found.' });
        return;
      }
      const isStaff = isStaffRole(user.roleName);
      if (!isStaff && !isLessonPubliclyVisible(hierarchy)) {
        res.status(403).json({ error: 'Private or draft lessons cannot record student progress.' });
        return;
      }
      const access = await assertClassAccessForUser({
        userProfile: user,
        targetClassId: hierarchy.course.classId,
        isPublicSample: hierarchy.isPublicSample,
      });
      if (!access.allowed) {
        res.status(access.statusCode).json({ error: access.reason, requiresSubscription: true });
        return;
      }

      const { positionSeconds, completed } = req.body ?? {};
      const safePos = Math.max(0, Math.floor(Number(positionSeconds || 0)));

      const [existing] = await db
        .select()
        .from(lessonProgress)
        .where(and(eq(lessonProgress.studentId, user.id), eq(lessonProgress.lessonId, lessonId)))
        .limit(1);

      const allInteractions = await db
        .select()
        .from(videoInteractions)
        .where(eq(videoInteractions.lessonId, lessonId));

      const completedIds = existing?.completedInteractionIds ?? [];
      const requiredDone = allInteractions
        .filter((i) => i.isRequired)
        .every((i) => completedIds.includes(i.id));

      const isCompleted = Boolean(existing?.isCompleted || (completed && requiredDone));
      const completionPercent = isCompleted
        ? 100
        : allInteractions.length
        ? Math.min(95, Math.round((completedIds.length / allInteractions.length) * 100))
        : completed
        ? 100
        : existing?.completionPercent ?? 0;

      const [saved] = await db
        .insert(lessonProgress)
        .values({
          studentId: user.id,
          lessonId,
          lastPositionSeconds: safePos,
          completedInteractionIds: completedIds,
          completionPercent,
          isCompleted,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [lessonProgress.studentId, lessonProgress.lessonId],
          set: {
            lastPositionSeconds: safePos,
            completionPercent,
            isCompleted,
            updatedAt: new Date(),
          },
        })
        .returning();

      res.json({ progress: saved });
    } catch (err) {
      console.error('Save progress error:', err);
      res.status(500).json({ error: 'Failed to save lesson progress.' });
    }
  });

  // Assessments (strictly class-subscription gated)
  app.get('/api/assessments/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const hierarchy = await resolveAssessmentHierarchy(req.params.id);
      if (!hierarchy) {
        res.status(404).json({ error: 'Assessment not found.' });
        return;
      }
      const staff = isStaffRole(req.userProfile?.roleName);
      if (
        !staff &&
        (!hierarchy.assessment.isPublished ||
          (hierarchy.chapter && !hierarchy.chapter.isPublished) ||
          (hierarchy.course && !hierarchy.course.isPublished) ||
          (hierarchy.curriculum && !hierarchy.curriculum.isActive))
      ) {
        res.status(403).json({ error: 'This assessment is currently private.' });
        return;
      }
      const access = await assertClassAccessForUser({
        userProfile: req.userProfile,
        targetClassId: hierarchy.assessment.classId,
        isPublicSample: false,
      });
      if (!access.allowed) {
        res.status(access.statusCode).json({ error: access.reason, requiresSubscription: true });
        return;
      }

      const [latestSubmission] = await db
        .select()
        .from(assessmentSubmissions)
        .where(
          and(
            eq(assessmentSubmissions.assessmentId, hierarchy.assessment.id),
            eq(assessmentSubmissions.studentId, req.userProfile!.id)
          )
        )
        .orderBy(desc(assessmentSubmissions.submittedAt))
        .limit(1);

      res.json({
        assessment: {
          id: hierarchy.assessment.id,
          title: hierarchy.assessment.title,
          description: hierarchy.assessment.description,
          passingPercent: hierarchy.assessment.passingPercent,
          classId: hierarchy.assessment.classId,
          chapterId: hierarchy.assessment.chapterId,
          questions: hierarchy.assessment.questions.map((q) => ({
            id: q.id,
            prompt: q.prompt,
            options: q.options,
          })),
        },
        classInfo: hierarchy.classInfo,
        chapter: hierarchy.chapter,
        latestSubmission: latestSubmission ?? null,
      });
    } catch (err) {
      console.error('Assessment load error:', err);
      res.status(500).json({ error: 'Failed to load assessment.' });
    }
  });

  app.post('/api/assessments/:id/submit', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = req.userProfile!;
      const hierarchy = await resolveAssessmentHierarchy(req.params.id);
      if (!hierarchy) {
        res.status(404).json({ error: 'Assessment not found.' });
        return;
      }
      const staff = isStaffRole(user.roleName);
      if (
        !staff &&
        (!hierarchy.assessment.isPublished ||
          (hierarchy.chapter && !hierarchy.chapter.isPublished) ||
          (hierarchy.course && !hierarchy.course.isPublished) ||
          (hierarchy.curriculum && !hierarchy.curriculum.isActive))
      ) {
        res.status(403).json({ error: 'This assessment is currently private.' });
        return;
      }
      const access = await assertClassAccessForUser({
        userProfile: user,
        targetClassId: hierarchy.assessment.classId,
        isPublicSample: false,
      });
      if (!access.allowed) {
        res.status(access.statusCode).json({ error: access.reason, requiresSubscription: true });
        return;
      }

      const { answers } = req.body ?? {};
      const submittedArr = Array.isArray(answers) ? answers.map((a) => Number(a)) : [];
      const questions = hierarchy.assessment.questions;
      if (questions.length === 0) {
        res.status(400).json({ error: 'Assessment has no questions.' });
        return;
      }

      let correctCount = 0;
      const feedback = questions.map((q, idx) => {
        const chosen = submittedArr[idx];
        const isCorrect = chosen === q.correctIndex;
        if (isCorrect) correctCount += 1;
        return {
          questionId: q.id,
          isCorrect,
          correctIndex: q.correctIndex,
          explanation: q.explanation,
        };
      });

      const scorePercent = Math.round((correctCount / questions.length) * 100);
      const passed = scorePercent >= hierarchy.assessment.passingPercent;

      const [submission] = await db
        .insert(assessmentSubmissions)
        .values({
          assessmentId: hierarchy.assessment.id,
          studentId: user.id,
          answers: submittedArr,
          scorePercent,
          passed,
        })
        .returning();

      res.json({ submission, scorePercent, passed, correctCount, totalQuestions: questions.length, feedback });
    } catch (err) {
      console.error('Assessment submit error:', err);
      res.status(500).json({ error: 'Failed to submit assessment.' });
    }
  });

  // ---------------------------------------------------------------------------
  // 4. STUDENT DASHBOARD, GAMIFICATION & NOTIFICATIONS
  // ---------------------------------------------------------------------------
  app.get('/api/student/dashboard', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = req.userProfile!;
      const [xpRow] = await db
        .select()
        .from(studentXp)
        .where(eq(studentXp.studentId, user.id))
        .limit(1);

      const totalXp = xpRow?.totalXp ?? 0;
      const levelInfo = calculateLevelFromXp(totalXp);

      const userSubs = await getEffectiveSubscriptionsForUser(user);
      const activeClassIds = getActiveSubscribedClassIds(userSubs);

      const [
        allCourses,
        allClasses,
        allCurricula,
        allSubjects,
        allChapters,
        allSubtopics,
        allLessons,
        allInteractions,
        allAssessments,
        allPlans,
        progressRows,
        userPayments,
        userSubmissions,
        allStudentAnswers,
      ] = await Promise.all([
        db
          .select()
          .from(courses)
          .where(and(eq(courses.isPublished, true), ne(courses.slug, PUBLIC_SAMPLE_COURSE_SLUG)))
          .orderBy(asc(courses.sortOrder)),
        db.select().from(classes).orderBy(asc(classes.gradeNumber)),
        db.select().from(curricula),
        db.select().from(subjects).orderBy(asc(subjects.name)),
        db.select().from(chapters).where(eq(chapters.isPublished, true)).orderBy(asc(chapters.sortOrder)),
        db.select().from(subtopics).where(eq(subtopics.isPublished, true)).orderBy(asc(subtopics.sortOrder)),
        db.select().from(lessons).where(eq(lessons.isPublished, true)).orderBy(asc(lessons.sortOrder)),
        db.select().from(videoInteractions),
        db.select().from(assessments).where(eq(assessments.isPublished, true)),
        db.select().from(plans),
        db
          .select()
          .from(lessonProgress)
          .where(eq(lessonProgress.studentId, user.id))
          .orderBy(desc(lessonProgress.updatedAt)),
        db.select().from(payments).where(eq(payments.studentId, user.id)).orderBy(desc(payments.createdAt)),
        db.select().from(assessmentSubmissions).where(eq(assessmentSubmissions.studentId, user.id)),
        db
          .select()
          .from(studentAnswers)
          .where(eq(studentAnswers.studentId, user.id))
          .orderBy(desc(studentAnswers.answeredAt)),
      ]);

      const classMap = new Map(allClasses.map((c) => [c.id, c]));
      const currMap = new Map(allCurricula.map((c) => [c.id, c]));
      const publishedSubtopicIds = new Set(allSubtopics.map((s) => s.id));
      const subjectMap = new Map(allSubjects.map((s) => [s.id, s]));
      const planMap = new Map(allPlans.map((p) => [p.id, p]));
      const progByLesson = new Map(progressRows.map((p) => [p.lessonId, p]));
      const interactionCountByLesson = new Map<string, number>();
      for (const vi of allInteractions) {
        interactionCountByLesson.set(vi.lessonId, (interactionCountByLesson.get(vi.lessonId) ?? 0) + 1);
      }
      const completedInteractionsByLesson = new Map<string, Set<string>>();
      for (const p of progressRows) {
        completedInteractionsByLesson.set(p.lessonId, new Set(p.completedInteractionIds ?? []));
      }
      for (const ans of allStudentAnswers) {
        if (ans.isCorrect && ans.interactionId) {
          const set = completedInteractionsByLesson.get(ans.lessonId) ?? new Set<string>();
          set.add(ans.interactionId);
          completedInteractionsByLesson.set(ans.lessonId, set);
        }
      }

      const bestSubByAssessment = new Map<string, typeof assessmentSubmissions.$inferSelect>();
      for (const s of userSubmissions) {
        const prev = bestSubByAssessment.get(s.assessmentId);
        if (!prev || s.scorePercent > prev.scorePercent) {
          bestSubByAssessment.set(s.assessmentId, s);
        }
      }

      // Strictly filter courses to classes with ACTIVE subscriptions AND active curricula
      const accessibleCourses = allCourses
        .filter((c) => activeClassIds.has(c.classId) && currMap.get(c.curriculumId)?.isActive !== false)
        .sort((a, b) => {
          const aGrade = classMap.get(a.classId)?.gradeNumber ?? 99;
          const bGrade = classMap.get(b.classId)?.gradeNumber ?? 99;
          const aMatch = aGrade === user.classNumber ? -1 : 0;
          const bMatch = bGrade === user.classNumber ? -1 : 0;
          if (aMatch !== bMatch) return aMatch - bMatch;
          return aGrade - bGrade;
        });

      const allAccessibleUnits: ProgressUnitItem[] = [];
      const subjectGroups: ProgressSubjectGroup[] = [];

      const studentCourses = accessibleCourses.map((c) => {
        const cls = classMap.get(c.classId) || null;
        const curr = currMap.get(c.curriculumId) || null;
        const subj = subjectMap.get(c.subjectId) || null;
        const chs = allChapters.filter((ch) => ch.courseId === c.id);
        const chIds = new Set(chs.map((ch) => ch.id));
        const lsns = allLessons.filter(
          (l) => chIds.has(l.chapterId) && (!l.subtopicId || publishedSubtopicIds.has(l.subtopicId))
        );
        const completedCount = lsns.filter((l) => progByLesson.get(l.id)?.isCompleted).length;

        const courseUnits: ProgressUnitItem[] = chs.map((ch, idx) => {
          const unitObj = buildUnitProgress({
            id: ch.id,
            unitNumber: idx + 1,
            title: ch.title,
            description: ch.description,
            courseId: c.id,
            courseTitle: c.title,
            classId: c.classId,
            className: cls?.name ?? 'Class',
            gradeNumber: cls?.gradeNumber ?? 6,
            subjectId: c.subjectId,
            subjectName: subj?.name ?? 'Mathematics',
            sortOrder: ch.sortOrder,
            subtopics: allSubtopics.filter((s) => s.chapterId === ch.id),
            lessons: lsns
              .filter((l) => l.chapterId === ch.id)
              .map((l) => {
                const prog = progByLesson.get(l.id);
                return {
                  id: l.id,
                  chapterId: l.chapterId,
                  subtopicId: l.subtopicId,
                  title: l.title,
                  summary: l.summary,
                  durationSeconds: l.durationSeconds,
                  sortOrder: l.sortOrder,
                  activityCount: interactionCountByLesson.get(l.id) ?? 0,
                  completedActivityCount: completedInteractionsByLesson.get(l.id)?.size ?? 0,
                  completionPercent: prog?.completionPercent ?? 0,
                  isCompleted: prog?.isCompleted ?? false,
                  lastPositionSeconds: prog?.lastPositionSeconds ?? 0,
                  updatedAt: prog?.updatedAt ?? null,
                };
              }),
            assessments: allAssessments
              .filter((a) => a.chapterId === ch.id)
              .map((a) => {
                const best = bestSubByAssessment.get(a.id);
                return {
                  id: a.id,
                  title: a.title,
                  description: a.description,
                  passingPercent: a.passingPercent,
                  questionCount: a.questions.length,
                  bestSubmission: best
                    ? {
                        scorePercent: best.scorePercent,
                        passed: best.passed,
                        submittedAt: best.submittedAt.toISOString(),
                      }
                    : null,
                };
              }),
          });
          allAccessibleUnits.push(unitObj);
          return unitObj;
        });

        const totalCourseLessons = courseUnits.reduce((acc, u) => acc + u.totalLessons, 0);
        const sumLessonPct = courseUnits.reduce(
          (acc, u) => acc + u.subtopics.reduce((sAcc, st) => sAcc + st.lessons.reduce((lAcc, ls) => lAcc + ls.completionPercent, 0), 0),
          0
        );
        subjectGroups.push({
          subjectId: c.subjectId,
          subjectCode: subj?.code ?? 'MATH',
          subjectName: subj?.name ?? 'Mathematics',
          subjectDescription: subj?.description ?? 'Interactive Mathematics curriculum',
          classId: c.classId,
          className: cls?.name ?? 'Class',
          gradeNumber: cls?.gradeNumber ?? 6,
          curriculumName: curr?.name ?? null,
          courseId: c.id,
          courseTitle: c.title,
          totalUnits: courseUnits.length,
          completedUnits: courseUnits.filter((u) => u.status === 'Completed').length,
          overallProgressPercent:
            totalCourseLessons > 0 ? Math.round(sumLessonPct / totalCourseLessons) : 0,
          units: courseUnits,
        });

        return {
          ...c,
          classInfo: cls,
          curriculumInfo: curr,
          chaptersCount: chs.length,
          lessonsCount: lsns.length,
          completedLessonsCount: completedCount,
          firstLessonId: lsns[0]?.id || null,
          chapters: courseUnits,
          lessons: lsns.map((l) => ({
            ...l,
            progress: progByLesson.get(l.id) || null,
          })),
        };
      });

      const accessibleCourseAssessments = new Set(
        allAccessibleUnits.flatMap((u) => u.assessments.map((a) => a.id))
      );
      const relevantSubmissions = userSubmissions.filter((s) =>
        accessibleCourseAssessments.has(s.assessmentId)
      );

      const progressSummary = buildOverallStudentProgress({
        units: allAccessibleUnits,
        submissions: relevantSubmissions,
        totalAnswersCount: allStudentAnswers.length,
      });

      const continueLesson = selectContinueLearningLesson(allAccessibleUnits);

      // Daily missions + today's computed progress
      const todayStr = new Date().toISOString().slice(0, 10);
      const startOfDay = new Date(`${todayStr}T00:00:00.000Z`);
      const todaysAnswers = allStudentAnswers.filter((a) => a.answeredAt >= startOfDay);

      const missions = await db.select().from(dailyMissions).where(eq(dailyMissions.isActive, true));
      const claimedMap = xpRow?.claimedMissions ?? {};

      const enrichedMissions = missions.map((m) => {
        let currentCount = 0;
        if (m.missionType === 'activities_completed') {
          currentCount = todaysAnswers.filter((a) => a.isCorrect).length;
        } else if (m.missionType === 'lessons_watched') {
          currentCount = progressRows.filter(
            (p) => p.isCompleted && p.updatedAt >= startOfDay
          ).length;
        } else if (m.missionType === 'perfect_answer') {
          currentCount = todaysAnswers.filter((a) => a.isCorrect && a.attemptNumber === 1).length;
        }
        return {
          ...m,
          currentCount: Math.min(m.targetCount, currentCount),
          isAchieved: currentCount >= m.targetCount,
          isClaimedToday: claimedMap[m.id] === todayStr,
        };
      });

      const [allAch, earnedAch] = await Promise.all([
        db.select().from(achievements),
        db.select().from(studentAchievements).where(eq(studentAchievements.studentId, user.id)),
      ]);
      const earnedMap = new Map(earnedAch.map((e) => [e.achievementId, e.earnedAt]));

      const [allNotifs, readNotifs] = await Promise.all([
        db.select().from(notifications).orderBy(desc(notifications.createdAt)).limit(40),
        db.select().from(notificationReads).where(eq(notificationReads.profileId, user.id)),
      ]);
      const readSet = new Set(readNotifs.map((r) => r.notificationId));
      const relevantNotifs = allNotifs
        .filter((n) => {
          if (n.targetProfileId) {
            return n.targetProfileId === user.id;
          }
          return (
            (n.targetRole === 'all' || n.targetRole === user.roleName) &&
            (n.targetClassNumber === null || n.targetClassNumber === user.classNumber)
          );
        })
        .slice(0, 15)
        .map((n) => ({ ...n, isRead: readSet.has(n.id) }));

      const enrichedSubscriptions = userSubs.map((s) => {
        const normStatus = normalizeSubscriptionStatus(s.status);
        const daysRemaining = Math.max(
          0,
          Math.ceil((new Date(s.expiresAt).getTime() - Date.now()) / 86400_000)
        );
        return {
          ...s,
          status: normStatus,
          classInfo: s.classId ? classMap.get(s.classId) || null : null,
          plan: planMap.get(s.planId) || null,
          daysRemaining,
          expiringSoon: normStatus === 'ACTIVE' && isExpiringSoon(s.expiresAt),
        };
      });

      const activeSubs = enrichedSubscriptions.filter((s) => s.status === 'ACTIVE');

      const enrichedPayments = userPayments.map((p) => ({
        ...p,
        classInfo: p.classId ? classMap.get(p.classId) || null : null,
        plan: planMap.get(p.planId) || null,
      }));

      const selectedClassInfo =
        allClasses.find((c) => c.gradeNumber === user.classNumber) || null;
      const selectedClassHasActiveSub = selectedClassInfo
        ? activeClassIds.has(selectedClassInfo.id)
        : false;

      res.json({
        xp: {
          totalXp,
          streakDays: xpRow?.streakDays ?? 1,
          weeklyGoalMinutes: xpRow?.weeklyGoalMinutes ?? 90,
          weeklyCompletedMinutes: xpRow?.weeklyCompletedMinutes ?? 15,
          mysteryRewardsClaimed: xpRow?.mysteryRewardsClaimed ?? 0,
          levelInfo,
        },
        continueLesson,
        subjects: subjectGroups,
        units: allAccessibleUnits,
        progressSummary,
        courses: studentCourses,
        missions: enrichedMissions,
        achievements: allAch.map((a) => ({
          ...a,
          earned: earnedMap.has(a.id),
          earnedAt: earnedMap.get(a.id) ?? null,
        })),
        notifications: relevantNotifs,
        subscription: activeSubs[0] ?? null,
        subscriptions: enrichedSubscriptions,
        activeClassIds: Array.from(activeClassIds),
        classes: allClasses.map((c) => ({
          id: c.id,
          gradeNumber: c.gradeNumber,
          name: c.name,
          description: c.description,
          ageBand: c.ageBand,
        })),
        selectedClassInfo,
        selectedClassHasActiveSub,
        emptyStateMessage:
          activeClassIds.size === 0
            ? 'Choose your class and start learning with Vees Square.'
            : null,
        payments: enrichedPayments,
        stats: {
          totalAnswers: allStudentAnswers.length,
          correctAnswers: allStudentAnswers.filter((a) => a.isCorrect).length,
          completedLessons: progressRows.filter((p) => p.isCompleted).length,
        },
      });
    } catch (err) {
      console.error('Student dashboard error:', err);
      res.status(500).json({ error: 'Unable to load student dashboard.' });
    }
  });

  app.post('/api/student/missions/:missionId/claim', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = req.userProfile!;
      const [mission] = await db
        .select()
        .from(dailyMissions)
        .where(eq(dailyMissions.id, req.params.missionId))
        .limit(1);
      if (!mission) {
        res.status(404).json({ error: 'Mission not found' });
        return;
      }
      const todayStr = new Date().toISOString().slice(0, 10);
      const [xpRow] = await db
        .select()
        .from(studentXp)
        .where(eq(studentXp.studentId, user.id))
        .limit(1);
      const claimed = { ...(xpRow?.claimedMissions ?? {}) };
      if (claimed[mission.id] === todayStr) {
        res.status(409).json({ error: 'Mission reward already claimed today.' });
        return;
      }

      const startOfDay = new Date(`${todayStr}T00:00:00.000Z`);
      const todaysAnswers = await db
        .select()
        .from(studentAnswers)
        .where(and(eq(studentAnswers.studentId, user.id), gte(studentAnswers.answeredAt, startOfDay)));

      let countVal = 0;
      if (mission.missionType === 'activities_completed') {
        countVal = todaysAnswers.filter((a) => a.isCorrect).length;
      } else if (mission.missionType === 'perfect_answer') {
        countVal = todaysAnswers.filter((a) => a.isCorrect && a.attemptNumber === 1).length;
      } else {
        const doneLessons = await db
          .select()
          .from(lessonProgress)
          .where(
            and(
              eq(lessonProgress.studentId, user.id),
              eq(lessonProgress.isCompleted, true),
              gte(lessonProgress.updatedAt, startOfDay)
            )
          );
        countVal = doneLessons.length;
      }

      if (countVal < mission.targetCount) {
        res.status(400).json({ error: 'Complete the mission objective before claiming XP.' });
        return;
      }

      claimed[mission.id] = todayStr;
      const newXp = (xpRow?.totalXp ?? 0) + mission.xpReward;
      const levelInfo = calculateLevelFromXp(newXp);
      await db
        .update(studentXp)
        .set({
          totalXp: newXp,
          currentLevel: levelInfo.level,
          claimedMissions: claimed,
          updatedAt: new Date(),
        })
        .where(eq(studentXp.studentId, user.id));

      res.json({ totalXp: newXp, levelInfo, xpAwarded: mission.xpReward });
    } catch (err) {
      console.error('Claim mission error:', err);
      res.status(500).json({ error: 'Failed to claim mission reward.' });
    }
  });

  app.post('/api/student/mystery-reward', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = req.userProfile!;
      const [xpRow] = await db
        .select()
        .from(studentXp)
        .where(eq(studentXp.studentId, user.id))
        .limit(1);
      const currentXp = xpRow?.totalXp ?? 0;
      const claimedCount = xpRow?.mysteryRewardsClaimed ?? 0;
      const unlockedBoxes = Math.floor(currentXp / 100);
      if (claimedCount >= unlockedBoxes) {
        res.status(400).json({ error: 'Earn 100 XP per milestone to open your next mystery reward.' });
        return;
      }
      const rewardXp = 30;
      const updatedXp = currentXp + rewardXp;
      const levelInfo = calculateLevelFromXp(updatedXp);
      await db
        .update(studentXp)
        .set({
          totalXp: updatedXp,
          currentLevel: levelInfo.level,
          mysteryRewardsClaimed: claimedCount + 1,
          updatedAt: new Date(),
        })
        .where(eq(studentXp.studentId, user.id));

      res.json({
        rewardLabel: '+30 Bonus Mastery XP & Indigo Star Sticker',
        totalXp: updatedXp,
        levelInfo,
        mysteryRewardsClaimed: claimedCount + 1,
      });
    } catch (err) {
      console.error('Mystery reward error:', err);
      res.status(500).json({ error: 'Failed to open mystery reward.' });
    }
  });

  app.post('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
    try {
      await db
        .insert(notificationReads)
        .values({ notificationId: req.params.id, profileId: req.userProfile!.id })
        .onConflictDoNothing();
      res.json({ ok: true });
    } catch (err) {
      console.error('Mark notification read error:', err);
      res.status(500).json({ error: 'Failed to mark notification as read.' });
    }
  });

  // ---------------------------------------------------------------------------
  // 5. CLASS-WISE SUBSCRIPTION & RAZORPAY PAYMENT ROUTES
  // ---------------------------------------------------------------------------
  async function loadEnrichedClassPlans() {
    const [allPlans, allClasses, allCurricula, allCourses, allChapters, allSubtopics, allLessons] = await Promise.all([
      db.select().from(plans),
      db.select().from(classes).orderBy(asc(classes.gradeNumber)),
      db.select().from(curricula),
      db.select().from(courses).where(and(eq(courses.isPublished, true), ne(courses.slug, PUBLIC_SAMPLE_COURSE_SLUG))),
      db.select().from(chapters).where(eq(chapters.isPublished, true)),
      db.select().from(subtopics).where(eq(subtopics.isPublished, true)),
      db.select().from(lessons).where(eq(lessons.isPublished, true)),
    ]);

    const classMap = new Map(allClasses.map((c) => [c.id, c]));
    const publicCourses = allCourses.filter((c) => isCourseEffectivelyPublic(c, allCurricula));
    const courseById = new Map(publicCourses.map((c) => [c.id, c]));
    const chCourseMap = new Map(allChapters.map((ch) => [ch.id, ch.courseId]));
    const publishedSubIds = new Set(allSubtopics.map((s) => s.id));

    const lessonCountByClass = new Map<string, number>();
    for (const l of allLessons) {
      if (l.subtopicId && !publishedSubIds.has(l.subtopicId)) continue;
      const cId = chCourseMap.get(l.chapterId);
      const crs = cId ? courseById.get(cId) : undefined;
      if (crs) {
        lessonCountByClass.set(crs.classId, (lessonCountByClass.get(crs.classId) || 0) + 1);
      }
    }

    return allPlans
      .filter((p) => p.classId !== null)
      .map((p) => {
        const cls = classMap.get(p.classId!) || null;
        const clsCourses = publicCourses.filter((c) => c.classId === p.classId);
        return {
          ...p,
          classInfo: cls,
          coursesIncluded: clsCourses.map((c) => ({ id: c.id, title: c.title, slug: c.slug })),
          lessonCount: lessonCountByClass.get(p.classId!) || 0,
        };
      })
      .sort((a, b) => (a.classInfo?.gradeNumber ?? 99) - (b.classInfo?.gradeNumber ?? 99));
  }

  app.get('/api/plans', async (_req, res) => {
    const rows = await loadEnrichedClassPlans();
    res.json({ plans: rows.filter((p) => p.isActive) });
  });

  app.get('/api/plans/classes', async (_req, res) => {
    const rows = await loadEnrichedClassPlans();
    res.json({ plans: rows.filter((p) => p.isActive) });
  });

  app.get('/api/subscriptions/me', requireAuth, async (req: AuthRequest, res) => {
    const user = req.userProfile!;
    const subs = await getEffectiveSubscriptionsForUser(user);
    const activeClassIds = Array.from(getActiveSubscribedClassIds(subs));

    const targetIds = Array.from(new Set([user.id, ...subs.map((s) => s.studentId)]));
    const [userPayments, allClasses, allPlans] = await Promise.all([
      db.select().from(payments).where(inArray(payments.studentId, targetIds)).orderBy(desc(payments.createdAt)),
      db.select().from(classes),
      db.select().from(plans),
    ]);

    const classMap = new Map(allClasses.map((c) => [c.id, c]));
    const planMap = new Map(allPlans.map((p) => [p.id, p]));

    res.json({
      subscriptions: subs.map((s) => ({
        ...s,
        status: normalizeSubscriptionStatus(s.status),
        classInfo: s.classId ? classMap.get(s.classId) || null : null,
        plan: planMap.get(s.planId) || null,
      })),
      payments: userPayments.map((p) => ({
        ...p,
        classInfo: p.classId ? classMap.get(p.classId) || null : null,
        plan: planMap.get(p.planId) || null,
      })),
      activeClassIds,
    });
  });

  app.post('/api/payments/create-order', requireAuth, rateLimit(25, 60_000), async (req: AuthRequest, res) => {
    try {
      const user = req.userProfile!;
      const body = (req.body ?? {}) as Record<string, unknown>;

      // Reject client-supplied pricing or status overrides
      if (body.amountInr !== undefined || body.price !== undefined || body.status !== undefined || body.expiresAt !== undefined) {
        res.status(400).json({ error: 'Pricing and subscription status are determined exclusively by the server.' });
        return;
      }

      const planId = String(body.planId || '');
      const billingInterval = String(body.billingInterval || 'monthly').toLowerCase();
      const targetStudentId = body.targetStudentId ? String(body.targetStudentId) : user.id;

      // Validate beneficiary ownership (student self-purchase or verified linked parent)
      let beneficiaryId = user.id;
      if (targetStudentId !== user.id) {
        if (user.roleName === 'parent') {
          const [link] = await db
            .select()
            .from(parentStudentLinks)
            .where(
              and(
                eq(parentStudentLinks.parentId, user.id),
                eq(parentStudentLinks.studentId, targetStudentId)
              )
            )
            .limit(1);
          if (!link) {
            res.status(403).json({ error: 'You can only purchase subscriptions for your linked child.' });
            return;
          }
          beneficiaryId = targetStudentId;
        } else if (user.roleName === 'super_admin') {
          beneficiaryId = targetStudentId;
        } else {
          res.status(403).json({ error: 'Unauthorized target student.' });
          return;
        }
      }

      const [plan] = await db.select().from(plans).where(eq(plans.id, planId)).limit(1);
      if (!plan || !plan.isActive || !plan.classId) {
        res.status(404).json({ error: 'Class subscription plan not found or inactive.' });
        return;
      }

      const [classInfo] = await db.select().from(classes).where(eq(classes.id, plan.classId)).limit(1);

      let pricing;
      try {
        pricing = resolvePlanPricing(plan, billingInterval);
      } catch (e) {
        res.status(400).json({ error: e instanceof Error ? e.message : 'Invalid billing interval.' });
        return;
      }

      // Authorized Free Trial flow (only once per student per class)
      if (pricing.isTrial && pricing.amountInr === 0) {
        const priorTrials = await db
          .select()
          .from(subscriptions)
          .where(
            and(
              eq(subscriptions.studentId, beneficiaryId),
              eq(subscriptions.classId, plan.classId),
              eq(subscriptions.isTrial, true)
            )
          );
        if (priorTrials.length > 0) {
          res.status(409).json({ error: `Free trial for ${classInfo?.name ?? 'this class'} has already been used.` });
          return;
        }

        const now = new Date();
        const expiresAt = new Date(now.getTime() + pricing.durationDays * 86400_000);
        const [sub] = await db
          .insert(subscriptions)
          .values({
            studentId: beneficiaryId,
            classId: plan.classId,
            planId: plan.id,
            status: 'ACTIVE',
            billingInterval: 'trial',
            isTrial: true,
            isComplimentary: false,
            startsAt: now,
            expiresAt,
            autoRenew: false,
          })
          .returning();

        await recordSubscriptionEvent({
          subscriptionId: sub.id,
          eventType: 'TRIAL_ACTIVATED',
          performedBy: user.id,
          eventData: { classId: plan.classId, className: classInfo?.name, trialDays: pricing.durationDays },
        });
        await createUserNotification({
          targetProfileId: beneficiaryId,
          targetRole: 'student',
          targetClassNumber: classInfo?.gradeNumber ?? null,
          title: `${classInfo?.name ?? 'Class'} Free Trial Activated`,
          body: `Your ${pricing.durationDays}-day free trial for ${classInfo?.name ?? ''} is active until ${expiresAt.toLocaleDateString('en-IN')}.`,
          createdBy: user.id,
        });

        res.json({ freeActivated: true, subscription: sub, plan, classInfo });
        return;
      }

      const rzp = getRazorpayConfig();
      const receipt = `VS-${Date.now().toString().slice(-8)}`;
      let razorpayOrderId = `order_dev_${crypto.randomBytes(6).toString('hex')}`;

      if (rzp.mode === 'live') {
        const authBasic = Buffer.from(`${rzp.keyId}:${rzp.keySecret}`).toString('base64');
        const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${authBasic}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: pricing.amountInr * 100,
            currency: 'INR',
            receipt,
            notes: {
              planId: plan.id,
              classId: plan.classId,
              studentId: beneficiaryId,
              billingInterval: pricing.billingInterval,
            },
          }),
        });
        if (!rzpRes.ok) {
          res.status(502).json({ error: 'Unable to create Razorpay payment order.' });
          return;
        }
        const rzpData = (await rzpRes.json()) as { id: string };
        razorpayOrderId = rzpData.id;
      }

      const [paymentRow] = await db
        .insert(payments)
        .values({
          studentId: beneficiaryId,
          planId: plan.id,
          classId: plan.classId,
          billingInterval: pricing.billingInterval,
          razorpayOrderId,
          amountInr: pricing.amountInr,
          currency: 'INR',
          status: 'CREATED',
          receiptNumber: receipt,
        })
        .returning();

      res.json({
        mode: rzp.mode,
        keyId: rzp.keyId,
        orderId: razorpayOrderId,
        amountPaise: pricing.amountInr * 100,
        amountInr: pricing.amountInr,
        billingInterval: pricing.billingInterval,
        durationDays: pricing.durationDays,
        currency: 'INR',
        receipt,
        plan,
        classInfo,
        paymentId: paymentRow.id,
      });
    } catch (err) {
      console.error('Create order error:', err);
      res.status(500).json({ error: 'Could not initialize payment order.' });
    }
  });

  app.post('/api/payments/verify', requireAuth, rateLimit(30, 60_000), async (req: AuthRequest, res) => {
    try {
      const user = req.userProfile!;
      const { razorpayOrderId, razorpayPaymentId, razorpaySignature, sandboxSimulate } = req.body ?? {};
      if (!razorpayOrderId) {
        res.status(400).json({ error: 'Missing order identifier.' });
        return;
      }

      const [paymentRow] = await db
        .select()
        .from(payments)
        .where(eq(payments.razorpayOrderId, String(razorpayOrderId)))
        .limit(1);

      if (!paymentRow) {
        res.status(404).json({ error: 'Payment order not found.' });
        return;
      }

      // Check payer ownership (self, linked parent, or super_admin)
      if (paymentRow.studentId !== user.id && user.roleName !== 'super_admin') {
        let allowedParent = false;
        if (user.roleName === 'parent') {
          const [link] = await db
            .select()
            .from(parentStudentLinks)
            .where(
              and(
                eq(parentStudentLinks.parentId, user.id),
                eq(parentStudentLinks.studentId, paymentRow.studentId)
              )
            )
            .limit(1);
          allowedParent = Boolean(link);
        }
        if (!allowedParent) {
          res.status(403).json({ error: 'Forbidden: payment order belongs to another account.' });
          return;
        }
      }

      const rzp = getRazorpayConfig();
      let verifiedPaymentId = String(razorpayPaymentId || '');
      let verifiedSignature = String(razorpaySignature || '');

      if (rzp.mode === 'development_sandbox' && sandboxSimulate === true) {
        verifiedPaymentId = verifiedPaymentId || `pay_dev_${crypto.randomBytes(6).toString('hex')}`;
        verifiedSignature = crypto
          .createHmac('sha256', rzp.keySecret)
          .update(`${razorpayOrderId}|${verifiedPaymentId}`)
          .digest('hex');
      }

      const sigValid = verifyRazorpayPaymentSignature(
        String(razorpayOrderId),
        verifiedPaymentId,
        verifiedSignature,
        rzp.keySecret
      );

      if (!sigValid) {
        await db
          .update(payments)
          .set({
            status: 'FAILED',
            failureReason: 'Payment signature verification failed.',
            updatedAt: new Date(),
          })
          .where(eq(payments.id, paymentRow.id));

        await createUserNotification({
          targetProfileId: paymentRow.studentId,
          targetRole: 'student',
          title: 'Payment Verification Failed',
          body: `Payment for order ${razorpayOrderId} could not be verified. No subscription was activated.`,
        });

        res.status(400).json({ error: 'Payment signature verification failed.' });
        return;
      }

      const result = await activatePaidSubscriptionIdempotently({
        paymentId: paymentRow.id,
        razorpayPaymentId: verifiedPaymentId,
        razorpaySignature: verifiedSignature,
        actorId: user.id,
      });

      res.json({
        verified: true,
        alreadyProcessed: result.alreadyProcessed,
        payment: result.payment,
        subscription: result.subscription,
        plan: result.plan,
        classInfo: result.classInfo ?? null,
      });
    } catch (err) {
      console.error('Verify payment error:', err);
      res.status(500).json({ error: 'Payment verification failed.' });
    }
  });

  app.post('/api/payments/fail', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = req.userProfile!;
      const { razorpayOrderId, reason } = req.body ?? {};
      if (!razorpayOrderId) {
        res.status(400).json({ error: 'Order ID required.' });
        return;
      }

      const [paymentRow] = await db
        .select()
        .from(payments)
        .where(eq(payments.razorpayOrderId, String(razorpayOrderId)))
        .limit(1);
      if (!paymentRow) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      if (paymentRow.studentId !== user.id && user.roleName !== 'super_admin' && user.roleName !== 'parent') {
        res.status(403).json({ error: 'Forbidden.' });
        return;
      }
      if (paymentRow.status === 'PAID') {
        res.status(409).json({ error: 'Payment already completed.' });
        return;
      }

      const failureReason = String(reason || 'Payment cancelled or declined by gateway.').slice(0, 240);
      const [updated] = await db
        .update(payments)
        .set({
          status: 'FAILED',
          failureReason,
          updatedAt: new Date(),
        })
        .where(eq(payments.id, paymentRow.id))
        .returning();

      await createUserNotification({
        targetProfileId: paymentRow.studentId,
        targetRole: 'student',
        title: 'Payment Failed',
        body: `Your payment attempt (${razorpayOrderId}) failed: ${failureReason}. Please try again to unlock access.`,
      });

      res.json({ payment: updated, activated: false });
    } catch (err) {
      console.error('Record failed payment error:', err);
      res.status(500).json({ error: 'Unable to record payment failure.' });
    }
  });

  app.post('/api/payments/webhook', async (req: RawBodyRequest, res) => {
    try {
      const rzp = getRazorpayConfig();
      const sig = req.headers['x-razorpay-signature'];
      const raw = req.rawBody ?? JSON.stringify(req.body ?? {});

      if (typeof sig !== 'string' || !verifyRazorpayWebhookSignature(raw, sig, rzp.webhookSecret)) {
        res.status(400).json({ error: 'Invalid Razorpay webhook signature.' });
        return;
      }

      const event = req.body ?? {};
      const eventType = String(event.event || '');
      const eventId = String(req.headers['x-razorpay-event-id'] || event.id || '');
      const payEntity = event?.payload?.payment?.entity || {};
      const orderEntity = event?.payload?.order?.entity || {};
      const razorpayOrderId = String(payEntity.order_id || orderEntity.id || '');
      const razorpayPaymentId = String(payEntity.id || '');

      if (!razorpayOrderId) {
        res.json({ received: true, ignored: true });
        return;
      }

      const [paymentRow] = await db
        .select()
        .from(payments)
        .where(eq(payments.razorpayOrderId, razorpayOrderId))
        .limit(1);

      if (!paymentRow) {
        res.json({ received: true, unknownOrder: true });
        return;
      }

      if (eventId && paymentRow.webhookEventId === eventId) {
        res.json({ received: true, idempotent: true });
        return;
      }

      if (eventType === 'payment.captured' || eventType === 'order.paid') {
        const expectedPaise = paymentRow.amountInr * 100;
        const paidPaise = Number(payEntity.amount ?? orderEntity.amount_paid ?? expectedPaise);
        if (paidPaise < expectedPaise) {
          await db
            .update(payments)
            .set({
              status: 'FAILED',
              failureReason: 'Paid amount mismatch in webhook.',
              webhookEventId: eventId || null,
              updatedAt: new Date(),
            })
            .where(eq(payments.id, paymentRow.id));
          res.status(400).json({ error: 'Amount mismatch.' });
          return;
        }

        const result = await activatePaidSubscriptionIdempotently({
          paymentId: paymentRow.id,
          razorpayPaymentId: razorpayPaymentId || paymentRow.razorpayPaymentId || undefined,
          webhookEventId: eventId || undefined,
          actorId: paymentRow.studentId,
        });
        res.json({ received: true, activated: true, alreadyProcessed: result.alreadyProcessed });
        return;
      }

      if (eventType === 'payment.failed') {
        if (paymentRow.status !== 'PAID') {
          await db
            .update(payments)
            .set({
              status: 'FAILED',
              failureReason: String(payEntity.error_description || 'Payment failed at gateway'),
              webhookEventId: eventId || null,
              updatedAt: new Date(),
            })
            .where(eq(payments.id, paymentRow.id));
          await createUserNotification({
            targetProfileId: paymentRow.studentId,
            targetRole: 'student',
            title: 'Payment Failed',
            body: `Razorpay reported a failed payment for order ${razorpayOrderId}. Your subscription was not activated.`,
          });
        }
        res.json({ received: true, failedRecorded: true });
        return;
      }

      if (eventType === 'refund.processed') {
        await db
          .update(payments)
          .set({
            status: 'REFUNDED',
            webhookEventId: eventId || null,
            updatedAt: new Date(),
          })
          .where(eq(payments.id, paymentRow.id));

        if (paymentRow.subscriptionId) {
          await db
            .update(subscriptions)
            .set({ status: 'REFUNDED', updatedAt: new Date() })
            .where(eq(subscriptions.id, paymentRow.subscriptionId));
          await recordSubscriptionEvent({
            subscriptionId: paymentRow.subscriptionId,
            eventType: 'SUBSCRIPTION_REFUNDED',
            performedBy: null,
            eventData: { razorpayOrderId, eventId },
          });
        }
        res.json({ received: true, refunded: true });
        return;
      }

      res.json({ received: true });
    } catch (err) {
      console.error('Webhook processing error:', err);
      res.status(500).json({ error: 'Webhook processing failed.' });
    }
  });

  app.post('/api/subscriptions/:id/cancel', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = req.userProfile!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      if (body.status && String(body.status).toUpperCase() !== 'CANCELLED') {
        res.status(403).json({ error: 'Only cancellation is allowed on this endpoint.' });
        return;
      }

      const [sub] = await db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.id, req.params.id))
        .limit(1);
      if (!sub) {
        res.status(404).json({ error: 'Subscription not found.' });
        return;
      }

      let allowed = user.roleName === 'super_admin' || sub.studentId === user.id;
      if (!allowed && user.roleName === 'parent') {
        const [link] = await db
          .select()
          .from(parentStudentLinks)
          .where(
            and(
              eq(parentStudentLinks.parentId, user.id),
              eq(parentStudentLinks.studentId, sub.studentId)
            )
          )
          .limit(1);
        allowed = Boolean(link);
      }

      if (!allowed) {
        res.status(403).json({ error: 'Forbidden.' });
        return;
      }

      const [updated] = await db
        .update(subscriptions)
        .set({ status: 'CANCELLED', autoRenew: false, updatedAt: new Date() })
        .where(eq(subscriptions.id, sub.id))
        .returning();

      await recordSubscriptionEvent({
        subscriptionId: sub.id,
        eventType: 'SUBSCRIPTION_CANCELLED',
        performedBy: user.id,
        eventData: { reason: body.reason || 'User requested cancellation' },
      });

      res.json({ subscription: updated });
    } catch (err) {
      console.error('Cancel subscription error:', err);
      res.status(500).json({ error: 'Failed to cancel subscription.' });
    }
  });

  // ---------------------------------------------------------------------------
  // 6. SUPER ADMIN & TEACHER MANAGEMENT ROUTES
  // ---------------------------------------------------------------------------
  app.get('/api/admin/overview', requireAuth, requireRole(['super_admin', 'teacher']), async (req, res) => {
    try {
      await syncExpiredSubscriptions();
      const classIdFilter = req.query.classId ? String(req.query.classId) : null;

      const [
        allProfiles,
        allCurricula,
        allClasses,
        allCourses,
        allLessons,
        allProgress,
        allAnswers,
        allPayments,
        allPlans,
        allSubs,
        allLogs,
        allActivities,
        allInteractions,
        allInquiries,
      ] = await Promise.all([
        db.select().from(profiles),
        db.select().from(curricula),
        db.select().from(classes).orderBy(asc(classes.gradeNumber)),
        db.select().from(courses).where(ne(courses.slug, PUBLIC_SAMPLE_COURSE_SLUG)),
        db.select().from(lessons),
        db.select().from(lessonProgress),
        db.select().from(studentAnswers),
        db.select().from(payments),
        db.select().from(plans),
        db.select().from(subscriptions),
        db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(20),
        db.select().from(activities),
        db.select().from(videoInteractions),
        db.select().from(contactInquiries).orderBy(desc(contactInquiries.createdAt)).limit(20),
      ]);

      const classMap = new Map(allClasses.map((c) => [c.id, c]));
      const filteredSubs = classIdFilter
        ? allSubs.filter((s) => s.classId === classIdFilter)
        : allSubs;
      const filteredPayments = classIdFilter
        ? allPayments.filter((p) => p.classId === classIdFilter)
        : allPayments;

      const students = allProfiles.filter((p) => p.roleName === 'student');
      const activeStudents = students.filter((s) => s.isActive).length;
      const publishedLessons = allLessons.filter((l) => l.isPublished).length;
      const completedProgress = allProgress.filter((p) => p.isCompleted).length;
      const videoCompletionRate = allProgress.length
        ? Math.round((completedProgress / allProgress.length) * 100)
        : 0;
      const correctAnswers = allAnswers.filter((a) => a.isCorrect).length;
      const avgQuizScore = allAnswers.length
        ? Math.round((correctAnswers / allAnswers.length) * 100)
        : 0;

      const activityStatsMap = new Map<string, { title: string; total: number; wrong: number }>();
      const actLookup = new Map(allActivities.map((a) => [a.id, a]));
      for (const ans of allAnswers) {
        const act = actLookup.get(ans.activityId);
        if (!act) continue;
        const curr = activityStatsMap.get(act.id) || { title: act.title, total: 0, wrong: 0 };
        curr.total += 1;
        if (!ans.isCorrect) curr.wrong += 1;
        activityStatsMap.set(act.id, curr);
      }

      const difficultTopics = Array.from(activityStatsMap.values())
        .map((s) => ({
          ...s,
          accuracyPercent: s.total ? Math.round(((s.total - s.wrong) / s.total) * 100) : 100,
        }))
        .sort((a, b) => a.accuracyPercent - b.accuracyPercent)
        .slice(0, 5);

      const paidPayments = filteredPayments.filter(
        (p) => String(p.status).toUpperCase() === 'PAID'
      );
      const totalRevenueInr = paidPayments.reduce((sum, p) => sum + p.amountInr, 0);

      const startOfMonth = new Date();
      startOfMonth.setDate(1);
      startOfMonth.setHours(0, 0, 0, 0);
      const monthlyRevenueInr = paidPayments
        .filter((p) => new Date(p.createdAt) >= startOfMonth)
        .reduce((sum, p) => sum + p.amountInr, 0);

      const activeSubscribersCount = filteredSubs.filter(
        (s) => normalizeSubscriptionStatus(s.status) === 'ACTIVE' && new Date(s.expiresAt) > new Date()
      ).length;
      const expiredSubscribersCount = filteredSubs.filter(
        (s) => normalizeSubscriptionStatus(s.status) === 'EXPIRED'
      ).length;
      const cancelledOrRefundedCount = filteredSubs.filter((s) =>
        ['CANCELLED', 'REFUNDED', 'SUSPENDED'].includes(normalizeSubscriptionStatus(s.status))
      ).length;

      const classBreakdown = allClasses.map((cls) => {
        const clsSubs = allSubs.filter((s) => s.classId === cls.id);
        const clsPays = allPayments.filter(
          (p) => p.classId === cls.id && String(p.status).toUpperCase() === 'PAID'
        );
        return {
          classId: cls.id,
          gradeNumber: cls.gradeNumber,
          className: cls.name,
          activeCount: clsSubs.filter(
            (s) => normalizeSubscriptionStatus(s.status) === 'ACTIVE' && new Date(s.expiresAt) > new Date()
          ).length,
          expiredCount: clsSubs.filter((s) => normalizeSubscriptionStatus(s.status) === 'EXPIRED').length,
          revenueInr: clsPays.reduce((sum, p) => sum + p.amountInr, 0),
        };
      });

      const classPlans = allPlans
        .filter((p) => p.classId !== null)
        .map((p) => ({
          ...p,
          classInfo: p.classId ? classMap.get(p.classId) || null : null,
        }))
        .sort((a, b) => (a.classInfo?.gradeNumber ?? 99) - (b.classInfo?.gradeNumber ?? 99));

      res.json({
        metrics: {
          totalStudents: students.length,
          activeStudents,
          enrolledCourses: allCourses.filter((c) => isCourseEffectivelyPublic(c, allCurricula)).length,
          publishedLessons,
          videoCompletionRate,
          activityCompletionRate: allInteractions.length
            ? Math.min(100, Math.round((allAnswers.length / Math.max(1, allInteractions.length)) * 25))
            : 0,
          avgQuizScore,
          totalRevenueInr,
          monthlyRevenueInr,
          paidOrdersCount: paidPayments.length,
          totalActivities: allActivities.length,
          activeSubscribersCount,
          expiredSubscribersCount,
          cancelledOrRefundedCount,
        },
        classBreakdown,
        difficultTopics,
        plans: classPlans,
        classes: allClasses,
        recentAuditLogs: allLogs,
        inquiries: allInquiries,
      });
    } catch (err) {
      console.error('Admin overview failed:', err);
      res.status(500).json({ error: 'Unable to load admin analytics.' });
    }
  });

  app.get('/api/admin/content-tree', requireAuth, requireRole(['super_admin', 'teacher']), async (_req, res) => {
    try {
      const [
        allCurricula,
        allClasses,
        allSubjects,
        allCourses,
        allChapters,
        allSubtopics,
        allLessons,
        allVideos,
        allActivities,
        allOptions,
        allInteractions,
      ] = await Promise.all([
        db.select().from(curricula).orderBy(asc(curricula.name)),
        db.select().from(classes).orderBy(asc(classes.gradeNumber)),
        db.select().from(subjects).orderBy(asc(subjects.name)),
        db.select().from(courses).where(ne(courses.slug, PUBLIC_SAMPLE_COURSE_SLUG)).orderBy(asc(courses.sortOrder)),
        db.select().from(chapters).orderBy(asc(chapters.sortOrder)),
        db.select().from(subtopics).orderBy(asc(subtopics.sortOrder)),
        db.select().from(lessons).orderBy(asc(lessons.sortOrder)),
        db.select().from(videos),
        db.select().from(activities).orderBy(desc(activities.createdAt)),
        db.select().from(activityOptions).orderBy(asc(activityOptions.sortOrder)),
        db.select().from(videoInteractions).orderBy(asc(videoInteractions.timestampSeconds)),
      ]);

      res.json({
        curricula: allCurricula,
        classes: allClasses,
        subjects: allSubjects,
        courses: allCourses,
        chapters: allChapters,
        subtopics: allSubtopics,
        lessons: allLessons,
        videos: allVideos,
        activities: allActivities.map((a) => ({
          ...a,
          options: allOptions.filter((o) => o.activityId === a.id),
        })),
        interactions: allInteractions,
      });
    } catch (err) {
      console.error('Admin content tree error:', err);
      res.status(500).json({ error: 'Failed to load content tree.' });
    }
  });

  app.post('/api/admin/courses', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const { title, description, curriculumId, classId, subjectId, thumbnailUrl, isPublished } =
        req.body ?? {};
      if (!title || !curriculumId || !classId || !subjectId) {
        res.status(400).json({ error: 'Title, curriculum, class, and subject are required.' });
        return;
      }
      const slug = `${String(title)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '')}-${Date.now().toString().slice(-4)}`;

      const [created] = await db
        .insert(courses)
        .values({
          slug,
          title: String(title).trim(),
          description: String(description || 'Interactive mathematics course').trim(),
          curriculumId: String(curriculumId),
          classId: String(classId),
          subjectId: String(subjectId),
          thumbnailUrl: String(thumbnailUrl || '/src/assets/images/class_middle_puzzles_1796469964022.jpg'),
          isPublished: isPublished !== undefined ? Boolean(isPublished) : true,
          isFreeDemo: false,
        })
        .returning();

      const syncedPlans = await syncPlansVisibilityForClassIds([created.classId], req.userProfile!.id);
      await writeAuditLog(req.userProfile!.id, 'CREATE_COURSE', 'course', created.id, {
        title: created.title,
        isPublished: created.isPublished,
      });
      res.status(201).json({ course: created, syncedPlans });
    } catch (err) {
      console.error('Create course error:', err);
      res.status(500).json({ error: 'Failed to create course.' });
    }
  });

  app.patch('/api/admin/courses/:id', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const { title, description, isPublished, thumbnailUrl, isFreeDemo } = req.body ?? {};
      const [updated] = await db
        .update(courses)
        .set({
          ...(title !== undefined ? { title: String(title).trim() } : {}),
          ...(description !== undefined ? { description: String(description).trim() } : {}),
          ...(thumbnailUrl !== undefined ? { thumbnailUrl: String(thumbnailUrl).trim() } : {}),
          ...(isFreeDemo !== undefined ? { isFreeDemo: Boolean(isFreeDemo) } : {}),
          ...(isPublished !== undefined ? { isPublished: Boolean(isPublished) } : {}),
        })
        .where(eq(courses.id, req.params.id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Course not found.' });
        return;
      }

      const syncedPlans =
        isPublished !== undefined
          ? await syncPlansVisibilityForClassIds([updated.classId], req.userProfile!.id)
          : [];

      await writeAuditLog(req.userProfile!.id, 'UPDATE_COURSE', 'course', req.params.id, {
        ...(isPublished !== undefined ? { isPublished: updated.isPublished } : {}),
      });
      res.json({ course: updated, syncedPlans });
    } catch (err) {
      console.error('Update course error:', err);
      res.status(500).json({ error: 'Failed to update course.' });
    }
  });

  app.delete('/api/admin/courses/:id', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const courseId = req.params.id;
      const [existingCourse] = await db.select().from(courses).where(eq(courses.id, courseId)).limit(1);
      if (!existingCourse) {
        res.status(404).json({ error: 'Course not found.' });
        return;
      }
      // Safe deletion check: prevent deleting course if chapters exist
      const linkedChapters = await db.select().from(chapters).where(eq(chapters.courseId, courseId));
      if (linkedChapters.length > 0) {
        res.status(400).json({
          error: `Cannot delete class course: It contains ${linkedChapters.length} chapter(s). Please delete or move all chapters first.`,
        });
        return;
      }
      await db.delete(courses).where(eq(courses.id, courseId));
      const syncedPlans = await syncPlansVisibilityForClassIds([existingCourse.classId], req.userProfile!.id);
      await writeAuditLog(req.userProfile!.id, 'DELETE_COURSE', 'course', courseId);
      res.json({ ok: true, syncedPlans });
    } catch (err) {
      console.error('Delete course error:', err);
      res.status(500).json({ error: 'Failed to delete course.' });
    }
  });

  // Curricula Management
  app.post('/api/admin/curricula', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const { code, name, description, isActive } = req.body ?? {};
      if (!code || !name) {
        res.status(400).json({ error: 'Curriculum code and name are required.' });
        return;
      }
      const cleanCode = String(code).trim().toUpperCase();
      const existing = await db.select().from(curricula).where(eq(curricula.code, cleanCode)).limit(1);
      if (existing.length > 0) {
        res.status(400).json({ error: `Curriculum code "${cleanCode}" already exists.` });
        return;
      }
      const [created] = await db
        .insert(curricula)
        .values({
          code: cleanCode,
          name: String(name).trim(),
          description: String(description || 'Standard K-10 educational curriculum').trim(),
          isActive: isActive !== undefined ? Boolean(isActive) : true,
        })
        .returning();
      await writeAuditLog(req.userProfile!.id, 'CREATE_CURRICULUM', 'curriculum', created.id, { name: created.name });
      res.status(201).json({ curriculum: created });
    } catch (err) {
      console.error('Create curriculum error:', err);
      res.status(500).json({ error: 'Failed to create curriculum.' });
    }
  });

  app.patch('/api/admin/curricula/:id', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const { name, description, isActive } = req.body ?? {};
      const [updated] = await db
        .update(curricula)
        .set({
          ...(name !== undefined ? { name: String(name).trim() } : {}),
          ...(description !== undefined ? { description: String(description).trim() } : {}),
          ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
        })
        .where(eq(curricula.id, req.params.id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Curriculum not found.' });
        return;
      }

      let syncedPlans: Array<{ id: string; name: string; classId: string | null; isActive: boolean }> = [];
      if (isActive !== undefined) {
        const linkedCourses = await db
          .select()
          .from(courses)
          .where(and(eq(courses.curriculumId, updated.id), ne(courses.slug, PUBLIC_SAMPLE_COURSE_SLUG)));
        syncedPlans = await syncPlansVisibilityForClassIds(
          linkedCourses.map((c) => c.classId),
          req.userProfile!.id
        );
      }

      await writeAuditLog(req.userProfile!.id, 'UPDATE_CURRICULUM', 'curriculum', req.params.id, {
        ...(isActive !== undefined ? { isActive: updated.isActive, syncedPlansCount: syncedPlans.length } : {}),
      });
      res.json({ curriculum: updated, syncedPlans });
    } catch (err) {
      console.error('Update curriculum error:', err);
      res.status(500).json({ error: 'Failed to update curriculum.' });
    }
  });

  app.delete('/api/admin/curricula/:id', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const currId = req.params.id;
      // Safe deletion check: prevent deleting if class courses exist
      const linkedCourses = await db.select().from(courses).where(eq(courses.curriculumId, currId));
      if (linkedCourses.length > 0) {
        res.status(400).json({
          error: `Cannot delete curriculum: ${linkedCourses.length} class course(s) are linked to it. Please delete or reassign them first.`,
        });
        return;
      }
      const linkedProfiles = await db.select().from(profiles).where(eq(profiles.curriculumId, currId));
      if (linkedProfiles.length > 0) {
        res.status(400).json({
          error: `Cannot delete curriculum: ${linkedProfiles.length} student profile(s) are enrolled in it.`,
        });
        return;
      }
      await db.delete(curricula).where(eq(curricula.id, currId));
      await writeAuditLog(req.userProfile!.id, 'DELETE_CURRICULUM', 'curriculum', currId);
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete curriculum error:', err);
      res.status(500).json({ error: 'Failed to delete curriculum.' });
    }
  });

  // Class Management (Metadata updates)
  app.patch('/api/admin/classes/:id', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const { name, ageBand, description, isActive } = req.body ?? {};
      const [updated] = await db
        .update(classes)
        .set({
          ...(name !== undefined ? { name: String(name).trim() } : {}),
          ...(ageBand !== undefined ? { ageBand: String(ageBand).trim() } : {}),
          ...(description !== undefined ? { description: String(description).trim() } : {}),
          ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
        })
        .where(eq(classes.id, req.params.id))
        .returning();
      await writeAuditLog(req.userProfile!.id, 'UPDATE_CLASS', 'class', req.params.id);
      res.json({ class: updated });
    } catch (err) {
      console.error('Update class error:', err);
      res.status(500).json({ error: 'Failed to update class.' });
    }
  });

  // Chapters Management
  app.post('/api/admin/chapters', requireAuth, requireRole(['super_admin', 'teacher']), async (req: AuthRequest, res) => {
    try {
      const { courseId, title, description, thumbnailUrl, sortOrder, isPublished } = req.body ?? {};
      if (!courseId || !title) {
        res.status(400).json({ error: 'Course and chapter title are required.' });
        return;
      }
      const existingChapters = await db.select().from(chapters).where(eq(chapters.courseId, String(courseId)));
      const [created] = await db
        .insert(chapters)
        .values({
          courseId: String(courseId),
          title: String(title).trim(),
          description: String(description || 'Chapter concepts and practice').trim(),
          thumbnailUrl: String(thumbnailUrl || '/src/assets/images/class_middle_puzzles_1796469964022.jpg'),
          isPublished: isPublished !== undefined ? Boolean(isPublished) : true,
          sortOrder: sortOrder !== undefined ? Number(sortOrder) : existingChapters.length + 1,
        })
        .returning();
      await writeAuditLog(req.userProfile!.id, 'CREATE_CHAPTER', 'chapter', created.id);
      res.status(201).json({ chapter: created });
    } catch (err) {
      console.error('Create chapter error:', err);
      res.status(500).json({ error: 'Failed to create chapter.' });
    }
  });

  app.patch('/api/admin/chapters/:id', requireAuth, requireRole(['super_admin', 'teacher']), async (req: AuthRequest, res) => {
    try {
      const { title, description, thumbnailUrl, isPublished, sortOrder } = req.body ?? {};
      const [updated] = await db
        .update(chapters)
        .set({
          ...(title !== undefined ? { title: String(title).trim() } : {}),
          ...(description !== undefined ? { description: String(description).trim() } : {}),
          ...(thumbnailUrl !== undefined ? { thumbnailUrl: String(thumbnailUrl).trim() } : {}),
          ...(isPublished !== undefined ? { isPublished: Boolean(isPublished) } : {}),
          ...(sortOrder !== undefined ? { sortOrder: Number(sortOrder) } : {}),
        })
        .where(eq(chapters.id, req.params.id))
        .returning();
      await writeAuditLog(req.userProfile!.id, 'UPDATE_CHAPTER', 'chapter', req.params.id);
      res.json({ chapter: updated });
    } catch (err) {
      console.error('Update chapter error:', err);
      res.status(500).json({ error: 'Failed to update chapter.' });
    }
  });

  app.delete('/api/admin/chapters/:id', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const chapterId = req.params.id;
      // Safe deletion check: prevent deleting if subtopics or lessons exist
      const linkedSubs = await db.select().from(subtopics).where(eq(subtopics.chapterId, chapterId));
      if (linkedSubs.length > 0) {
        res.status(400).json({
          error: `Cannot delete chapter: It contains ${linkedSubs.length} subtopic(s). Please delete or move all subtopics first.`,
        });
        return;
      }
      const linkedLessons = await db.select().from(lessons).where(eq(lessons.chapterId, chapterId));
      if (linkedLessons.length > 0) {
        res.status(400).json({
          error: `Cannot delete chapter: It contains ${linkedLessons.length} direct lesson(s). Please delete the lessons first.`,
        });
        return;
      }
      await db.delete(chapters).where(eq(chapters.id, chapterId));
      await writeAuditLog(req.userProfile!.id, 'DELETE_CHAPTER', 'chapter', chapterId);
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete chapter error:', err);
      res.status(500).json({ error: 'Failed to delete chapter.' });
    }
  });

  app.post('/api/admin/lessons', requireAuth, requireRole(['super_admin', 'teacher']), async (req: AuthRequest, res) => {
    try {
      const { chapterId, subtopicId, title, summary, durationSeconds, videoUrl, videoProvider, thumbnailUrl } =
        req.body ?? {};
      if (!chapterId || !title) {
        res.status(400).json({ error: 'Chapter and lesson title are required.' });
        return;
      }
      const [lesson] = await db
        .insert(lessons)
        .values({
          chapterId: String(chapterId),
          subtopicId: subtopicId ? String(subtopicId) : null,
          title: String(title).trim(),
          summary: String(summary || 'Interactive mathematics video lesson').trim(),
          durationSeconds: Number(durationSeconds || 45),
          isFreePreview: false,
          isPublished: true,
        })
        .returning();

      const [video] = await db
        .insert(videos)
        .values({
          lessonId: lesson.id,
          title: lesson.title,
          description: lesson.summary,
          provider: String(videoProvider || 'html5_local'),
          videoUrl: String(videoUrl || '/videos/fractions-lesson.mp4'),
          thumbnailUrl: String(thumbnailUrl || '/src/assets/images/instructor_math_studio_1796469964825.jpg'),
          durationSeconds: lesson.durationSeconds,
          processingStatus: 'ready',
          isPublished: true,
        })
        .returning();

      await writeAuditLog(req.userProfile!.id, 'CREATE_LESSON', 'lesson', lesson.id);
      res.status(201).json({ lesson, video });
    } catch (err) {
      console.error('Create lesson error:', err);
      res.status(500).json({ error: 'Failed to create lesson.' });
    }
  });

  // ---------------------------------------------------------------------------
  // Single-Page Video & Interactive Activity Creator Routes
  // ---------------------------------------------------------------------------
  app.get(
    '/api/admin/video-config',
    requireAuth,
    requireRole(['super_admin', 'teacher']),
    (_req, res) => {
      res.json(getVideoHostingConfig());
    }
  );

  app.post(
    '/api/admin/subtopics',
    requireAuth,
    requireRole(['super_admin', 'teacher']),
    async (req: AuthRequest, res) => {
      try {
        const { chapterId, title, description, isPublished } = req.body ?? {};
        if (!chapterId || !title || !String(title).trim()) {
          res.status(400).json({ error: 'Chapter and subtopic title are required.' });
          return;
        }
        const [chapter] = await db
          .select()
          .from(chapters)
          .where(eq(chapters.id, String(chapterId)))
          .limit(1);
        if (!chapter) {
          res.status(404).json({ error: 'Selected chapter not found.' });
          return;
        }
        const existingSubs = await db
          .select()
          .from(subtopics)
          .where(eq(subtopics.chapterId, chapter.id));

        const [created] = await db
          .insert(subtopics)
          .values({
            chapterId: chapter.id,
            title: String(title).trim(),
            description: String(description || 'Subtopic video lessons & activities').trim(),
            isPublished: isPublished !== undefined ? Boolean(isPublished) : true,
            sortOrder: existingSubs.length + 1,
          })
          .returning();

        await writeAuditLog(req.userProfile!.id, 'CREATE_SUBTOPIC', 'subtopic', created.id, {
          chapterId: chapter.id,
          title: created.title,
        });
        res.status(201).json({ subtopic: created });
      } catch (err) {
        console.error('Create subtopic error:', err);
        res.status(500).json({ error: 'Failed to create subtopic.' });
      }
    }
  );

  app.patch(
    '/api/admin/subtopics/:id',
    requireAuth,
    requireRole(['super_admin', 'teacher']),
    async (req: AuthRequest, res) => {
      try {
        const { title, description, isPublished, sortOrder } = req.body ?? {};
        const [updated] = await db
          .update(subtopics)
          .set({
            ...(title !== undefined ? { title: String(title).trim() } : {}),
            ...(description !== undefined ? { description: String(description).trim() } : {}),
            ...(isPublished !== undefined ? { isPublished: Boolean(isPublished) } : {}),
            ...(sortOrder !== undefined ? { sortOrder: Number(sortOrder) } : {}),
          })
          .where(eq(subtopics.id, req.params.id))
          .returning();
        await writeAuditLog(req.userProfile!.id, 'UPDATE_SUBTOPIC', 'subtopic', req.params.id);
        res.json({ subtopic: updated });
      } catch (err) {
        console.error('Update subtopic error:', err);
        res.status(500).json({ error: 'Failed to update subtopic.' });
      }
    }
  );

  app.delete(
    '/api/admin/subtopics/:id',
    requireAuth,
    requireRole(['super_admin']),
    async (req: AuthRequest, res) => {
      try {
        const subtopicId = req.params.id;
        // Safe deletion check: prevent deleting if lessons exist
        const linkedLessons = await db.select().from(lessons).where(eq(lessons.subtopicId, subtopicId));
        if (linkedLessons.length > 0) {
          res.status(400).json({
            error: `Cannot delete subtopic: It contains ${linkedLessons.length} video lesson(s). Please delete or move all videos first.`,
          });
          return;
        }
        await db.delete(subtopics).where(eq(subtopics.id, subtopicId));
        await writeAuditLog(req.userProfile!.id, 'DELETE_SUBTOPIC', 'subtopic', subtopicId);
        res.json({ ok: true });
      } catch (err) {
        console.error('Delete subtopic error:', err);
        res.status(500).json({ error: 'Failed to delete subtopic.' });
      }
    }
  );

  // Video Management (Level 5)
  app.post(
    '/api/admin/videos',
    requireAuth,
    requireRole(['super_admin', 'teacher']),
    async (req: AuthRequest, res) => {
      try {
        const {
          chapterId,
          subtopicId,
          title,
          description,
          videoUrl,
          provider,
          thumbnailUrl,
          durationSeconds,
          isFreePreview,
          isPublished,
          sortOrder,
        } = req.body ?? {};

        if (!chapterId || !title || !String(title).trim()) {
          res.status(400).json({ error: 'Chapter and video title are required.' });
          return;
        }

        const safeDuration = Number(durationSeconds) || 60;
        const isFree = Boolean(isFreePreview);
        const published = isPublished !== undefined ? Boolean(isPublished) : true;
        const order = Number(sortOrder) || 0;

        const [createdLesson] = await db
          .insert(lessons)
          .values({
            chapterId: String(chapterId),
            subtopicId: subtopicId ? String(subtopicId) : null,
            title: String(title).trim(),
            summary: String(description || title).trim(),
            durationSeconds: safeDuration,
            isFreePreview: isFree,
            isPublished: published,
            sortOrder: order,
          })
          .returning();

        const [createdVideo] = await db
          .insert(videos)
          .values({
            lessonId: createdLesson.id,
            title: createdLesson.title,
            description: createdLesson.summary,
            provider: String(provider || 'html5_local'),
            videoUrl: String(videoUrl || '/videos/fractions-lesson.mp4'),
            thumbnailUrl: String(thumbnailUrl || '/src/assets/images/instructor_math_studio_1796469964825.jpg'),
            durationSeconds: safeDuration,
            isFreeDemo: isFree,
            isPublished: published,
            sortOrder: order,
            processingStatus: 'ready',
          })
          .returning();

        await writeAuditLog(req.userProfile!.id, 'CREATE_VIDEO', 'video', createdVideo.id, {
          lessonId: createdLesson.id,
          title: createdVideo.title,
        });

        res.status(201).json({ video: createdVideo, lesson: createdLesson });
      } catch (err) {
        console.error('Create video error:', err);
        res.status(500).json({ error: 'Failed to create video.' });
      }
    }
  );

  app.patch(
    '/api/admin/videos/:id',
    requireAuth,
    requireRole(['super_admin', 'teacher']),
    async (req: AuthRequest, res) => {
      try {
        const videoId = req.params.id;
        const {
          title,
          description,
          videoUrl,
          provider,
          thumbnailUrl,
          durationSeconds,
          isFreePreview,
          isPublished,
          sortOrder,
        } = req.body ?? {};

        const [existingVideo] = await db.select().from(videos).where(eq(videos.id, videoId)).limit(1);
        if (!existingVideo) {
          res.status(404).json({ error: 'Video not found.' });
          return;
        }

        const [updatedVideo] = await db
          .update(videos)
          .set({
            ...(title !== undefined ? { title: String(title).trim() } : {}),
            ...(description !== undefined ? { description: String(description).trim() } : {}),
            ...(videoUrl !== undefined ? { videoUrl: String(videoUrl).trim() } : {}),
            ...(provider !== undefined ? { provider: String(provider) } : {}),
            ...(thumbnailUrl !== undefined ? { thumbnailUrl: String(thumbnailUrl).trim() } : {}),
            ...(durationSeconds !== undefined ? { durationSeconds: Number(durationSeconds) } : {}),
            ...(isFreePreview !== undefined ? { isFreeDemo: Boolean(isFreePreview) } : {}),
            ...(isPublished !== undefined ? { isPublished: Boolean(isPublished) } : {}),
            ...(sortOrder !== undefined ? { sortOrder: Number(sortOrder) } : {}),
          })
          .where(eq(videos.id, videoId))
          .returning();

        if (existingVideo.lessonId) {
          await db
            .update(lessons)
            .set({
              ...(title !== undefined ? { title: String(title).trim() } : {}),
              ...(description !== undefined ? { summary: String(description).trim() } : {}),
              ...(durationSeconds !== undefined ? { durationSeconds: Number(durationSeconds) } : {}),
              ...(isFreePreview !== undefined ? { isFreePreview: Boolean(isFreePreview) } : {}),
              ...(isPublished !== undefined ? { isPublished: Boolean(isPublished) } : {}),
              ...(sortOrder !== undefined ? { sortOrder: Number(sortOrder) } : {}),
            })
            .where(eq(lessons.id, existingVideo.lessonId));
        }

        await writeAuditLog(req.userProfile!.id, 'UPDATE_VIDEO', 'video', videoId);
        res.json({ video: updatedVideo });
      } catch (err) {
        console.error('Update video error:', err);
        res.status(500).json({ error: 'Failed to update video.' });
      }
    }
  );

  app.delete(
    '/api/admin/videos/:id',
    requireAuth,
    requireRole(['super_admin']),
    async (req: AuthRequest, res) => {
      try {
        const videoId = req.params.id;
        const [existingVideo] = await db.select().from(videos).where(eq(videos.id, videoId)).limit(1);
        if (!existingVideo) {
          res.status(404).json({ error: 'Video not found.' });
          return;
        }
        const lessonId = existingVideo.lessonId;
        await db.delete(videos).where(eq(videos.id, videoId));
        if (lessonId) {
          await db.delete(videoInteractions).where(eq(videoInteractions.lessonId, lessonId));
          await db.delete(lessons).where(eq(lessons.id, lessonId));
        }
        await writeAuditLog(req.userProfile!.id, 'DELETE_VIDEO', 'video', videoId, { lessonId });
        res.json({ ok: true });
      } catch (err) {
        console.error('Delete video error:', err);
        res.status(500).json({ error: 'Failed to delete video.' });
      }
    }
  );

  // Hierarchical Reordering
  app.patch(
    '/api/admin/reorder',
    requireAuth,
    requireRole(['super_admin', 'teacher']),
    async (req: AuthRequest, res) => {
      try {
        const { entityType, items } = req.body ?? {};
        if (!entityType || !Array.isArray(items)) {
          res.status(400).json({ error: 'Invalid reorder payload.' });
          return;
        }

        await db.transaction(async (tx) => {
          for (const item of items) {
            if (!item.id || typeof item.sortOrder !== 'number') continue;
            if (entityType === 'chapters') {
              await tx.update(chapters).set({ sortOrder: item.sortOrder }).where(eq(chapters.id, item.id));
            } else if (entityType === 'subtopics') {
              await tx.update(subtopics).set({ sortOrder: item.sortOrder }).where(eq(subtopics.id, item.id));
            } else if (entityType === 'videos') {
              await tx.update(videos).set({ sortOrder: item.sortOrder }).where(eq(videos.id, item.id));
            } else if (entityType === 'courses') {
              await tx.update(courses).set({ sortOrder: item.sortOrder }).where(eq(courses.id, item.id));
            }
          }
        });

        res.json({ ok: true });
      } catch (err) {
        console.error('Reorder error:', err);
        res.status(500).json({ error: 'Failed to update order.' });
      }
    }
  );

  app.post(
    '/api/admin/videos/upload',
    requireAuth,
    requireRole(['super_admin', 'teacher']),
    async (req: AuthRequest, res) => {
      try {
        const rawFilename = String(req.headers['x-file-name'] || 'lesson-video.mp4');
        const safeBase = path.basename(rawFilename);
        const rawExt = path.extname(safeBase).toLowerCase();
        const contentType = String(req.headers['content-type'] || '').toLowerCase();

        const allowedExt = new Set(['.mp4', '.webm', '.mov']);
        const ext = allowedExt.has(rawExt)
          ? rawExt
          : contentType.includes('webm')
          ? '.webm'
          : contentType.includes('quicktime')
          ? '.mov'
          : '.mp4';

        const uploadDir = path.resolve(process.cwd(), 'public', 'videos', 'uploads');
        fs.mkdirSync(uploadDir, { recursive: true });
        const uniqueId = crypto.randomUUID();
        const targetName = `${uniqueId}${ext}`;
        const targetPath = path.resolve(uploadDir, targetName);
        if (!targetPath.startsWith(uploadDir + path.sep)) {
          res.status(400).json({ error: 'Invalid upload file path.' });
          return;
        }

        const maxBytes = 250 * 1024 * 1024;
        let receivedBytes = 0;
        let aborted = false;

        await new Promise<void>((resolve, reject) => {
          const outStream = fs.createWriteStream(targetPath);
          req.on('data', (chunk: Buffer) => {
            if (aborted) return;
            receivedBytes += chunk.length;
            if (receivedBytes > maxBytes) {
              aborted = true;
              outStream.destroy();
              fs.unlink(targetPath, () => {});
              reject(new Error('PAYLOAD_TOO_LARGE'));
              return;
            }
            outStream.write(chunk);
          });
          req.on('end', () => {
            if (aborted) return;
            outStream.end(() => resolve());
          });
          req.on('error', (err) => {
            aborted = true;
            outStream.destroy();
            fs.unlink(targetPath, () => {});
            reject(err);
          });
        });

        if (receivedBytes === 0) {
          fs.unlink(targetPath, () => {});
          res.status(400).json({ error: 'Uploaded video file is empty.' });
          return;
        }

        const localRelUrl = `/videos/uploads/${targetName}`;
        let finalProvider = 'html5_local';
        let finalVideoUrl = localRelUrl;
        let providerVideoId: string = uniqueId;

        // If Bunny Stream is configured on the server, forward upload securely without exposing credentials to browser
        const bunnyApiKey = process.env.BUNNY_STREAM_API_KEY;
        const bunnyLibraryId = process.env.BUNNY_LIBRARY_ID;
        if (bunnyApiKey && bunnyLibraryId) {
          try {
            const createRes = await fetch(
              `https://video.bunnycdn.com/library/${encodeURIComponent(bunnyLibraryId)}/videos`,
              {
                method: 'POST',
                headers: {
                  AccessKey: bunnyApiKey,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({ title: safeBase.slice(0, 120) || 'Vees Square Lesson' }),
              }
            );
            if (createRes.ok) {
              const createdBunny = (await createRes.json()) as { guid?: string };
              if (createdBunny.guid) {
                const fileStream = fs.readFileSync(targetPath);
                const putRes = await fetch(
                  `https://video.bunnycdn.com/library/${encodeURIComponent(bunnyLibraryId)}/videos/${encodeURIComponent(createdBunny.guid)}`,
                  {
                    method: 'PUT',
                    headers: {
                      AccessKey: bunnyApiKey,
                      'Content-Type': 'application/octet-stream',
                    },
                    body: fileStream,
                  }
                );
                if (putRes.ok) {
                  finalProvider = 'bunny_stream';
                  providerVideoId = createdBunny.guid;
                  const cdnHost = process.env.BUNNY_CDN_HOSTNAME;
                  finalVideoUrl = cdnHost
                    ? `https://${cdnHost}/${createdBunny.guid}/play_720p.mp4`
                    : localRelUrl;
                }
              }
            }
          } catch (bunnyErr) {
            console.warn('Bunny upload fallback to secure Studio local storage:', bunnyErr);
          }
        }

        const previewScope = `admin-preview:${localRelUrl}`;
        const previewToken = signPlaybackToken(
          {
            userId: req.userProfile!.id,
            lessonId: previewScope,
            classId: 'admin-preview',
          },
          getSessionSecret(),
          2 * 60 * 60_000
        );

        await writeAuditLog(req.userProfile!.id, 'UPLOAD_VIDEO', 'video', providerVideoId, {
          provider: finalProvider,
          sizeBytes: receivedBytes,
          filename: safeBase,
        });

        res.status(201).json({
          provider: finalProvider,
          providerVideoId,
          videoUrl: finalVideoUrl,
          previewUrl: `/api/admin/videos/stream-preview?url=${encodeURIComponent(localRelUrl)}&token=${encodeURIComponent(previewToken)}`,
          filename: safeBase,
          sizeBytes: receivedBytes,
        });
      } catch (err) {
        if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
          res.status(413).json({ error: 'Video exceeds the 250 MB upload limit.' });
          return;
        }
        console.error('Admin video upload error:', err);
        res.status(500).json({ error: 'Video upload failed. Please retry.' });
      }
    }
  );

  app.get(
    '/api/admin/videos/preview-token',
    requireAuth,
    requireRole(['super_admin', 'teacher']),
    (req: AuthRequest, res) => {
      const videoUrl = String(req.query.videoUrl || '').trim();
      if (!videoUrl) {
        res.status(400).json({ error: 'videoUrl is required.' });
        return;
      }
      if (/^https?:\/\//i.test(videoUrl)) {
        res.json({ previewUrl: videoUrl });
        return;
      }
      const relPath = videoUrl.replace(/^\/+/, '');
      const publicVideosDir = path.resolve(process.cwd(), 'public', 'videos');
      const filePath = path.resolve(process.cwd(), 'public', relPath);
      if (!filePath.startsWith(publicVideosDir + path.sep) || !fs.existsSync(filePath)) {
        res.status(404).json({ error: 'Video file not found in studio storage.' });
        return;
      }
      const previewToken = signPlaybackToken(
        {
          userId: req.userProfile!.id,
          lessonId: `admin-preview:${videoUrl}`,
          classId: 'admin-preview',
        },
        getSessionSecret(),
        2 * 60 * 60_000
      );
      res.json({
        previewUrl: `/api/admin/videos/stream-preview?url=${encodeURIComponent(videoUrl)}&token=${encodeURIComponent(previewToken)}`,
      });
    }
  );

  app.get('/api/admin/videos/stream-preview', async (req, res) => {
    try {
      const videoUrl = String(req.query.url || '').trim();
      const token = String(req.query.token || '').trim();
      const payload = verifyPlaybackToken(
        token,
        getSessionSecret(),
        `admin-preview:${videoUrl}`
      );
      if (!payload) {
        res.status(403).json({ error: 'Invalid or expired admin preview token.' });
        return;
      }
      const relPath = videoUrl.replace(/^\/+/, '');
      const publicVideosDir = path.resolve(process.cwd(), 'public', 'videos');
      const filePath = path.resolve(process.cwd(), 'public', relPath);
      if (!filePath.startsWith(publicVideosDir + path.sep) || !fs.existsSync(filePath)) {
        res.status(404).json({ error: 'Preview video unavailable.' });
        return;
      }
      streamRangeVideoFile(req, res, filePath);
    } catch (err) {
      console.error('Admin preview stream error:', err);
      res.status(500).json({ error: 'Failed to stream video preview.' });
    }
  });

  app.post(
    '/api/admin/thumbnails/upload',
    requireAuth,
    requireRole(['super_admin', 'teacher']),
    async (req: AuthRequest, res) => {
      try {
        const rawFilename = String(req.headers['x-file-name'] || 'thumbnail.png');
        const safeBase = path.basename(rawFilename);
        const rawExt = path.extname(safeBase).toLowerCase();
        const contentType = String(req.headers['content-type'] || '').toLowerCase();

        const ext = ['.jpg', '.jpeg', '.png', '.webp'].includes(rawExt)
          ? rawExt
          : contentType.includes('png')
          ? '.png'
          : contentType.includes('webp')
          ? '.webp'
          : '.jpg';

        const thumbDir = path.resolve(process.cwd(), 'public', 'uploads', 'thumbnails');
        fs.mkdirSync(thumbDir, { recursive: true });
        const targetName = `${crypto.randomUUID()}${ext}`;
        const targetPath = path.resolve(thumbDir, targetName);
        if (!targetPath.startsWith(thumbDir + path.sep)) {
          res.status(400).json({ error: 'Invalid thumbnail path.' });
          return;
        }

        const maxBytes = 8 * 1024 * 1024;
        let receivedBytes = 0;
        let aborted = false;

        await new Promise<void>((resolve, reject) => {
          const outStream = fs.createWriteStream(targetPath);
          req.on('data', (chunk: Buffer) => {
            if (aborted) return;
            receivedBytes += chunk.length;
            if (receivedBytes > maxBytes) {
              aborted = true;
              outStream.destroy();
              fs.unlink(targetPath, () => {});
              reject(new Error('PAYLOAD_TOO_LARGE'));
              return;
            }
            outStream.write(chunk);
          });
          req.on('end', () => {
            if (aborted) return;
            outStream.end(() => resolve());
          });
          req.on('error', (err) => {
            aborted = true;
            outStream.destroy();
            fs.unlink(targetPath, () => {});
            reject(err);
          });
        });

        if (receivedBytes === 0) {
          fs.unlink(targetPath, () => {});
          res.status(400).json({ error: 'Thumbnail image is empty.' });
          return;
        }

        res.status(201).json({
          thumbnailUrl: `/uploads/thumbnails/${targetName}`,
          filename: safeBase,
        });
      } catch (err) {
        if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
          res.status(413).json({ error: 'Thumbnail must be smaller than 8 MB.' });
          return;
        }
        console.error('Thumbnail upload error:', err);
        res.status(500).json({ error: 'Thumbnail upload failed.' });
      }
    }
  );

  const buildAdminVideoPreviewUrl = (userId: string, rawVideoUrl?: string | null): string | null => {
    if (!rawVideoUrl) return null;
    if (/^https?:\/\//i.test(rawVideoUrl)) {
      return rawVideoUrl;
    }
    const pTok = signPlaybackToken(
      {
        userId,
        lessonId: `admin-preview:${rawVideoUrl}`,
        classId: 'admin-preview',
      },
      getSessionSecret(),
      2 * 60 * 60_000
    );
    return `/api/admin/videos/stream-preview?url=${encodeURIComponent(rawVideoUrl)}&token=${encodeURIComponent(pTok)}`;
  };

  const loadMappedActivitiesForLesson = async (lessonId: string) => {
    const interactions = await db
      .select()
      .from(videoInteractions)
      .where(eq(videoInteractions.lessonId, lessonId))
      .orderBy(asc(videoInteractions.timestampSeconds));

    const actIds = interactions.map((i) => i.activityId);
    const [actRows, optRows] = actIds.length
      ? await Promise.all([
          db.select().from(activities).where(inArray(activities.id, actIds)),
          db
            .select()
            .from(activityOptions)
            .where(inArray(activityOptions.activityId, actIds))
            .orderBy(asc(activityOptions.sortOrder)),
        ])
      : [[], []];

    const actMap = new Map(actRows.map((a) => [a.id, a]));
    return interactions.map((inter) => {
      const act = actMap.get(inter.activityId);
      const opts = optRows.filter((o) => o.activityId === inter.activityId);
      const cfg = (act?.config ?? {}) as Record<string, unknown>;
      const rawQuestions = Array.isArray(cfg.questions)
        ? (cfg.questions as Array<Record<string, unknown>>)
        : [];
      const extraQuestions = rawQuestions.slice(1).map((sq, idx) => ({
        id: String(sq.id || `extra-${idx + 1}`),
        prompt: String(sq.prompt || ''),
        activityType: String(sq.activityType || act?.activityType || 'short_answer'),
        options: Array.isArray(sq.options)
          ? (sq.options as Array<{ optionKey: string; label: string }>)
          : [],
        correctAnswer: sq.correctAnswer ?? '',
      }));

      return {
        localId: `loaded-${inter.id}`,
        activityId: act?.id,
        interactionId: inter.id,
        title: act?.title || 'Activity',
        activityType: act?.activityType || 'mcq',
        timestampSeconds: inter.timestampSeconds,
        instructions: act?.instructions || 'Solve the question below.',
        question: act?.question || '',
        options: opts.map((o) => ({
          optionKey: o.optionKey,
          label: o.label,
          isCorrect: o.isCorrect,
        })),
        config: cfg,
        correctAnswer: act?.correctAnswer ?? '',
        explanation: act?.explanation || '',
        hint: act?.hint || '',
        points: act?.points ?? 25,
        maxRetries: act?.maxRetries ?? 2,
        isRequired: inter.isRequired,
        resumeMode: inter.resumeMode === 'auto' ? 'auto' : 'explicit_continue',
        preventForwardSeek: inter.preventForwardSeek,
        extraQuestions,
      };
    });
  };

  type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

  const syncLessonInteractiveActivities = async (
    tx: DbTransaction,
    params: {
      lessonId: string;
      videoId: string;
      subjectId: string;
      classId: string;
      isPublished: boolean;
      createdBy: string;
      draftActivities: DraftTimelineActivity[];
    }
  ) => {
    await tx.delete(videoInteractions).where(eq(videoInteractions.lessonId, params.lessonId));

    const sortedDrafts = [...params.draftActivities].sort(
      (a, b) => a.timestampSeconds - b.timestampSeconds
    );
    const savedInteractions: (typeof videoInteractions.$inferSelect)[] = [];

    for (let idx = 0; idx < sortedDrafts.length; idx++) {
      const serialized = serializeActivityForPayload(sortedDrafts[idx]);
      let savedAct: typeof activities.$inferSelect | undefined;

      if (serialized.activityId) {
        const [updatedAct] = await tx
          .update(activities)
          .set({
            title: serialized.title,
            activityType: serialized.activityType,
            instructions: serialized.instructions,
            question: serialized.question,
            config: serialized.config,
            correctAnswer: serialized.correctAnswer,
            explanation: serialized.explanation,
            hint: serialized.hint,
            difficulty: 'medium',
            points: serialized.points,
            maxRetries: serialized.maxRetries,
            status: params.isPublished ? 'published' : 'draft',
            subjectId: params.subjectId,
            classId: params.classId,
          })
          .where(eq(activities.id, serialized.activityId))
          .returning();
        savedAct = updatedAct;
        if (savedAct) {
          await tx.delete(activityOptions).where(eq(activityOptions.activityId, savedAct.id));
        }
      }

      if (!savedAct) {
        const [createdAct] = await tx
          .insert(activities)
          .values({
            title: serialized.title,
            activityType: serialized.activityType,
            instructions: serialized.instructions,
            question: serialized.question,
            config: serialized.config,
            correctAnswer: serialized.correctAnswer,
            explanation: serialized.explanation,
            hint: serialized.hint,
            difficulty: 'medium',
            points: serialized.points,
            maxRetries: serialized.maxRetries,
            status: params.isPublished ? 'published' : 'draft',
            subjectId: params.subjectId,
            classId: params.classId,
            createdBy: params.createdBy,
          })
          .returning();
        savedAct = createdAct;
      }

      if (serialized.options.length > 0) {
        await tx.insert(activityOptions).values(
          serialized.options.map((o, optIdx) => ({
            activityId: savedAct!.id,
            optionKey: o.optionKey,
            label: o.label,
            isCorrect: o.isCorrect,
            sortOrder: optIdx + 1,
          }))
        );
      }

      const [createdInter] = await tx
        .insert(videoInteractions)
        .values({
          lessonId: params.lessonId,
          videoId: params.videoId,
          activityId: savedAct.id,
          timestampSeconds: serialized.timestampSeconds,
          isRequired: serialized.isRequired,
          resumeMode: serialized.resumeMode,
          preventForwardSeek: serialized.preventForwardSeek,
          sortOrder: idx + 1,
        })
        .returning();

      savedInteractions.push(createdInter);
    }

    return savedInteractions;
  };

  const ensureLandingPreviewLesson = async () => {
    let [course] = await db
      .select()
      .from(courses)
      .where(eq(courses.slug, PUBLIC_SAMPLE_COURSE_SLUG))
      .limit(1);

    if (!course) {
      const [allCurr, allCls, allSubj] = await Promise.all([
        db.select().from(curricula).limit(1),
        db.select().from(classes).orderBy(asc(classes.gradeNumber)),
        db.select().from(subjects).limit(1),
      ]);
      const fallbackCurr = allCurr[0];
      const fallbackCls = allCls.find((c) => c.gradeNumber === 6) || allCls[0];
      const fallbackSubj = allSubj[0];
      if (!fallbackCurr || !fallbackCls || !fallbackSubj) {
        return null;
      }
      const [createdCourse] = await db
        .insert(courses)
        .values({
          slug: PUBLIC_SAMPLE_COURSE_SLUG,
          title: 'Interactive Studio Sample · Understanding Fractions',
          description: 'Public interactive lesson preview showcasing automatic timestamp checkpoints.',
          curriculumId: fallbackCurr.id,
          classId: fallbackCls.id,
          subjectId: fallbackSubj.id,
          thumbnailUrl: '/src/assets/images/instructor_math_studio_1796469964825.jpg',
          isPublished: false,
          isFreeDemo: true,
          sortOrder: 99,
        })
        .returning();
      course = createdCourse;
    }

    let [chapter] = await db
      .select()
      .from(chapters)
      .where(eq(chapters.courseId, course.id))
      .orderBy(asc(chapters.sortOrder))
      .limit(1);

    if (!chapter) {
      const [createdCh] = await db
        .insert(chapters)
        .values({
          courseId: course.id,
          title: 'Sample Preview Chapter',
          description: 'Public demonstration of interactive checkpoint learning.',
          isPublished: true,
          sortOrder: 1,
        })
        .returning();
      chapter = createdCh;
    }

    let [lesson] = await db
      .select()
      .from(lessons)
      .where(eq(lessons.chapterId, chapter.id))
      .orderBy(asc(lessons.sortOrder))
      .limit(1);

    if (!lesson) {
      const [createdLesson] = await db
        .insert(lessons)
        .values({
          chapterId: chapter.id,
          title: 'Interactive Preview: Visual Fractions & Equivalents',
          summary: 'Try interactive timestamp checkpoints right from the homepage.',
          durationSeconds: 45,
          isFreePreview: true,
          isPublished: true,
          sortOrder: 1,
        })
        .returning();
      lesson = createdLesson;
    }

    return { course, chapter, lesson };
  };

  app.get(
    '/api/admin/landing-preview',
    requireAuth,
    requireRole(['super_admin', 'teacher']),
    async (req: AuthRequest, res) => {
      try {
        const container = await ensureLandingPreviewLesson();
        if (!container) {
          res.status(404).json({ error: 'Landing preview baseline metadata unavailable.' });
          return;
        }
        const [video] = await db
          .select()
          .from(videos)
          .where(eq(videos.lessonId, container.lesson.id))
          .limit(1);

        const mappedActivities = await loadMappedActivitiesForLesson(container.lesson.id);
        const previewUrl = buildAdminVideoPreviewUrl(req.userProfile!.id, video?.videoUrl);

        res.json({
          lesson: container.lesson,
          classId: container.course.classId,
          subjectId: container.course.subjectId,
          chapterId: container.chapter.id,
          subtopicId: container.lesson.subtopicId || '',
          video: video ?? null,
          previewUrl,
          activities: mappedActivities,
        });
      } catch (err) {
        console.error('Load landing preview error:', err);
        res.status(500).json({ error: 'Unable to load landing page preview video.' });
      }
    }
  );

  app.put(
    '/api/admin/landing-preview',
    requireAuth,
    requireRole(['super_admin', 'teacher']),
    async (req: AuthRequest, res) => {
      try {
        const container = await ensureLandingPreviewLesson();
        if (!container) {
          res.status(404).json({ error: 'Landing preview baseline metadata unavailable.' });
          return;
        }

        const body = (req.body ?? {}) as {
          title?: string;
          description?: string;
          thumbnailUrl?: string;
          durationSeconds?: number;
          status?: 'draft' | 'published';
          videoProvider?: string;
          videoUrl?: string;
          videoUploadComplete?: boolean;
          activities?: DraftTimelineActivity[];
        };

        const targetStatus: 'draft' | 'published' = body.status === 'published' ? 'published' : 'draft';
        const draftActivities = Array.isArray(body.activities) ? body.activities : [];
        const rawVideoUrl = String(body.videoUrl || '').trim();
        const payloadForValidation: LandingPreviewPayload = {
          title: String(body.title || ''),
          description: String(body.description || ''),
          thumbnailUrl: String(body.thumbnailUrl || ''),
          durationSeconds: Math.max(0, Math.round(Number(body.durationSeconds || 0))),
          status: targetStatus,
          videoProvider: String(body.videoProvider || 'html5_local'),
          videoUrl: rawVideoUrl,
          videoUploadComplete: Boolean(body.videoUploadComplete ?? Boolean(rawVideoUrl)),
          activities: draftActivities,
        };

        const validation = validateLandingPreviewForSave(payloadForValidation, targetStatus);
        if (!validation.valid) {
          res.status(400).json({
            error: validation.errors[0] || 'Landing preview validation failed.',
            errors: validation.errors,
          });
          return;
        }

        const rawThumb = payloadForValidation.thumbnailUrl.trim();
        const safeThumb =
          rawThumb && (rawThumb.startsWith('/') || /^https?:\/\//i.test(rawThumb)) && !rawThumb.includes('..')
            ? rawThumb
            : '/src/assets/images/instructor_math_studio_1796469964825.jpg';
        const safeDuration = Math.max(1, payloadForValidation.durationSeconds || 45);
        const isPublished = targetStatus === 'published';

        const result = await db.transaction(async (tx) => {
          const [savedLesson] = await tx
            .update(lessons)
            .set({
              title: payloadForValidation.title.trim(),
              summary:
                payloadForValidation.description.trim() ||
                'Try automatic interactive checkpoints right from the homepage.',
              durationSeconds: safeDuration,
              isFreePreview: true,
              isPublished,
            })
            .where(eq(lessons.id, container.lesson.id))
            .returning();

          const [existingVideo] = await tx
            .select()
            .from(videos)
            .where(eq(videos.lessonId, savedLesson.id))
            .limit(1);

          const nextVideoUrl =
            rawVideoUrl && isValidVideoSourceUrl(rawVideoUrl)
              ? rawVideoUrl
              : existingVideo?.videoUrl || '/videos/fractions-lesson.mp4';

          let savedVideo: typeof videos.$inferSelect;
          if (existingVideo) {
            const [updatedVid] = await tx
              .update(videos)
              .set({
                title: savedLesson.title,
                description: savedLesson.summary,
                provider: payloadForValidation.videoProvider || 'html5_local',
                videoUrl: nextVideoUrl,
                thumbnailUrl: safeThumb,
                durationSeconds: safeDuration,
                processingStatus: nextVideoUrl ? 'ready' : 'draft',
                isPublished,
              })
              .where(eq(videos.id, existingVideo.id))
              .returning();
            savedVideo = updatedVid;
          } else {
            const [createdVid] = await tx
              .insert(videos)
              .values({
                lessonId: savedLesson.id,
                title: savedLesson.title,
                description: savedLesson.summary,
                provider: payloadForValidation.videoProvider || 'html5_local',
                videoUrl: nextVideoUrl,
                thumbnailUrl: safeThumb,
                durationSeconds: safeDuration,
                processingStatus: nextVideoUrl ? 'ready' : 'draft',
                isPublished,
              })
              .returning();
            savedVideo = createdVid;
          }

          const savedInteractions = await syncLessonInteractiveActivities(tx, {
            lessonId: savedLesson.id,
            videoId: savedVideo.id,
            subjectId: container.course.subjectId,
            classId: container.course.classId,
            isPublished,
            createdBy: req.userProfile!.id,
            draftActivities,
          });

          return { lesson: savedLesson, video: savedVideo, interactions: savedInteractions };
        });

        await writeAuditLog(
          req.userProfile!.id,
          'UPDATE_LANDING_PREVIEW',
          'lesson',
          result.lesson.id,
          { status: targetStatus, activityCount: result.interactions.length }
        );

        res.json({
          ...result,
          previewUrl: buildAdminVideoPreviewUrl(req.userProfile!.id, result.video.videoUrl),
          activitiesCount: result.interactions.length,
        });
      } catch (err) {
        console.error('Update landing preview error:', err);
        res.status(500).json({ error: 'Unable to update landing page preview video.' });
      }
    }
  );

  app.get(
    '/api/admin/video-lessons/:lessonId',
    requireAuth,
    requireRole(['super_admin', 'teacher']),
    async (req: AuthRequest, res) => {
      try {
        const hierarchy = await resolveLessonHierarchy(req.params.lessonId);
        if (!hierarchy) {
          res.status(404).json({ error: 'Lesson not found.' });
          return;
        }
        const [video] = await db
          .select()
          .from(videos)
          .where(eq(videos.lessonId, hierarchy.lesson.id))
          .limit(1);

        const mappedActivities = await loadMappedActivitiesForLesson(hierarchy.lesson.id);
        const previewUrl = buildAdminVideoPreviewUrl(req.userProfile!.id, video?.videoUrl);

        res.json({
          lesson: hierarchy.lesson,
          classId: hierarchy.course.classId,
          subjectId: hierarchy.course.subjectId,
          chapterId: hierarchy.chapter.id,
          subtopicId: hierarchy.lesson.subtopicId || '',
          video: video ?? null,
          previewUrl,
          activities: mappedActivities,
        });
      } catch (err) {
        console.error('Load video lesson bundle error:', err);
        res.status(500).json({ error: 'Unable to load lesson for editing.' });
      }
    }
  );

  const upsertSinglePageVideoLesson = async (req: AuthRequest, res: express.Response) => {
    try {
      const existingLessonId = req.params.lessonId || null;
      const body = (req.body ?? {}) as {
        title?: string;
        description?: string;
        classId?: string;
        subjectId?: string;
        chapterId?: string;
        subtopicId?: string;
        thumbnailUrl?: string;
        durationSeconds?: number;
        status?: 'draft' | 'published';
        videoProvider?: string;
        videoUrl?: string;
        videoUploadComplete?: boolean;
        activities?: DraftTimelineActivity[];
      };

      const targetStatus: 'draft' | 'published' = body.status === 'published' ? 'published' : 'draft';
      const draftActivities = Array.isArray(body.activities) ? body.activities : [];
      const payloadForValidation: LessonCreatorPayload = {
        lessonId: existingLessonId,
        title: String(body.title || ''),
        description: String(body.description || ''),
        classId: String(body.classId || ''),
        subjectId: String(body.subjectId || ''),
        chapterId: String(body.chapterId || ''),
        subtopicId: String(body.subtopicId || ''),
        thumbnailUrl: String(body.thumbnailUrl || ''),
        durationSeconds: Math.max(0, Math.round(Number(body.durationSeconds || 0))),
        status: targetStatus,
        videoProvider: String(body.videoProvider || 'html5_local'),
        videoUrl: String(body.videoUrl || ''),
        videoUploadComplete: Boolean(body.videoUploadComplete ?? Boolean(body.videoUrl)),
        activities: draftActivities,
      };

      const validation = validateLessonForSave(payloadForValidation, targetStatus);
      if (!validation.valid) {
        res.status(400).json({
          error: validation.errors[0] || 'Lesson validation failed.',
          errors: validation.errors,
        });
        return;
      }

      const [chapterRow] = await db
        .select()
        .from(chapters)
        .where(eq(chapters.id, payloadForValidation.chapterId))
        .limit(1);
      if (!chapterRow) {
        res.status(404).json({ error: 'Selected chapter does not exist.' });
        return;
      }

      const [courseRow] = await db
        .select()
        .from(courses)
        .where(eq(courses.id, chapterRow.courseId))
        .limit(1);
      if (!courseRow || courseRow.classId !== payloadForValidation.classId) {
        res.status(400).json({ error: 'Selected chapter does not belong to the chosen class.' });
        return;
      }

      if (payloadForValidation.subtopicId) {
        const [subRow] = await db
          .select()
          .from(subtopics)
          .where(
            and(
              eq(subtopics.id, payloadForValidation.subtopicId),
              eq(subtopics.chapterId, chapterRow.id)
            )
          )
          .limit(1);
        if (!subRow) {
          res.status(400).json({ error: 'Selected subtopic does not belong to the chosen chapter.' });
          return;
        }
      }

      const safeThumb =
        payloadForValidation.thumbnailUrl.trim() ||
        '/src/assets/images/instructor_math_studio_1796469964825.jpg';
      const safeDuration = Math.max(1, payloadForValidation.durationSeconds || 45);
      const isPublished = targetStatus === 'published';

      const result = await db.transaction(async (tx) => {
        let savedLesson: typeof lessons.$inferSelect;
        if (existingLessonId) {
          const [updated] = await tx
            .update(lessons)
            .set({
              chapterId: chapterRow.id,
              subtopicId: payloadForValidation.subtopicId || null,
              title: payloadForValidation.title.trim(),
              summary:
                payloadForValidation.description.trim() || 'Interactive mathematics video lesson.',
              durationSeconds: safeDuration,
              isPublished,
            })
            .where(eq(lessons.id, existingLessonId))
            .returning();
          if (!updated) {
            throw new Error('LESSON_NOT_FOUND');
          }
          savedLesson = updated;
        } else {
          const existingChapterLessons = await tx
            .select()
            .from(lessons)
            .where(eq(lessons.chapterId, chapterRow.id));
          const [created] = await tx
            .insert(lessons)
            .values({
              chapterId: chapterRow.id,
              subtopicId: payloadForValidation.subtopicId || null,
              title: payloadForValidation.title.trim(),
              summary:
                payloadForValidation.description.trim() || 'Interactive mathematics video lesson.',
              durationSeconds: safeDuration,
              isFreePreview: false,
              isPublished,
              sortOrder: existingChapterLessons.length + 1,
            })
            .returning();
          savedLesson = created;
        }

        const [existingVideo] = await tx
          .select()
          .from(videos)
          .where(eq(videos.lessonId, savedLesson.id))
          .limit(1);

        let savedVideo: typeof videos.$inferSelect;
        if (existingVideo) {
          const [updatedVid] = await tx
            .update(videos)
            .set({
              title: savedLesson.title,
              description: savedLesson.summary,
              provider: payloadForValidation.videoProvider || 'html5_local',
              videoUrl: payloadForValidation.videoUrl || existingVideo.videoUrl,
              thumbnailUrl: safeThumb,
              durationSeconds: safeDuration,
              processingStatus: payloadForValidation.videoUrl ? 'ready' : 'draft',
              isPublished,
            })
            .where(eq(videos.id, existingVideo.id))
            .returning();
          savedVideo = updatedVid;
        } else {
          const [createdVid] = await tx
            .insert(videos)
            .values({
              lessonId: savedLesson.id,
              title: savedLesson.title,
              description: savedLesson.summary,
              provider: payloadForValidation.videoProvider || 'html5_local',
              videoUrl: payloadForValidation.videoUrl || '',
              thumbnailUrl: safeThumb,
              durationSeconds: safeDuration,
              processingStatus: payloadForValidation.videoUrl ? 'ready' : 'draft',
              isPublished,
            })
            .returning();
          savedVideo = createdVid;
        }

        const savedInteractions = await syncLessonInteractiveActivities(tx, {
          lessonId: savedLesson.id,
          videoId: savedVideo.id,
          subjectId: payloadForValidation.subjectId || courseRow.subjectId,
          classId: payloadForValidation.classId,
          isPublished,
          createdBy: req.userProfile!.id,
          draftActivities,
        });

        return { lesson: savedLesson, video: savedVideo, interactions: savedInteractions };
      });

      await writeAuditLog(
        req.userProfile!.id,
        existingLessonId ? 'UPDATE_VIDEO_LESSON' : 'CREATE_VIDEO_LESSON',
        'lesson',
        result.lesson.id,
        { status: targetStatus, activityCount: result.interactions.length }
      );

      res.status(existingLessonId ? 200 : 201).json({
        ...result,
        activitiesCount: result.interactions.length,
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'LESSON_NOT_FOUND') {
        res.status(404).json({ error: 'Lesson not found.' });
        return;
      }
      console.error('Save single-page video lesson error:', err);
      res.status(500).json({ error: 'Unable to save video lesson.' });
    }
  };

  app.post(
    '/api/admin/video-lessons',
    requireAuth,
    requireRole(['super_admin', 'teacher']),
    upsertSinglePageVideoLesson
  );

  app.put(
    '/api/admin/video-lessons/:lessonId',
    requireAuth,
    requireRole(['super_admin', 'teacher']),
    upsertSinglePageVideoLesson
  );

  app.delete(
    '/api/admin/video-lessons/:lessonId',
    requireAuth,
    requireRole(['super_admin']),
    async (req: AuthRequest, res) => {
      try {
        await db.delete(lessons).where(eq(lessons.id, req.params.lessonId));
        await writeAuditLog(req.userProfile!.id, 'DELETE_LESSON', 'lesson', req.params.lessonId);
        res.json({ ok: true });
      } catch (err) {
        console.error('Delete lesson error:', err);
        res.status(500).json({ error: 'Failed to delete lesson.' });
      }
    }
  );

  app.post('/api/admin/activities', requireAuth, requireRole(['super_admin', 'teacher']), async (req: AuthRequest, res) => {
    try {
      const {
        title,
        activityType,
        instructions,
        question,
        config,
        correctAnswer,
        explanation,
        hint,
        difficulty,
        points,
        maxRetries,
        options,
      } = req.body ?? {};

      if (!title || !activityType || !question || correctAnswer === undefined) {
        res.status(400).json({ error: 'Title, type, question, and correct answer are required.' });
        return;
      }

      const [created] = await db
        .insert(activities)
        .values({
          title: String(title).trim(),
          activityType: String(activityType),
          instructions: String(instructions || 'Complete the activity below.').trim(),
          question: String(question).trim(),
          config: (config && typeof config === 'object' ? config : {}) as Record<string, unknown>,
          correctAnswer,
          explanation: String(explanation || 'Review the step-by-step concept shown in the video.').trim(),
          hint: hint ? String(hint).trim() : null,
          difficulty: String(difficulty || 'medium'),
          points: Number(points || 25),
          maxRetries: Number(maxRetries || 2),
          status: 'published',
          createdBy: req.userProfile!.id,
        })
        .returning();

      if (Array.isArray(options) && options.length > 0) {
        await db.insert(activityOptions).values(
          options.map((o: { optionKey: string; label: string; isCorrect: boolean }, idx: number) => ({
            activityId: created.id,
            optionKey: String(o.optionKey),
            label: String(o.label),
            isCorrect: Boolean(o.isCorrect),
            sortOrder: idx + 1,
          }))
        );
      }

      await writeAuditLog(req.userProfile!.id, 'CREATE_ACTIVITY', 'activity', created.id, {
        title: created.title,
        activityType: created.activityType,
      });
      res.status(201).json({ activity: created });
    } catch (err) {
      console.error('Create activity error:', err);
      res.status(500).json({ error: 'Failed to create interactive activity.' });
    }
  });

  app.delete('/api/admin/activities/:id', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      await db.delete(activities).where(eq(activities.id, req.params.id));
      await writeAuditLog(req.userProfile!.id, 'DELETE_ACTIVITY', 'activity', req.params.id);
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete activity error:', err);
      res.status(500).json({ error: 'Failed to delete activity.' });
    }
  });

  // Video Timeline Editor routes
  app.post('/api/admin/interactions', requireAuth, requireRole(['super_admin', 'teacher']), async (req: AuthRequest, res) => {
    try {
      const { lessonId, videoId, activityId, timestampSeconds, isRequired, resumeMode, preventForwardSeek } =
        req.body ?? {};
      const ts = Math.max(1, Math.floor(Number(timestampSeconds || 0)));

      if (!lessonId || !videoId || !activityId) {
        res.status(400).json({ error: 'Lesson, video, and activity are required.' });
        return;
      }

      const existing = await db
        .select()
        .from(videoInteractions)
        .where(eq(videoInteractions.videoId, String(videoId)));

      const clash = existing.find((e) => Math.abs(e.timestampSeconds - ts) < 2);
      if (clash) {
        res.status(409).json({
          error: `Another activity already exists near ${ts}s (at ${clash.timestampSeconds}s). Keep checkpoints at least 2 seconds apart.`,
        });
        return;
      }

      const [created] = await db
        .insert(videoInteractions)
        .values({
          lessonId: String(lessonId),
          videoId: String(videoId),
          activityId: String(activityId),
          timestampSeconds: ts,
          isRequired: Boolean(isRequired ?? true),
          resumeMode: resumeMode === 'auto' ? 'auto' : 'explicit_continue',
          preventForwardSeek: Boolean(preventForwardSeek ?? true),
          sortOrder: existing.length + 1,
        })
        .returning();

      await writeAuditLog(req.userProfile!.id, 'ADD_TIMELINE_INTERACTION', 'video_interaction', created.id, {
        timestampSeconds: ts,
        lessonId,
      });
      res.status(201).json({ interaction: created });
    } catch (err) {
      console.error('Add timeline interaction error:', err);
      res.status(500).json({ error: 'Failed to add timeline interaction.' });
    }
  });

  app.patch('/api/admin/interactions/:id', requireAuth, requireRole(['super_admin', 'teacher']), async (req: AuthRequest, res) => {
    try {
      const { timestampSeconds, isRequired, resumeMode, preventForwardSeek } = req.body ?? {};
      const [current] = await db
        .select()
        .from(videoInteractions)
        .where(eq(videoInteractions.id, req.params.id))
        .limit(1);
      if (!current) {
        res.status(404).json({ error: 'Timeline interaction not found.' });
        return;
      }
      const nextTs =
        timestampSeconds !== undefined ? Math.max(1, Math.floor(Number(timestampSeconds))) : current.timestampSeconds;
      if (nextTs !== current.timestampSeconds) {
        const siblings = await db
          .select()
          .from(videoInteractions)
          .where(eq(videoInteractions.videoId, current.videoId));
        const clash = siblings.find((s) => s.id !== current.id && Math.abs(s.timestampSeconds - nextTs) < 2);
        if (clash) {
          res.status(409).json({ error: `Overlaps with checkpoint at ${clash.timestampSeconds}s.` });
          return;
        }
      }

      const [updated] = await db
        .update(videoInteractions)
        .set({
          timestampSeconds: nextTs,
          ...(isRequired !== undefined ? { isRequired: Boolean(isRequired) } : {}),
          ...(resumeMode !== undefined ? { resumeMode: resumeMode === 'auto' ? 'auto' : 'explicit_continue' } : {}),
          ...(preventForwardSeek !== undefined ? { preventForwardSeek: Boolean(preventForwardSeek) } : {}),
        })
        .where(eq(videoInteractions.id, current.id))
        .returning();

      await writeAuditLog(req.userProfile!.id, 'UPDATE_TIMELINE_INTERACTION', 'video_interaction', current.id);
      res.json({ interaction: updated });
    } catch (err) {
      console.error('Update timeline interaction error:', err);
      res.status(500).json({ error: 'Failed to update timeline interaction.' });
    }
  });

  app.delete('/api/admin/interactions/:id', requireAuth, requireRole(['super_admin', 'teacher']), async (req: AuthRequest, res) => {
    try {
      await db.delete(videoInteractions).where(eq(videoInteractions.id, req.params.id));
      await writeAuditLog(req.userProfile!.id, 'DELETE_TIMELINE_INTERACTION', 'video_interaction', req.params.id);
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete timeline interaction error:', err);
      res.status(500).json({ error: 'Failed to remove timeline interaction.' });
    }
  });

  // Admin Users, Class Plans, Subscriptions, Payments & Notifications
  app.get('/api/admin/users', requireAuth, requireRole(['super_admin']), async (_req, res) => {
    await syncExpiredSubscriptions();
    const [allUsers, allXp, allSubs, allClasses] = await Promise.all([
      db.select().from(profiles).orderBy(desc(profiles.createdAt)),
      db.select().from(studentXp),
      db.select().from(subscriptions).orderBy(desc(subscriptions.expiresAt)),
      db.select().from(classes),
    ]);
    const xpMap = new Map(allXp.map((x) => [x.studentId, x]));
    const classMap = new Map(allClasses.map((c) => [c.id, c]));

    res.json({
      users: allUsers.map((u) => {
        const userSubs = allSubs
          .filter((s) => s.studentId === u.id)
          .map((s) => ({
            ...s,
            status: normalizeSubscriptionStatus(s.status),
            className: s.classId ? classMap.get(s.classId)?.name : null,
          }));
        return {
          ...sanitizeProfile(u),
          xp: xpMap.get(u.id) || null,
          subscription: userSubs[0] || null,
          subscriptions: userSubs,
        };
      }),
    });
  });

  // UNIFIED USERS & ROLES DIRECTORY (Real DB Aggregated)
  app.get('/api/admin/users-directory', requireAuth, requireRole(['super_admin', 'teacher', 'admin']), async (_req, res) => {
    try {
      await syncExpiredSubscriptions();
      const [allUsers, allXp, allSubs, allClasses, allCurricula, allPlans, allRoles, allAdminCats, allAssignments, allCourses, allPayments, recentLogs] = await Promise.all([
        db.select().from(profiles).orderBy(desc(profiles.createdAt)),
        db.select().from(studentXp),
        db.select().from(subscriptions).orderBy(desc(subscriptions.expiresAt)),
        db.select().from(classes).orderBy(asc(classes.gradeNumber)),
        db.select().from(curricula),
        db.select().from(plans),
        db.select().from(roles),
        db.select().from(adminCategories),
        db.select().from(teacherAssignments),
        db.select().from(courses),
        db.select().from(payments).orderBy(desc(payments.createdAt)).limit(100),
        db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(50),
      ]);

      const xpMap = new Map(allXp.map((x) => [x.studentId, x]));
      const classMap = new Map(allClasses.map((c) => [c.id, c]));
      const currMap = new Map(allCurricula.map((c) => [c.id, c]));
      const courseMap = new Map(allCourses.map((c) => [c.id, c]));

      const enrichedAssignments = allAssignments.map((a) => {
        const crs = courseMap.get(a.courseId);
        const cls = a.classId ? classMap.get(a.classId) : (crs ? classMap.get(crs.classId) : null);
        return {
          ...a,
          courseTitle: crs?.title || 'Assigned Course',
          className: cls?.name || null,
        };
      });

      const enrichedUsers = allUsers.map((u) => {
        const userSubs = allSubs
          .filter((s) => s.studentId === u.id)
          .map((s) => ({
            ...s,
            status: normalizeSubscriptionStatus(s.status),
            className: s.classId ? classMap.get(s.classId)?.name : null,
          }));
        const curr = u.curriculumId ? currMap.get(u.curriculumId) : null;
        const cls = u.selectedClassId ? classMap.get(u.selectedClassId) : null;

        return {
          ...sanitizeProfile(u),
          curriculumName: curr?.name || null,
          curriculumCode: curr?.code || null,
          className: cls?.name || (u.classNumber ? `Class ${u.classNumber}` : null),
          xp: xpMap.get(u.id) || null,
          subscription: userSubs[0] || null,
          subscriptions: userSubs,
        };
      });

      const userLookup = new Map(allUsers.map((u) => [u.id, u]));
      const summary = calculateCategoryCounts(allUsers);

      res.json({
        users: enrichedUsers,
        curricula: allCurricula,
        classes: allClasses,
        courses: allCourses.map((c) => ({
          id: c.id,
          title: c.title,
          classId: c.classId,
          curriculumId: c.curriculumId,
          className: classMap.get(c.classId)?.name || null,
          curriculumName: currMap.get(c.curriculumId)?.name || null,
        })),
        plans: allPlans,
        subscriptions: allSubs.map((s) => ({
          ...s,
          status: normalizeSubscriptionStatus(s.status),
          className: s.classId ? classMap.get(s.classId)?.name : null,
        })),
        roles: allRoles,
        adminCategories: allAdminCats,
        teacherAssignments: enrichedAssignments,
        payments: allPayments,
        recentLogs: recentLogs.map((log) => ({
          ...log,
          actorName: log.actorId ? userLookup.get(log.actorId)?.fullName || 'System' : 'System',
          actorEmail: log.actorId ? userLookup.get(log.actorId)?.email || null : null,
        })),
        summary,
      });
    } catch (err) {
      console.error('Users directory error:', err);
      res.status(500).json({ error: 'Failed to load users directory.' });
    }
  });

  // POST /api/admin/users/students (Create Student)
  app.post('/api/admin/users/students', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const { fullName, email, curriculumId, classId, phone, parentContact, isActive } = req.body ?? {};
      if (!fullName || String(fullName).trim().length < 2) {
        res.status(400).json({ error: 'Student full name must be at least 2 characters.' });
        return;
      }
      if (!email || !String(email).includes('@')) {
        res.status(400).json({ error: 'Valid email is required.' });
        return;
      }
      if (!curriculumId) {
        res.status(400).json({ error: 'Curriculum is required.' });
        return;
      }
      if (!classId) {
        res.status(400).json({ error: 'Assigned class is required.' });
        return;
      }

      const existing = await db.select().from(profiles).where(eq(profiles.email, String(email).trim().toLowerCase())).limit(1);
      if (existing.length > 0) {
        res.status(409).json({ error: 'A user with this email address already exists.' });
        return;
      }

      const [cls] = await db.select().from(classes).where(eq(classes.id, String(classId))).limit(1);
      const [roleRow] = await db.select().from(roles).where(eq(roles.name, 'student')).limit(1);

      const generatedUid = 'student_' + crypto.randomUUID();
      const [newStudent] = await db
        .insert(profiles)
        .values({
          uid: generatedUid,
          fullName: String(fullName).trim(),
          email: String(email).trim().toLowerCase(),
          roleName: 'student',
          roleId: roleRow?.id ?? null,
          curriculumId: String(curriculumId),
          selectedClassId: cls ? cls.id : null,
          classNumber: cls ? cls.gradeNumber : 6,
          phone: phone ? String(phone).trim() : null,
          parentContact: parentContact ? String(parentContact).trim() : null,
          isActive: isActive !== undefined ? Boolean(isActive) : true,
        })
        .returning();

      // Seed starter studentXp
      await db
        .insert(studentXp)
        .values({
          studentId: newStudent.id,
          totalXp: 0,
          currentLevel: 1,
          streakDays: 1,
        })
        .onConflictDoNothing();

      await writeAuditLog(req.userProfile!.id, 'CREATE_STUDENT', 'profile', newStudent.id, {
        email: newStudent.email,
        curriculumId,
        classId,
      });

      res.status(201).json({ student: sanitizeProfile(newStudent) });
    } catch (err) {
      console.error('Create student error:', err);
      res.status(500).json({ error: 'Failed to create student.' });
    }
  });

  // PATCH /api/admin/users/:id/student (Edit Student)
  app.patch('/api/admin/users/:id/student', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const { fullName, email, phone, parentContact, curriculumId, classId, isActive } = req.body ?? {};
      const updates: Partial<typeof profiles.$inferInsert> = { updatedAt: new Date() };

      if (fullName !== undefined) updates.fullName = String(fullName).trim();
      if (email !== undefined) {
        const cleanEmail = String(email).trim().toLowerCase();
        const existing = await db
          .select()
          .from(profiles)
          .where(and(eq(profiles.email, cleanEmail), ne(profiles.id, req.params.id)))
          .limit(1);
        if (existing.length > 0) {
          res.status(409).json({ error: 'Another user already has this email address.' });
          return;
        }
        updates.email = cleanEmail;
      }
      if (phone !== undefined) updates.phone = phone ? String(phone).trim() : null;
      if (parentContact !== undefined) updates.parentContact = parentContact ? String(parentContact).trim() : null;
      if (curriculumId !== undefined) updates.curriculumId = curriculumId || null;
      if (classId !== undefined) {
        const [cls] = await db.select().from(classes).where(eq(classes.id, String(classId))).limit(1);
        if (cls) {
          updates.selectedClassId = cls.id;
          updates.classNumber = cls.gradeNumber;
        }
      }
      if (isActive !== undefined) updates.isActive = Boolean(isActive);

      const [updated] = await db
        .update(profiles)
        .set(updates)
        .where(eq(profiles.id, req.params.id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Student not found.' });
        return;
      }

      await writeAuditLog(req.userProfile!.id, 'EDIT_STUDENT', 'profile', req.params.id, updates);
      res.json({ student: sanitizeProfile(updated) });
    } catch (err) {
      console.error('Edit student error:', err);
      res.status(500).json({ error: 'Failed to update student.' });
    }
  });

  // DELETE /api/admin/users/:id (Safe Student / User Deletion Check)
  app.delete('/api/admin/users/:id', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const targetId = req.params.id;
      if (targetId === req.userProfile!.id) {
        res.status(400).json({ error: 'Cannot delete your own super admin account.' });
        return;
      }

      // Check if user has payments
      const userPayments = await db.select().from(payments).where(eq(payments.studentId, targetId));
      if (userPayments.length > 0) {
        res.status(400).json({
          error: 'Cannot delete student with payment transactions. Deactivate the student account instead to preserve financial records.',
        });
        return;
      }

      // Check if user has active paid subscriptions
      const userSubs = await db.select().from(subscriptions).where(eq(subscriptions.studentId, targetId));
      const hasActivePaid = userSubs.some((s) => s.status === 'ACTIVE' && !s.isComplimentary);
      if (hasActivePaid) {
        res.status(400).json({
          error: 'Cannot delete student with an active paid subscription. Revoke or cancel the subscription first.',
        });
        return;
      }

      // Safe deletion: remove auxiliary records
      await db.delete(studentAnswers).where(eq(studentAnswers.studentId, targetId)).catch(() => {});
      await db.delete(lessonProgress).where(eq(lessonProgress.studentId, targetId)).catch(() => {});
      await db.delete(studentAchievements).where(eq(studentAchievements.studentId, targetId)).catch(() => {});
      await db.delete(studentXp).where(eq(studentXp.studentId, targetId)).catch(() => {});
      await db.delete(subscriptions).where(eq(subscriptions.studentId, targetId)).catch(() => {});
      await db.delete(teacherAssignments).where(eq(teacherAssignments.teacherId, targetId)).catch(() => {});

      const [deleted] = await db.delete(profiles).where(eq(profiles.id, targetId)).returning();
      if (!deleted) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      await writeAuditLog(req.userProfile!.id, 'DELETE_USER', 'profile', targetId, {
        email: deleted.email,
        fullName: deleted.fullName,
      });

      res.json({ success: true, message: `Account for ${deleted.fullName} was deleted.` });
    } catch (err) {
      console.error('Delete user error:', err);
      res.status(500).json({ error: 'Failed to delete user.' });
    }
  });

  // POST /api/admin/users/faculty (Create Faculty)
  app.post('/api/admin/users/faculty', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const { fullName, email, phone, assignedCourseIds, isActive } = req.body ?? {};
      if (!fullName || String(fullName).trim().length < 2) {
        res.status(400).json({ error: 'Faculty name is required.' });
        return;
      }
      if (!email || !String(email).includes('@')) {
        res.status(400).json({ error: 'Valid email is required.' });
        return;
      }

      const existing = await db.select().from(profiles).where(eq(profiles.email, String(email).trim().toLowerCase())).limit(1);
      if (existing.length > 0) {
        res.status(409).json({ error: 'A user with this email already exists.' });
        return;
      }

      const [roleRow] = await db.select().from(roles).where(eq(roles.name, 'teacher')).limit(1);
      const [newTeacher] = await db
        .insert(profiles)
        .values({
          uid: 'teacher_' + crypto.randomUUID(),
          fullName: String(fullName).trim(),
          email: String(email).trim().toLowerCase(),
          roleName: 'teacher',
          roleId: roleRow?.id ?? null,
          phone: phone ? String(phone).trim() : null,
          isActive: isActive !== undefined ? Boolean(isActive) : true,
        })
        .returning();

      // Add course assignments if any
      if (Array.isArray(assignedCourseIds) && assignedCourseIds.length > 0) {
        const coursesList = await db.select().from(courses).where(inArray(courses.id, assignedCourseIds));
        for (const crs of coursesList) {
          await db
            .insert(teacherAssignments)
            .values({
              teacherId: newTeacher.id,
              courseId: crs.id,
              classId: crs.classId,
            })
            .onConflictDoNothing();
        }
      }

      await writeAuditLog(req.userProfile!.id, 'CREATE_FACULTY', 'profile', newTeacher.id, {
        email: newTeacher.email,
        assignedCourseIds,
      });

      res.status(201).json({ faculty: sanitizeProfile(newTeacher) });
    } catch (err) {
      console.error('Create faculty error:', err);
      res.status(500).json({ error: 'Failed to create faculty member.' });
    }
  });

  // PATCH /api/admin/users/faculty/:id (Edit Faculty & Assignments)
  app.patch('/api/admin/users/faculty/:id', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const { fullName, email, phone, isActive, assignedCourseIds } = req.body ?? {};
      const updates: Partial<typeof profiles.$inferInsert> = { updatedAt: new Date() };

      if (fullName !== undefined) updates.fullName = String(fullName).trim();
      if (email !== undefined) {
        const cleanEmail = String(email).trim().toLowerCase();
        const existing = await db
          .select()
          .from(profiles)
          .where(and(eq(profiles.email, cleanEmail), ne(profiles.id, req.params.id)))
          .limit(1);
        if (existing.length > 0) {
          res.status(409).json({ error: 'Another user already has this email address.' });
          return;
        }
        updates.email = cleanEmail;
      }
      if (phone !== undefined) updates.phone = phone ? String(phone).trim() : null;
      if (isActive !== undefined) updates.isActive = Boolean(isActive);

      const [updated] = await db
        .update(profiles)
        .set(updates)
        .where(eq(profiles.id, req.params.id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Faculty member not found.' });
        return;
      }

      // If assignedCourseIds is provided, update assignments
      if (Array.isArray(assignedCourseIds)) {
        await db.delete(teacherAssignments).where(eq(teacherAssignments.teacherId, req.params.id));
        if (assignedCourseIds.length > 0) {
          const coursesList = await db.select().from(courses).where(inArray(courses.id, assignedCourseIds));
          for (const crs of coursesList) {
            await db
              .insert(teacherAssignments)
              .values({
                teacherId: req.params.id,
                courseId: crs.id,
                classId: crs.classId,
              })
              .onConflictDoNothing();
          }
        }
      }

      await writeAuditLog(req.userProfile!.id, 'EDIT_FACULTY', 'profile', req.params.id, {
        updates,
        assignedCourseIds,
      });

      res.json({ faculty: sanitizeProfile(updated) });
    } catch (err) {
      console.error('Edit faculty error:', err);
      res.status(500).json({ error: 'Failed to update faculty member.' });
    }
  });

  // POST /api/admin/users/admins (Create Admin)
  app.post('/api/admin/users/admins', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const { fullName, email, roleName, adminCategoryId, phone, isActive } = req.body ?? {};
      if (!fullName || String(fullName).trim().length < 2) {
        res.status(400).json({ error: 'Admin full name is required.' });
        return;
      }
      if (!email || !String(email).includes('@')) {
        res.status(400).json({ error: 'Valid email is required.' });
        return;
      }

      const role = roleName === 'super_admin' ? 'super_admin' : 'admin';
      const [roleRow] = await db.select().from(roles).where(eq(roles.name, role)).limit(1);

      const existing = await db.select().from(profiles).where(eq(profiles.email, String(email).trim().toLowerCase())).limit(1);
      if (existing.length > 0) {
        res.status(409).json({ error: 'A user with this email already exists.' });
        return;
      }

      const [newAdmin] = await db
        .insert(profiles)
        .values({
          uid: 'admin_' + crypto.randomUUID(),
          fullName: String(fullName).trim(),
          email: String(email).trim().toLowerCase(),
          roleName: role,
          roleId: roleRow?.id ?? null,
          adminCategoryId: adminCategoryId || null,
          phone: phone ? String(phone).trim() : null,
          isActive: isActive !== undefined ? Boolean(isActive) : true,
        })
        .returning();

      await writeAuditLog(req.userProfile!.id, 'CREATE_ADMIN', 'profile', newAdmin.id, {
        email: newAdmin.email,
        roleName: role,
        adminCategoryId,
      });

      res.status(201).json({ admin: sanitizeProfile(newAdmin) });
    } catch (err) {
      console.error('Create admin error:', err);
      res.status(500).json({ error: 'Failed to create admin.' });
    }
  });

  // PATCH /api/admin/users/admins/:id (Edit Admin & Roles/Permissions)
  app.patch('/api/admin/users/admins/:id', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const { fullName, email, roleName, adminCategoryId, phone, isActive } = req.body ?? {};
      const updates: Partial<typeof profiles.$inferInsert> = { updatedAt: new Date() };

      if (fullName !== undefined) updates.fullName = String(fullName).trim();
      if (email !== undefined) {
        const cleanEmail = String(email).trim().toLowerCase();
        const existing = await db
          .select()
          .from(profiles)
          .where(and(eq(profiles.email, cleanEmail), ne(profiles.id, req.params.id)))
          .limit(1);
        if (existing.length > 0) {
          res.status(409).json({ error: 'Another user already has this email address.' });
          return;
        }
        updates.email = cleanEmail;
      }
      if (roleName !== undefined && ['admin', 'super_admin'].includes(roleName)) {
        updates.roleName = roleName;
        const [roleRow] = await db.select().from(roles).where(eq(roles.name, roleName)).limit(1);
        if (roleRow) updates.roleId = roleRow.id;
      }
      if (adminCategoryId !== undefined) updates.adminCategoryId = adminCategoryId || null;
      if (phone !== undefined) updates.phone = phone ? String(phone).trim() : null;
      if (isActive !== undefined) updates.isActive = Boolean(isActive);

      const [updated] = await db
        .update(profiles)
        .set(updates)
        .where(eq(profiles.id, req.params.id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Admin user not found.' });
        return;
      }

      await writeAuditLog(req.userProfile!.id, 'EDIT_ADMIN', 'profile', req.params.id, updates);
      res.json({ admin: sanitizeProfile(updated) });
    } catch (err) {
      console.error('Edit admin error:', err);
      res.status(500).json({ error: 'Failed to update admin user.' });
    }
  });

  app.patch('/api/admin/users/:id', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const { roleName, isActive, classNumber } = req.body ?? {};
      const updates: Partial<typeof profiles.$inferInsert> = { updatedAt: new Date() };
      if (roleName && ['student', 'super_admin', 'teacher', 'parent'].includes(roleName)) {
        const [roleRow] = await db.select().from(roles).where(eq(roles.name, roleName)).limit(1);
        updates.roleName = roleName;
        if (roleRow) updates.roleId = roleRow.id;
      }
      if (isActive !== undefined) updates.isActive = Boolean(isActive);
      if (classNumber !== undefined) {
        const grade = classNumber ? Number(classNumber) : null;
        updates.classNumber = grade;
        if (grade) {
          const [cls] = await db.select().from(classes).where(eq(classes.gradeNumber, grade)).limit(1);
          updates.selectedClassId = cls?.id ?? null;
        }
      }

      const [updated] = await db
        .update(profiles)
        .set(updates)
        .where(eq(profiles.id, req.params.id))
        .returning();
      await writeAuditLog(req.userProfile!.id, 'UPDATE_USER', 'profile', req.params.id, updates);
      res.json({ user: sanitizeProfile(updated) });
    } catch (err) {
      console.error('Update user error:', err);
      res.status(500).json({ error: 'Failed to update user.' });
    }
  });

  app.get('/api/admin/payments', requireAuth, requireRole(['super_admin']), async (_req, res) => {
    const [allPayments, allUsers, allPlans, allClasses] = await Promise.all([
      db.select().from(payments).orderBy(desc(payments.createdAt)),
      db.select().from(profiles),
      db.select().from(plans),
      db.select().from(classes),
    ]);
    const userMap = new Map(allUsers.map((u) => [u.id, sanitizeProfile(u)]));
    const planMap = new Map(allPlans.map((p) => [p.id, p]));
    const classMap = new Map(allClasses.map((c) => [c.id, c]));
    res.json({
      payments: allPayments.map((p) => ({
        ...p,
        student: userMap.get(p.studentId) || null,
        plan: planMap.get(p.planId) || null,
        classInfo: p.classId ? classMap.get(p.classId) || null : null,
      })),
    });
  });

  app.get('/api/admin/plans', requireAuth, requireRole(['super_admin']), async (_req, res) => {
    const rows = await loadEnrichedClassPlans();
    res.json({ plans: rows });
  });

  app.post('/api/admin/plans', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const {
        classId,
        name,
        description,
        monthlyPriceInr,
        quarterlyPriceInr,
        annualPriceInr,
        priceInr,
        durationDays,
        trialDays,
        features,
        isActive,
      } = req.body ?? {};

      const resolvedMonthly = Number(monthlyPriceInr ?? priceInr ?? 0);
      if (!classId || !name || Number.isNaN(resolvedMonthly) || resolvedMonthly < 0) {
        res.status(400).json({ error: 'Class, plan name, and valid monthly price are required.' });
        return;
      }

      const [cls] = await db.select().from(classes).where(eq(classes.id, String(classId))).limit(1);
      if (!cls) {
        res.status(404).json({ error: 'Class not found.' });
        return;
      }

      const existingPlan = await db.select().from(plans).where(eq(plans.classId, cls.id)).limit(1);
      const qPrice = quarterlyPriceInr !== undefined && quarterlyPriceInr !== null && quarterlyPriceInr !== ''
        ? Math.max(0, Math.round(Number(quarterlyPriceInr)))
        : null;
      const aPrice = annualPriceInr !== undefined && annualPriceInr !== null && annualPriceInr !== ''
        ? Math.max(0, Math.round(Number(annualPriceInr)))
        : null;

      if (existingPlan[0]) {
        const [updated] = await db
          .update(plans)
          .set({
            name: String(name).trim(),
            description: String(description || existingPlan[0].description).trim(),
            priceInr: Math.round(resolvedMonthly),
            monthlyPriceInr: Math.round(resolvedMonthly),
            quarterlyPriceInr: qPrice,
            annualPriceInr: aPrice,
            durationDays: Math.max(1, Math.round(Number(durationDays || 30))),
            trialDays: Math.max(0, Math.round(Number(trialDays ?? 0))),
            ...(Array.isArray(features) ? { features } : {}),
            isActive: Boolean(isActive ?? true),
            updatedAt: new Date(),
          })
          .where(eq(plans.id, existingPlan[0].id))
          .returning();
        await writeAuditLog(req.userProfile!.id, 'UPDATE_CLASS_PLAN', 'plan', updated.id);
        res.status(200).json({ plan: updated });
        return;
      }

      const code = `CLASS_${cls.gradeNumber}_PLAN_${Date.now().toString().slice(-3)}`;
      const [created] = await db
        .insert(plans)
        .values({
          classId: cls.id,
          code,
          name: String(name).trim(),
          description: String(description || `Interactive Mathematics plan for ${cls.name}`).trim(),
          billingCycle: 'monthly',
          billingInterval: 'monthly',
          priceInr: Math.round(resolvedMonthly),
          monthlyPriceInr: Math.round(resolvedMonthly),
          quarterlyPriceInr: qPrice,
          annualPriceInr: aPrice,
          currency: 'INR',
          durationDays: Math.max(1, Math.round(Number(durationDays || 30))),
          trialDays: Math.max(0, Math.round(Number(trialDays ?? 0))),
          features: Array.isArray(features) ? features : [`Full ${cls.name} Access`],
          isActive: Boolean(isActive ?? true),
        })
        .returning();

      await writeAuditLog(req.userProfile!.id, 'CREATE_CLASS_PLAN', 'plan', created.id);
      res.status(201).json({ plan: created });
    } catch (err) {
      console.error('Create plan error:', err);
      res.status(500).json({ error: 'Failed to save class subscription plan.' });
    }
  });

  app.patch('/api/admin/plans/:id', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const {
        name,
        description,
        priceInr,
        monthlyPriceInr,
        quarterlyPriceInr,
        annualPriceInr,
        durationDays,
        trialDays,
        isActive,
      } = req.body ?? {};

      const nextMonthly =
        monthlyPriceInr !== undefined
          ? Math.max(0, Math.round(Number(monthlyPriceInr)))
          : priceInr !== undefined
          ? Math.max(0, Math.round(Number(priceInr)))
          : undefined;

      const [updated] = await db
        .update(plans)
        .set({
          ...(name !== undefined ? { name: String(name).trim() } : {}),
          ...(description !== undefined ? { description: String(description).trim() } : {}),
          ...(nextMonthly !== undefined ? { priceInr: nextMonthly, monthlyPriceInr: nextMonthly } : {}),
          ...(quarterlyPriceInr !== undefined
            ? {
                quarterlyPriceInr:
                  quarterlyPriceInr === null || quarterlyPriceInr === ''
                    ? null
                    : Math.max(0, Math.round(Number(quarterlyPriceInr))),
              }
            : {}),
          ...(annualPriceInr !== undefined
            ? {
                annualPriceInr:
                  annualPriceInr === null || annualPriceInr === ''
                    ? null
                    : Math.max(0, Math.round(Number(annualPriceInr))),
              }
            : {}),
          ...(durationDays !== undefined ? { durationDays: Math.max(1, Math.round(Number(durationDays))) } : {}),
          ...(trialDays !== undefined ? { trialDays: Math.max(0, Math.round(Number(trialDays))) } : {}),
          ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
          updatedAt: new Date(),
        })
        .where(eq(plans.id, req.params.id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Plan not found.' });
        return;
      }

      await writeAuditLog(req.userProfile!.id, 'UPDATE_PLAN', 'plan', req.params.id, req.body);
      res.json({ plan: updated });
    } catch (err) {
      console.error('Update plan error:', err);
      res.status(500).json({ error: 'Failed to update plan.' });
    }
  });

  app.get('/api/admin/subscriptions', requireAuth, requireRole(['super_admin']), async (req, res) => {
    try {
      await syncExpiredSubscriptions();
      const classId = req.query.classId ? String(req.query.classId) : '';
      const statusFilter = req.query.status ? String(req.query.status).toUpperCase() : '';
      const search = req.query.search ? String(req.query.search).trim().toLowerCase() : '';

      const [allSubs, allUsers, allClasses, allPlans, allPayments, allEvents] = await Promise.all([
        db.select().from(subscriptions).orderBy(desc(subscriptions.createdAt)),
        db.select().from(profiles),
        db.select().from(classes).orderBy(asc(classes.gradeNumber)),
        db.select().from(plans),
        db.select().from(payments),
        db.select().from(subscriptionEvents).orderBy(desc(subscriptionEvents.createdAt)).limit(200),
      ]);

      const userMap = new Map(allUsers.map((u) => [u.id, sanitizeProfile(u)]));
      const classMap = new Map(allClasses.map((c) => [c.id, c]));
      const planMap = new Map(allPlans.map((p) => [p.id, p]));
      const payMap = new Map(allPayments.map((p) => [p.id, p]));

      const enriched = allSubs
        .map((s) => {
          const student = userMap.get(s.studentId) || null;
          const classInfo = s.classId ? classMap.get(s.classId) || null : null;
          const plan = planMap.get(s.planId) || null;
          const payment = s.paymentId ? payMap.get(s.paymentId) || null : null;
          const events = allEvents.filter((e) => e.subscriptionId === s.id);
          return {
            ...s,
            status: normalizeSubscriptionStatus(s.status),
            student,
            classInfo,
            plan,
            payment,
            events,
          };
        })
        .filter((item) => {
          if (classId && item.classId !== classId) return false;
          if (statusFilter && item.status !== statusFilter) return false;
          if (search) {
            const hay = `${item.student?.fullName || ''} ${item.student?.email || ''} ${item.student?.phone || ''} ${item.classInfo?.name || ''}`.toLowerCase();
            if (!hay.includes(search)) return false;
          }
          return true;
        });

      res.json({ subscriptions: enriched, classes: allClasses });
    } catch (err) {
      console.error('Admin subscriptions list error:', err);
      res.status(500).json({ error: 'Failed to load subscriptions.' });
    }
  });

  app.post('/api/admin/subscriptions/grant', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const { studentId, classId, durationDays, notes, isComplimentary } = req.body ?? {};
      const days = Math.max(1, Math.round(Number(durationDays || 30)));
      if (!studentId || !classId) {
        res.status(400).json({ error: 'Student and class are required.' });
        return;
      }

      const [student] = await db.select().from(profiles).where(eq(profiles.id, String(studentId))).limit(1);
      const [cls] = await db.select().from(classes).where(eq(classes.id, String(classId))).limit(1);
      const [plan] = await db.select().from(plans).where(eq(plans.classId, String(classId))).limit(1);
      if (!student || !cls || !plan) {
        res.status(404).json({ error: 'Student, class, or class plan not found.' });
        return;
      }

      const now = new Date();
      const expiresAt = new Date(now.getTime() + days * 86400_000);
      const [created] = await db
        .insert(subscriptions)
        .values({
          studentId: student.id,
          classId: cls.id,
          planId: plan.id,
          status: 'ACTIVE',
          billingInterval: 'complimentary',
          isTrial: false,
          isComplimentary: Boolean(isComplimentary ?? true),
          notes: notes ? String(notes).trim() : 'Granted by Super Admin',
          startsAt: now,
          expiresAt,
          autoRenew: false,
        })
        .returning();

      await recordSubscriptionEvent({
        subscriptionId: created.id,
        eventType: 'ADMIN_GRANTED_SUBSCRIPTION',
        performedBy: req.userProfile!.id,
        eventData: { classId: cls.id, className: cls.name, durationDays: days, notes },
      });
      await createUserNotification({
        targetProfileId: student.id,
        targetRole: 'student',
        targetClassNumber: cls.gradeNumber,
        title: `${cls.name} Access Granted`,
        body: `An administrator granted you ${days} days of ${cls.name} Mathematics access (valid until ${expiresAt.toLocaleDateString('en-IN')}).`,
        createdBy: req.userProfile!.id,
      });

      res.status(201).json({ subscription: created });
    } catch (err) {
      console.error('Grant subscription error:', err);
      res.status(500).json({ error: 'Failed to grant class subscription.' });
    }
  });

  app.post('/api/admin/subscriptions/:id/extend', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const extraDays = Math.max(1, Math.round(Number(req.body?.extraDays || 30)));
      const [sub] = await db.select().from(subscriptions).where(eq(subscriptions.id, req.params.id)).limit(1);
      if (!sub) {
        res.status(404).json({ error: 'Subscription not found.' });
        return;
      }
      const baseMs = Math.max(Date.now(), new Date(sub.expiresAt).getTime());
      const nextExpiry = new Date(baseMs + extraDays * 86400_000);
      const [updated] = await db
        .update(subscriptions)
        .set({ status: 'ACTIVE', expiresAt: nextExpiry, updatedAt: new Date() })
        .where(eq(subscriptions.id, sub.id))
        .returning();

      await recordSubscriptionEvent({
        subscriptionId: sub.id,
        eventType: 'ADMIN_EXTENDED_SUBSCRIPTION',
        performedBy: req.userProfile!.id,
        eventData: { extraDays, expiresAt: nextExpiry.toISOString() },
      });
      res.json({ subscription: updated });
    } catch (err) {
      console.error('Extend subscription error:', err);
      res.status(500).json({ error: 'Failed to extend subscription.' });
    }
  });

  app.post('/api/admin/subscriptions/:id/suspend', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const [updated] = await db
        .update(subscriptions)
        .set({ status: 'SUSPENDED', updatedAt: new Date() })
        .where(eq(subscriptions.id, req.params.id))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Subscription not found.' });
        return;
      }
      await recordSubscriptionEvent({
        subscriptionId: updated.id,
        eventType: 'SUBSCRIPTION_SUSPENDED',
        performedBy: req.userProfile!.id,
        eventData: { reason: req.body?.reason || 'Suspended by administrator' },
      });
      res.json({ subscription: updated });
    } catch (err) {
      console.error('Suspend subscription error:', err);
      res.status(500).json({ error: 'Failed to suspend subscription.' });
    }
  });

  app.post('/api/admin/subscriptions/:id/cancel', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const [updated] = await db
        .update(subscriptions)
        .set({ status: 'CANCELLED', autoRenew: false, updatedAt: new Date() })
        .where(eq(subscriptions.id, req.params.id))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Subscription not found.' });
        return;
      }
      await recordSubscriptionEvent({
        subscriptionId: updated.id,
        eventType: 'SUBSCRIPTION_CANCELLED',
        performedBy: req.userProfile!.id,
        eventData: { reason: req.body?.reason || 'Cancelled by administrator' },
      });
      res.json({ subscription: updated });
    } catch (err) {
      console.error('Admin cancel subscription error:', err);
      res.status(500).json({ error: 'Failed to cancel subscription.' });
    }
  });

  app.post('/api/admin/subscriptions/:id/refund', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const [sub] = await db.select().from(subscriptions).where(eq(subscriptions.id, req.params.id)).limit(1);
      if (!sub) {
        res.status(404).json({ error: 'Subscription not found.' });
        return;
      }
      const [updated] = await db
        .update(subscriptions)
        .set({ status: 'REFUNDED', autoRenew: false, updatedAt: new Date() })
        .where(eq(subscriptions.id, sub.id))
        .returning();

      if (sub.paymentId) {
        await db
          .update(payments)
          .set({ status: 'REFUNDED', updatedAt: new Date() })
          .where(eq(payments.id, sub.paymentId));
      }

      await recordSubscriptionEvent({
        subscriptionId: sub.id,
        eventType: 'SUBSCRIPTION_REFUNDED',
        performedBy: req.userProfile!.id,
        eventData: { reason: req.body?.reason || 'Refunded by administrator' },
      });
      await createUserNotification({
        targetProfileId: sub.studentId,
        targetRole: 'student',
        title: 'Subscription Refunded',
        body: 'Your subscription payment has been refunded and access has been closed.',
        createdBy: req.userProfile!.id,
      });

      res.json({ subscription: updated });
    } catch (err) {
      console.error('Refund subscription error:', err);
      res.status(500).json({ error: 'Failed to refund subscription.' });
    }
  });

  // Manual / Custom Subscription CRUD
  app.post('/api/admin/subscriptions/custom', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const {
        studentId,
        classId,
        planId,
        durationDays,
        startsAt,
        expiresAt: customExpiresAt,
        isComplimentary,
        status,
        notes,
        paymentStatus,
        paymentReference,
      } = req.body ?? {};

      if (!studentId || !classId || !planId) {
        res.status(400).json({ error: 'Student, class, and plan are required.' });
        return;
      }

      const [student] = await db.select().from(profiles).where(eq(profiles.id, String(studentId))).limit(1);
      const [cls] = await db.select().from(classes).where(eq(classes.id, String(classId))).limit(1);
      const [plan] = await db.select().from(plans).where(eq(plans.id, String(planId))).limit(1);

      if (!student || !cls || !plan) {
        res.status(404).json({ error: 'Student, class, or plan not found.' });
        return;
      }

      const now = new Date();
      const startDate = startsAt ? new Date(startsAt) : now;
      const days = Number(durationDays) || plan.durationDays || 30;
      const expiryDate = customExpiresAt
        ? new Date(customExpiresAt)
        : new Date(startDate.getTime() + days * 86400_000);

      const subStatus = status ? String(status).toUpperCase() : 'ACTIVE';
      const isComp = Boolean(isComplimentary);

      let createdPaymentId: string | null = null;
      if (paymentStatus === 'PAID' && !isComp) {
        const [payRow] = await db
          .insert(payments)
          .values({
            studentId: student.id,
            planId: plan.id,
            classId: cls.id,
            amountInr: plan.priceInr || 2499,
            currency: 'INR',
            status: 'PAID',
            razorpayPaymentId: paymentReference ? String(paymentReference).trim() : `admin_pay_${Date.now()}`,
            receiptNumber: `REC-${Date.now().toString(36).toUpperCase()}`,
            verifiedAt: now,
          })
          .returning();
        createdPaymentId = payRow.id;
      }

      const [subRow] = await db
        .insert(subscriptions)
        .values({
          studentId: student.id,
          classId: cls.id,
          planId: plan.id,
          status: subStatus,
          billingInterval: isComp ? 'complimentary' : plan.billingInterval || 'monthly',
          isTrial: false,
          isComplimentary: isComp,
          paymentId: createdPaymentId,
          notes: notes ? String(notes).trim() : (isComp ? 'Admin complimentary grant' : 'Admin assigned subscription'),
          startsAt: startDate,
          expiresAt: expiryDate,
          autoRenew: false,
        })
        .returning();

      if (createdPaymentId) {
        await db.update(payments).set({ subscriptionId: subRow.id }).where(eq(payments.id, createdPaymentId));
      }

      await recordSubscriptionEvent({
        subscriptionId: subRow.id,
        eventType: 'ADMIN_CUSTOM_SUBSCRIPTION_CREATED',
        performedBy: req.userProfile!.id,
        eventData: {
          classId: cls.id,
          className: cls.name,
          planName: plan.name,
          durationDays: days,
          isComplimentary: isComp,
          paymentReference,
        },
      });

      await createUserNotification({
        targetProfileId: student.id,
        targetRole: 'student',
        targetClassNumber: cls.gradeNumber,
        title: `${cls.name} Subscription Active`,
        body: `Your subscription to ${cls.name} Mathematics has been configured until ${expiryDate.toLocaleDateString('en-IN')}.`,
        createdBy: req.userProfile!.id,
      });

      res.status(201).json({ subscription: subRow });
    } catch (err) {
      console.error('Create custom subscription error:', err);
      res.status(500).json({ error: 'Failed to create subscription.' });
    }
  });

  // POST /api/admin/subscriptions/:id/renew
  app.post('/api/admin/subscriptions/:id/renew', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const [sub] = await db.select().from(subscriptions).where(eq(subscriptions.id, req.params.id)).limit(1);
      if (!sub) {
        res.status(404).json({ error: 'Subscription not found.' });
        return;
      }
      const [plan] = await db.select().from(plans).where(eq(plans.id, sub.planId)).limit(1);
      const days = Number(req.body?.days) || plan?.durationDays || 30;
      const baseMs = Math.max(Date.now(), new Date(sub.expiresAt).getTime());
      const nextExpiry = new Date(baseMs + days * 86400_000);

      const [updated] = await db
        .update(subscriptions)
        .set({
          status: 'ACTIVE',
          expiresAt: nextExpiry,
          updatedAt: new Date(),
        })
        .where(eq(subscriptions.id, sub.id))
        .returning();

      await recordSubscriptionEvent({
        subscriptionId: sub.id,
        eventType: 'ADMIN_RENEWED_SUBSCRIPTION',
        performedBy: req.userProfile!.id,
        eventData: { addedDays: days, nextExpiry: nextExpiry.toISOString() },
      });

      res.json({ subscription: updated });
    } catch (err) {
      console.error('Renew subscription error:', err);
      res.status(500).json({ error: 'Failed to renew subscription.' });
    }
  });

  // PATCH /api/admin/subscriptions/:id (Edit/Correct Subscription)
  app.patch('/api/admin/subscriptions/:id', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const [sub] = await db.select().from(subscriptions).where(eq(subscriptions.id, req.params.id)).limit(1);
      if (!sub) {
        res.status(404).json({ error: 'Subscription not found.' });
        return;
      }

      const { planId, classId, status, startsAt, expiresAt, isComplimentary, notes } = req.body ?? {};
      const updates: Partial<typeof subscriptions.$inferInsert> = { updatedAt: new Date() };

      if (planId) updates.planId = String(planId);
      if (classId) updates.classId = String(classId);
      if (status) updates.status = String(status).toUpperCase();
      if (startsAt) updates.startsAt = new Date(startsAt);
      if (expiresAt) updates.expiresAt = new Date(expiresAt);
      if (isComplimentary !== undefined) updates.isComplimentary = Boolean(isComplimentary);
      if (notes !== undefined) updates.notes = notes ? String(notes).trim() : null;

      const [updated] = await db
        .update(subscriptions)
        .set(updates)
        .where(eq(subscriptions.id, sub.id))
        .returning();

      await recordSubscriptionEvent({
        subscriptionId: sub.id,
        eventType: 'ADMIN_UPDATED_SUBSCRIPTION',
        performedBy: req.userProfile!.id,
        eventData: {
          planId: updated.planId,
          classId: updated.classId,
          status: updated.status,
          expiresAt: updated.expiresAt.toISOString(),
          notes: updated.notes,
        },
      });

      res.json({ subscription: updated });
    } catch (err) {
      console.error('Update subscription error:', err);
      res.status(500).json({ error: 'Failed to update subscription.' });
    }
  });

  // DELETE /api/admin/subscriptions/:id (Revoke/Cancel Subscription safely)
  app.delete('/api/admin/subscriptions/:id', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const [sub] = await db.select().from(subscriptions).where(eq(subscriptions.id, req.params.id)).limit(1);
      if (!sub) {
        res.status(404).json({ error: 'Subscription not found.' });
        return;
      }

      const [updated] = await db
        .update(subscriptions)
        .set({
          status: 'CANCELLED',
          notes: req.body?.reason ? `Revoked: ${req.body.reason}` : 'Revoked by administrator',
          updatedAt: new Date(),
        })
        .where(eq(subscriptions.id, sub.id))
        .returning();

      await recordSubscriptionEvent({
        subscriptionId: sub.id,
        eventType: 'ADMIN_REVOKED_SUBSCRIPTION',
        performedBy: req.userProfile!.id,
        eventData: { reason: req.body?.reason || 'Revoked by Super Admin' },
      });

      await createUserNotification({
        targetProfileId: sub.studentId,
        targetRole: 'student',
        title: 'Subscription Revoked',
        body: 'Your class subscription has been revoked by an administrator.',
        createdBy: req.userProfile!.id,
      });

      res.json({ subscription: updated, message: 'Subscription revoked successfully.' });
    } catch (err) {
      console.error('Revoke subscription error:', err);
      res.status(500).json({ error: 'Failed to revoke subscription.' });
    }
  });

  // POST /api/admin/subscriptions/sync (Manual sync expired subscriptions)
  app.post('/api/admin/subscriptions/sync', requireAuth, requireRole(['super_admin']), async (_req, res) => {
    try {
      const syncedCount = await syncExpiredSubscriptions();
      res.json({ success: true, expiredCount: syncedCount });
    } catch (err) {
      console.error('Sync subscriptions error:', err);
      res.status(500).json({ error: 'Failed to sync subscriptions.' });
    }
  });

  app.get('/api/admin/notifications', requireAuth, requireRole(['super_admin']), async (_req, res) => {
    const rows = await db.select().from(notifications).orderBy(desc(notifications.createdAt)).limit(40);
    res.json({ notifications: rows });
  });

  app.post('/api/admin/notifications', requireAuth, requireRole(['super_admin']), async (req: AuthRequest, res) => {
    try {
      const { title, body, targetRole, targetClassNumber, channel } = req.body ?? {};
      if (!title || !body) {
        res.status(400).json({ error: 'Notification title and message body are required.' });
        return;
      }
      const [created] = await db
        .insert(notifications)
        .values({
          title: String(title).trim(),
          body: String(body).trim(),
          targetRole: String(targetRole || 'student'),
          targetClassNumber: targetClassNumber ? Number(targetClassNumber) : null,
          channel: String(channel || 'in_app'),
          createdBy: req.userProfile!.id,
        })
        .returning();
      await writeAuditLog(req.userProfile!.id, 'SEND_NOTIFICATION', 'notification', created.id);
      res.status(201).json({ notification: created });
    } catch (err) {
      console.error('Send notification error:', err);
      res.status(500).json({ error: 'Failed to send announcement.' });
    }
  });

  // ---------------------------------------------------------------------------
  // 7. TEACHER & PARENT PORTALS
  // ---------------------------------------------------------------------------
  app.get('/api/teacher/workspace', requireAuth, requireRole(['teacher', 'super_admin']), async (req: AuthRequest, res) => {
    const assignments = await db
      .select()
      .from(teacherAssignments)
      .where(eq(teacherAssignments.teacherId, req.userProfile!.id));
    const courseIds = assignments.map((a) => a.courseId);
    const assignedCourses = courseIds.length
      ? await db.select().from(courses).where(inArray(courses.id, courseIds))
      : await db.select().from(courses).where(ne(courses.slug, PUBLIC_SAMPLE_COURSE_SLUG)).limit(3);
    const students = await db.select().from(profiles).where(eq(profiles.roleName, 'student'));
    res.json({
      assignedCourses,
      students: students.map(sanitizeProfile),
    });
  });

  app.get('/api/parent/children', requireAuth, requireRole(['parent', 'super_admin']), async (req: AuthRequest, res) => {
    const links = await db
      .select()
      .from(parentStudentLinks)
      .where(eq(parentStudentLinks.parentId, req.userProfile!.id));
    const childIds = links.map((l) => l.studentId);
    if (!childIds.length) {
      res.json({ children: [] });
      return;
    }

    for (const cid of childIds) {
      await syncExpiredSubscriptions(cid);
    }

    const [childProfiles, childXps, childProg, childAns, childSubs, allClasses, allPlans] = await Promise.all([
      db.select().from(profiles).where(inArray(profiles.id, childIds)),
      db.select().from(studentXp).where(inArray(studentXp.studentId, childIds)),
      db.select().from(lessonProgress).where(inArray(lessonProgress.studentId, childIds)),
      db.select().from(studentAnswers).where(inArray(studentAnswers.studentId, childIds)),
      db.select().from(subscriptions).where(inArray(subscriptions.studentId, childIds)).orderBy(desc(subscriptions.expiresAt)),
      db.select().from(classes),
      db.select().from(plans),
    ]);

    const classMap = new Map(allClasses.map((c) => [c.id, c]));
    const planMap = new Map(allPlans.map((p) => [p.id, p]));

    const children = childProfiles.map((c) => {
      const xp = childXps.find((x) => x.studentId === c.id);
      const prog = childProg.filter((p) => p.studentId === c.id);
      const ans = childAns.filter((a) => a.studentId === c.id);
      const subs = childSubs
        .filter((s) => s.studentId === c.id)
        .map((s) => ({
          ...s,
          status: normalizeSubscriptionStatus(s.status),
          classInfo: s.classId ? classMap.get(s.classId) || null : null,
          plan: planMap.get(s.planId) || null,
        }));
      const accuracy = ans.length
        ? Math.round((ans.filter((a) => a.isCorrect).length / ans.length) * 100)
        : 0;
      return {
        profile: sanitizeProfile(c),
        xp: xp || { totalXp: 0, currentLevel: 1, streakDays: 0, weeklyCompletedMinutes: 0, weeklyGoalMinutes: 90 },
        completedLessons: prog.filter((p) => p.isCompleted).length,
        inProgressLessons: prog.filter((p) => !p.isCompleted).length,
        totalAnswers: ans.length,
        accuracyPercent: accuracy,
        subscriptions: subs,
      };
    });

    res.json({ children });
  });

  // ---------------------------------------------------------------------------
  // 8. STATIC / VITE MIDDLEWARE
  // ---------------------------------------------------------------------------
  if (attachFrontend) {
    if (!IS_PROD) {
      const vite = await createViteServer({
        server: { middlewareMode: true, hmr: false, ws: false },
        appType: 'spa',
      });
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const transformed = await vite.transformRequest('/@vite/client');
          if (!transformed) return next();
          const patched = transformed.code
            .replace('await wsTransport.connect(handlers);', 'return;')
            .replace('await wsTransport.disconnect();', 'return;')
            .replace('wsTransport.send(data);', 'return Promise.resolve();');
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.status(200).send(patched);
        } catch (err) {
          next(err);
        }
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(process.cwd(), 'dist');
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        const indexFile = path.join(distDir, 'index.html');
        if (fs.existsSync(indexFile)) {
          res.sendFile(indexFile);
        } else {
          res.status(404).send('Build output not found.');
        }
      });
    }
  }

  return app;
}

const isMainEntry =
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMainEntry) {
  createApp({ attachFrontend: true })
    .then((app) => {
      app.listen(PORT, '0.0.0.0', () => {
        console.log(`Vees Square server listening on http://0.0.0.0:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Fatal server startup error:', err);
      process.exit(1);
    });
}

// Reference getActiveClassIdsForUser cleanly if needed by downstream handlers
void getActiveClassIdsForUser;
