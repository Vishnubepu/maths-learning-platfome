import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  chapters,
  classes,
  courses,
  profiles,
  subtopics,
} from '../db/schema.ts';
import { signSessionToken } from '../middleware/auth.ts';
import { createApp } from '../../server.ts';
import { createDefaultActivityDraft } from './lessonCreatorValidation.ts';

let server: http.Server;
let baseUrl = '';
let adminToken = '';
let studentToken = '';
let class6Id = '';
let subjectId = '';
let chapterId = '';
let createdSubtopicId = '';
let createdLessonId = '';
const uploadedFilesToRemove: string[] = [];

async function apiJson<T>(
  method: string,
  urlPath: string,
  opts: { token?: string; body?: unknown } = {}
): Promise<{ status: number; data: T }> {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: {
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
      ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, data };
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

  const [adminProfile] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.roleName, 'super_admin'))
    .limit(1);
  assert.ok(adminProfile, 'Seeded super_admin must exist');
  adminToken = signSessionToken({
    profileId: adminProfile.id,
    uid: adminProfile.uid,
    email: adminProfile.email,
    roleName: adminProfile.roleName,
  });

  const [studentProfile] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.email, 'aarav.class6@veessquare.edu'))
    .limit(1);
  assert.ok(studentProfile, 'Seeded Class 6 student must exist');
  studentToken = signSessionToken({
    profileId: studentProfile.id,
    uid: studentProfile.uid,
    email: studentProfile.email,
    roleName: studentProfile.roleName,
  });

  const [cls6] = await db
    .select()
    .from(classes)
    .where(eq(classes.gradeNumber, 6))
    .limit(1);
  assert.ok(cls6);
  class6Id = cls6.id;

  const [crs6] = await db
    .select()
    .from(courses)
    .where(eq(courses.classId, cls6.id))
    .limit(1);
  assert.ok(crs6);
  subjectId = crs6.subjectId;

  const [chap6] = await db
    .select()
    .from(chapters)
    .where(eq(chapters.courseId, crs6.id))
    .limit(1);
  assert.ok(chap6);
  chapterId = chap6.id;
});

after(async () => {
  if (createdLessonId && adminToken) {
    await apiJson('DELETE', `/api/admin/video-lessons/${createdLessonId}`, {
      token: adminToken,
    }).catch(() => {});
  }
  if (createdSubtopicId) {
    await db.delete(subtopics).where(eq(subtopics.id, createdSubtopicId)).catch(() => {});
  }
  for (const rel of uploadedFilesToRemove) {
    const abs = path.resolve(process.cwd(), 'public', rel.replace(/^\/+/, ''));
    if (abs.startsWith(path.resolve(process.cwd(), 'public') + path.sep) && fs.existsSync(abs)) {
      fs.unlinkSync(abs);
    }
  }
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Single-Page Creator endpoints enforce RBAC, upload media, save draft, gate student access, and publish', async () => {
  // 1. Students are blocked from admin endpoints
  const forbiddenRes = await apiJson('GET', '/api/admin/video-config', { token: studentToken });
  assert.equal(forbiddenRes.status, 403);

  const cfgRes = await apiJson<{ activeProvider: string; maxUploadMb: number }>(
    'GET',
    '/api/admin/video-config',
    { token: adminToken }
  );
  assert.equal(cfgRes.status, 200);
  assert.ok(cfgRes.data.maxUploadMb >= 250);

  // 2. Video upload + thumbnail upload work for super_admin
  const dummyVideoBytes = Buffer.from('00000018667479706d703432', 'hex');
  const upVidRes = await fetch(`${baseUrl}/api/admin/videos/upload`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'video/mp4',
      'X-File-Name': 'unit-test-lesson.mp4',
    },
    body: dummyVideoBytes,
  });
  assert.equal(upVidRes.status, 201);
  const upVidJson = (await upVidRes.json()) as {
    videoUrl: string;
    previewUrl: string;
    provider: string;
  };
  assert.ok(upVidJson.videoUrl.startsWith('/videos/uploads/'));
  assert.ok(upVidJson.previewUrl.includes('/api/admin/videos/stream-preview?'));
  uploadedFilesToRemove.push(upVidJson.videoUrl);

  const thumbRes = await fetch(`${baseUrl}/api/admin/thumbnails/upload`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'image/png',
      'X-File-Name': 'thumb.png',
    },
    body: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  });
  assert.equal(thumbRes.status, 201);
  const thumbJson = (await thumbRes.json()) as { thumbnailUrl: string };
  assert.ok(thumbJson.thumbnailUrl.startsWith('/uploads/thumbnails/'));
  uploadedFilesToRemove.push(thumbJson.thumbnailUrl);

  // 3. Inline subtopic creation
  const subRes = await apiJson<{ subtopic: { id: string; title: string } }>(
    'POST',
    '/api/admin/subtopics',
    {
      token: adminToken,
      body: { chapterId, title: `Test Subtopic ${Date.now()}` },
    }
  );
  assert.equal(subRes.status, 201);
  createdSubtopicId = subRes.data.subtopic.id;

  // 4. Save Draft Lesson with 2 activities (multiple_select + short_answer)
  const act1 = createDefaultActivityDraft('multiple_select', 6);
  act1.title = 'Prime Factors';
  act1.question = 'Select prime numbers below:';
  act1.options = [
    { optionKey: 'a', label: '2', isCorrect: true },
    { optionKey: 'b', label: '3', isCorrect: true },
    { optionKey: 'c', label: '4', isCorrect: false },
    { optionKey: 'd', label: '9', isCorrect: false },
  ];
  act1.correctAnswer = ['a', 'b'];

  const act2 = createDefaultActivityDraft('short_answer', 15);
  act2.title = 'Fraction Sum';
  act2.question = 'What is 1/2 + 1/4?';
  act2.correctAnswer = '3/4';

  const draftRes = await apiJson<{ lesson: { id: string; isPublished: boolean } }>(
    'POST',
    '/api/admin/video-lessons',
    {
      token: adminToken,
      body: {
        title: 'Test Interactive Video Draft',
        description: 'Single page creator automated test',
        classId: class6Id,
        subjectId,
        chapterId,
        subtopicId: createdSubtopicId,
        thumbnailUrl: thumbJson.thumbnailUrl,
        durationSeconds: 30,
        status: 'draft',
        videoProvider: upVidJson.provider,
        videoUrl: upVidJson.videoUrl,
        videoUploadComplete: true,
        activities: [act1, act2],
      },
    }
  );
  assert.equal(draftRes.status, 201);
  assert.equal(draftRes.data.lesson.isPublished, false);
  createdLessonId = draftRes.data.lesson.id;

  // Student CANNOT view or stream draft lesson
  const studentDraftGet = await apiJson('GET', `/api/lessons/${createdLessonId}`, {
    token: studentToken,
  });
  assert.equal(studentDraftGet.status, 403);

  // Admin CAN load draft lesson for editing
  const adminLoad = await apiJson<{
    lesson: { id: string; title: string };
    activities: Array<{ activityId: string; interactionId: string; title: string }>;
  }>('GET', `/api/admin/video-lessons/${createdLessonId}`, { token: adminToken });
  assert.equal(adminLoad.status, 200);
  assert.equal(adminLoad.data.activities.length, 2);

  // 5. Publish lesson via PUT
  const pubRes = await apiJson<{ lesson: { id: string; isPublished: boolean }; activitiesCount: number }>(
    'PUT',
    `/api/admin/video-lessons/${createdLessonId}`,
    {
      token: adminToken,
      body: {
        title: 'Test Interactive Video Published',
        description: 'Published via single-page creator',
        classId: class6Id,
        subjectId,
        chapterId,
        subtopicId: createdSubtopicId,
        thumbnailUrl: thumbJson.thumbnailUrl,
        durationSeconds: 30,
        status: 'published',
        videoProvider: upVidJson.provider,
        videoUrl: upVidJson.videoUrl,
        videoUploadComplete: true,
        activities: [act1, act2],
      },
    }
  );
  assert.equal(pubRes.status, 200);
  assert.equal(pubRes.data.lesson.isPublished, true);
  assert.equal(pubRes.data.activitiesCount, 2);

  // Subscribed Class 6 student CAN now load lesson and submit multiple_select answer
  const studentPubGet = await apiJson<{
    interactions: Array<{ id: string; activity: { activityType: string } }>;
  }>('GET', `/api/lessons/${createdLessonId}`, { token: studentToken });
  assert.equal(studentPubGet.status, 200);
  assert.equal(studentPubGet.data.interactions.length, 2);

  const firstInter = studentPubGet.data.interactions[0];
  const subAnsRes = await apiJson<{ isCorrect: boolean }>(
    'POST',
    `/api/lessons/${createdLessonId}/interactions/${firstInter.id}/submit`,
    {
      token: studentToken,
      body: { submittedAnswer: ['b', 'a'] },
    }
  );
  assert.equal(subAnsRes.status, 200);
  assert.equal(subAnsRes.data.isCorrect, true);
});
