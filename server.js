var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// server.ts
import crypto4 from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import express from "express";
import { and as and3, asc as asc2, desc as desc2, eq as eq4, gte, inArray as inArray3, ne as ne2, sql } from "drizzle-orm";
import { createServer as createViteServer } from "vite";

// src/db/index.ts
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// src/db/schema.ts
var schema_exports = {};
__export(schema_exports, {
  achievements: () => achievements,
  activities: () => activities,
  activitiesRelations: () => activitiesRelations,
  activityOptions: () => activityOptions,
  activityOptionsRelations: () => activityOptionsRelations,
  assessmentSubmissions: () => assessmentSubmissions,
  assessments: () => assessments,
  auditLogs: () => auditLogs,
  chapters: () => chapters,
  chaptersRelations: () => chaptersRelations,
  classes: () => classes,
  contactInquiries: () => contactInquiries,
  courses: () => courses,
  coursesRelations: () => coursesRelations,
  curricula: () => curricula,
  dailyMissions: () => dailyMissions,
  lessonProgress: () => lessonProgress,
  lessons: () => lessons,
  lessonsRelations: () => lessonsRelations,
  notificationReads: () => notificationReads,
  notifications: () => notifications,
  parentStudentLinks: () => parentStudentLinks,
  payments: () => payments,
  plans: () => plans,
  profiles: () => profiles,
  roles: () => roles,
  studentAchievements: () => studentAchievements,
  studentAnswers: () => studentAnswers,
  studentXp: () => studentXp,
  subjects: () => subjects,
  subscriptionEvents: () => subscriptionEvents,
  subscriptions: () => subscriptions,
  subtopics: () => subtopics,
  subtopicsRelations: () => subtopicsRelations,
  teacherAssignments: () => teacherAssignments,
  videoInteractions: () => videoInteractions,
  videoInteractionsRelations: () => videoInteractionsRelations,
  videos: () => videos
});
import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core";
var roles = pgTable("roles", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull().unique(),
  // 'student' | 'super_admin' | 'teacher' | 'parent'
  description: text("description").notNull(),
  permissions: jsonb("permissions").$type().notNull().default([]),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var curricula = pgTable("curricula", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: text("code").notNull().unique(),
  // 'CBSE', 'KERALA', 'ICSE'
  name: text("name").notNull(),
  description: text("description").notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var classes = pgTable("classes", {
  id: uuid("id").defaultRandom().primaryKey(),
  gradeNumber: integer("grade_number").notNull().unique(),
  name: text("name").notNull(),
  // 'Class 1' .. 'Class 10'
  ageBand: text("age_band").notNull(),
  // 'early' (1-3) | 'middle' (4-7) | 'senior' (8-10)
  description: text("description").notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var subjects = pgTable("subjects", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: text("code").notNull().unique(),
  // 'MATH'
  name: text("name").notNull(),
  description: text("description").notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var profiles = pgTable(
  "profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    uid: text("uid").notNull().unique(),
    // Firebase UID or server auth UID
    email: text("email").notNull().unique(),
    phone: text("phone"),
    parentContact: text("parent_contact"),
    fullName: text("full_name").notNull(),
    roleId: uuid("role_id").references(() => roles.id),
    roleName: text("role_name").notNull().default("student"),
    classNumber: integer("class_number").default(6),
    selectedClassId: uuid("selected_class_id").references(() => classes.id),
    curriculumId: uuid("curriculum_id").references(() => curricula.id),
    avatarConfig: jsonb("avatar_config").$type().default({ style: "owl", accent: "#2563EB", frame: "indigo" }).notNull(),
    ageGroup: text("age_group").default("middle").notNull(),
    parentConsent: boolean("parent_consent").default(false).notNull(),
    passwordHash: text("password_hash"),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull()
  },
  (table) => [
    index("profiles_role_idx").on(table.roleName),
    index("profiles_selected_class_idx").on(table.selectedClassId)
  ]
);
var courses = pgTable(
  "courses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    curriculumId: uuid("curriculum_id").references(() => curricula.id).notNull(),
    classId: uuid("class_id").references(() => classes.id).notNull(),
    subjectId: uuid("subject_id").references(() => subjects.id).notNull(),
    thumbnailUrl: text("thumbnail_url").notNull(),
    isPublished: boolean("is_published").default(true).notNull(),
    isFreeDemo: boolean("is_free_demo").default(false).notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [
    index("courses_class_idx").on(table.classId),
    index("courses_curriculum_idx").on(table.curriculumId)
  ]
);
var chapters = pgTable(
  "chapters",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    courseId: uuid("course_id").references(() => courses.id, { onDelete: "cascade" }).notNull(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [index("chapters_course_idx").on(table.courseId)]
);
var subtopics = pgTable(
  "subtopics",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    chapterId: uuid("chapter_id").references(() => chapters.id, { onDelete: "cascade" }).notNull(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [index("subtopics_chapter_idx").on(table.chapterId)]
);
var lessons = pgTable(
  "lessons",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    chapterId: uuid("chapter_id").references(() => chapters.id, { onDelete: "cascade" }).notNull(),
    subtopicId: uuid("subtopic_id").references(() => subtopics.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    durationSeconds: integer("duration_seconds").default(900).notNull(),
    isFreePreview: boolean("is_free_preview").default(false).notNull(),
    isPublished: boolean("is_published").default(true).notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [
    index("lessons_chapter_idx").on(table.chapterId),
    index("lessons_subtopic_idx").on(table.subtopicId)
  ]
);
var videos = pgTable(
  "videos",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    lessonId: uuid("lesson_id").references(() => lessons.id, { onDelete: "cascade" }).notNull(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    provider: text("provider").default("html5_local").notNull(),
    // 'html5_local' | 'bunny_stream' | 'mux'
    videoUrl: text("video_url").notNull(),
    thumbnailUrl: text("thumbnail_url").notNull(),
    durationSeconds: integer("duration_seconds").default(45).notNull(),
    processingStatus: text("processing_status").default("ready").notNull(),
    isPublished: boolean("is_published").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [index("videos_lesson_idx").on(table.lessonId)]
);
var activities = pgTable("activities", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(),
  activityType: text("activity_type").notNull(),
  instructions: text("instructions").notNull(),
  question: text("question").notNull(),
  config: jsonb("config").$type().notNull().default({}),
  correctAnswer: jsonb("correct_answer").$type().notNull(),
  explanation: text("explanation").notNull(),
  hint: text("hint"),
  difficulty: text("difficulty").default("medium").notNull(),
  points: integer("points").default(25).notNull(),
  maxRetries: integer("max_retries").default(2).notNull(),
  timeLimitSeconds: integer("time_limit_seconds"),
  status: text("status").default("published").notNull(),
  // 'draft' | 'published'
  subjectId: uuid("subject_id").references(() => subjects.id),
  classId: uuid("class_id").references(() => classes.id),
  createdBy: uuid("created_by").references(() => profiles.id),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var activityOptions = pgTable(
  "activity_options",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    activityId: uuid("activity_id").references(() => activities.id, { onDelete: "cascade" }).notNull(),
    optionKey: text("option_key").notNull(),
    label: text("label").notNull(),
    isCorrect: boolean("is_correct").default(false).notNull(),
    sortOrder: integer("sort_order").default(0).notNull()
  },
  (table) => [index("activity_options_activity_idx").on(table.activityId)]
);
var videoInteractions = pgTable(
  "video_interactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    lessonId: uuid("lesson_id").references(() => lessons.id, { onDelete: "cascade" }).notNull(),
    videoId: uuid("video_id").references(() => videos.id, { onDelete: "cascade" }).notNull(),
    activityId: uuid("activity_id").references(() => activities.id, { onDelete: "cascade" }).notNull(),
    timestampSeconds: integer("timestamp_seconds").notNull(),
    isRequired: boolean("is_required").default(true).notNull(),
    resumeMode: text("resume_mode").default("explicit_continue").notNull(),
    // 'auto' | 'explicit_continue'
    preventForwardSeek: boolean("prevent_forward_seek").default(true).notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [
    uniqueIndex("video_interactions_unique_ts_idx").on(table.videoId, table.timestampSeconds),
    index("video_interactions_lesson_idx").on(table.lessonId)
  ]
);
var assessments = pgTable(
  "assessments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    classId: uuid("class_id").references(() => classes.id, { onDelete: "cascade" }).notNull(),
    chapterId: uuid("chapter_id").references(() => chapters.id, { onDelete: "cascade" }).notNull(),
    lessonId: uuid("lesson_id").references(() => lessons.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    description: text("description").notNull(),
    passingPercent: integer("passing_percent").default(60).notNull(),
    questions: jsonb("questions").$type().default([]).notNull(),
    isPublished: boolean("is_published").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [
    index("assessments_class_idx").on(table.classId),
    index("assessments_chapter_idx").on(table.chapterId)
  ]
);
var assessmentSubmissions = pgTable(
  "assessment_submissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    assessmentId: uuid("assessment_id").references(() => assessments.id, { onDelete: "cascade" }).notNull(),
    studentId: uuid("student_id").references(() => profiles.id, { onDelete: "cascade" }).notNull(),
    answers: jsonb("answers").$type().default([]).notNull(),
    scorePercent: integer("score_percent").notNull(),
    passed: boolean("passed").notNull(),
    submittedAt: timestamp("submitted_at").defaultNow().notNull()
  },
  (table) => [index("assessment_submissions_student_idx").on(table.studentId, table.assessmentId)]
);
var studentAnswers = pgTable(
  "student_answers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    studentId: uuid("student_id").references(() => profiles.id, { onDelete: "cascade" }).notNull(),
    lessonId: uuid("lesson_id").references(() => lessons.id, { onDelete: "cascade" }).notNull(),
    interactionId: uuid("interaction_id").references(() => videoInteractions.id, {
      onDelete: "set null"
    }),
    activityId: uuid("activity_id").references(() => activities.id, { onDelete: "cascade" }).notNull(),
    submittedAnswer: jsonb("submitted_answer").$type().notNull(),
    isCorrect: boolean("is_correct").notNull(),
    attemptNumber: integer("attempt_number").default(1).notNull(),
    xpAwarded: integer("xp_awarded").default(0).notNull(),
    answeredAt: timestamp("answered_at").defaultNow().notNull()
  },
  (table) => [index("student_answers_student_lesson_idx").on(table.studentId, table.lessonId)]
);
var lessonProgress = pgTable(
  "lesson_progress",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    studentId: uuid("student_id").references(() => profiles.id, { onDelete: "cascade" }).notNull(),
    lessonId: uuid("lesson_id").references(() => lessons.id, { onDelete: "cascade" }).notNull(),
    lastPositionSeconds: integer("last_position_seconds").default(0).notNull(),
    completedInteractionIds: jsonb("completed_interaction_ids").$type().default([]).notNull(),
    completionPercent: integer("completion_percent").default(0).notNull(),
    isCompleted: boolean("is_completed").default(false).notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull()
  },
  (table) => [uniqueIndex("lesson_progress_student_lesson_uidx").on(table.studentId, table.lessonId)]
);
var studentXp = pgTable("student_xp", {
  id: uuid("id").defaultRandom().primaryKey(),
  studentId: uuid("student_id").references(() => profiles.id, { onDelete: "cascade" }).notNull().unique(),
  totalXp: integer("total_xp").default(0).notNull(),
  currentLevel: integer("current_level").default(1).notNull(),
  streakDays: integer("streak_days").default(1).notNull(),
  weeklyGoalMinutes: integer("weekly_goal_minutes").default(90).notNull(),
  weeklyCompletedMinutes: integer("weekly_completed_minutes").default(15).notNull(),
  claimedMissions: jsonb("claimed_missions").$type().default({}).notNull(),
  mysteryRewardsClaimed: integer("mystery_rewards_claimed").default(0).notNull(),
  lastActiveDate: text("last_active_date"),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
});
var achievements = pgTable("achievements", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: text("code").notNull().unique(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  badgeType: text("badge_type").notNull(),
  xpBonus: integer("xp_bonus").default(50).notNull(),
  criteria: jsonb("criteria").$type().notNull().default({}),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var studentAchievements = pgTable(
  "student_achievements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    studentId: uuid("student_id").references(() => profiles.id, { onDelete: "cascade" }).notNull(),
    achievementId: uuid("achievement_id").references(() => achievements.id, { onDelete: "cascade" }).notNull(),
    earnedAt: timestamp("earned_at").defaultNow().notNull()
  },
  (table) => [uniqueIndex("student_achievements_uidx").on(table.studentId, table.achievementId)]
);
var dailyMissions = pgTable("daily_missions", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  targetCount: integer("target_count").default(1).notNull(),
  xpReward: integer("xp_reward").default(40).notNull(),
  missionType: text("mission_type").notNull(),
  // 'activities_completed' | 'lessons_watched' | 'perfect_answer'
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var plans = pgTable(
  "plans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    classId: uuid("class_id").references(() => classes.id, { onDelete: "cascade" }),
    code: text("code").notNull().unique(),
    name: text("name").notNull(),
    description: text("description").notNull(),
    billingCycle: text("billing_cycle").notNull(),
    // 'monthly' | 'quarterly' | 'annual' | 'free_demo'
    billingInterval: text("billing_interval").default("monthly").notNull(),
    priceInr: integer("price_inr").notNull(),
    monthlyPriceInr: integer("monthly_price_inr"),
    quarterlyPriceInr: integer("quarterly_price_inr"),
    annualPriceInr: integer("annual_price_inr"),
    currency: text("currency").default("INR").notNull(),
    durationDays: integer("duration_days").notNull(),
    trialDays: integer("trial_days").default(0).notNull(),
    allowedCourseIds: jsonb("allowed_course_ids").$type().default([]).notNull(),
    features: jsonb("features").$type().default([]).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull()
  },
  (table) => [index("plans_class_idx").on(table.classId)]
);
var subscriptions = pgTable(
  "subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    studentId: uuid("student_id").references(() => profiles.id, { onDelete: "cascade" }).notNull(),
    classId: uuid("class_id").references(() => classes.id, { onDelete: "cascade" }),
    planId: uuid("plan_id").references(() => plans.id).notNull(),
    status: text("status").notNull().default("PENDING"),
    // PENDING | ACTIVE | EXPIRED | CANCELLED | REFUNDED | SUSPENDED
    billingInterval: text("billing_interval").default("monthly").notNull(),
    isTrial: boolean("is_trial").default(false).notNull(),
    isComplimentary: boolean("is_complimentary").default(false).notNull(),
    paymentId: uuid("payment_id"),
    notes: text("notes"),
    startsAt: timestamp("starts_at").defaultNow().notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    autoRenew: boolean("auto_renew").default(false).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull()
  },
  (table) => [
    index("subscriptions_student_idx").on(table.studentId),
    index("subscriptions_student_class_status_idx").on(
      table.studentId,
      table.classId,
      table.status
    )
  ]
);
var payments = pgTable(
  "payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    studentId: uuid("student_id").references(() => profiles.id, { onDelete: "cascade" }).notNull(),
    planId: uuid("plan_id").references(() => plans.id).notNull(),
    classId: uuid("class_id").references(() => classes.id),
    subscriptionId: uuid("subscription_id").references(() => subscriptions.id),
    billingInterval: text("billing_interval").default("monthly").notNull(),
    razorpayOrderId: text("razorpay_order_id").unique(),
    razorpayPaymentId: text("razorpay_payment_id"),
    razorpaySignature: text("razorpay_signature"),
    webhookEventId: text("webhook_event_id"),
    amountInr: integer("amount_inr").notNull(),
    currency: text("currency").default("INR").notNull(),
    status: text("status").notNull(),
    // 'CREATED' | 'PAID' | 'FAILED' | 'REFUNDED'
    failureReason: text("failure_reason"),
    receiptNumber: text("receipt_number"),
    verifiedAt: timestamp("verified_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull()
  },
  (table) => [
    index("payments_student_idx").on(table.studentId),
    index("payments_class_idx").on(table.classId)
  ]
);
var subscriptionEvents = pgTable(
  "subscription_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    subscriptionId: uuid("subscription_id").references(() => subscriptions.id, { onDelete: "cascade" }).notNull(),
    eventType: text("event_type").notNull(),
    performedBy: uuid("performed_by").references(() => profiles.id, { onDelete: "set null" }),
    eventData: jsonb("event_data").$type().default({}).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [index("subscription_events_sub_idx").on(table.subscriptionId)]
);
var notifications = pgTable("notifications", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  targetRole: text("target_role").default("student").notNull(),
  targetProfileId: uuid("target_profile_id").references(() => profiles.id, { onDelete: "cascade" }),
  targetClassNumber: integer("target_class_number"),
  channel: text("channel").default("in_app").notNull(),
  // 'in_app' | 'web_push' | 'email'
  scheduledFor: timestamp("scheduled_for"),
  sentAt: timestamp("sent_at").defaultNow(),
  createdBy: uuid("created_by").references(() => profiles.id),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var notificationReads = pgTable(
  "notification_reads",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    notificationId: uuid("notification_id").references(() => notifications.id, { onDelete: "cascade" }).notNull(),
    profileId: uuid("profile_id").references(() => profiles.id, { onDelete: "cascade" }).notNull(),
    readAt: timestamp("read_at").defaultNow().notNull()
  },
  (table) => [uniqueIndex("notification_reads_uidx").on(table.notificationId, table.profileId)]
);
var parentStudentLinks = pgTable(
  "parent_student_links",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    parentId: uuid("parent_id").references(() => profiles.id, { onDelete: "cascade" }).notNull(),
    studentId: uuid("student_id").references(() => profiles.id, { onDelete: "cascade" }).notNull(),
    relationship: text("relationship").default("parent").notNull(),
    consentVerified: boolean("consent_verified").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [uniqueIndex("parent_student_links_uidx").on(table.parentId, table.studentId)]
);
var teacherAssignments = pgTable(
  "teacher_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    teacherId: uuid("teacher_id").references(() => profiles.id, { onDelete: "cascade" }).notNull(),
    courseId: uuid("course_id").references(() => courses.id, { onDelete: "cascade" }).notNull(),
    classId: uuid("class_id").references(() => classes.id),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [uniqueIndex("teacher_assignments_uidx").on(table.teacherId, table.courseId)]
);
var auditLogs = pgTable("audit_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  actorId: uuid("actor_id").references(() => profiles.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id"),
  details: jsonb("details").$type(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var contactInquiries = pgTable("contact_inquiries", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  classInterest: text("class_interest"),
  message: text("message").notNull(),
  status: text("status").default("new").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var coursesRelations = relations(courses, ({ one, many }) => ({
  curriculum: one(curricula, { fields: [courses.curriculumId], references: [curricula.id] }),
  classLevel: one(classes, { fields: [courses.classId], references: [classes.id] }),
  subject: one(subjects, { fields: [courses.subjectId], references: [subjects.id] }),
  chapters: many(chapters)
}));
var chaptersRelations = relations(chapters, ({ one, many }) => ({
  course: one(courses, { fields: [chapters.courseId], references: [courses.id] }),
  subtopics: many(subtopics),
  lessons: many(lessons),
  assessments: many(assessments)
}));
var subtopicsRelations = relations(subtopics, ({ one, many }) => ({
  chapter: one(chapters, { fields: [subtopics.chapterId], references: [chapters.id] }),
  lessons: many(lessons)
}));
var lessonsRelations = relations(lessons, ({ one, many }) => ({
  chapter: one(chapters, { fields: [lessons.chapterId], references: [chapters.id] }),
  subtopic: one(subtopics, { fields: [lessons.subtopicId], references: [subtopics.id] }),
  videos: many(videos),
  interactions: many(videoInteractions)
}));
var activitiesRelations = relations(activities, ({ many }) => ({
  options: many(activityOptions)
}));
var activityOptionsRelations = relations(activityOptions, ({ one }) => ({
  activity: one(activities, { fields: [activityOptions.activityId], references: [activities.id] })
}));
var videoInteractionsRelations = relations(videoInteractions, ({ one }) => ({
  lesson: one(lessons, { fields: [videoInteractions.lessonId], references: [lessons.id] }),
  video: one(videos, { fields: [videoInteractions.videoId], references: [videos.id] }),
  activity: one(activities, { fields: [videoInteractions.activityId], references: [activities.id] })
}));

// src/db/index.ts
var createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      max: 10,
      connectionTimeoutMillis: 15e3
    });
    global._postgresPool.on("error", (err) => {
      console.error("Unexpected error on idle SQL pool client:", err);
    });
  }
  return global._postgresPool;
};
var pool = createPool();
var db = drizzle(pool, { schema: schema_exports });

// src/db/seed.ts
import { asc, count, eq, inArray, isNull, ne } from "drizzle-orm";
var PUBLIC_SAMPLE_COURSE_SLUG = "sample-interactive-preview";
var seedPromise = null;
async function ensureSeedData() {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}
function getDefaultClassPlanPricing(grade) {
  if (grade <= 3) {
    return {
      monthly: 399,
      quarterly: 999,
      annual: 3299,
      trialDays: 7
    };
  }
  if (grade <= 7) {
    return {
      monthly: 499,
      quarterly: 1299,
      annual: 3999,
      trialDays: 7
    };
  }
  return {
    monthly: 599,
    quarterly: 1599,
    annual: 4799,
    trialDays: 7
  };
}
async function runSeed() {
  const existingRoles = await db.select({ value: count() }).from(roles);
  if (Number(existingRoles[0]?.value ?? 0) === 0) {
    await insertInitialData();
  }
  await ensureClassWiseSubscriptionsData();
}
async function insertInitialData() {
  const [studentRole, adminRole, teacherRole, parentRole] = await db.insert(roles).values([
    {
      name: "student",
      description: "Student learner accessing subscribed class courses and interactive video lessons",
      permissions: ["courses:read", "lessons:play", "activities:submit", "xp:read"]
    },
    {
      name: "super_admin",
      description: "Platform owner with full administrative access across Vees Square",
      permissions: ["*"]
    },
    {
      name: "teacher",
      description: "Assigned educator managing lessons, questions, and student progress",
      permissions: ["courses:read", "lessons:edit", "activities:create", "analytics:assigned"]
    },
    {
      name: "parent",
      description: "Guardian viewing linked child learning progress and managing class subscriptions",
      permissions: ["child:progress", "reports:read", "notifications:read", "subscriptions:purchase"]
    }
  ]).returning();
  const [cbse, kerala, icse] = await db.insert(curricula).values([
    {
      code: "CBSE",
      name: "CBSE Mathematics",
      description: "NCERT-aligned interactive mathematics curriculum for Classes 1 to 10.",
      isActive: true
    },
    {
      code: "KERALA",
      name: "Kerala State Syllabus",
      description: "SCERT Kerala mathematics curriculum with visual concept explorations.",
      isActive: true
    },
    {
      code: "ICSE",
      name: "ICSE Mathematics",
      description: "CISCE structured problem-solving mathematics curriculum.",
      isActive: true
    }
  ]).returning();
  const classRows = await db.insert(classes).values([
    { gradeNumber: 1, name: "Class 1", ageBand: "early", description: "Counting, shapes, and playful number patterns." },
    { gradeNumber: 2, name: "Class 2", ageBand: "early", description: "Place value, addition, subtraction, and clock reading." },
    { gradeNumber: 3, name: "Class 3", ageBand: "early", description: "Multiplication tables, fractions intro, and measurement." },
    { gradeNumber: 4, name: "Class 4", ageBand: "middle", description: "Long division, factors, area, and symmetry." },
    { gradeNumber: 5, name: "Class 5", ageBand: "middle", description: "Decimals, percentages, volume, and data charts." },
    { gradeNumber: 6, name: "Class 6", ageBand: "middle", description: "Fractions mastery, ratios, integers, and basic algebra." },
    { gradeNumber: 7, name: "Class 7", ageBand: "middle", description: "Linear equations, triangle congruence, and rational numbers." },
    { gradeNumber: 8, name: "Class 8", ageBand: "senior", description: "Algebraic identities, quadrilaterals, exponents, and graphs." },
    { gradeNumber: 9, name: "Class 9", ageBand: "senior", description: "Polynomials, coordinate geometry, Euclid proofs, and circles." },
    { gradeNumber: 10, name: "Class 10", ageBand: "senior", description: "Quadratic equations, trigonometry, mensuration, and probability." }
  ]).returning();
  const classByGrade = new Map(classRows.map((c) => [c.gradeNumber, c]));
  const [mathSubject] = await db.insert(subjects).values([
    {
      code: "MATH",
      name: "Mathematics",
      description: "Core interactive visual mathematics from foundational numeracy to board exam mastery.",
      isActive: true
    }
  ]).returning();
  const [adminUser, aaravStudent, diyaStudent, rohanStudent, priyaTeacher, meeraParent] = await db.insert(profiles).values([
    {
      uid: "demo-super-admin",
      email: "vishnuprasadk85@gmail.com",
      fullName: "Vishnu Prasad",
      roleId: adminRole.id,
      roleName: "super_admin",
      classNumber: null,
      selectedClassId: null,
      curriculumId: cbse.id,
      ageGroup: "senior",
      parentConsent: true
    },
    {
      uid: "demo-student-class6",
      email: "aarav.class6@veessquare.edu",
      phone: "+91 98470 11223",
      parentContact: "+91 98470 99881",
      fullName: "Aarav Nair",
      roleId: studentRole.id,
      roleName: "student",
      classNumber: 6,
      selectedClassId: classByGrade.get(6).id,
      curriculumId: cbse.id,
      ageGroup: "middle",
      parentConsent: true,
      avatarConfig: { style: "owl", accent: "#2563EB", frame: "indigo" }
    },
    {
      uid: "demo-student-class2",
      email: "diya.class2@veessquare.edu",
      phone: "+91 94471 22334",
      parentContact: "+91 94471 55667",
      fullName: "Diya Menon",
      roleId: studentRole.id,
      roleName: "student",
      classNumber: 2,
      selectedClassId: classByGrade.get(2).id,
      curriculumId: kerala.id,
      ageGroup: "early",
      parentConsent: true,
      avatarConfig: { style: "compass", accent: "#FACC15", frame: "cobalt" }
    },
    {
      uid: "demo-student-class9",
      email: "rohan.class9@veessquare.edu",
      phone: "+91 98950 33445",
      parentContact: "+91 98950 77889",
      fullName: "Rohan Verma",
      roleId: studentRole.id,
      roleName: "student",
      classNumber: 9,
      selectedClassId: classByGrade.get(9).id,
      curriculumId: cbse.id,
      ageGroup: "senior",
      parentConsent: true,
      avatarConfig: { style: "polyhedron", accent: "#6D28D9", frame: "slate" }
    },
    {
      uid: "demo-teacher-priya",
      email: "priya.teacher@veessquare.edu",
      fullName: "Priya Krishnan",
      roleId: teacherRole.id,
      roleName: "teacher",
      classNumber: null,
      selectedClassId: null,
      curriculumId: cbse.id,
      ageGroup: "senior",
      parentConsent: true
    },
    {
      uid: "demo-parent-meera",
      email: "meera.parent@veessquare.edu",
      phone: "+91 98470 99881",
      fullName: "Meera Nair",
      roleId: parentRole.id,
      roleName: "parent",
      classNumber: null,
      selectedClassId: null,
      curriculumId: cbse.id,
      ageGroup: "senior",
      parentConsent: true
    }
  ]).returning();
  await db.insert(parentStudentLinks).values({
    parentId: meeraParent.id,
    studentId: aaravStudent.id,
    relationship: "Mother",
    consentVerified: true
  });
  await db.insert(studentXp).values([
    {
      studentId: aaravStudent.id,
      totalXp: 145,
      currentLevel: 2,
      streakDays: 5,
      weeklyGoalMinutes: 90,
      weeklyCompletedMinutes: 55,
      lastActiveDate: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)
    },
    {
      studentId: diyaStudent.id,
      totalXp: 80,
      currentLevel: 2,
      streakDays: 3,
      weeklyGoalMinutes: 60,
      weeklyCompletedMinutes: 30,
      lastActiveDate: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)
    },
    {
      studentId: rohanStudent.id,
      totalXp: 320,
      currentLevel: 3,
      streakDays: 8,
      weeklyGoalMinutes: 120,
      weeklyCompletedMinutes: 95,
      lastActiveDate: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)
    }
  ]);
  const courseSpecs = [
    {
      slug: "class-1-numbers-patterns",
      title: "Class 1 \xB7 Counting & Visual Patterns",
      description: "Build strong number sense with wooden block counting, number lines, and everyday shape recognition.",
      grade: 1,
      curriculumId: cbse.id,
      thumb: "/src/assets/images/class_early_visuals_1796469962984.jpg"
    },
    {
      slug: "class-2-numbers-shapes",
      title: "Class 2 \xB7 Place Value & Fun with Shapes",
      description: "Explore 3-digit place value, number line jumps, and mental addition with interactive story checkpoints.",
      grade: 2,
      curriculumId: kerala.id,
      thumb: "/src/assets/images/class_early_visuals_1796469962984.jpg"
    },
    {
      slug: "class-3-multiplication-time",
      title: "Class 3 \xB7 Multiplication Arrays & Time",
      description: "Understand multiplication visually through arrays, equal sharing, and interactive clock puzzles.",
      grade: 3,
      curriculumId: cbse.id,
      thumb: "/src/assets/images/class_early_visuals_1796469962984.jpg"
    },
    {
      slug: "class-4-factors-perimeter",
      title: "Class 4 \xB7 Factors, Multiples & Perimeter",
      description: "Solve area and perimeter grids, factor trees, and symmetry challenges mid-lesson.",
      grade: 4,
      curriculumId: cbse.id,
      thumb: "/src/assets/images/class_middle_puzzles_1796469964022.jpg"
    },
    {
      slug: "class-5-decimals-percentages",
      title: "Class 5 \xB7 Decimals, Percentages & Volume",
      description: "Connect fraction bars to decimal grids and real-world percentage word problems.",
      grade: 5,
      curriculumId: kerala.id,
      thumb: "/src/assets/images/class_middle_puzzles_1796469964022.jpg"
    },
    {
      slug: "class-6-fractions-mastery",
      title: "Class 6 \xB7 Fractions, Ratios & Integers",
      description: "Our flagship interactive course. Master proper, improper, and equivalent fractions with 5 live timestamp checkpoints.",
      grade: 6,
      curriculumId: cbse.id,
      thumb: "/src/assets/images/instructor_math_studio_1796469964825.jpg"
    },
    {
      slug: "class-7-triangles-equations",
      title: "Class 7 \xB7 Simple Equations & Triangle Congruence",
      description: "Balance algebraic scales visually and test ASA/SAS triangle properties directly in the video player.",
      grade: 7,
      curriculumId: cbse.id,
      thumb: "/src/assets/images/class_middle_puzzles_1796469964022.jpg"
    },
    {
      slug: "class-8-linear-quadrilaterals",
      title: "Class 8 \xB7 Linear Equations & Mensuration",
      description: "Master algebraic identities, quadrilateral angle theorems, and surface area problems.",
      grade: 8,
      curriculumId: icse.id,
      thumb: "/src/assets/images/class_senior_geometry_1796469965030.jpg"
    },
    {
      slug: "class-9-polynomials-coordinate",
      title: "Class 9 \xB7 Polynomials & Coordinate Geometry",
      description: "Plot Cartesian equations, factorize polynomials, and verify circle theorems interactively.",
      grade: 9,
      curriculumId: cbse.id,
      thumb: "/src/assets/images/class_senior_geometry_1796469965030.jpg"
    },
    {
      slug: "class-10-quadratic-trigonometry",
      title: "Class 10 \xB7 Quadratic Equations & Trigonometry",
      description: "Board-exam mastery with interactive parabola roots, trigonometric ratios, and proof challenges.",
      grade: 10,
      curriculumId: cbse.id,
      thumb: "/src/assets/images/class_senior_geometry_1796469965030.jpg"
    }
  ];
  const insertedCourses = await db.insert(courses).values(
    courseSpecs.map((spec, idx) => ({
      slug: spec.slug,
      title: spec.title,
      description: spec.description,
      curriculumId: spec.curriculumId,
      classId: classByGrade.get(spec.grade).id,
      subjectId: mathSubject.id,
      thumbnailUrl: spec.thumb,
      isPublished: true,
      isFreeDemo: false,
      sortOrder: idx + 1
    }))
  ).returning();
  const courseBySlug = new Map(insertedCourses.map((c) => [c.slug, c]));
  const fractionsCourse = courseBySlug.get("class-6-fractions-mastery");
  const class2Course = courseBySlug.get("class-2-numbers-shapes");
  const class10Course = courseBySlug.get("class-10-quadratic-trigonometry");
  await db.insert(teacherAssignments).values({
    teacherId: priyaTeacher.id,
    courseId: fractionsCourse.id,
    classId: classByGrade.get(6).id
  });
  const [fracCh1, fracCh2, c2Ch1, c10Ch1] = await db.insert(chapters).values([
    {
      courseId: fractionsCourse.id,
      title: "Chapter 1: Understanding & Comparing Fractions",
      description: "Visualizing parts of a whole, proper vs improper fractions, and equivalent fraction models.",
      sortOrder: 1
    },
    {
      courseId: fractionsCourse.id,
      title: "Chapter 2: Operations with Unlike Fractions",
      description: "Finding common denominators, adding fractions, and solving real-world sharing problems.",
      sortOrder: 2
    },
    {
      courseId: class2Course.id,
      title: "Chapter 1: Number Line Jumps & Ordering",
      description: "Visual counting on a 0\u201320 number line and comparing 2-digit numbers.",
      sortOrder: 1
    },
    {
      courseId: class10Course.id,
      title: "Chapter 1: Quadratic Roots & Right Triangles",
      description: "Connecting discriminant behavior to parabola intercepts and trigonometric ratios.",
      sortOrder: 1
    }
  ]).returning();
  for (const c of insertedCourses) {
    if (![fractionsCourse.id, class2Course.id, class10Course.id].includes(c.id)) {
      const [ch] = await db.insert(chapters).values({
        courseId: c.id,
        title: `Chapter 1: Core Foundations`,
        description: `Interactive visual introduction for ${c.title}.`,
        sortOrder: 1
      }).returning();
      const [lsn] = await db.insert(lessons).values({
        chapterId: ch.id,
        title: `Lesson 1: Concept Discovery & Guided Practice`,
        summary: `Interactive recorded walkthrough with mid-video checkpoints.`,
        durationSeconds: 45,
        isFreePreview: false,
        sortOrder: 1
      }).returning();
      await db.insert(videos).values({
        lessonId: lsn.id,
        title: `${c.title} \u2014 Studio Lesson`,
        description: c.description,
        provider: "html5_local",
        videoUrl: "/videos/fractions-lesson.mp4",
        thumbnailUrl: c.thumbnailUrl,
        durationSeconds: 45
      });
    }
  }
  const [fracLesson1, fracLesson2, c2Lesson1, c10Lesson1] = await db.insert(lessons).values([
    {
      chapterId: fracCh1.id,
      title: "Lesson 1: Visual Fractions & Equivalents",
      summary: "Pause at 5 interactive checkpoints: MCQ, Drag & Drop sorting, Fill in the Blanks, Matching Pairs, and a Pizza Challenge.",
      durationSeconds: 45,
      isFreePreview: false,
      sortOrder: 1
    },
    {
      chapterId: fracCh2.id,
      title: "Lesson 2: Adding Unlike Fractions",
      summary: "Practice arranging fractions in order and locating sums on the number line.",
      durationSeconds: 45,
      isFreePreview: false,
      sortOrder: 1
    },
    {
      chapterId: c2Ch1.id,
      title: "Lesson 1: Number Line Explorer (0\u201310)",
      summary: "Jump along the number line and arrange numbers from smallest to largest.",
      durationSeconds: 30,
      isFreePreview: false,
      sortOrder: 1
    },
    {
      chapterId: c10Ch1.id,
      title: "Lesson 1: Parabolas & Triangle Ratios",
      summary: "Analyze quadratic roots with a maths puzzle and verify right-triangle geometry.",
      durationSeconds: 45,
      isFreePreview: false,
      sortOrder: 1
    }
  ]).returning();
  const [fracVid1, fracVid2, c2Vid1, c10Vid1] = await db.insert(videos).values([
    {
      lessonId: fracLesson1.id,
      title: "Class 6 \u2014 Understanding & Comparing Fractions",
      description: "Recorded lightboard lesson with 5 interactive timestamp activities.",
      provider: "html5_local",
      videoUrl: "/videos/fractions-lesson.mp4",
      thumbnailUrl: "/src/assets/images/instructor_math_studio_1796469964825.jpg",
      durationSeconds: 45
    },
    {
      lessonId: fracLesson2.id,
      title: "Class 6 \u2014 Adding Unlike Fractions",
      description: "Step-by-step LCM method with interactive ordering and number line check.",
      provider: "html5_local",
      videoUrl: "/videos/fractions-lesson.mp4",
      thumbnailUrl: "/src/assets/images/class_middle_puzzles_1796469964022.jpg",
      durationSeconds: 45
    },
    {
      lessonId: c2Lesson1.id,
      title: "Class 2 \u2014 Number Line & Ordering",
      description: "Friendly visual counting blocks and number line jumps.",
      provider: "html5_local",
      videoUrl: "/videos/numbers-lesson.mp4",
      thumbnailUrl: "/src/assets/images/class_early_visuals_1796469962984.jpg",
      durationSeconds: 30
    },
    {
      lessonId: c10Lesson1.id,
      title: "Class 10 \u2014 Quadratic Roots & Geometry",
      description: "Board-level visual proof and equation puzzle.",
      provider: "html5_local",
      videoUrl: "/videos/quadratic-lesson.mp4",
      thumbnailUrl: "/src/assets/images/class_senior_geometry_1796469965030.jpg",
      durationSeconds: 45
    }
  ]).returning();
  const [
    actMcq,
    actDragDrop,
    actFillBlanks,
    actMatching,
    actMiniChallenge,
    actArrange,
    actNumberLine,
    actTrueFalse,
    actGeometry,
    actMathPuzzle
  ] = await db.insert(activities).values([
    {
      title: "Identify the Shaded Fraction",
      activityType: "mcq",
      instructions: "Choose the single best fraction that matches the shaded pizza.",
      question: "A circular pizza is cut into 8 equal slices. Aarav eats 3 slices. What fraction of the pizza did he eat?",
      config: { visualDiagram: "fraction_circle", numerator: 3, denominator: 8 },
      correctAnswer: "b",
      explanation: "The denominator (8) shows total equal slices, and the numerator (3) shows slices eaten: 3/8.",
      hint: "Count how many total equal pieces the whole pizza has for the bottom number.",
      difficulty: "easy",
      points: 25,
      maxRetries: 2,
      subjectId: mathSubject.id,
      classId: classByGrade.get(6).id,
      createdBy: adminUser.id
    },
    {
      title: "Sort Proper vs Improper Fractions",
      activityType: "drag_drop",
      instructions: "Place each fraction card into either the Proper Fraction or Improper Fraction bucket.",
      question: "Classify these four fractions by comparing numerator and denominator:",
      config: {
        buckets: [
          { id: "proper", label: "Proper (Numerator < Denominator)" },
          { id: "improper", label: "Improper (Numerator \u2265 Denominator)" }
        ],
        items: ["2/5", "7/4", "3/8", "9/5"]
      },
      correctAnswer: { proper: ["2/5", "3/8"], improper: ["7/4", "9/5"] },
      explanation: "2/5 and 3/8 are less than 1 (proper), while 7/4 and 9/5 have numerators larger than their denominators (improper).",
      hint: "Check if the top number is smaller than the bottom number.",
      difficulty: "medium",
      points: 35,
      maxRetries: 2,
      subjectId: mathSubject.id,
      classId: classByGrade.get(6).id,
      createdBy: adminUser.id
    },
    {
      title: "Equivalent Fraction Missing Numerator",
      activityType: "fill_blanks",
      instructions: "Type the missing whole number in the blank.",
      question: "Make these fractions equivalent: 3/4 = [ ? ] / 12",
      config: { prefix: "3 / 4  =  ", suffix: " / 12", placeholder: "?" },
      correctAnswer: "9",
      explanation: "Since 4 \xD7 3 = 12, multiply the numerator by 3 as well: 3 \xD7 3 = 9, so 3/4 = 9/12.",
      hint: "What did we multiply 4 by to get 12? Multiply the top number by the same factor.",
      difficulty: "medium",
      points: 30,
      maxRetries: 2,
      subjectId: mathSubject.id,
      classId: classByGrade.get(6).id,
      createdBy: adminUser.id
    },
    {
      title: "Match Fractions to Decimal Values",
      activityType: "matching_pairs",
      instructions: "Pair each fraction on the left with its matching decimal value on the right.",
      question: "Connect the equivalent fraction and decimal representations:",
      config: {
        leftItems: ["1/2", "1/4", "3/4"],
        rightItems: ["0.75", "0.5", "0.25"]
      },
      correctAnswer: { "1/2": "0.5", "1/4": "0.25", "3/4": "0.75" },
      explanation: "1 \xF7 2 = 0.5, 1 \xF7 4 = 0.25, and three quarters equals 0.75.",
      hint: "Think of 1 whole as 100 paise: half is 50 paise (0.50).",
      difficulty: "medium",
      points: 30,
      maxRetries: 2,
      subjectId: mathSubject.id,
      classId: classByGrade.get(6).id,
      createdBy: adminUser.id
    },
    {
      title: "Mini Maths Challenge: Ribbon Sharing",
      activityType: "mini_challenge",
      instructions: "Solve this quick word problem before the timer finishes.",
      question: "Meera has 3/4 meter of ribbon and uses 1/2 meter for a craft. How much ribbon remains?",
      config: {
        choices: [
          { key: "a", label: "1/4 meter" },
          { key: "b", label: "2/2 meter" },
          { key: "c", label: "1/2 meter" },
          { key: "d", label: "2/6 meter" }
        ]
      },
      correctAnswer: "a",
      explanation: "Convert 1/2 to 2/4. Then 3/4 \u2212 2/4 = 1/4 meter remaining.",
      hint: "Rewrite 1/2 with denominator 4 before subtracting.",
      difficulty: "medium",
      points: 40,
      maxRetries: 2,
      timeLimitSeconds: 45,
      subjectId: mathSubject.id,
      classId: classByGrade.get(6).id,
      createdBy: adminUser.id
    },
    {
      title: "Order Fractions Smallest to Largest",
      activityType: "arrange_order",
      instructions: "Arrange the fractions from smallest to largest using the up/down arrows.",
      question: "Put these fractions in ascending order:",
      config: { initialItems: ["3/4", "1/4", "1/2"] },
      correctAnswer: ["1/4", "1/2", "3/4"],
      explanation: "Since 1/2 = 2/4, the ascending order is 1/4 < 2/4 < 3/4.",
      hint: "Convert 1/2 into fourths to compare all three easily.",
      difficulty: "easy",
      points: 25,
      maxRetries: 2,
      subjectId: mathSubject.id,
      classId: classByGrade.get(6).id,
      createdBy: adminUser.id
    },
    {
      title: "Locate 7 on the Number Line",
      activityType: "number_line",
      instructions: "Move the marker to place the dot accurately at 7.",
      question: "Diya starts at 4 and jumps 3 steps forward. Where does she land on the number line?",
      config: { min: 0, max: 10, step: 0.5, tolerance: 0.25 },
      correctAnswer: 7,
      explanation: "Starting at 4 and adding 3 forward jumps lands exactly on 7.",
      hint: "Count 3 steps to the right from 4: 5, 6, 7.",
      difficulty: "easy",
      points: 20,
      maxRetries: 2,
      subjectId: mathSubject.id,
      classId: classByGrade.get(2).id,
      createdBy: adminUser.id
    },
    {
      title: "True or False: Even + Even Sum",
      activityType: "true_false",
      instructions: "Decide whether this mathematical statement is always True or False.",
      question: "The sum of any two even whole numbers is always an even number.",
      config: {},
      correctAnswer: "true",
      explanation: "Every even number is a multiple of 2, so adding two multiples of 2 always gives another multiple of 2.",
      hint: "Try testing 2 + 4 and 6 + 8.",
      difficulty: "easy",
      points: 20,
      maxRetries: 1,
      subjectId: mathSubject.id,
      classId: classByGrade.get(2).id,
      createdBy: adminUser.id
    },
    {
      title: "Interactive Geometry: Right-Triangle Hypotenuse",
      activityType: "interactive_geometry",
      instructions: "Inspect the interactive right triangle and pick the side that is the hypotenuse.",
      question: "In right triangle ABC with right angle at B (AB = 3 cm, BC = 4 cm), which side is the hypotenuse and what is its length?",
      config: {
        shape: "right_triangle",
        sides: [
          { key: "AB", label: "Side AB (3 cm)" },
          { key: "BC", label: "Side BC (4 cm)" },
          { key: "AC", label: "Side AC (5 cm)" }
        ]
      },
      correctAnswer: "AC",
      explanation: "The hypotenuse is always opposite the 90\xB0 angle (B), which is side AC. By Pythagoras: \u221A(3\xB2 + 4\xB2) = 5 cm.",
      hint: "Look directly across from the 90\xB0 square corner at B.",
      difficulty: "medium",
      points: 35,
      maxRetries: 2,
      subjectId: mathSubject.id,
      classId: classByGrade.get(10).id,
      createdBy: adminUser.id
    },
    {
      title: "Maths Puzzle: Quadratic Sum & Product",
      activityType: "math_puzzle",
      instructions: "Find the positive root value that completes the puzzle.",
      question: "For x\xB2 \u2212 5x + 6 = 0, the roots sum to 5 and multiply to 6. If one root is 2, what is the other root?",
      config: { promptLabel: "Second root x =" },
      correctAnswer: "3",
      explanation: "2 + 3 = 5 and 2 \xD7 3 = 6, so the quadratic factors as (x \u2212 2)(x \u2212 3) = 0, giving x = 3.",
      hint: "Which number added to 2 gives 5 and multiplied by 2 gives 6?",
      difficulty: "medium",
      points: 35,
      maxRetries: 2,
      subjectId: mathSubject.id,
      classId: classByGrade.get(10).id,
      createdBy: adminUser.id
    }
  ]).returning();
  await db.insert(activityOptions).values([
    { activityId: actMcq.id, optionKey: "a", label: "5/8 of the pizza", isCorrect: false, sortOrder: 1 },
    { activityId: actMcq.id, optionKey: "b", label: "3/8 of the pizza", isCorrect: true, sortOrder: 2 },
    { activityId: actMcq.id, optionKey: "c", label: "8/3 of the pizza", isCorrect: false, sortOrder: 3 },
    { activityId: actMcq.id, optionKey: "d", label: "3/5 of the pizza", isCorrect: false, sortOrder: 4 }
  ]);
  await db.insert(videoInteractions).values([
    {
      lessonId: fracLesson1.id,
      videoId: fracVid1.id,
      activityId: actMcq.id,
      timestampSeconds: 5,
      isRequired: true,
      resumeMode: "explicit_continue",
      preventForwardSeek: true,
      sortOrder: 1
    },
    {
      lessonId: fracLesson1.id,
      videoId: fracVid1.id,
      activityId: actDragDrop.id,
      timestampSeconds: 12,
      isRequired: true,
      resumeMode: "explicit_continue",
      preventForwardSeek: true,
      sortOrder: 2
    },
    {
      lessonId: fracLesson1.id,
      videoId: fracVid1.id,
      activityId: actFillBlanks.id,
      timestampSeconds: 20,
      isRequired: true,
      resumeMode: "explicit_continue",
      preventForwardSeek: true,
      sortOrder: 3
    },
    {
      lessonId: fracLesson1.id,
      videoId: fracVid1.id,
      activityId: actMatching.id,
      timestampSeconds: 28,
      isRequired: true,
      resumeMode: "explicit_continue",
      preventForwardSeek: true,
      sortOrder: 4
    },
    {
      lessonId: fracLesson1.id,
      videoId: fracVid1.id,
      activityId: actMiniChallenge.id,
      timestampSeconds: 36,
      isRequired: true,
      resumeMode: "explicit_continue",
      preventForwardSeek: true,
      sortOrder: 5
    },
    {
      lessonId: fracLesson2.id,
      videoId: fracVid2.id,
      activityId: actArrange.id,
      timestampSeconds: 6,
      isRequired: true,
      resumeMode: "explicit_continue",
      preventForwardSeek: true,
      sortOrder: 1
    },
    {
      lessonId: fracLesson2.id,
      videoId: fracVid2.id,
      activityId: actFillBlanks.id,
      timestampSeconds: 18,
      isRequired: true,
      resumeMode: "explicit_continue",
      preventForwardSeek: true,
      sortOrder: 2
    },
    {
      lessonId: c2Lesson1.id,
      videoId: c2Vid1.id,
      activityId: actNumberLine.id,
      timestampSeconds: 5,
      isRequired: true,
      resumeMode: "explicit_continue",
      preventForwardSeek: true,
      sortOrder: 1
    },
    {
      lessonId: c2Lesson1.id,
      videoId: c2Vid1.id,
      activityId: actTrueFalse.id,
      timestampSeconds: 15,
      isRequired: true,
      resumeMode: "explicit_continue",
      preventForwardSeek: true,
      sortOrder: 2
    },
    {
      lessonId: c10Lesson1.id,
      videoId: c10Vid1.id,
      activityId: actGeometry.id,
      timestampSeconds: 6,
      isRequired: true,
      resumeMode: "explicit_continue",
      preventForwardSeek: true,
      sortOrder: 1
    },
    {
      lessonId: c10Lesson1.id,
      videoId: c10Vid1.id,
      activityId: actMathPuzzle.id,
      timestampSeconds: 18,
      isRequired: true,
      resumeMode: "explicit_continue",
      preventForwardSeek: true,
      sortOrder: 2
    }
  ]);
  await db.insert(lessonProgress).values({
    studentId: aaravStudent.id,
    lessonId: fracLesson1.id,
    lastPositionSeconds: 0,
    completedInteractionIds: [],
    completionPercent: 0,
    isCompleted: false
  });
  const [, , , achMaster] = await db.insert(achievements).values([
    {
      code: "FIRST_SPARK",
      title: "First Video Checkpoint",
      description: "Completed your first interactive activity inside a recorded lesson.",
      badgeType: "milestone",
      xpBonus: 25,
      criteria: { answersRequired: 1 }
    },
    {
      code: "FRACTION_EXPLORER",
      title: "Fraction Explorer",
      description: "Completed a full interactive lesson from start to finish.",
      badgeType: "mastery",
      xpBonus: 50,
      criteria: { lessonsRequired: 1 }
    },
    {
      code: "PRECISION_THINKER",
      title: "Precision Thinker",
      description: "Solved 5 activities correctly across your lessons.",
      badgeType: "accuracy",
      xpBonus: 60,
      criteria: { correctAnswersRequired: 5 }
    },
    {
      code: "WEEKLY_CHAMPION",
      title: "Consistent Learner",
      description: "Maintained a 5-day learning streak without missing concept practice.",
      badgeType: "streak",
      xpBonus: 40,
      criteria: { streakDays: 5 }
    }
  ]).returning();
  await db.insert(studentAchievements).values({
    studentId: aaravStudent.id,
    achievementId: achMaster.id
  });
  await db.insert(dailyMissions).values([
    {
      title: "Solve 2 Video Checkpoints",
      description: "Answer 2 interactive activities inside any recorded lesson today.",
      targetCount: 2,
      xpReward: 40,
      missionType: "activities_completed",
      isActive: true
    },
    {
      title: "Finish 1 Interactive Lesson",
      description: "Complete an entire video lesson and all required checkpoints.",
      targetCount: 1,
      xpReward: 60,
      missionType: "lessons_watched",
      isActive: true
    },
    {
      title: "First-Try Accuracy",
      description: "Solve a checkpoint correctly on your very first attempt.",
      targetCount: 1,
      xpReward: 35,
      missionType: "perfect_answer",
      isActive: true
    }
  ]);
  await db.insert(notifications).values([
    {
      title: "Welcome to Vees Square Interactive Lessons",
      body: "Open your subscribed class lesson to experience automatic video checkpoints with instant feedback and XP.",
      targetRole: "student",
      targetClassNumber: null,
      channel: "in_app",
      createdBy: adminUser.id
    },
    {
      title: "Kerala State Syllabus & CBSE Alignment Ready",
      body: "Switch your curriculum preference anytime in your student profile settings.",
      targetRole: "student",
      targetClassNumber: null,
      channel: "in_app",
      createdBy: adminUser.id
    }
  ]);
}
async function ensureClassWiseSubscriptionsData() {
  const [allClasses, allCourses, allCurricula, allSubjects, allPlans, allProfiles, existingSubs, existingAssessments] = await Promise.all([
    db.select().from(classes),
    db.select().from(courses),
    db.select().from(curricula),
    db.select().from(subjects),
    db.select().from(plans),
    db.select().from(profiles),
    db.select().from(subscriptions),
    db.select().from(assessments)
  ]);
  const classByGrade = new Map(allClasses.map((c) => [c.gradeNumber, c]));
  const classById = new Map(allClasses.map((c) => [c.id, c]));
  await db.update(courses).set({ isFreeDemo: false }).where(ne(courses.slug, PUBLIC_SAMPLE_COURSE_SLUG));
  const paidCourseIds = allCourses.filter((c) => c.slug !== PUBLIC_SAMPLE_COURSE_SLUG).map((c) => c.id);
  if (paidCourseIds.length > 0) {
    const paidChapters = await db.select().from(chapters).where(inArray(chapters.courseId, paidCourseIds));
    const paidChapterIds = paidChapters.map((ch) => ch.id);
    if (paidChapterIds.length > 0) {
      await db.update(lessons).set({ isFreePreview: false }).where(inArray(lessons.chapterId, paidChapterIds));
    }
  }
  const sampleExists = allCourses.some((c) => c.slug === PUBLIC_SAMPLE_COURSE_SLUG);
  if (!sampleExists && allClasses.length > 0 && allCurricula.length > 0 && allSubjects.length > 0) {
    const c62 = classByGrade.get(6) || allClasses[0];
    const [sampleCourse] = await db.insert(courses).values({
      slug: PUBLIC_SAMPLE_COURSE_SLUG,
      title: "Interactive Studio Sample \xB7 Understanding Fractions",
      description: "Public 45-second interactive lesson preview showcasing automatic timestamp checkpoints.",
      curriculumId: allCurricula[0].id,
      classId: c62.id,
      subjectId: allSubjects[0].id,
      thumbnailUrl: "/src/assets/images/instructor_math_studio_1796469964825.jpg",
      isPublished: false,
      // Excluded from paid Class 1-10 course catalog
      isFreeDemo: true,
      sortOrder: 99
    }).returning();
    const [sampleCh] = await db.insert(chapters).values({
      courseId: sampleCourse.id,
      title: "Sample Preview Chapter",
      description: "Public demonstration of interactive checkpoint learning.",
      sortOrder: 1
    }).returning();
    const [sampleLesson] = await db.insert(lessons).values({
      chapterId: sampleCh.id,
      title: "Interactive Preview: Visual Fractions & Equivalents",
      summary: "Try 5 automatic timestamp checkpoints right from the homepage.",
      durationSeconds: 45,
      isFreePreview: true,
      isPublished: true,
      sortOrder: 1
    }).returning();
    const [sampleVid] = await db.insert(videos).values({
      lessonId: sampleLesson.id,
      title: "Interactive Sample \u2014 Fractions",
      description: "Public studio demo lesson.",
      provider: "html5_local",
      videoUrl: "/videos/fractions-lesson.mp4",
      thumbnailUrl: "/src/assets/images/instructor_math_studio_1796469964825.jpg",
      durationSeconds: 45
    }).returning();
    const existingActs = await db.select().from(activities).limit(10);
    const desiredTitles = [
      "Identify the Shaded Fraction",
      "Sort Proper vs Improper Fractions",
      "Equivalent Fraction Missing Numerator",
      "Match Fractions to Decimal Values",
      "Mini Maths Challenge: Ribbon Sharing"
    ];
    const timestamps = [5, 12, 20, 28, 36];
    for (let idx = 0; idx < desiredTitles.length; idx++) {
      const act = existingActs.find((a) => a.title === desiredTitles[idx]) || existingActs[idx];
      if (!act) continue;
      await db.insert(videoInteractions).values({
        lessonId: sampleLesson.id,
        videoId: sampleVid.id,
        activityId: act.id,
        timestampSeconds: timestamps[idx],
        isRequired: true,
        resumeMode: "explicit_continue",
        preventForwardSeek: true,
        sortOrder: idx + 1
      });
    }
  }
  for (const prof of allProfiles) {
    if (prof.roleName === "student" && prof.classNumber && !prof.selectedClassId) {
      const cls = classByGrade.get(prof.classNumber);
      if (cls) {
        await db.update(profiles).set({ selectedClassId: cls.id }).where(eq(profiles.id, prof.id));
      }
    }
  }
  const legacyPlans = allPlans.filter((p) => !p.classId && p.isActive);
  for (const lp of legacyPlans) {
    await db.update(plans).set({ isActive: false }).where(eq(plans.id, lp.id));
  }
  const classPlanByClassId = /* @__PURE__ */ new Map();
  for (const p of allPlans) {
    if (p.classId) classPlanByClassId.set(p.classId, p);
  }
  for (const cls of allClasses) {
    const pricing = getDefaultClassPlanPricing(cls.gradeNumber);
    const classCourses = allCourses.filter(
      (c) => c.classId === cls.id && c.slug !== PUBLIC_SAMPLE_COURSE_SLUG
    );
    const existingClassPlan = classPlanByClassId.get(cls.id);
    if (!existingClassPlan) {
      const [createdPlan] = await db.insert(plans).values({
        classId: cls.id,
        code: `CLASS_${cls.gradeNumber}_PLAN`,
        name: `${cls.name} Mathematics Plan`,
        description: `Complete interactive recorded lessons, subtopics, checkpoints, and chapter assessments for ${cls.name} only.`,
        billingCycle: "monthly",
        billingInterval: "monthly",
        priceInr: pricing.monthly,
        monthlyPriceInr: pricing.monthly,
        quarterlyPriceInr: pricing.quarterly,
        annualPriceInr: pricing.annual,
        currency: "INR",
        durationDays: 30,
        trialDays: pricing.trialDays,
        allowedCourseIds: classCourses.map((c) => c.id),
        features: [
          `Full ${cls.name} Mathematics chapters & subtopics`,
          "Interactive timestamp video checkpoints & hints",
          `${cls.name} chapter assessments & mastery reports`
        ],
        isActive: true
      }).returning();
      classPlanByClassId.set(cls.id, createdPlan);
    } else if (!existingClassPlan.monthlyPriceInr) {
      await db.update(plans).set({
        monthlyPriceInr: existingClassPlan.priceInr || pricing.monthly,
        quarterlyPriceInr: existingClassPlan.quarterlyPriceInr ?? pricing.quarterly,
        annualPriceInr: existingClassPlan.annualPriceInr ?? pricing.annual,
        allowedCourseIds: classCourses.map((c) => c.id)
      }).where(eq(plans.id, existingClassPlan.id));
    }
  }
  const UNIT_TOPICS_BY_GRADE = {
    1: [
      { title: "Unit 1: Counting & Number Sense", description: "Count objects up to 100 and recognize number patterns visually.", subtopics: ["Counting Visual Blocks", "Before, After & Comparing"] },
      { title: "Unit 2: Addition & Subtraction Stories", description: "Combine and take away groups with visual manipulatives.", subtopics: ["Adding Single-Digit Numbers", "Taking Away & Number Bonds"] },
      { title: "Unit 3: Shapes & Everyday Patterns", description: "Spot circles, squares, triangles, and repeating sequences.", subtopics: ["Flat & Solid Shapes", "Repeating Shape Patterns"] }
    ],
    2: [
      { title: "Unit 1: Number Line Jumps & Ordering", description: "Visual counting on a 0\u201320 number line and comparing 2-digit numbers.", subtopics: ["Jumping Along the Number Line", "Even & Odd Number Patterns"] },
      { title: "Unit 2: Place Value & Mental Math", description: "Build tens and ones blocks and practice fast mental addition.", subtopics: ["Tens and Ones Blocks", "Two-Digit Addition Strategies"] },
      { title: "Unit 3: Measurement & Clock Reading", description: "Compare lengths, weights, and read half-hour clock faces.", subtopics: ["Measuring Length & Weight", "Telling Time on Clocks"] }
    ],
    3: [
      { title: "Unit 1: Place Value up to 1,000", description: "Read, expand, and compare 3-digit numbers using visual models.", subtopics: ["Hundreds, Tens & Ones", "Comparing & Rounding Numbers"] },
      { title: "Unit 2: Multiplication Arrays & Tables", description: "Connect repeated addition and grid arrays to multiplication.", subtopics: ["Building Multiplication Arrays", "Times Tables Mastery"] },
      { title: "Unit 3: Equal Sharing & Calendar", description: "Understand division as fair sharing and read calendar dates.", subtopics: ["Division by Equal Grouping", "Hours, Days & Calendars"] }
    ],
    4: [
      { title: "Unit 1: Factors, Multiples & Primes", description: "Discover factor pairs, common multiples, and divisibility rules.", subtopics: ["Factor Trees & Pairs", "Common Multiples & Primes"] },
      { title: "Unit 2: Fractions & Visual Equivalence", description: "Compare unit fractions and shade equivalent fraction bars.", subtopics: ["Shading Parts of a Whole", "Finding Equivalent Fractions"] },
      { title: "Unit 3: Perimeter, Area & Symmetry", description: "Measure polygon borders, square-unit areas, and mirror lines.", subtopics: ["Counting Perimeter & Area", "Lines of Symmetry"] }
    ],
    5: [
      { title: "Unit 1: Decimals & Place Value", description: "Connect tenths and hundredths grids to everyday decimal numbers.", subtopics: ["Tenths & Hundredths Grids", "Comparing & Adding Decimals"] },
      { title: "Unit 2: Fractions & Percentages", description: "Convert simple fractions into percentages with visual bars.", subtopics: ["Fraction to Percent Models", "Real-World Percentage Problems"] },
      { title: "Unit 3: Volume, Angles & Geometry", description: "Measure angles with a protractor and count unit cubes for volume.", subtopics: ["Measuring Angles & Triangles", "Counting Volume in Unit Cubes"] }
    ],
    6: [
      { title: "Chapter 1: Understanding & Comparing Fractions", description: "Visualizing parts of a whole, proper vs improper fractions, and equivalent fraction models.", subtopics: ["Core Concept Visuals", "Comparing & Ordering Fractions"] },
      { title: "Chapter 2: Operations with Unlike Fractions", description: "Finding common denominators, adding fractions, and solving real-world sharing problems.", subtopics: ["LCM & Equivalent Conversion", "Adding & Subtracting Fractions"] },
      { title: "Chapter 3: Ratios, Proportions & Integers", description: "Compare quantities using ratios and place positive and negative integers on a line.", subtopics: ["Understanding Ratios & Rates", "Integers on the Number Line"] }
    ],
    7: [
      { title: "Unit 1: Integers & Rational Operations", description: "Add, subtract, and multiply positive and negative numbers.", subtopics: ["Integer Rules on Number Lines", "Operations with Rational Numbers"] },
      { title: "Unit 2: Simple Linear Equations", description: "Balance algebraic scales visually to solve one-variable equations.", subtopics: ["Balancing Unknowns Visually", "Solving Word Problem Equations"] },
      { title: "Unit 3: Triangle Congruence & Angles", description: "Verify SSS, SAS, and ASA congruence and angle-sum properties.", subtopics: ["Parallel Lines & Transversals", "Congruence Criteria Explorer"] }
    ],
    8: [
      { title: "Unit 1: Linear Equations in One Variable", description: "Translate real-world situations into linear equations and solve step by step.", subtopics: ["Variables on Both Sides", "Applied Linear Word Problems"] },
      { title: "Unit 2: Algebraic Identities & Squares", description: "Explore square numbers, cube roots, and visual binomial identities.", subtopics: ["Visualizing (a + b)\xB2 Areas", "Factorizing Quadratic Expressions"] },
      { title: "Unit 3: Quadrilaterals & Mensuration", description: "Calculate surface area and volume of cylinders, cubes, and prisms.", subtopics: ["Polygon Angle Sums", "Surface Area & Volume Models"] }
    ],
    9: [
      { title: "Unit 1: Number Systems & Polynomials", description: "Classify irrational numbers and factorize multi-term polynomials.", subtopics: ["Laws of Exponents & Surds", "Remainder & Factor Theorems"] },
      { title: "Unit 2: Coordinate Geometry & Linear Graphs", description: "Plot Cartesian points and graph linear equations in two variables.", subtopics: ["Quadrants & Plotting Coordinates", "Graphing Two-Variable Lines"] },
      { title: "Unit 3: Circles, Triangles & Heron Formula", description: "Prove chord and arc theorems and compute triangle areas cleanly.", subtopics: ["Angle Subtended by Chords", "Heron Formula Applications"] }
    ],
    10: [
      { title: "Chapter 1: Quadratic Roots & Right Triangles", description: "Connecting discriminant behavior to parabola intercepts and trigonometric ratios.", subtopics: ["Discriminant & Parabola Roots", "Right-Triangle Ratios Intro"] },
      { title: "Unit 2: Arithmetic Progressions", description: "Identify common differences, nth terms, and sum formulas visually.", subtopics: ["Finding the nth Term of an AP", "Sum of First n Terms"] },
      { title: "Unit 3: Trigonometric Identities & Heights", description: "Apply complementary angles, fundamental identities, and elevation angles.", subtopics: ["Fundamental Trig Identities", "Heights & Distances Problems"] }
    ]
  };
  const paidCourses = allCourses.filter((c) => c.slug !== PUBLIC_SAMPLE_COURSE_SLUG);
  const allActs = await db.select().from(activities);
  for (const crs of paidCourses) {
    const cls = classById.get(crs.classId);
    const grade = cls?.gradeNumber ?? 6;
    const specs = UNIT_TOPICS_BY_GRADE[grade] || UNIT_TOPICS_BY_GRADE[6];
    let crsChapters = await db.select().from(chapters).where(eq(chapters.courseId, crs.id)).orderBy(asc(chapters.sortOrder));
    while (crsChapters.length < specs.length) {
      const nextIdx = crsChapters.length;
      const spec = specs[nextIdx];
      const [newCh] = await db.insert(chapters).values({
        courseId: crs.id,
        title: spec.title,
        description: spec.description,
        sortOrder: nextIdx + 1
      }).returning();
      crsChapters.push(newCh);
    }
    const videoUrl = grade <= 3 ? "/videos/numbers-lesson.mp4" : grade >= 8 ? "/videos/quadratic-lesson.mp4" : "/videos/fractions-lesson.mp4";
    const gradeActs = allActs.filter((a) => a.classId === crs.classId);
    const fallbackActs = gradeActs.length >= 2 ? gradeActs : allActs.slice(0, 3);
    for (let chIdx = 0; chIdx < crsChapters.length; chIdx++) {
      const ch = crsChapters[chIdx];
      const unitSpec = specs[chIdx] || specs[0];
      let chSubtopics = await db.select().from(subtopics).where(eq(subtopics.chapterId, ch.id)).orderBy(asc(subtopics.sortOrder));
      if (chSubtopics.length === 0) {
        chSubtopics = await db.insert(subtopics).values([
          {
            chapterId: ch.id,
            title: unitSpec.subtopics[0],
            description: "Visual concept explanation with interactive video checkpoints.",
            sortOrder: 1
          },
          {
            chapterId: ch.id,
            title: unitSpec.subtopics[1],
            description: "Guided problem solving and practice checkpoints.",
            sortOrder: 2
          }
        ]).returning();
      } else if (chSubtopics.length === 1) {
        const [secondSub] = await db.insert(subtopics).values({
          chapterId: ch.id,
          title: unitSpec.subtopics[1],
          description: "Guided problem solving and practice checkpoints.",
          sortOrder: 2
        }).returning();
        chSubtopics.push(secondSub);
      }
      let chLessons = await db.select().from(lessons).where(eq(lessons.chapterId, ch.id)).orderBy(asc(lessons.sortOrder));
      for (const lsn of chLessons) {
        if (!lsn.subtopicId && chSubtopics[0]) {
          await db.update(lessons).set({ subtopicId: chSubtopics[0].id }).where(eq(lessons.id, lsn.id));
          lsn.subtopicId = chSubtopics[0].id;
        }
      }
      for (let subIdx = 0; subIdx < chSubtopics.length; subIdx++) {
        const sub = chSubtopics[subIdx];
        const subLessons = chLessons.filter((l) => l.subtopicId === sub.id && l.isPublished);
        if (subLessons.length === 0) {
          const [createdLesson] = await db.insert(lessons).values({
            chapterId: ch.id,
            subtopicId: sub.id,
            title: `Lesson ${chIdx + 1}.${subIdx + 1}: ${sub.title}`,
            summary: `Interactive recorded walkthrough covering ${sub.title.toLowerCase()} with live checkpoints.`,
            durationSeconds: 45,
            isFreePreview: false,
            isPublished: true,
            sortOrder: chLessons.length + 1
          }).returning();
          chLessons.push(createdLesson);
          const [createdVideo] = await db.insert(videos).values({
            lessonId: createdLesson.id,
            title: `${cls?.name ?? "Class"} \u2014 ${sub.title}`,
            description: createdLesson.summary,
            provider: "html5_local",
            videoUrl,
            thumbnailUrl: crs.thumbnailUrl,
            durationSeconds: 45
          }).returning();
          const checkpoints = fallbackActs.slice(0, 2);
          for (let iIdx = 0; iIdx < checkpoints.length; iIdx++) {
            await db.insert(videoInteractions).values({
              lessonId: createdLesson.id,
              videoId: createdVideo.id,
              activityId: checkpoints[iIdx].id,
              timestampSeconds: iIdx === 0 ? 6 : 18,
              isRequired: true,
              resumeMode: "explicit_continue",
              preventForwardSeek: true,
              sortOrder: iIdx + 1
            });
          }
        }
      }
      const existingChAssess = existingAssessments.filter((a) => a.chapterId === ch.id);
      if (existingChAssess.length === 0) {
        const chAssessCheck = await db.select({ id: assessments.id }).from(assessments).where(eq(assessments.chapterId, ch.id)).limit(1);
        if (chAssessCheck.length === 0) {
          await db.insert(assessments).values({
            classId: crs.classId,
            chapterId: ch.id,
            title: `${cls?.name ?? "Class"} Assessment \xB7 ${ch.title}`,
            description: `Check your understanding of ${ch.title} with instant grading.`,
            passingPercent: 60,
            isPublished: true,
            questions: [
              {
                id: `q1-${grade}-${chIdx + 1}`,
                prompt: grade <= 3 ? "Which number comes right after 19?" : grade <= 6 ? "Which fraction is equivalent to 1/2?" : "If 2x + 3 = 11, what is the value of x?",
                options: grade <= 3 ? ["18", "20", "21", "29"] : grade <= 6 ? ["2/3", "3/6", "4/6", "5/8"] : ["3", "4", "5", "6"],
                correctIndex: 1,
                explanation: grade <= 3 ? "20 comes right after 19." : grade <= 6 ? "Multiplying numerator and denominator of 1/2 by 3 gives 3/6." : "Subtract 3 to get 2x = 8, so x = 4."
              },
              {
                id: `q2-${grade}-${chIdx + 1}`,
                prompt: grade <= 3 ? "How many sides does a rectangle have?" : grade <= 6 ? "In 5/8, what number is the denominator?" : "What is the sum of interior angles of any triangle?",
                options: grade <= 3 ? ["3", "4", "5", "6"] : grade <= 6 ? ["5", "8", "13", "3"] : ["90\xB0", "180\xB0", "270\xB0", "360\xB0"],
                correctIndex: 1,
                explanation: grade <= 3 ? "A rectangle has 4 sides." : grade <= 6 ? "The bottom number in a fraction is the denominator (8)." : "The interior angles of every triangle sum to 180\xB0."
              }
            ]
          });
        }
      }
    }
  }
  const aarav = allProfiles.find((p) => p.email === "aarav.class6@veessquare.edu");
  const rohan = allProfiles.find((p) => p.email === "rohan.class9@veessquare.edu");
  const c6 = classByGrade.get(6);
  const c9 = classByGrade.get(9);
  for (const sub of existingSubs) {
    const profile = allProfiles.find((p) => p.id === sub.studentId);
    const inferredGrade = profile?.classNumber ?? 6;
    const inferredClass = classByGrade.get(inferredGrade) || c6;
    const targetClassId = sub.classId || inferredClass?.id || null;
    const targetPlanId = targetClassId && classPlanByClassId.get(targetClassId)?.id || sub.planId;
    const upperStatus = sub.status === "active" || sub.status === "trialing" ? "ACTIVE" : sub.status.toUpperCase();
    if (!sub.classId || sub.status !== upperStatus || sub.planId !== targetPlanId) {
      await db.update(subscriptions).set({
        classId: targetClassId,
        planId: targetPlanId,
        status: upperStatus,
        isTrial: sub.status === "trialing",
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq(subscriptions.id, sub.id));
    }
  }
  const updatedSubs = await db.select().from(subscriptions);
  const existingPayments = await db.select().from(payments);
  if (aarav && c6 && classPlanByClassId.get(c6.id)) {
    const c6Plan = classPlanByClassId.get(c6.id);
    let aaravSub = updatedSubs.find((s) => s.studentId === aarav.id && s.classId === c6.id);
    if (!aaravSub) {
      [aaravSub] = await db.insert(subscriptions).values({
        studentId: aarav.id,
        classId: c6.id,
        planId: c6Plan.id,
        status: "ACTIVE",
        billingInterval: "monthly",
        isTrial: false,
        startsAt: /* @__PURE__ */ new Date(),
        expiresAt: new Date(Date.now() + 30 * 864e5),
        autoRenew: true
      }).returning();
    }
    const aaravPaid = existingPayments.some((p) => p.studentId === aarav.id && p.classId === c6.id);
    if (!aaravPaid) {
      const [payRow] = await db.insert(payments).values({
        studentId: aarav.id,
        planId: c6Plan.id,
        classId: c6.id,
        subscriptionId: aaravSub.id,
        billingInterval: "monthly",
        razorpayOrderId: "order_seed_class6_aarav",
        razorpayPaymentId: "pay_seed_class6_aarav",
        amountInr: c6Plan.monthlyPriceInr ?? c6Plan.priceInr,
        currency: "INR",
        status: "PAID",
        receiptNumber: "VS-C6-1001",
        verifiedAt: /* @__PURE__ */ new Date()
      }).returning();
      await db.update(subscriptions).set({ paymentId: payRow.id }).where(eq(subscriptions.id, aaravSub.id));
      await db.insert(subscriptionEvents).values({
        subscriptionId: aaravSub.id,
        eventType: "SUBSCRIPTION_ACTIVATED",
        performedBy: aarav.id,
        eventData: { className: "Class 6", amountInr: payRow.amountInr, seeded: true }
      });
    }
  }
  if (rohan && c9 && classPlanByClassId.get(c9.id)) {
    const c9Plan = classPlanByClassId.get(c9.id);
    let rohanSub = updatedSubs.find((s) => s.studentId === rohan.id && s.classId === c9.id);
    if (!rohanSub) {
      [rohanSub] = await db.insert(subscriptions).values({
        studentId: rohan.id,
        classId: c9.id,
        planId: c9Plan.id,
        status: "ACTIVE",
        billingInterval: "annual",
        isTrial: false,
        startsAt: /* @__PURE__ */ new Date(),
        expiresAt: new Date(Date.now() + 365 * 864e5),
        autoRenew: true
      }).returning();
    }
    const rohanPaid = existingPayments.some((p) => p.studentId === rohan.id && p.classId === c9.id);
    if (!rohanPaid) {
      const [payRow] = await db.insert(payments).values({
        studentId: rohan.id,
        planId: c9Plan.id,
        classId: c9.id,
        subscriptionId: rohanSub.id,
        billingInterval: "annual",
        razorpayOrderId: "order_seed_class9_rohan",
        razorpayPaymentId: "pay_seed_class9_rohan",
        amountInr: c9Plan.annualPriceInr ?? 4799,
        currency: "INR",
        status: "PAID",
        receiptNumber: "VS-C9-1002",
        verifiedAt: /* @__PURE__ */ new Date()
      }).returning();
      await db.update(subscriptions).set({ paymentId: payRow.id }).where(eq(subscriptions.id, rohanSub.id));
      await db.insert(subscriptionEvents).values({
        subscriptionId: rohanSub.id,
        eventType: "SUBSCRIPTION_ACTIVATED",
        performedBy: rohan.id,
        eventData: { className: "Class 9", amountInr: payRow.amountInr, seeded: true }
      });
    }
  }
  void isNull;
}

// src/middleware/auth.ts
import crypto from "node:crypto";
import { eq as eq2 } from "drizzle-orm";

// src/lib/firebase-admin.ts
import { initializeApp, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

// firebase-applet-config.json
var firebase_applet_config_default = {
  projectId: "modular-pursuit-jpthm",
  appId: "1:557467446886:web:9bd635a769a384b696c7a7",
  apiKey: "AIzaSyDOOzXtIcFKbY13W4hNKErdrywJM-62IjA",
  authDomain: "modular-pursuit-jpthm.firebaseapp.com",
  storageBucket: "modular-pursuit-jpthm.firebasestorage.app",
  messagingSenderId: "557467446886",
  measurementId: "",
  oAuthClientId: "557467446886-7hn0vrngnuf1sa8h01qescbvst2j2ciq.apps.googleusercontent.com",
  recaptchaSiteKey: ""
};

// src/lib/firebase-admin.ts
if (!getApps().length) {
  initializeApp({
    projectId: firebase_applet_config_default.projectId
  });
}
var adminAuth = getAuth();

// src/middleware/auth.ts
var IN_MEMORY_SESSION_SECRET = crypto.randomBytes(32).toString("hex");
function getSessionSecret() {
  return process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16 ? process.env.SESSION_SECRET : IN_MEMORY_SESSION_SECRET;
}
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifyPassword(password, storedHash) {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, "hex");
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}
function signSessionToken(payload) {
  const fullPayload = {
    ...payload,
    exp: Date.now() + 1e3 * 60 * 60 * 24 * 7
    // 7 days
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", getSessionSecret()).update(encoded).digest("base64url");
  return `vs.${encoded}.${sig}`;
}
function verifySessionToken(token) {
  if (!token.startsWith("vs.")) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  const expectedSig = crypto.createHmac("sha256", getSessionSecret()).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}
async function resolveUserFromToken(token) {
  const session = verifySessionToken(token);
  if (session) {
    const found = await db.select().from(profiles).where(eq2(profiles.id, session.profileId)).limit(1);
    return found[0] ?? null;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email || `${decoded.uid}@veessquare.local`).toLowerCase();
    const existing = await db.select().from(profiles).where(eq2(profiles.uid, decoded.uid)).limit(1);
    if (existing[0]) {
      return existing[0];
    }
    const existingByEmail = await db.select().from(profiles).where(eq2(profiles.email, email)).limit(1);
    if (existingByEmail[0]) {
      const [updated] = await db.update(profiles).set({ uid: decoded.uid, updatedAt: /* @__PURE__ */ new Date() }).where(eq2(profiles.id, existingByEmail[0].id)).returning();
      return updated;
    }
    const isOwner = email === "vishnuprasadk85@gmail.com";
    const roleName = isOwner ? "super_admin" : "student";
    const [roleRow] = await db.select().from(roles).where(eq2(roles.name, roleName)).limit(1);
    const [created] = await db.insert(profiles).values({
      uid: decoded.uid,
      email,
      fullName: decoded.name || email.split("@")[0],
      roleId: roleRow?.id,
      roleName,
      classNumber: roleName === "student" ? 6 : null,
      ageGroup: "middle",
      parentConsent: true
    }).onConflictDoUpdate({
      target: profiles.email,
      set: { uid: decoded.uid, updatedAt: /* @__PURE__ */ new Date() }
    }).returning();
    if (created && created.roleName === "student") {
      await db.insert(studentXp).values({ studentId: created.id, totalXp: 50, currentLevel: 2, streakDays: 1 }).onConflictDoNothing();
    }
    return created;
  } catch {
    return null;
  }
}
var requireAuth = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  const token = authHeader.slice("Bearer ".length).trim();
  const profile = await resolveUserFromToken(token);
  if (!profile || !profile.isActive) {
    res.status(401).json({ error: "Invalid or expired session" });
    return;
  }
  req.userProfile = profile;
  next();
};
var optionalAuth = async (req, _res, next) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice("Bearer ".length).trim();
    const profile = await resolveUserFromToken(token);
    if (profile && profile.isActive) {
      req.userProfile = profile;
    }
  }
  next();
};
var requireRole = (allowedRoles) => {
  return (req, res, next) => {
    if (!req.userProfile) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    if (!allowedRoles.includes(req.userProfile.roleName)) {
      res.status(403).json({ error: "Insufficient permissions for this action" });
      return;
    }
    next();
  };
};
var rateBuckets = /* @__PURE__ */ new Map();
function rateLimit(maxRequests = 40, windowMs = 6e4) {
  return (req, res, next) => {
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const key = `${req.path}:${ip}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (bucket.count >= maxRequests) {
      res.status(429).json({ error: "Too many requests. Please wait a moment and try again." });
      return;
    }
    bucket.count += 1;
    next();
  };
}

// src/utils/activityValidator.ts
function normalizeString(value) {
  return String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}
function parseNumericFractionOrFloat(raw) {
  const str = String(raw ?? "").trim();
  if (!str) return null;
  if (/^-?\d+\s*\/\s*\d+$/.test(str)) {
    const [numStr, denStr] = str.split("/");
    const den = Number(denStr);
    if (den === 0) return null;
    return Number(numStr) / den;
  }
  const num = Number(str);
  return Number.isFinite(num) ? num : null;
}
function validateActivityAnswer(activity, submittedAnswer, attemptNumber, alreadyCompleted) {
  let isCorrect = false;
  const expected = activity.correctAnswer;
  switch (activity.activityType) {
    case "mcq":
    case "true_false":
    case "interactive_geometry":
    case "mini_challenge": {
      isCorrect = normalizeString(submittedAnswer) === normalizeString(expected);
      break;
    }
    case "fill_blanks":
    case "math_puzzle": {
      if (Array.isArray(expected) && Array.isArray(submittedAnswer)) {
        isCorrect = expected.length === submittedAnswer.length && expected.every((exp, i) => {
          const sub = submittedAnswer[i];
          const nExp = parseNumericFractionOrFloat(exp);
          const nSub = parseNumericFractionOrFloat(sub);
          if (nExp !== null && nSub !== null) {
            return Math.abs(nExp - nSub) < 1e-4;
          }
          return normalizeString(sub) === normalizeString(exp);
        });
      } else {
        const nExp = parseNumericFractionOrFloat(expected);
        const nSub = parseNumericFractionOrFloat(submittedAnswer);
        if (nExp !== null && nSub !== null) {
          isCorrect = Math.abs(nExp - nSub) < 1e-4;
        } else {
          isCorrect = normalizeString(submittedAnswer) === normalizeString(expected);
        }
      }
      break;
    }
    case "number_line": {
      const tolerance = Number(activity.config?.tolerance ?? 0.25);
      const nExp = parseNumericFractionOrFloat(expected);
      const nSub = parseNumericFractionOrFloat(submittedAnswer);
      isCorrect = nExp !== null && nSub !== null && Math.abs(nExp - nSub) <= tolerance;
      break;
    }
    case "arrange_order": {
      if (Array.isArray(expected) && Array.isArray(submittedAnswer)) {
        isCorrect = expected.length === submittedAnswer.length && expected.every((exp, idx) => normalizeString(submittedAnswer[idx]) === normalizeString(exp));
      }
      break;
    }
    case "drag_drop": {
      if (expected && typeof expected === "object" && !Array.isArray(expected) && submittedAnswer && typeof submittedAnswer === "object" && !Array.isArray(submittedAnswer)) {
        const expRecord = expected;
        const subRecord = submittedAnswer;
        const expKeys = Object.keys(expRecord);
        isCorrect = expKeys.length > 0 && expKeys.every((key) => {
          const expVal = expRecord[key];
          const subVal = subRecord[key];
          if (Array.isArray(expVal) && Array.isArray(subVal)) {
            const s1 = [...expVal].map(normalizeString).sort();
            const s2 = [...subVal].map(normalizeString).sort();
            return s1.length === s2.length && s1.every((v, idx) => v === s2[idx]);
          }
          return normalizeString(subVal) === normalizeString(expVal);
        });
      }
      break;
    }
    case "matching_pairs": {
      if (expected && typeof expected === "object" && submittedAnswer && typeof submittedAnswer === "object") {
        const expMap = expected;
        const subMap = submittedAnswer;
        const keys = Object.keys(expMap);
        isCorrect = keys.length > 0 && keys.every((k) => normalizeString(subMap[k]) === normalizeString(expMap[k]));
      }
      break;
    }
    default: {
      isCorrect = normalizeString(submittedAnswer) === normalizeString(expected);
    }
  }
  let xpAwarded = 0;
  if (isCorrect && !alreadyCompleted) {
    if (attemptNumber <= 1) {
      xpAwarded = activity.points;
    } else {
      xpAwarded = Math.max(5, Math.round(activity.points * 0.7));
    }
  }
  const canRetry = !isCorrect && attemptNumber <= activity.maxRetries;
  return { isCorrect, xpAwarded, canRetry };
}

// src/utils/entitlements.ts
import crypto2 from "node:crypto";
function normalizeSubscriptionStatus(status) {
  const s = String(status || "").trim().toUpperCase();
  if (s === "TRIALING" || s === "ACTIVE") return "ACTIVE";
  if (s === "EXPIRED") return "EXPIRED";
  if (s === "CANCELLED" || s === "CANCELED") return "CANCELLED";
  if (s === "REFUNDED") return "REFUNDED";
  if (s === "SUSPENDED") return "SUSPENDED";
  return "PENDING";
}
function isSubscriptionActive(sub, now = /* @__PURE__ */ new Date()) {
  if (!sub || !sub.classId) return false;
  const status = normalizeSubscriptionStatus(sub.status);
  if (status !== "ACTIVE") return false;
  const expiresMs = new Date(sub.expiresAt).getTime();
  if (!Number.isFinite(expiresMs)) return false;
  return expiresMs > now.getTime();
}
function getActiveSubscribedClassIds(subs, now = /* @__PURE__ */ new Date()) {
  const active = /* @__PURE__ */ new Set();
  for (const sub of subs) {
    if (sub.classId && isSubscriptionActive(sub, now)) {
      active.add(sub.classId);
    }
  }
  return active;
}
function hasClassEntitlement(params) {
  const { roleName, subscriptions: subscriptions2, targetClassId, isPublicSample = false, now = /* @__PURE__ */ new Date() } = params;
  if (isPublicSample) {
    return { allowed: true };
  }
  if (roleName === "super_admin" || roleName === "teacher") {
    return { allowed: true };
  }
  if (roleName !== "student" && roleName !== "parent") {
    return { allowed: false, reason: "Unauthorized role." };
  }
  const matchingForClass = subscriptions2.filter((s) => s.classId === targetClassId);
  if (matchingForClass.some((s) => isSubscriptionActive(s, now))) {
    return { allowed: true };
  }
  const hasExpiredForClass = matchingForClass.some(
    (s) => normalizeSubscriptionStatus(s.status) === "EXPIRED" || normalizeSubscriptionStatus(s.status) === "ACTIVE" && new Date(s.expiresAt).getTime() <= now.getTime()
  );
  if (hasExpiredForClass) {
    return {
      allowed: false,
      reason: "Your subscription for this class has expired. Please renew to restore access."
    };
  }
  const hasSuspendedOrCancelled = matchingForClass.some(
    (s) => ["SUSPENDED", "CANCELLED", "REFUNDED"].includes(normalizeSubscriptionStatus(s.status))
  );
  if (hasSuspendedOrCancelled) {
    return {
      allowed: false,
      reason: "Your subscription for this class is not active. Please subscribe or contact support."
    };
  }
  return {
    allowed: false,
    reason: "An active subscription for this specific class is required to access this content."
  };
}
function resolvePlanPricing(plan, billingInterval) {
  if (!plan.isActive) {
    throw new Error("Selected subscription plan is currently inactive.");
  }
  const interval = String(billingInterval || "monthly").toLowerCase();
  if (interval === "trial") {
    if (!plan.trialDays || plan.trialDays <= 0) {
      throw new Error("Free trial is not available for this class plan.");
    }
    return {
      billingInterval: "trial",
      amountInr: 0,
      durationDays: plan.trialDays,
      isTrial: true
    };
  }
  if (interval === "quarterly") {
    if (plan.quarterlyPriceInr === null || plan.quarterlyPriceInr === void 0 || plan.quarterlyPriceInr <= 0) {
      throw new Error("Quarterly billing is not configured for this class.");
    }
    return {
      billingInterval: "quarterly",
      amountInr: plan.quarterlyPriceInr,
      durationDays: 90,
      isTrial: false
    };
  }
  if (interval === "annual") {
    if (plan.annualPriceInr === null || plan.annualPriceInr === void 0 || plan.annualPriceInr <= 0) {
      throw new Error("Annual billing is not configured for this class.");
    }
    return {
      billingInterval: "annual",
      amountInr: plan.annualPriceInr,
      durationDays: 365,
      isTrial: false
    };
  }
  const monthlyAmount = plan.monthlyPriceInr ?? plan.priceInr;
  if (monthlyAmount <= 0) {
    throw new Error("Monthly pricing is not configured for this class.");
  }
  return {
    billingInterval: "monthly",
    amountInr: monthlyAmount,
    durationDays: plan.durationDays > 0 && plan.durationDays <= 45 ? plan.durationDays : 30,
    isTrial: false
  };
}
function isExpiringSoon(expiresAt, now = /* @__PURE__ */ new Date(), withinDays = 5) {
  const diffMs = new Date(expiresAt).getTime() - now.getTime();
  return diffMs > 0 && diffMs <= withinDays * 864e5;
}
function signPlaybackToken(payload, secret, ttlMs = 15 * 6e4) {
  const full = {
    ...payload,
    exp: Date.now() + ttlMs
  };
  const encoded = Buffer.from(JSON.stringify(full), "utf8").toString("base64url");
  const sig = crypto2.createHmac("sha256", secret).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}
function verifyPlaybackToken(token, secret, expectedLessonId) {
  const parts = String(token || "").split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto2.createHmac("sha256", secret).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto2.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!decoded.exp || Date.now() > decoded.exp) return null;
    if (decoded.lessonId !== expectedLessonId) return null;
    return decoded;
  } catch {
    return null;
  }
}

// src/utils/razorpay.ts
import crypto3 from "node:crypto";
var EPHEMERAL_DEV_KEY_SECRET = crypto3.randomBytes(24).toString("hex");
var EPHEMERAL_DEV_WEBHOOK_SECRET = crypto3.randomBytes(24).toString("hex");
function getRazorpayConfig() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (keyId && keySecret) {
    return {
      mode: "live",
      keyId,
      keySecret,
      webhookSecret: webhookSecret || keySecret
    };
  }
  return {
    mode: "development_sandbox",
    keyId: "rzp_test_sandbox_dev",
    keySecret: process.env.RAZORPAY_SANDBOX_SECRET?.trim() || EPHEMERAL_DEV_KEY_SECRET,
    webhookSecret: webhookSecret || EPHEMERAL_DEV_WEBHOOK_SECRET
  };
}
function computeRazorpayPaymentSignature(orderId, paymentId, secret) {
  return crypto3.createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
}
function verifyRazorpayPaymentSignature(orderId, paymentId, signature, secret) {
  if (!orderId || !paymentId || !signature || !secret) return false;
  const expected = computeRazorpayPaymentSignature(orderId, paymentId, secret);
  const sigBuf = Buffer.from(signature, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return false;
  return crypto3.timingSafeEqual(sigBuf, expBuf);
}
function computeRazorpayWebhookSignature(rawPayload, webhookSecret) {
  return crypto3.createHmac("sha256", webhookSecret).update(rawPayload).digest("hex");
}
function verifyRazorpayWebhookSignature(rawPayload, signature, webhookSecret) {
  if (!signature || !webhookSecret) return false;
  const expected = computeRazorpayWebhookSignature(rawPayload, webhookSecret);
  const sigBuf = Buffer.from(signature, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return false;
  return crypto3.timingSafeEqual(sigBuf, expBuf);
}

// src/utils/subscriptionLifecycle.ts
import { and as and2, desc, eq as eq3, inArray as inArray2, isNotNull, lte } from "drizzle-orm";
var PUBLIC_SAMPLE_COURSE_SLUG2 = "sample-interactive-preview";
async function recordSubscriptionEvent(params) {
  await db.insert(subscriptionEvents).values({
    subscriptionId: params.subscriptionId,
    eventType: params.eventType,
    performedBy: params.performedBy ?? null,
    eventData: params.eventData ?? {}
  });
  await db.insert(auditLogs).values({
    actorId: params.performedBy ?? null,
    action: params.eventType,
    entityType: "subscription",
    entityId: params.subscriptionId,
    details: params.eventData ?? {}
  }).catch(() => {
  });
}
async function createUserNotification(params) {
  const {
    targetProfileId,
    targetRole = "student",
    targetClassNumber = null,
    title,
    body,
    channel = "in_app",
    createdBy = null,
    notifyLinkedParents = true
  } = params;
  await db.insert(notifications).values({
    targetProfileId,
    targetRole,
    targetClassNumber,
    title,
    body,
    channel,
    createdBy
  });
  if (notifyLinkedParents && targetRole === "student") {
    const parentLinks = await db.select().from(parentStudentLinks).where(eq3(parentStudentLinks.studentId, targetProfileId));
    for (const link of parentLinks) {
      await db.insert(notifications).values({
        targetProfileId: link.parentId,
        targetRole: "parent",
        targetClassNumber,
        title,
        body,
        channel,
        createdBy
      });
    }
  }
}
async function syncExpiredSubscriptions(studentId) {
  const now = /* @__PURE__ */ new Date();
  const baseCond = and2(
    inArray2(subscriptions.status, ["ACTIVE", "active", "trialing"]),
    lte(subscriptions.expiresAt, now),
    isNotNull(subscriptions.classId)
  );
  const whereClause = studentId ? and2(baseCond, eq3(subscriptions.studentId, studentId)) : baseCond;
  const expiredRows = await db.select().from(subscriptions).where(whereClause);
  if (expiredRows.length === 0) return 0;
  const classIds = Array.from(
    new Set(expiredRows.map((r) => r.classId).filter((id) => Boolean(id)))
  );
  const classRows = classIds.length ? await db.select().from(classes).where(inArray2(classes.id, classIds)) : [];
  const classMap = new Map(classRows.map((c) => [c.id, c]));
  for (const sub of expiredRows) {
    await db.update(subscriptions).set({ status: "EXPIRED", updatedAt: now }).where(eq3(subscriptions.id, sub.id));
    const cls = sub.classId ? classMap.get(sub.classId) : void 0;
    await recordSubscriptionEvent({
      subscriptionId: sub.id,
      eventType: "SUBSCRIPTION_EXPIRED",
      performedBy: null,
      eventData: {
        classId: sub.classId,
        className: cls?.name ?? null,
        expiredAt: sub.expiresAt.toISOString()
      }
    });
    await createUserNotification({
      targetProfileId: sub.studentId,
      targetRole: "student",
      targetClassNumber: cls?.gradeNumber ?? null,
      title: `${cls?.name ?? "Class"} Subscription Expired`,
      body: `Your ${cls?.name ?? "Mathematics"} subscription expired on ${sub.expiresAt.toLocaleDateString("en-IN")}. Renew anytime to restore access while keeping all your learning history.`
    });
  }
  return expiredRows.length;
}
async function emitExpiringSoonReminders(studentId) {
  const now = /* @__PURE__ */ new Date();
  const whereClause = studentId ? and2(eq3(subscriptions.studentId, studentId), inArray2(subscriptions.status, ["ACTIVE", "active", "trialing"])) : inArray2(subscriptions.status, ["ACTIVE", "active", "trialing"]);
  const activeRows = await db.select().from(subscriptions).where(whereClause);
  const soonRows = activeRows.filter((s) => s.classId && isExpiringSoon(s.expiresAt, now, 5));
  if (soonRows.length === 0) return;
  const subIds = soonRows.map((s) => s.id);
  const existingEvents = await db.select().from(subscriptionEvents).where(
    and2(
      inArray2(subscriptionEvents.subscriptionId, subIds),
      eq3(subscriptionEvents.eventType, "EXPIRING_SOON_REMINDER")
    )
  );
  const alreadyNotified = new Set(existingEvents.map((e) => e.subscriptionId));
  const classIds = Array.from(new Set(soonRows.map((r) => r.classId)));
  const classRows = await db.select().from(classes).where(inArray2(classes.id, classIds));
  const classMap = new Map(classRows.map((c) => [c.id, c]));
  for (const sub of soonRows) {
    if (alreadyNotified.has(sub.id)) continue;
    const cls = sub.classId ? classMap.get(sub.classId) : void 0;
    await recordSubscriptionEvent({
      subscriptionId: sub.id,
      eventType: "EXPIRING_SOON_REMINDER",
      performedBy: null,
      eventData: { expiresAt: sub.expiresAt.toISOString() }
    });
    await createUserNotification({
      targetProfileId: sub.studentId,
      targetRole: "student",
      targetClassNumber: cls?.gradeNumber ?? null,
      title: `Renewal Reminder: ${cls?.name ?? "Class"} Expiring Soon`,
      body: `Your ${cls?.name ?? "Mathematics"} plan expires on ${sub.expiresAt.toLocaleDateString("en-IN")}. Renew now to avoid interruption.`
    });
  }
}
async function getEffectiveSubscriptionsForUser(userProfile) {
  if (userProfile.roleName === "parent") {
    const links = await db.select().from(parentStudentLinks).where(eq3(parentStudentLinks.parentId, userProfile.id));
    const childIds = links.map((l) => l.studentId);
    if (childIds.length === 0) return [];
    for (const cid of childIds) {
      await syncExpiredSubscriptions(cid);
    }
    return db.select().from(subscriptions).where(inArray2(subscriptions.studentId, childIds)).orderBy(desc(subscriptions.expiresAt));
  }
  await syncExpiredSubscriptions(userProfile.id);
  await emitExpiringSoonReminders(userProfile.id);
  return db.select().from(subscriptions).where(eq3(subscriptions.studentId, userProfile.id)).orderBy(desc(subscriptions.expiresAt));
}
async function assertClassAccessForUser(params) {
  const { userProfile, targetClassId, isPublicSample = false } = params;
  if (isPublicSample) {
    return { allowed: true, statusCode: 200 };
  }
  if (!userProfile) {
    return {
      allowed: false,
      statusCode: 401,
      reason: "Please sign in to access class lessons and activities."
    };
  }
  if (userProfile.roleName === "super_admin" || userProfile.roleName === "teacher") {
    return { allowed: true, statusCode: 200 };
  }
  const subs = await getEffectiveSubscriptionsForUser(userProfile);
  const check = hasClassEntitlement({
    roleName: userProfile.roleName,
    subscriptions: subs,
    targetClassId,
    isPublicSample: false
  });
  if (!check.allowed) {
    return {
      allowed: false,
      statusCode: 403,
      reason: check.reason || "An active subscription for this class is required."
    };
  }
  return { allowed: true, statusCode: 200 };
}
async function resolveLessonHierarchy(lessonId) {
  const [lesson] = await db.select().from(lessons).where(eq3(lessons.id, lessonId)).limit(1);
  if (!lesson) return null;
  const [chapter] = await db.select().from(chapters).where(eq3(chapters.id, lesson.chapterId)).limit(1);
  if (!chapter) return null;
  const [course] = await db.select().from(courses).where(eq3(courses.id, chapter.courseId)).limit(1);
  if (!course) return null;
  const [classInfo] = await db.select().from(classes).where(eq3(classes.id, course.classId)).limit(1);
  const [subtopic] = lesson.subtopicId ? await db.select().from(subtopics).where(eq3(subtopics.id, lesson.subtopicId)).limit(1) : [];
  return {
    lesson,
    subtopic: subtopic ?? null,
    chapter,
    course,
    classInfo: classInfo ?? null,
    isPublicSample: course.slug === PUBLIC_SAMPLE_COURSE_SLUG2
  };
}
async function resolveAssessmentHierarchy(assessmentId) {
  const [assessment] = await db.select().from(assessments).where(eq3(assessments.id, assessmentId)).limit(1);
  if (!assessment) return null;
  const [chapter] = await db.select().from(chapters).where(eq3(chapters.id, assessment.chapterId)).limit(1);
  const [classInfo] = await db.select().from(classes).where(eq3(classes.id, assessment.classId)).limit(1);
  return {
    assessment,
    chapter: chapter ?? null,
    classInfo: classInfo ?? null
  };
}
async function activatePaidSubscriptionIdempotently(params) {
  const now = /* @__PURE__ */ new Date();
  const [paymentRow] = await db.select().from(payments).where(eq3(payments.id, params.paymentId)).limit(1);
  if (!paymentRow) {
    throw new Error("Payment record not found.");
  }
  if (paymentRow.status === "PAID" && paymentRow.subscriptionId) {
    const [existingSub] = await db.select().from(subscriptions).where(eq3(subscriptions.id, paymentRow.subscriptionId)).limit(1);
    const [plan2] = await db.select().from(plans).where(eq3(plans.id, paymentRow.planId)).limit(1);
    return {
      alreadyProcessed: true,
      payment: paymentRow,
      subscription: existingSub ?? null,
      plan: plan2 ?? null
    };
  }
  const [plan] = await db.select().from(plans).where(eq3(plans.id, paymentRow.planId)).limit(1);
  if (!plan) {
    throw new Error("Subscription plan not found.");
  }
  const targetClassId = paymentRow.classId ?? plan.classId;
  if (!targetClassId) {
    throw new Error("Plan is missing its associated class.");
  }
  const [classInfo] = await db.select().from(classes).where(eq3(classes.id, targetClassId)).limit(1);
  const pricing = resolvePlanPricing(plan, paymentRow.billingInterval);
  const existingClassSubs = await db.select().from(subscriptions).where(
    and2(
      eq3(subscriptions.studentId, paymentRow.studentId),
      eq3(subscriptions.classId, targetClassId)
    )
  ).orderBy(desc(subscriptions.expiresAt));
  const activeExisting = existingClassSubs.find(
    (s) => normalizeSubscriptionStatus(s.status) === "ACTIVE" && new Date(s.expiresAt).getTime() > now.getTime()
  );
  let activeSubscription;
  let eventType = "SUBSCRIPTION_ACTIVATED";
  if (activeExisting) {
    const baseMs = Math.max(now.getTime(), new Date(activeExisting.expiresAt).getTime());
    const extendedExpiry = new Date(baseMs + pricing.durationDays * 864e5);
    const [updatedSub] = await db.update(subscriptions).set({
      planId: plan.id,
      status: "ACTIVE",
      billingInterval: pricing.billingInterval,
      isTrial: false,
      paymentId: paymentRow.id,
      expiresAt: extendedExpiry,
      updatedAt: now
    }).where(eq3(subscriptions.id, activeExisting.id)).returning();
    activeSubscription = updatedSub;
    eventType = "SUBSCRIPTION_RENEWED";
  } else {
    const expiresAt = new Date(now.getTime() + pricing.durationDays * 864e5);
    const [createdSub] = await db.insert(subscriptions).values({
      studentId: paymentRow.studentId,
      classId: targetClassId,
      planId: plan.id,
      status: "ACTIVE",
      billingInterval: pricing.billingInterval,
      isTrial: pricing.isTrial,
      isComplimentary: false,
      paymentId: paymentRow.id,
      startsAt: now,
      expiresAt,
      autoRenew: pricing.billingInterval === "monthly",
      updatedAt: now
    }).returning();
    activeSubscription = createdSub;
  }
  const [updatedPayment] = await db.update(payments).set({
    status: "PAID",
    classId: targetClassId,
    subscriptionId: activeSubscription.id,
    razorpayPaymentId: params.razorpayPaymentId ?? paymentRow.razorpayPaymentId,
    razorpaySignature: params.razorpaySignature ?? paymentRow.razorpaySignature,
    webhookEventId: params.webhookEventId ?? paymentRow.webhookEventId,
    verifiedAt: now,
    updatedAt: now
  }).where(eq3(payments.id, paymentRow.id)).returning();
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
      expiresAt: activeSubscription.expiresAt.toISOString()
    }
  });
  await createUserNotification({
    targetProfileId: paymentRow.studentId,
    targetRole: "student",
    targetClassNumber: classInfo?.gradeNumber ?? null,
    title: `${classInfo?.name ?? "Class"} Subscription Activated`,
    body: `Payment \u20B9${updatedPayment.amountInr} verified (Receipt ${updatedPayment.receiptNumber || updatedPayment.razorpayOrderId}). Your ${classInfo?.name ?? ""} Mathematics access is active until ${activeSubscription.expiresAt.toLocaleDateString("en-IN")}.`,
    createdBy: params.actorId ?? null
  });
  return {
    alreadyProcessed: false,
    payment: updatedPayment,
    subscription: activeSubscription,
    plan,
    classInfo: classInfo ?? null
  };
}

// src/utils/studentProgress.ts
function clampPercent(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}
function computeLessonStatus(input) {
  if (input.isCompleted || input.completionPercent >= 100) {
    return "Completed";
  }
  if (input.completionPercent > 0 || input.lastPositionSeconds > 0 || input.completedActivityCount > 0) {
    return "In Progress";
  }
  return "Not Started";
}
function formatLessonWithProgress(raw) {
  const completionPercent = raw.isCompleted ? 100 : clampPercent(raw.completionPercent);
  const status = computeLessonStatus({
    isCompleted: raw.isCompleted,
    completionPercent,
    lastPositionSeconds: raw.lastPositionSeconds,
    completedActivityCount: raw.completedActivityCount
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
    updatedAt: raw.updatedAt ? new Date(raw.updatedAt).toISOString() : null
  };
}
function computeSubtopicStatus(lessons2) {
  if (lessons2.length === 0) {
    return { status: "Not Started", completionPercent: 0, completedLessons: 0 };
  }
  const completedLessons = lessons2.filter((l) => l.status === "Completed").length;
  const anyStarted = lessons2.some((l) => l.status !== "Not Started");
  const totalPct = lessons2.reduce((acc, l) => acc + l.completionPercent, 0);
  const completionPercent = clampPercent(totalPct / lessons2.length);
  if (completedLessons === lessons2.length) {
    return { status: "Completed", completionPercent: 100, completedLessons };
  }
  if (anyStarted) {
    return { status: "In Progress", completionPercent, completedLessons };
  }
  return { status: "Not Started", completionPercent: 0, completedLessons: 0 };
}
function buildUnitProgress(rawUnit) {
  const sortedSubtopics = [...rawUnit.subtopics].sort((a, b) => a.sortOrder - b.sortOrder);
  const formattedLessons = [...rawUnit.lessons].sort((a, b) => a.sortOrder - b.sortOrder).map(formatLessonWithProgress);
  const subtopics2 = sortedSubtopics.map((st, idx) => {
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
      lessons: stLessons
    };
  });
  const unassignedLessons = formattedLessons.filter(
    (l) => !l.subtopicId || !sortedSubtopics.some((s) => s.id === l.subtopicId)
  );
  if (unassignedLessons.length > 0 && subtopics2.length > 0) {
    subtopics2[0] = (() => {
      const merged = [...subtopics2[0].lessons, ...unassignedLessons].sort(
        (a, b) => a.sortOrder - b.sortOrder
      );
      const agg = computeSubtopicStatus(merged);
      return {
        ...subtopics2[0],
        totalLessons: merged.length,
        completedLessons: agg.completedLessons,
        completionPercent: agg.completionPercent,
        status: agg.status,
        lessons: merged
      };
    })();
  }
  const allUnitLessons = subtopics2.flatMap((s) => s.lessons);
  const totalLessons = allUnitLessons.length;
  const completedLessons = allUnitLessons.filter((l) => l.status === "Completed").length;
  const totalSubtopics = subtopics2.length;
  const completedSubtopics = subtopics2.filter((s) => s.status === "Completed").length;
  const completionPercent = totalLessons > 0 ? clampPercent(
    allUnitLessons.reduce((sum, l) => sum + l.completionPercent, 0) / totalLessons
  ) : 0;
  let status = "Not Started";
  if (totalLessons > 0 && completedLessons === totalLessons) {
    status = "Completed";
  } else if (allUnitLessons.some((l) => l.status !== "Not Started") || subtopics2.some((s) => s.status !== "Not Started")) {
    status = "In Progress";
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
    subtopics: subtopics2,
    assessments: rawUnit.assessments
  };
}
function computeAssessmentPerformance(submissions) {
  if (submissions.length === 0) {
    return {
      attemptsCount: 0,
      passedCount: 0,
      averageScorePercent: null,
      bestScorePercent: null
    };
  }
  const sum = submissions.reduce((acc, s) => acc + clampPercent(s.scorePercent), 0);
  const best = submissions.reduce((max, s) => Math.max(max, clampPercent(s.scorePercent)), 0);
  const passedCount = submissions.filter((s) => s.passed).length;
  return {
    attemptsCount: submissions.length,
    passedCount,
    averageScorePercent: clampPercent(sum / submissions.length),
    bestScorePercent: best
  };
}
function buildOverallStudentProgress(params) {
  const { units, submissions, totalAnswersCount = 0 } = params;
  const allLessons = units.flatMap((u) => u.subtopics.flatMap((s) => s.lessons));
  const totalUnits = units.length;
  const completedUnits = units.filter((u) => u.status === "Completed").length;
  const totalSubtopics = units.reduce((acc, u) => acc + u.totalSubtopics, 0);
  const completedSubtopics = units.reduce((acc, u) => acc + u.completedSubtopics, 0);
  const totalLessons = allLessons.length;
  const completedLessons = allLessons.filter((l) => l.status === "Completed").length;
  const overallProgressPercent = totalLessons > 0 ? clampPercent(
    allLessons.reduce((acc, l) => acc + l.completionPercent, 0) / totalLessons
  ) : 0;
  const assessmentStats = computeAssessmentPerformance(submissions);
  const hasLessonActivity = allLessons.some((l) => l.status !== "Not Started");
  const hasLearningHistory = hasLessonActivity || submissions.length > 0 || totalAnswersCount > 0;
  return {
    totalUnits,
    completedUnits,
    totalSubtopics,
    completedSubtopics,
    totalLessons,
    completedLessons,
    overallProgressPercent,
    assessmentStats,
    hasLearningHistory
  };
}
function selectContinueLearningLesson(units) {
  const startedUnfinished = [];
  for (const unit of units) {
    for (const subtopic of unit.subtopics) {
      for (const lesson of subtopic.lessons) {
        if (lesson.status === "In Progress") {
          startedUnfinished.push({
            lesson,
            unit,
            subtopic,
            updatedMs: lesson.updatedAt ? new Date(lesson.updatedAt).getTime() : 0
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
      isResume: true
    };
  }
  for (const unit of units) {
    for (const subtopic of unit.subtopics) {
      const nextLesson = subtopic.lessons.find((l) => l.status === "Not Started");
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
          isResume: false
        };
      }
    }
  }
  return null;
}

// src/utils/videoEngine.ts
function getAgeBand(classNumber) {
  const grade = Number(classNumber || 6);
  if (grade <= 3) return "early";
  if (grade <= 7) return "middle";
  return "senior";
}
function calculateLevelFromXp(totalXp) {
  const safeXp = Math.max(0, Math.floor(totalXp));
  const level = Math.floor(Math.sqrt(safeXp / 50)) + 1;
  const currentLevelFloorXp = (level - 1) * (level - 1) * 50;
  const nextLevelXp = level * level * 50;
  const span = Math.max(1, nextLevelXp - currentLevelFloorXp);
  const progressPercent = Math.min(100, Math.round((safeXp - currentLevelFloorXp) / span * 100));
  const titles = [
    "Number Explorer",
    "Pattern Seeker",
    "Fraction Finder",
    "Ratio Navigator",
    "Geometry Builder",
    "Equation Solver",
    "Proof Architect",
    "Mathematics Master"
  ];
  const title = titles[Math.min(level - 1, titles.length - 1)];
  return { level, title, currentLevelFloorXp, nextLevelXp, progressPercent };
}

// server.ts
dotenv.config();
var PORT = Number(process.env.PORT || 3e3);
var IS_PROD = process.env.NODE_ENV === "production";
var ALLOW_DEMO_AUTH = process.env.ALLOW_DEMO_AUTH === "true";
function sanitizeProfile(p) {
  const { passwordHash: _removed, ...rest } = p;
  return rest;
}
async function writeAuditLog(actorId, action, entityType, entityId, details) {
  try {
    await db.insert(auditLogs).values({
      actorId,
      action,
      entityType,
      entityId,
      details: details ?? {}
    });
  } catch (err) {
    console.error("Audit log insert failed:", err);
  }
}
async function evaluateAndAwardAchievements(studentId, newTotalXp, streakDays) {
  const allAchievements = await db.select().from(achievements);
  const existingRows = await db.select().from(studentAchievements).where(eq4(studentAchievements.studentId, studentId));
  const earnedIds = new Set(existingRows.map((r) => r.achievementId));
  const answers = await db.select().from(studentAnswers).where(eq4(studentAnswers.studentId, studentId));
  const correctCount = answers.filter((a) => a.isCorrect).length;
  const completedLessons = await db.select().from(lessonProgress).where(and3(eq4(lessonProgress.studentId, studentId), eq4(lessonProgress.isCompleted, true)));
  const newlyUnlocked = [];
  let bonusXp = 0;
  for (const ach of allAchievements) {
    if (earnedIds.has(ach.id)) continue;
    const criteria = ach.criteria || {};
    let met = false;
    if (criteria.answersRequired && answers.length >= criteria.answersRequired) met = true;
    if (criteria.correctAnswersRequired && correctCount >= criteria.correctAnswersRequired) met = true;
    if (criteria.lessonsRequired && completedLessons.length >= criteria.lessonsRequired) met = true;
    if (criteria.streakDays && streakDays >= criteria.streakDays) met = true;
    if (met) {
      await db.insert(studentAchievements).values({ studentId, achievementId: ach.id }).onConflictDoNothing();
      newlyUnlocked.push(ach);
      bonusXp += ach.xpBonus;
    }
  }
  if (bonusXp > 0) {
    const updatedXp = newTotalXp + bonusXp;
    const lvl = calculateLevelFromXp(updatedXp).level;
    await db.update(studentXp).set({ totalXp: updatedXp, currentLevel: lvl, updatedAt: /* @__PURE__ */ new Date() }).where(eq4(studentXp.studentId, studentId));
  }
  return { newlyUnlocked, bonusXp };
}
async function createApp(options = {}) {
  const { attachFrontend = true } = options;
  const app = express();
  app.set("trust proxy", 1);
  app.use(
    express.json({
      limit: "2mb",
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      }
    })
  );
  app.use("/videos", (_req, res) => {
    res.status(403).json({
      error: "Direct video downloads are disabled. Please sign in and use an active class subscription."
    });
  });
  app.use("/api", async (_req, res, next) => {
    try {
      await ensureSeedData();
      next();
    } catch (err) {
      console.error("Database initialization error:", err);
      res.status(503).json({ error: "Database service is initializing. Please retry shortly." });
    }
  });
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, service: "vees-square", timestamp: (/* @__PURE__ */ new Date()).toISOString() });
  });
  app.get("/api/public/catalog", async (_req, res) => {
    try {
      const [allCurricula, allClasses, allSubjects, allCourses, allPlans, allChapters, allLessons] = await Promise.all([
        db.select().from(curricula).where(eq4(curricula.isActive, true)).orderBy(asc2(curricula.name)),
        db.select().from(classes).orderBy(asc2(classes.gradeNumber)),
        db.select().from(subjects).where(eq4(subjects.isActive, true)),
        db.select().from(courses).where(and3(eq4(courses.isPublished, true), ne2(courses.slug, PUBLIC_SAMPLE_COURSE_SLUG2))).orderBy(asc2(courses.sortOrder)),
        db.select().from(plans).where(eq4(plans.isActive, true)).orderBy(asc2(plans.priceInr)),
        db.select().from(chapters),
        db.select().from(lessons).where(eq4(lessons.isPublished, true))
      ]);
      const chapterCourseMap = new Map(allChapters.map((ch) => [ch.id, ch.courseId]));
      const courseChapterCounts = /* @__PURE__ */ new Map();
      const courseLessonCounts = /* @__PURE__ */ new Map();
      for (const ch of allChapters) {
        courseChapterCounts.set(ch.courseId, (courseChapterCounts.get(ch.courseId) || 0) + 1);
      }
      for (const lsn of allLessons) {
        const cId = chapterCourseMap.get(lsn.chapterId);
        if (cId) {
          courseLessonCounts.set(cId, (courseLessonCounts.get(cId) || 0) + 1);
        }
      }
      const classMap = new Map(allClasses.map((c) => [c.id, c]));
      const currMap = new Map(allCurricula.map((c) => [c.id, c]));
      const subMap = new Map(allSubjects.map((s) => [s.id, s]));
      const enrichedCourses = allCourses.map((course) => ({
        ...course,
        classInfo: classMap.get(course.classId) || null,
        curriculumInfo: currMap.get(course.curriculumId) || null,
        subjectInfo: subMap.get(course.subjectId) || null,
        chapterCount: courseChapterCounts.get(course.id) || 0,
        lessonCount: courseLessonCounts.get(course.id) || 0
      }));
      const enrichedPlans = allPlans.filter((p) => p.classId !== null).map((p) => ({
        ...p,
        classInfo: p.classId ? classMap.get(p.classId) || null : null
      })).sort((a, b) => (a.classInfo?.gradeNumber ?? 99) - (b.classInfo?.gradeNumber ?? 99));
      res.json({
        curricula: allCurricula,
        classes: allClasses,
        subjects: allSubjects,
        courses: enrichedCourses,
        plans: enrichedPlans
      });
    } catch (err) {
      console.error("Public catalog failed:", err);
      res.status(500).json({ error: "Unable to load course catalog right now." });
    }
  });
  app.get("/api/public/courses/:slug", async (req, res) => {
    try {
      const [course] = await db.select().from(courses).where(eq4(courses.slug, req.params.slug)).limit(1);
      if (!course || course.slug === PUBLIC_SAMPLE_COURSE_SLUG2) {
        res.status(404).json({ error: "Course not found" });
        return;
      }
      const [classInfo] = await db.select().from(classes).where(eq4(classes.id, course.classId)).limit(1);
      const [curriculumInfo] = await db.select().from(curricula).where(eq4(curricula.id, course.curriculumId)).limit(1);
      const [subjectInfo] = await db.select().from(subjects).where(eq4(subjects.id, course.subjectId)).limit(1);
      const courseChapters = await db.select().from(chapters).where(eq4(chapters.courseId, course.id)).orderBy(asc2(chapters.sortOrder));
      const chapterIds = courseChapters.map((c) => c.id);
      const [chapterLessons, chapterSubtopics] = chapterIds.length ? await Promise.all([
        db.select().from(lessons).where(inArray3(lessons.chapterId, chapterIds)).orderBy(asc2(lessons.sortOrder)),
        db.select().from(subtopics).where(inArray3(subtopics.chapterId, chapterIds)).orderBy(asc2(subtopics.sortOrder))
      ]) : [[], []];
      const lessonIds = chapterLessons.map((l) => l.id);
      const interactions = lessonIds.length ? await db.select().from(videoInteractions).where(inArray3(videoInteractions.lessonId, lessonIds)) : [];
      const interactionCountByLesson = /* @__PURE__ */ new Map();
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
          subjectInfo
        },
        chapters: courseChapters.map((ch) => ({
          ...ch,
          subtopics: chapterSubtopics.filter((s) => s.chapterId === ch.id),
          lessons: chapterLessons.filter((l) => l.chapterId === ch.id).map((l) => ({
            id: l.id,
            title: l.title,
            summary: l.summary,
            durationSeconds: l.durationSeconds,
            isFreePreview: false,
            subtopicId: l.subtopicId,
            interactionCount: interactionCountByLesson.get(l.id) || 0
          }))
        }))
      });
    } catch (err) {
      console.error("Course detail fetch failed:", err);
      res.status(500).json({ error: "Failed to load course details" });
    }
  });
  app.get("/api/public/demo-lesson", async (_req, res) => {
    try {
      const [course] = await db.select().from(courses).where(eq4(courses.slug, PUBLIC_SAMPLE_COURSE_SLUG2)).limit(1);
      if (!course) {
        res.status(404).json({ error: "Demo lesson not available" });
        return;
      }
      const [chapter] = await db.select().from(chapters).where(eq4(chapters.courseId, course.id)).orderBy(asc2(chapters.sortOrder)).limit(1);
      if (!chapter) {
        res.status(404).json({ error: "Demo chapter not available" });
        return;
      }
      const [lesson] = await db.select().from(lessons).where(eq4(lessons.chapterId, chapter.id)).orderBy(asc2(lessons.sortOrder)).limit(1);
      res.json({ lessonId: lesson.id, courseSlug: course.slug });
    } catch (err) {
      console.error("Demo lesson lookup failed:", err);
      res.status(500).json({ error: "Failed to load demo lesson" });
    }
  });
  app.post("/api/public/contact", rateLimit(15, 6e4), async (req, res) => {
    try {
      const { name, email, classInterest, message } = req.body ?? {};
      if (!name || !email || !message) {
        res.status(400).json({ error: "Name, email, and message are required." });
        return;
      }
      const emailStr = String(email).trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailStr)) {
        res.status(400).json({ error: "Please provide a valid email address." });
        return;
      }
      const [saved] = await db.insert(contactInquiries).values({
        name: String(name).trim().slice(0, 120),
        email: emailStr.slice(0, 160),
        classInterest: classInterest ? String(classInterest).slice(0, 60) : null,
        message: String(message).trim().slice(0, 2e3)
      }).returning();
      res.status(201).json({ inquiry: saved, message: "Thank you. Our academic team will reply within 24 hours." });
    } catch (err) {
      console.error("Contact form error:", err);
      res.status(500).json({ error: "Failed to submit inquiry." });
    }
  });
  app.post("/api/auth/register", rateLimit(25, 6e4), async (req, res) => {
    try {
      const {
        fullName,
        email,
        phone,
        parentContact,
        password,
        classNumber,
        curriculumId,
        parentConsent
      } = req.body ?? {};
      const cleanName = String(fullName || "").trim();
      const rawEmail = String(email || "").trim().toLowerCase();
      const cleanPhone = String(phone || "").trim();
      const cleanParentContact = String(parentContact || "").trim();
      const rawPassword = String(password || "");
      const grade = Number(classNumber || 6);
      if (cleanName.length < 2) {
        res.status(400).json({ error: "Please enter the student full name." });
        return;
      }
      if (!rawEmail && !cleanPhone) {
        res.status(400).json({ error: "Please provide an email address or phone number." });
        return;
      }
      if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
        res.status(400).json({ error: "Please enter a valid email address." });
        return;
      }
      if (cleanPhone && cleanPhone.replace(/\D/g, "").length < 8) {
        res.status(400).json({ error: "Please enter a valid phone number." });
        return;
      }
      if (rawPassword.length < 8) {
        res.status(400).json({ error: "Password must be at least 8 characters long." });
        return;
      }
      if (!Number.isInteger(grade) || grade < 1 || grade > 10) {
        res.status(400).json({ error: "Class must be between Class 1 and Class 10." });
        return;
      }
      if (!parentConsent) {
        res.status(400).json({ error: "Parent or guardian consent is required for student accounts." });
        return;
      }
      const cleanEmail = rawEmail || `phone-${cleanPhone.replace(/\D/g, "")}@student.veessquare.local`;
      const existing = await db.select().from(profiles).where(eq4(profiles.email, cleanEmail)).limit(1);
      if (existing[0]) {
        res.status(409).json({ error: "An account with this email or phone already exists." });
        return;
      }
      const [studentRole] = await db.select().from(roles).where(eq4(roles.name, "student")).limit(1);
      const [selectedCls] = await db.select().from(classes).where(eq4(classes.gradeNumber, grade)).limit(1);
      let resolvedCurrId = curriculumId;
      if (!resolvedCurrId) {
        const [defaultCurr] = await db.select().from(curricula).limit(1);
        resolvedCurrId = defaultCurr?.id;
      }
      const [created] = await db.insert(profiles).values({
        uid: `local-${crypto4.randomUUID()}`,
        email: cleanEmail,
        phone: cleanPhone || null,
        parentContact: cleanParentContact || null,
        fullName: cleanName,
        roleId: studentRole?.id,
        roleName: "student",
        classNumber: grade,
        selectedClassId: selectedCls?.id ?? null,
        curriculumId: resolvedCurrId,
        ageGroup: getAgeBand(grade),
        parentConsent: true,
        passwordHash: hashPassword(rawPassword)
      }).returning();
      await db.insert(studentXp).values({
        studentId: created.id,
        totalXp: 0,
        currentLevel: 1,
        streakDays: 1,
        lastActiveDate: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)
      });
      await createUserNotification({
        targetProfileId: created.id,
        targetRole: "student",
        targetClassNumber: grade,
        title: `Welcome to Vees Square, ${cleanName}`,
        body: `Your Class ${grade} student account is ready. Choose a Class ${grade} subscription plan to unlock lessons, activities, and assessments.`,
        notifyLinkedParents: false
      });
      const token = signSessionToken({
        profileId: created.id,
        uid: created.uid,
        email: created.email,
        roleName: created.roleName
      });
      res.status(201).json({
        token,
        profile: sanitizeProfile(created),
        nextRoute: `/subscriptions?class=${grade}`
      });
    } catch (err) {
      console.error("Register error:", err);
      res.status(500).json({ error: "Registration failed. Please try again." });
    }
  });
  app.post("/api/auth/login", rateLimit(25, 6e4), async (req, res) => {
    try {
      const { email, password } = req.body ?? {};
      const cleanEmail = String(email || "").trim().toLowerCase();
      const rawPassword = String(password || "");
      if (!cleanEmail || !rawPassword) {
        res.status(400).json({ error: "Email and password are required." });
        return;
      }
      const [found] = await db.select().from(profiles).where(eq4(profiles.email, cleanEmail)).limit(1);
      if (!found || !found.passwordHash || !verifyPassword(rawPassword, found.passwordHash)) {
        res.status(401).json({ error: "Invalid email or password." });
        return;
      }
      if (!found.isActive) {
        res.status(403).json({ error: "This account has been deactivated." });
        return;
      }
      const token = signSessionToken({
        profileId: found.id,
        uid: found.uid,
        email: found.email,
        roleName: found.roleName
      });
      res.json({ token, profile: sanitizeProfile(found) });
    } catch (err) {
      console.error("Login error:", err);
      res.status(500).json({ error: "Unable to sign in." });
    }
  });
  app.post("/api/auth/firebase", rateLimit(25, 6e4), async (req, res) => {
    try {
      const { idToken } = req.body ?? {};
      if (!idToken || typeof idToken !== "string") {
        res.status(400).json({ error: "Missing Firebase ID token." });
        return;
      }
      const profile = await resolveUserFromToken(idToken);
      if (!profile) {
        res.status(401).json({ error: "Could not verify Google sign-in token." });
        return;
      }
      const token = signSessionToken({
        profileId: profile.id,
        uid: profile.uid,
        email: profile.email,
        roleName: profile.roleName
      });
      res.json({ token, profile: sanitizeProfile(profile) });
    } catch (err) {
      console.error("Firebase auth error:", err);
      res.status(500).json({ error: "Firebase authentication failed." });
    }
  });
  app.get("/api/auth/demo-accounts", async (_req, res) => {
    if (!ALLOW_DEMO_AUTH) {
      res.json({ enabled: false, accounts: [] });
      return;
    }
    const demoRows = await db.select({
      id: profiles.id,
      email: profiles.email,
      fullName: profiles.fullName,
      roleName: profiles.roleName,
      classNumber: profiles.classNumber
    }).from(profiles).where(sql`${profiles.uid} LIKE 'demo-%'`).orderBy(asc2(profiles.roleName), asc2(profiles.classNumber));
    res.json({ enabled: true, accounts: demoRows });
  });
  app.post("/api/auth/demo-login", rateLimit(30, 6e4), async (req, res) => {
    if (!ALLOW_DEMO_AUTH) {
      res.status(403).json({ error: "Development demo login is disabled in production." });
      return;
    }
    const { email } = req.body ?? {};
    if (!email) {
      res.status(400).json({ error: "Demo account email required." });
      return;
    }
    const [found] = await db.select().from(profiles).where(and3(eq4(profiles.email, String(email).toLowerCase()), sql`${profiles.uid} LIKE 'demo-%'`)).limit(1);
    if (!found) {
      res.status(404).json({ error: "Demo account not found." });
      return;
    }
    const token = signSessionToken({
      profileId: found.id,
      uid: found.uid,
      email: found.email,
      roleName: found.roleName
    });
    res.json({ token, profile: sanitizeProfile(found), devMode: true });
  });
  app.get("/api/auth/me", requireAuth, async (req, res) => {
    res.json({ profile: sanitizeProfile(req.userProfile) });
  });
  app.patch("/api/auth/profile", requireAuth, async (req, res) => {
    try {
      const user = req.userProfile;
      const body = req.body ?? {};
      if (body.roleName !== void 0 || body.status !== void 0 || body.expiresAt !== void 0 || body.subscriptionStatus !== void 0) {
        res.status(403).json({ error: "Forbidden: cannot modify role or subscription status." });
        return;
      }
      const { fullName, phone, parentContact, classNumber, curriculumId, avatarConfig } = body;
      const updates = {
        updatedAt: /* @__PURE__ */ new Date()
      };
      if (fullName && String(fullName).trim().length >= 2) {
        updates.fullName = String(fullName).trim().slice(0, 100);
      }
      if (phone !== void 0) {
        updates.phone = phone ? String(phone).trim().slice(0, 30) : null;
      }
      if (parentContact !== void 0) {
        updates.parentContact = parentContact ? String(parentContact).trim().slice(0, 30) : null;
      }
      if (classNumber !== void 0 && classNumber !== null) {
        const grade = Number(classNumber);
        if (Number.isInteger(grade) && grade >= 1 && grade <= 10) {
          const [cls] = await db.select().from(classes).where(eq4(classes.gradeNumber, grade)).limit(1);
          updates.classNumber = grade;
          updates.selectedClassId = cls?.id ?? null;
          updates.ageGroup = getAgeBand(grade);
        }
      }
      if (curriculumId) {
        updates.curriculumId = String(curriculumId);
      }
      if (avatarConfig && typeof avatarConfig === "object") {
        const ac = avatarConfig;
        updates.avatarConfig = {
          style: String(ac.style || "owl"),
          accent: String(ac.accent || "#2563EB"),
          frame: String(ac.frame || "indigo")
        };
      }
      const [updated] = await db.update(profiles).set(updates).where(eq4(profiles.id, user.id)).returning();
      res.json({ profile: sanitizeProfile(updated) });
    } catch (err) {
      console.error("Update profile error:", err);
      res.status(500).json({ error: "Failed to update profile." });
    }
  });
  app.get("/api/courses/:courseId/chapters", requireAuth, async (req, res) => {
    try {
      const [course] = await db.select().from(courses).where(eq4(courses.id, req.params.courseId)).limit(1);
      if (!course) {
        res.status(404).json({ error: "Course not found." });
        return;
      }
      const access = await assertClassAccessForUser({
        userProfile: req.userProfile,
        targetClassId: course.classId,
        isPublicSample: course.slug === PUBLIC_SAMPLE_COURSE_SLUG2
      });
      if (!access.allowed) {
        res.status(access.statusCode).json({
          error: access.reason,
          requiresSubscription: true,
          classId: course.classId
        });
        return;
      }
      const courseChapters = await db.select().from(chapters).where(eq4(chapters.courseId, course.id)).orderBy(asc2(chapters.sortOrder));
      const chIds = courseChapters.map((c) => c.id);
      const [chSubtopics, chLessons, chAssessments] = chIds.length ? await Promise.all([
        db.select().from(subtopics).where(inArray3(subtopics.chapterId, chIds)).orderBy(asc2(subtopics.sortOrder)),
        db.select().from(lessons).where(inArray3(lessons.chapterId, chIds)).orderBy(asc2(lessons.sortOrder)),
        db.select().from(assessments).where(inArray3(assessments.chapterId, chIds))
      ]) : [[], [], []];
      res.json({
        course,
        chapters: courseChapters.map((ch) => ({
          ...ch,
          subtopics: chSubtopics.filter((s) => s.chapterId === ch.id),
          lessons: chLessons.filter((l) => l.chapterId === ch.id),
          assessments: chAssessments.filter((a) => a.chapterId === ch.id).map((a) => ({
            id: a.id,
            title: a.title,
            description: a.description,
            passingPercent: a.passingPercent,
            questionCount: a.questions.length
          }))
        }))
      });
    } catch (err) {
      console.error("Course chapters error:", err);
      res.status(500).json({ error: "Failed to load chapters." });
    }
  });
  app.get("/api/chapters/:chapterId/content", requireAuth, async (req, res) => {
    try {
      const [chapter] = await db.select().from(chapters).where(eq4(chapters.id, req.params.chapterId)).limit(1);
      if (!chapter) {
        res.status(404).json({ error: "Chapter not found." });
        return;
      }
      const [course] = await db.select().from(courses).where(eq4(courses.id, chapter.courseId)).limit(1);
      if (!course) {
        res.status(404).json({ error: "Course not found." });
        return;
      }
      const access = await assertClassAccessForUser({
        userProfile: req.userProfile,
        targetClassId: course.classId,
        isPublicSample: course.slug === PUBLIC_SAMPLE_COURSE_SLUG2
      });
      if (!access.allowed) {
        res.status(access.statusCode).json({
          error: access.reason,
          requiresSubscription: true,
          classId: course.classId
        });
        return;
      }
      const [chSubtopics, chLessons, chAssessments] = await Promise.all([
        db.select().from(subtopics).where(eq4(subtopics.chapterId, chapter.id)).orderBy(asc2(subtopics.sortOrder)),
        db.select().from(lessons).where(eq4(lessons.chapterId, chapter.id)).orderBy(asc2(lessons.sortOrder)),
        db.select().from(assessments).where(eq4(assessments.chapterId, chapter.id))
      ]);
      res.json({
        chapter,
        course,
        subtopics: chSubtopics,
        lessons: chLessons,
        assessments: chAssessments.map((a) => ({
          id: a.id,
          title: a.title,
          description: a.description,
          passingPercent: a.passingPercent,
          questionCount: a.questions.length
        }))
      });
    } catch (err) {
      console.error("Chapter content error:", err);
      res.status(500).json({ error: "Failed to load chapter content." });
    }
  });
  app.get("/api/student/units/:unitId", requireAuth, async (req, res) => {
    try {
      const user = req.userProfile;
      const [chapter] = await db.select().from(chapters).where(eq4(chapters.id, req.params.unitId)).limit(1);
      if (!chapter) {
        res.status(404).json({ error: "Unit not found." });
        return;
      }
      const [course] = await db.select().from(courses).where(eq4(courses.id, chapter.courseId)).limit(1);
      if (!course || !course.isPublished) {
        res.status(404).json({ error: "Course not found." });
        return;
      }
      const [cls] = await db.select().from(classes).where(eq4(classes.id, course.classId)).limit(1);
      const access = await assertClassAccessForUser({
        userProfile: user,
        targetClassId: course.classId,
        isPublicSample: course.slug === PUBLIC_SAMPLE_COURSE_SLUG2
      });
      if (!access.allowed) {
        res.status(access.statusCode).json({
          error: access.reason,
          requiresSubscription: true,
          classId: course.classId,
          classNumber: cls?.gradeNumber ?? null
        });
        return;
      }
      const [subj] = await db.select().from(subjects).where(eq4(subjects.id, course.subjectId)).limit(1);
      const courseChapters = await db.select().from(chapters).where(eq4(chapters.courseId, course.id)).orderBy(asc2(chapters.sortOrder));
      const unitIndex = Math.max(0, courseChapters.findIndex((c) => c.id === chapter.id));
      const [chSubtopics, chLessons, chAssessments] = await Promise.all([
        db.select().from(subtopics).where(eq4(subtopics.chapterId, chapter.id)).orderBy(asc2(subtopics.sortOrder)),
        db.select().from(lessons).where(and3(eq4(lessons.chapterId, chapter.id), eq4(lessons.isPublished, true))).orderBy(asc2(lessons.sortOrder)),
        db.select().from(assessments).where(and3(eq4(assessments.chapterId, chapter.id), eq4(assessments.isPublished, true)))
      ]);
      const lessonIds = chLessons.map((l) => l.id);
      const assessmentIds = chAssessments.map((a) => a.id);
      const [interactionsRows, progressRows, answerRows, submissionRows] = await Promise.all([
        lessonIds.length ? db.select().from(videoInteractions).where(inArray3(videoInteractions.lessonId, lessonIds)) : [],
        lessonIds.length ? db.select().from(lessonProgress).where(and3(eq4(lessonProgress.studentId, user.id), inArray3(lessonProgress.lessonId, lessonIds))) : [],
        lessonIds.length ? db.select().from(studentAnswers).where(and3(eq4(studentAnswers.studentId, user.id), inArray3(studentAnswers.lessonId, lessonIds))) : [],
        assessmentIds.length ? db.select().from(assessmentSubmissions).where(
          and3(
            eq4(assessmentSubmissions.studentId, user.id),
            inArray3(assessmentSubmissions.assessmentId, assessmentIds)
          )
        ) : []
      ]);
      const progByLesson = new Map(progressRows.map((p) => [p.lessonId, p]));
      const bestSubByAssessment = /* @__PURE__ */ new Map();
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
        className: cls?.name ?? "Class",
        gradeNumber: cls?.gradeNumber ?? 6,
        subjectId: course.subjectId,
        subjectName: subj?.name ?? "Mathematics",
        sortOrder: chapter.sortOrder,
        subtopics: chSubtopics,
        lessons: chLessons.map((l) => {
          const prog = progByLesson.get(l.id);
          const lessonInterCount = interactionsRows.filter((vi) => vi.lessonId === l.id).length;
          const completedInterIds = new Set(prog?.completedInteractionIds ?? []);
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
            updatedAt: prog?.updatedAt ?? null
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
            bestSubmission: best ? {
              scorePercent: best.scorePercent,
              passed: best.passed,
              submittedAt: best.submittedAt.toISOString()
            } : null
          };
        })
      });
      res.json({
        unit,
        course,
        classInfo: cls ?? null,
        subject: subj ?? null
      });
    } catch (err) {
      console.error("Student unit detail error:", err);
      res.status(500).json({ error: "Failed to load unit details." });
    }
  });
  app.get("/api/student/subtopics/:subtopicId", requireAuth, async (req, res) => {
    try {
      const user = req.userProfile;
      const [sub] = await db.select().from(subtopics).where(eq4(subtopics.id, req.params.subtopicId)).limit(1);
      if (!sub) {
        res.status(404).json({ error: "Subtopic not found." });
        return;
      }
      const [chapter] = await db.select().from(chapters).where(eq4(chapters.id, sub.chapterId)).limit(1);
      if (!chapter) {
        res.status(404).json({ error: "Unit not found." });
        return;
      }
      const [course] = await db.select().from(courses).where(eq4(courses.id, chapter.courseId)).limit(1);
      if (!course || !course.isPublished) {
        res.status(404).json({ error: "Course not found." });
        return;
      }
      const [cls] = await db.select().from(classes).where(eq4(classes.id, course.classId)).limit(1);
      const access = await assertClassAccessForUser({
        userProfile: user,
        targetClassId: course.classId,
        isPublicSample: course.slug === PUBLIC_SAMPLE_COURSE_SLUG2
      });
      if (!access.allowed) {
        res.status(access.statusCode).json({
          error: access.reason,
          requiresSubscription: true,
          classId: course.classId,
          classNumber: cls?.gradeNumber ?? null
        });
        return;
      }
      const [subj] = await db.select().from(subjects).where(eq4(subjects.id, course.subjectId)).limit(1);
      const [courseChapters, chSubtopics, chLessons, chAssessments] = await Promise.all([
        db.select().from(chapters).where(eq4(chapters.courseId, course.id)).orderBy(asc2(chapters.sortOrder)),
        db.select().from(subtopics).where(eq4(subtopics.chapterId, chapter.id)).orderBy(asc2(subtopics.sortOrder)),
        db.select().from(lessons).where(and3(eq4(lessons.chapterId, chapter.id), eq4(lessons.isPublished, true))).orderBy(asc2(lessons.sortOrder)),
        db.select().from(assessments).where(and3(eq4(assessments.chapterId, chapter.id), eq4(assessments.isPublished, true)))
      ]);
      const unitIndex = Math.max(0, courseChapters.findIndex((c) => c.id === chapter.id));
      const lessonIds = chLessons.map((l) => l.id);
      const assessmentIds = chAssessments.map((a) => a.id);
      const [interactionsRows, progressRows, answerRows, submissionRows] = await Promise.all([
        lessonIds.length ? db.select().from(videoInteractions).where(inArray3(videoInteractions.lessonId, lessonIds)) : [],
        lessonIds.length ? db.select().from(lessonProgress).where(and3(eq4(lessonProgress.studentId, user.id), inArray3(lessonProgress.lessonId, lessonIds))) : [],
        lessonIds.length ? db.select().from(studentAnswers).where(and3(eq4(studentAnswers.studentId, user.id), inArray3(studentAnswers.lessonId, lessonIds))) : [],
        assessmentIds.length ? db.select().from(assessmentSubmissions).where(
          and3(
            eq4(assessmentSubmissions.studentId, user.id),
            inArray3(assessmentSubmissions.assessmentId, assessmentIds)
          )
        ) : []
      ]);
      const progByLesson = new Map(progressRows.map((p) => [p.lessonId, p]));
      const bestSubByAssessment = /* @__PURE__ */ new Map();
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
        className: cls?.name ?? "Class",
        gradeNumber: cls?.gradeNumber ?? 6,
        subjectId: course.subjectId,
        subjectName: subj?.name ?? "Mathematics",
        sortOrder: chapter.sortOrder,
        subtopics: chSubtopics,
        lessons: chLessons.map((l) => {
          const prog = progByLesson.get(l.id);
          const lessonInterCount = interactionsRows.filter((vi) => vi.lessonId === l.id).length;
          const completedInterIds = new Set(prog?.completedInteractionIds ?? []);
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
            updatedAt: prog?.updatedAt ?? null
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
            bestSubmission: best ? {
              scorePercent: best.scorePercent,
              passed: best.passed,
              submittedAt: best.submittedAt.toISOString()
            } : null
          };
        })
      });
      const targetSubtopic = unit.subtopics.find((s) => s.id === sub.id);
      if (!targetSubtopic) {
        res.status(404).json({ error: "Subtopic not found inside unit." });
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
          status: unit.status
        },
        assessments: unit.assessments,
        course,
        classInfo: cls ?? null,
        subject: subj ?? null
      });
    } catch (err) {
      console.error("Student subtopic detail error:", err);
      res.status(500).json({ error: "Failed to load subtopic lessons." });
    }
  });
  app.get("/api/lessons/:lessonId/playback-token", optionalAuth, async (req, res) => {
    try {
      const hierarchy = await resolveLessonHierarchy(req.params.lessonId);
      if (!hierarchy) {
        res.status(404).json({ error: "Lesson not found." });
        return;
      }
      const access = await assertClassAccessForUser({
        userProfile: req.userProfile,
        targetClassId: hierarchy.course.classId,
        isPublicSample: hierarchy.isPublicSample
      });
      if (!access.allowed) {
        res.status(access.statusCode).json({
          error: access.reason,
          requiresSubscription: true,
          classId: hierarchy.course.classId,
          classNumber: hierarchy.classInfo?.gradeNumber ?? null
        });
        return;
      }
      const playbackToken = signPlaybackToken(
        {
          userId: req.userProfile?.id || "public-sample",
          lessonId: hierarchy.lesson.id,
          classId: hierarchy.course.classId
        },
        getSessionSecret(),
        15 * 6e4
      );
      res.json({
        token: playbackToken,
        streamUrl: `/api/videos/stream/${hierarchy.lesson.id}?token=${encodeURIComponent(playbackToken)}`,
        expiresInSeconds: 900
      });
    } catch (err) {
      console.error("Playback token error:", err);
      res.status(500).json({ error: "Unable to issue playback token." });
    }
  });
  app.get("/api/videos/stream/:lessonId", optionalAuth, async (req, res) => {
    try {
      const token = String(req.query.token || "");
      const payload = verifyPlaybackToken(token, getSessionSecret(), req.params.lessonId);
      if (!payload) {
        res.status(403).json({ error: "Invalid or expired video playback token." });
        return;
      }
      const hierarchy = await resolveLessonHierarchy(req.params.lessonId);
      if (!hierarchy) {
        res.status(404).json({ error: "Lesson not found." });
        return;
      }
      if (!hierarchy.isPublicSample) {
        if (payload.userId === "public-sample") {
          res.status(403).json({ error: "Subscription required for this class lesson." });
          return;
        }
        const [tokenUser] = await db.select().from(profiles).where(eq4(profiles.id, payload.userId)).limit(1);
        if (!tokenUser || !tokenUser.isActive) {
          res.status(403).json({ error: "Invalid playback session." });
          return;
        }
        const access = await assertClassAccessForUser({
          userProfile: tokenUser,
          targetClassId: hierarchy.course.classId,
          isPublicSample: false
        });
        if (!access.allowed) {
          res.status(403).json({ error: access.reason });
          return;
        }
      }
      const [video] = await db.select().from(videos).where(eq4(videos.lessonId, hierarchy.lesson.id)).limit(1);
      if (!video) {
        res.status(404).json({ error: "Video not found." });
        return;
      }
      const relPath = video.videoUrl.replace(/^\/+/, "");
      const filePath = path.resolve(process.cwd(), "public", relPath);
      const publicVideosDir = path.resolve(process.cwd(), "public", "videos");
      if (!filePath.startsWith(publicVideosDir) || !fs.existsSync(filePath)) {
        res.status(404).json({ error: "Video stream source unavailable." });
        return;
      }
      const stat = fs.statSync(filePath);
      const fileSize = stat.size;
      const range = req.headers.range;
      res.setHeader("Cache-Control", "private, no-store");
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Content-Type", "video/mp4");
      if (range) {
        const parts = range.replace(/bytes=/, "").split("-");
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
        if (Number.isNaN(start) || start >= fileSize || end >= fileSize) {
          res.status(416).setHeader("Content-Range", `bytes */${fileSize}`).end();
          return;
        }
        const chunkSize = end - start + 1;
        res.status(206);
        res.setHeader("Content-Range", `bytes ${start}-${end}/${fileSize}`);
        res.setHeader("Content-Length", String(chunkSize));
        fs.createReadStream(filePath, { start, end }).pipe(res);
        return;
      }
      res.setHeader("Content-Length", String(fileSize));
      fs.createReadStream(filePath).pipe(res);
    } catch (err) {
      console.error("Video stream error:", err);
      res.status(500).json({ error: "Failed to stream lesson video." });
    }
  });
  app.get("/api/lessons/:lessonId", optionalAuth, async (req, res) => {
    try {
      const hierarchy = await resolveLessonHierarchy(req.params.lessonId);
      if (!hierarchy) {
        res.status(404).json({ error: "Lesson not found" });
        return;
      }
      const { lesson, chapter, course, classInfo, isPublicSample } = hierarchy;
      const user = req.userProfile;
      const access = await assertClassAccessForUser({
        userProfile: user,
        targetClassId: course.classId,
        isPublicSample
      });
      if (!access.allowed) {
        res.status(access.statusCode).json({
          error: access.reason,
          requiresSubscription: true,
          classId: course.classId,
          classNumber: classInfo?.gradeNumber ?? null,
          className: classInfo?.name ?? null,
          courseTitle: course.title
        });
        return;
      }
      const [video] = await db.select().from(videos).where(eq4(videos.lessonId, lesson.id)).limit(1);
      const interactions = await db.select().from(videoInteractions).where(eq4(videoInteractions.lessonId, lesson.id)).orderBy(asc2(videoInteractions.timestampSeconds));
      const activityIds = interactions.map((i) => i.activityId);
      const actRows = activityIds.length ? await db.select().from(activities).where(inArray3(activities.id, activityIds)) : [];
      const optRows = activityIds.length ? await db.select().from(activityOptions).where(inArray3(activityOptions.activityId, activityIds)).orderBy(asc2(activityOptions.sortOrder)) : [];
      const isStaff = user && (user.roleName === "super_admin" || user.roleName === "teacher");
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
            options: optRows.filter((o) => o.activityId === a.id).map((o) => ({ id: o.id, optionKey: o.optionKey, label: o.label })),
            ...isStaff ? { correctAnswer: a.correctAnswer, explanation: a.explanation } : {}
          }
        ])
      );
      let progressRow = null;
      let previousAnswers = [];
      if (user) {
        const [prog] = await db.select().from(lessonProgress).where(and3(eq4(lessonProgress.studentId, user.id), eq4(lessonProgress.lessonId, lesson.id))).limit(1);
        progressRow = prog ?? null;
        previousAnswers = await db.select().from(studentAnswers).where(and3(eq4(studentAnswers.studentId, user.id), eq4(studentAnswers.lessonId, lesson.id)));
      }
      const siblingLessons = await db.select().from(lessons).where(eq4(lessons.chapterId, chapter.id)).orderBy(asc2(lessons.sortOrder));
      const playbackToken = signPlaybackToken(
        {
          userId: user?.id || "public-sample",
          lessonId: lesson.id,
          classId: course.classId
        },
        getSessionSecret(),
        15 * 6e4
      );
      res.json({
        lesson,
        chapter,
        course,
        classInfo,
        siblingLessons,
        video: video ? {
          ...video,
          videoUrl: `/api/videos/stream/${lesson.id}?token=${encodeURIComponent(playbackToken)}`
        } : null,
        interactions: interactions.map((inter) => ({
          ...inter,
          activity: actMap.get(inter.activityId) || null
        })),
        progress: progressRow,
        previousAnswers
      });
    } catch (err) {
      console.error("Lesson load failed:", err);
      res.status(500).json({ error: "Unable to load interactive lesson." });
    }
  });
  app.post(
    "/api/lessons/:lessonId/interactions/:interactionId/submit",
    optionalAuth,
    async (req, res) => {
      try {
        const { lessonId, interactionId } = req.params;
        const { submittedAnswer } = req.body ?? {};
        const user = req.userProfile;
        const hierarchy = await resolveLessonHierarchy(lessonId);
        if (!hierarchy) {
          res.status(404).json({ error: "Lesson not found." });
          return;
        }
        const access = await assertClassAccessForUser({
          userProfile: user,
          targetClassId: hierarchy.course.classId,
          isPublicSample: hierarchy.isPublicSample
        });
        if (!access.allowed) {
          res.status(access.statusCode).json({ error: access.reason, requiresSubscription: true });
          return;
        }
        const [interaction] = await db.select().from(videoInteractions).where(and3(eq4(videoInteractions.id, interactionId), eq4(videoInteractions.lessonId, lessonId))).limit(1);
        if (!interaction) {
          res.status(404).json({ error: "Video interaction not found." });
          return;
        }
        const [activity] = await db.select().from(activities).where(eq4(activities.id, interaction.activityId)).limit(1);
        if (!activity) {
          res.status(404).json({ error: "Activity not found." });
          return;
        }
        let attemptNumber = 1;
        let alreadyCompleted = false;
        if (user) {
          const priorAttempts = await db.select().from(studentAnswers).where(
            and3(
              eq4(studentAnswers.studentId, user.id),
              eq4(studentAnswers.lessonId, lessonId),
              eq4(studentAnswers.interactionId, interactionId)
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
            config: activity.config
          },
          submittedAnswer,
          attemptNumber,
          alreadyCompleted
        );
        let totalXp = 0;
        let levelInfo = calculateLevelFromXp(0);
        let newlyUnlocked = [];
        if (user) {
          await db.insert(studentAnswers).values({
            studentId: user.id,
            lessonId,
            interactionId,
            activityId: activity.id,
            submittedAnswer: submittedAnswer ?? null,
            isCorrect: outcome.isCorrect,
            attemptNumber,
            xpAwarded: outcome.xpAwarded
          });
          const allInteractions = await db.select().from(videoInteractions).where(eq4(videoInteractions.lessonId, lessonId));
          const [existingProg] = await db.select().from(lessonProgress).where(and3(eq4(lessonProgress.studentId, user.id), eq4(lessonProgress.lessonId, lessonId))).limit(1);
          const completedSet = new Set(existingProg?.completedInteractionIds ?? []);
          if (outcome.isCorrect || !outcome.canRetry) {
            completedSet.add(interactionId);
          }
          const completedArr = Array.from(completedSet);
          const pct = allInteractions.length ? Math.min(100, Math.round(completedArr.length / allInteractions.length * 100)) : 100;
          await db.insert(lessonProgress).values({
            studentId: user.id,
            lessonId,
            lastPositionSeconds: interaction.timestampSeconds,
            completedInteractionIds: completedArr,
            completionPercent: pct,
            isCompleted: pct === 100,
            updatedAt: /* @__PURE__ */ new Date()
          }).onConflictDoUpdate({
            target: [lessonProgress.studentId, lessonProgress.lessonId],
            set: {
              completedInteractionIds: completedArr,
              completionPercent: pct,
              isCompleted: pct === 100,
              updatedAt: /* @__PURE__ */ new Date()
            }
          });
          const [xpRow] = await db.select().from(studentXp).where(eq4(studentXp.studentId, user.id)).limit(1);
          const prevXp = xpRow?.totalXp ?? 0;
          totalXp = prevXp + outcome.xpAwarded;
          levelInfo = calculateLevelFromXp(totalXp);
          const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
          let streakDays = xpRow?.streakDays ?? 1;
          if (xpRow?.lastActiveDate && xpRow.lastActiveDate !== today) {
            streakDays += 1;
          }
          await db.insert(studentXp).values({
            studentId: user.id,
            totalXp,
            currentLevel: levelInfo.level,
            streakDays,
            lastActiveDate: today,
            updatedAt: /* @__PURE__ */ new Date()
          }).onConflictDoUpdate({
            target: studentXp.studentId,
            set: {
              totalXp,
              currentLevel: levelInfo.level,
              streakDays,
              lastActiveDate: today,
              updatedAt: /* @__PURE__ */ new Date()
            }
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
          newlyUnlocked
        });
      } catch (err) {
        console.error("Submit answer error:", err);
        res.status(500).json({ error: "Unable to validate activity answer." });
      }
    }
  );
  app.post("/api/lessons/:lessonId/progress", requireAuth, async (req, res) => {
    try {
      const user = req.userProfile;
      const { lessonId } = req.params;
      const hierarchy = await resolveLessonHierarchy(lessonId);
      if (!hierarchy) {
        res.status(404).json({ error: "Lesson not found." });
        return;
      }
      const access = await assertClassAccessForUser({
        userProfile: user,
        targetClassId: hierarchy.course.classId,
        isPublicSample: hierarchy.isPublicSample
      });
      if (!access.allowed) {
        res.status(access.statusCode).json({ error: access.reason, requiresSubscription: true });
        return;
      }
      const { positionSeconds, completed } = req.body ?? {};
      const safePos = Math.max(0, Math.floor(Number(positionSeconds || 0)));
      const [existing] = await db.select().from(lessonProgress).where(and3(eq4(lessonProgress.studentId, user.id), eq4(lessonProgress.lessonId, lessonId))).limit(1);
      const allInteractions = await db.select().from(videoInteractions).where(eq4(videoInteractions.lessonId, lessonId));
      const completedIds = existing?.completedInteractionIds ?? [];
      const requiredDone = allInteractions.filter((i) => i.isRequired).every((i) => completedIds.includes(i.id));
      const isCompleted = Boolean(existing?.isCompleted || completed && requiredDone);
      const completionPercent = isCompleted ? 100 : allInteractions.length ? Math.min(95, Math.round(completedIds.length / allInteractions.length * 100)) : completed ? 100 : existing?.completionPercent ?? 0;
      const [saved] = await db.insert(lessonProgress).values({
        studentId: user.id,
        lessonId,
        lastPositionSeconds: safePos,
        completedInteractionIds: completedIds,
        completionPercent,
        isCompleted,
        updatedAt: /* @__PURE__ */ new Date()
      }).onConflictDoUpdate({
        target: [lessonProgress.studentId, lessonProgress.lessonId],
        set: {
          lastPositionSeconds: safePos,
          completionPercent,
          isCompleted,
          updatedAt: /* @__PURE__ */ new Date()
        }
      }).returning();
      res.json({ progress: saved });
    } catch (err) {
      console.error("Save progress error:", err);
      res.status(500).json({ error: "Failed to save lesson progress." });
    }
  });
  app.get("/api/assessments/:id", requireAuth, async (req, res) => {
    try {
      const hierarchy = await resolveAssessmentHierarchy(req.params.id);
      if (!hierarchy) {
        res.status(404).json({ error: "Assessment not found." });
        return;
      }
      const access = await assertClassAccessForUser({
        userProfile: req.userProfile,
        targetClassId: hierarchy.assessment.classId,
        isPublicSample: false
      });
      if (!access.allowed) {
        res.status(access.statusCode).json({ error: access.reason, requiresSubscription: true });
        return;
      }
      const [latestSubmission] = await db.select().from(assessmentSubmissions).where(
        and3(
          eq4(assessmentSubmissions.assessmentId, hierarchy.assessment.id),
          eq4(assessmentSubmissions.studentId, req.userProfile.id)
        )
      ).orderBy(desc2(assessmentSubmissions.submittedAt)).limit(1);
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
            options: q.options
          }))
        },
        classInfo: hierarchy.classInfo,
        chapter: hierarchy.chapter,
        latestSubmission: latestSubmission ?? null
      });
    } catch (err) {
      console.error("Assessment load error:", err);
      res.status(500).json({ error: "Failed to load assessment." });
    }
  });
  app.post("/api/assessments/:id/submit", requireAuth, async (req, res) => {
    try {
      const user = req.userProfile;
      const hierarchy = await resolveAssessmentHierarchy(req.params.id);
      if (!hierarchy) {
        res.status(404).json({ error: "Assessment not found." });
        return;
      }
      const access = await assertClassAccessForUser({
        userProfile: user,
        targetClassId: hierarchy.assessment.classId,
        isPublicSample: false
      });
      if (!access.allowed) {
        res.status(access.statusCode).json({ error: access.reason, requiresSubscription: true });
        return;
      }
      const { answers } = req.body ?? {};
      const submittedArr = Array.isArray(answers) ? answers.map((a) => Number(a)) : [];
      const questions = hierarchy.assessment.questions;
      if (questions.length === 0) {
        res.status(400).json({ error: "Assessment has no questions." });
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
          explanation: q.explanation
        };
      });
      const scorePercent = Math.round(correctCount / questions.length * 100);
      const passed = scorePercent >= hierarchy.assessment.passingPercent;
      const [submission] = await db.insert(assessmentSubmissions).values({
        assessmentId: hierarchy.assessment.id,
        studentId: user.id,
        answers: submittedArr,
        scorePercent,
        passed
      }).returning();
      res.json({ submission, scorePercent, passed, correctCount, totalQuestions: questions.length, feedback });
    } catch (err) {
      console.error("Assessment submit error:", err);
      res.status(500).json({ error: "Failed to submit assessment." });
    }
  });
  app.get("/api/student/dashboard", requireAuth, async (req, res) => {
    try {
      const user = req.userProfile;
      const [xpRow] = await db.select().from(studentXp).where(eq4(studentXp.studentId, user.id)).limit(1);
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
        allStudentAnswers
      ] = await Promise.all([
        db.select().from(courses).where(and3(eq4(courses.isPublished, true), ne2(courses.slug, PUBLIC_SAMPLE_COURSE_SLUG2))).orderBy(asc2(courses.sortOrder)),
        db.select().from(classes).orderBy(asc2(classes.gradeNumber)),
        db.select().from(curricula),
        db.select().from(subjects).orderBy(asc2(subjects.name)),
        db.select().from(chapters).orderBy(asc2(chapters.sortOrder)),
        db.select().from(subtopics).orderBy(asc2(subtopics.sortOrder)),
        db.select().from(lessons).where(eq4(lessons.isPublished, true)).orderBy(asc2(lessons.sortOrder)),
        db.select().from(videoInteractions),
        db.select().from(assessments).where(eq4(assessments.isPublished, true)),
        db.select().from(plans),
        db.select().from(lessonProgress).where(eq4(lessonProgress.studentId, user.id)).orderBy(desc2(lessonProgress.updatedAt)),
        db.select().from(payments).where(eq4(payments.studentId, user.id)).orderBy(desc2(payments.createdAt)),
        db.select().from(assessmentSubmissions).where(eq4(assessmentSubmissions.studentId, user.id)),
        db.select().from(studentAnswers).where(eq4(studentAnswers.studentId, user.id)).orderBy(desc2(studentAnswers.answeredAt))
      ]);
      const classMap = new Map(allClasses.map((c) => [c.id, c]));
      const currMap = new Map(allCurricula.map((c) => [c.id, c]));
      const subjectMap = new Map(allSubjects.map((s) => [s.id, s]));
      const planMap = new Map(allPlans.map((p) => [p.id, p]));
      const progByLesson = new Map(progressRows.map((p) => [p.lessonId, p]));
      const interactionCountByLesson = /* @__PURE__ */ new Map();
      for (const vi of allInteractions) {
        interactionCountByLesson.set(vi.lessonId, (interactionCountByLesson.get(vi.lessonId) ?? 0) + 1);
      }
      const completedInteractionsByLesson = /* @__PURE__ */ new Map();
      for (const p of progressRows) {
        completedInteractionsByLesson.set(p.lessonId, new Set(p.completedInteractionIds ?? []));
      }
      for (const ans of allStudentAnswers) {
        if (ans.isCorrect && ans.interactionId) {
          const set = completedInteractionsByLesson.get(ans.lessonId) ?? /* @__PURE__ */ new Set();
          set.add(ans.interactionId);
          completedInteractionsByLesson.set(ans.lessonId, set);
        }
      }
      const bestSubByAssessment = /* @__PURE__ */ new Map();
      for (const s of userSubmissions) {
        const prev = bestSubByAssessment.get(s.assessmentId);
        if (!prev || s.scorePercent > prev.scorePercent) {
          bestSubByAssessment.set(s.assessmentId, s);
        }
      }
      const accessibleCourses = allCourses.filter((c) => activeClassIds.has(c.classId)).sort((a, b) => {
        const aGrade = classMap.get(a.classId)?.gradeNumber ?? 99;
        const bGrade = classMap.get(b.classId)?.gradeNumber ?? 99;
        const aMatch = aGrade === user.classNumber ? -1 : 0;
        const bMatch = bGrade === user.classNumber ? -1 : 0;
        if (aMatch !== bMatch) return aMatch - bMatch;
        return aGrade - bGrade;
      });
      const allAccessibleUnits = [];
      const subjectGroups = [];
      const studentCourses = accessibleCourses.map((c) => {
        const cls = classMap.get(c.classId) || null;
        const curr = currMap.get(c.curriculumId) || null;
        const subj = subjectMap.get(c.subjectId) || null;
        const chs = allChapters.filter((ch) => ch.courseId === c.id);
        const chIds = new Set(chs.map((ch) => ch.id));
        const lsns = allLessons.filter((l) => chIds.has(l.chapterId));
        const completedCount = lsns.filter((l) => progByLesson.get(l.id)?.isCompleted).length;
        const courseUnits = chs.map((ch, idx) => {
          const unitObj = buildUnitProgress({
            id: ch.id,
            unitNumber: idx + 1,
            title: ch.title,
            description: ch.description,
            courseId: c.id,
            courseTitle: c.title,
            classId: c.classId,
            className: cls?.name ?? "Class",
            gradeNumber: cls?.gradeNumber ?? 6,
            subjectId: c.subjectId,
            subjectName: subj?.name ?? "Mathematics",
            sortOrder: ch.sortOrder,
            subtopics: allSubtopics.filter((s) => s.chapterId === ch.id),
            lessons: lsns.filter((l) => l.chapterId === ch.id).map((l) => {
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
                updatedAt: prog?.updatedAt ?? null
              };
            }),
            assessments: allAssessments.filter((a) => a.chapterId === ch.id).map((a) => {
              const best = bestSubByAssessment.get(a.id);
              return {
                id: a.id,
                title: a.title,
                description: a.description,
                passingPercent: a.passingPercent,
                questionCount: a.questions.length,
                bestSubmission: best ? {
                  scorePercent: best.scorePercent,
                  passed: best.passed,
                  submittedAt: best.submittedAt.toISOString()
                } : null
              };
            })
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
          subjectCode: subj?.code ?? "MATH",
          subjectName: subj?.name ?? "Mathematics",
          subjectDescription: subj?.description ?? "Interactive Mathematics curriculum",
          classId: c.classId,
          className: cls?.name ?? "Class",
          gradeNumber: cls?.gradeNumber ?? 6,
          curriculumName: curr?.name ?? null,
          courseId: c.id,
          courseTitle: c.title,
          totalUnits: courseUnits.length,
          completedUnits: courseUnits.filter((u) => u.status === "Completed").length,
          overallProgressPercent: totalCourseLessons > 0 ? Math.round(sumLessonPct / totalCourseLessons) : 0,
          units: courseUnits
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
            progress: progByLesson.get(l.id) || null
          }))
        };
      });
      const accessibleCourseAssessments = new Set(
        allAccessibleUnits.flatMap((u) => u.assessments.map((a) => a.id))
      );
      const relevantSubmissions = userSubmissions.filter(
        (s) => accessibleCourseAssessments.has(s.assessmentId)
      );
      const progressSummary = buildOverallStudentProgress({
        units: allAccessibleUnits,
        submissions: relevantSubmissions,
        totalAnswersCount: allStudentAnswers.length
      });
      const continueLesson = selectContinueLearningLesson(allAccessibleUnits);
      const todayStr = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      const startOfDay = /* @__PURE__ */ new Date(`${todayStr}T00:00:00.000Z`);
      const todaysAnswers = allStudentAnswers.filter((a) => a.answeredAt >= startOfDay);
      const missions = await db.select().from(dailyMissions).where(eq4(dailyMissions.isActive, true));
      const claimedMap = xpRow?.claimedMissions ?? {};
      const enrichedMissions = missions.map((m) => {
        let currentCount = 0;
        if (m.missionType === "activities_completed") {
          currentCount = todaysAnswers.filter((a) => a.isCorrect).length;
        } else if (m.missionType === "lessons_watched") {
          currentCount = progressRows.filter(
            (p) => p.isCompleted && p.updatedAt >= startOfDay
          ).length;
        } else if (m.missionType === "perfect_answer") {
          currentCount = todaysAnswers.filter((a) => a.isCorrect && a.attemptNumber === 1).length;
        }
        return {
          ...m,
          currentCount: Math.min(m.targetCount, currentCount),
          isAchieved: currentCount >= m.targetCount,
          isClaimedToday: claimedMap[m.id] === todayStr
        };
      });
      const [allAch, earnedAch] = await Promise.all([
        db.select().from(achievements),
        db.select().from(studentAchievements).where(eq4(studentAchievements.studentId, user.id))
      ]);
      const earnedMap = new Map(earnedAch.map((e) => [e.achievementId, e.earnedAt]));
      const [allNotifs, readNotifs] = await Promise.all([
        db.select().from(notifications).orderBy(desc2(notifications.createdAt)).limit(40),
        db.select().from(notificationReads).where(eq4(notificationReads.profileId, user.id))
      ]);
      const readSet = new Set(readNotifs.map((r) => r.notificationId));
      const relevantNotifs = allNotifs.filter((n) => {
        if (n.targetProfileId) {
          return n.targetProfileId === user.id;
        }
        return (n.targetRole === "all" || n.targetRole === user.roleName) && (n.targetClassNumber === null || n.targetClassNumber === user.classNumber);
      }).slice(0, 15).map((n) => ({ ...n, isRead: readSet.has(n.id) }));
      const enrichedSubscriptions = userSubs.map((s) => {
        const normStatus = normalizeSubscriptionStatus(s.status);
        const daysRemaining = Math.max(
          0,
          Math.ceil((new Date(s.expiresAt).getTime() - Date.now()) / 864e5)
        );
        return {
          ...s,
          status: normStatus,
          classInfo: s.classId ? classMap.get(s.classId) || null : null,
          plan: planMap.get(s.planId) || null,
          daysRemaining,
          expiringSoon: normStatus === "ACTIVE" && isExpiringSoon(s.expiresAt)
        };
      });
      const activeSubs = enrichedSubscriptions.filter((s) => s.status === "ACTIVE");
      const enrichedPayments = userPayments.map((p) => ({
        ...p,
        classInfo: p.classId ? classMap.get(p.classId) || null : null,
        plan: planMap.get(p.planId) || null
      }));
      const selectedClassInfo = allClasses.find((c) => c.gradeNumber === user.classNumber) || null;
      const selectedClassHasActiveSub = selectedClassInfo ? activeClassIds.has(selectedClassInfo.id) : false;
      res.json({
        xp: {
          totalXp,
          streakDays: xpRow?.streakDays ?? 1,
          weeklyGoalMinutes: xpRow?.weeklyGoalMinutes ?? 90,
          weeklyCompletedMinutes: xpRow?.weeklyCompletedMinutes ?? 15,
          mysteryRewardsClaimed: xpRow?.mysteryRewardsClaimed ?? 0,
          levelInfo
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
          earnedAt: earnedMap.get(a.id) ?? null
        })),
        notifications: relevantNotifs,
        subscription: activeSubs[0] ?? null,
        subscriptions: enrichedSubscriptions,
        activeClassIds: Array.from(activeClassIds),
        selectedClassInfo,
        selectedClassHasActiveSub,
        emptyStateMessage: activeClassIds.size === 0 ? "Choose your class and start learning with Vees Square." : null,
        payments: enrichedPayments,
        stats: {
          totalAnswers: allStudentAnswers.length,
          correctAnswers: allStudentAnswers.filter((a) => a.isCorrect).length,
          completedLessons: progressRows.filter((p) => p.isCompleted).length
        }
      });
    } catch (err) {
      console.error("Student dashboard error:", err);
      res.status(500).json({ error: "Unable to load student dashboard." });
    }
  });
  app.post("/api/student/missions/:missionId/claim", requireAuth, async (req, res) => {
    try {
      const user = req.userProfile;
      const [mission] = await db.select().from(dailyMissions).where(eq4(dailyMissions.id, req.params.missionId)).limit(1);
      if (!mission) {
        res.status(404).json({ error: "Mission not found" });
        return;
      }
      const todayStr = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      const [xpRow] = await db.select().from(studentXp).where(eq4(studentXp.studentId, user.id)).limit(1);
      const claimed = { ...xpRow?.claimedMissions ?? {} };
      if (claimed[mission.id] === todayStr) {
        res.status(409).json({ error: "Mission reward already claimed today." });
        return;
      }
      const startOfDay = /* @__PURE__ */ new Date(`${todayStr}T00:00:00.000Z`);
      const todaysAnswers = await db.select().from(studentAnswers).where(and3(eq4(studentAnswers.studentId, user.id), gte(studentAnswers.answeredAt, startOfDay)));
      let countVal = 0;
      if (mission.missionType === "activities_completed") {
        countVal = todaysAnswers.filter((a) => a.isCorrect).length;
      } else if (mission.missionType === "perfect_answer") {
        countVal = todaysAnswers.filter((a) => a.isCorrect && a.attemptNumber === 1).length;
      } else {
        const doneLessons = await db.select().from(lessonProgress).where(
          and3(
            eq4(lessonProgress.studentId, user.id),
            eq4(lessonProgress.isCompleted, true),
            gte(lessonProgress.updatedAt, startOfDay)
          )
        );
        countVal = doneLessons.length;
      }
      if (countVal < mission.targetCount) {
        res.status(400).json({ error: "Complete the mission objective before claiming XP." });
        return;
      }
      claimed[mission.id] = todayStr;
      const newXp = (xpRow?.totalXp ?? 0) + mission.xpReward;
      const levelInfo = calculateLevelFromXp(newXp);
      await db.update(studentXp).set({
        totalXp: newXp,
        currentLevel: levelInfo.level,
        claimedMissions: claimed,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq4(studentXp.studentId, user.id));
      res.json({ totalXp: newXp, levelInfo, xpAwarded: mission.xpReward });
    } catch (err) {
      console.error("Claim mission error:", err);
      res.status(500).json({ error: "Failed to claim mission reward." });
    }
  });
  app.post("/api/student/mystery-reward", requireAuth, async (req, res) => {
    try {
      const user = req.userProfile;
      const [xpRow] = await db.select().from(studentXp).where(eq4(studentXp.studentId, user.id)).limit(1);
      const currentXp = xpRow?.totalXp ?? 0;
      const claimedCount = xpRow?.mysteryRewardsClaimed ?? 0;
      const unlockedBoxes = Math.floor(currentXp / 100);
      if (claimedCount >= unlockedBoxes) {
        res.status(400).json({ error: "Earn 100 XP per milestone to open your next mystery reward." });
        return;
      }
      const rewardXp = 30;
      const updatedXp = currentXp + rewardXp;
      const levelInfo = calculateLevelFromXp(updatedXp);
      await db.update(studentXp).set({
        totalXp: updatedXp,
        currentLevel: levelInfo.level,
        mysteryRewardsClaimed: claimedCount + 1,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq4(studentXp.studentId, user.id));
      res.json({
        rewardLabel: "+30 Bonus Mastery XP & Indigo Star Sticker",
        totalXp: updatedXp,
        levelInfo,
        mysteryRewardsClaimed: claimedCount + 1
      });
    } catch (err) {
      console.error("Mystery reward error:", err);
      res.status(500).json({ error: "Failed to open mystery reward." });
    }
  });
  app.post("/api/notifications/:id/read", requireAuth, async (req, res) => {
    try {
      await db.insert(notificationReads).values({ notificationId: req.params.id, profileId: req.userProfile.id }).onConflictDoNothing();
      res.json({ ok: true });
    } catch (err) {
      console.error("Mark notification read error:", err);
      res.status(500).json({ error: "Failed to mark notification as read." });
    }
  });
  async function loadEnrichedClassPlans() {
    const [allPlans, allClasses, allCourses, allChapters, allLessons] = await Promise.all([
      db.select().from(plans),
      db.select().from(classes).orderBy(asc2(classes.gradeNumber)),
      db.select().from(courses).where(and3(eq4(courses.isPublished, true), ne2(courses.slug, PUBLIC_SAMPLE_COURSE_SLUG2))),
      db.select().from(chapters),
      db.select().from(lessons)
    ]);
    const classMap = new Map(allClasses.map((c) => [c.id, c]));
    const courseById = new Map(allCourses.map((c) => [c.id, c]));
    const chCourseMap = new Map(allChapters.map((ch) => [ch.id, ch.courseId]));
    const lessonCountByClass = /* @__PURE__ */ new Map();
    for (const l of allLessons) {
      const cId = chCourseMap.get(l.chapterId);
      const crs = cId ? courseById.get(cId) : void 0;
      if (crs) {
        lessonCountByClass.set(crs.classId, (lessonCountByClass.get(crs.classId) || 0) + 1);
      }
    }
    return allPlans.filter((p) => p.classId !== null).map((p) => {
      const cls = classMap.get(p.classId) || null;
      const clsCourses = allCourses.filter((c) => c.classId === p.classId);
      return {
        ...p,
        classInfo: cls,
        coursesIncluded: clsCourses.map((c) => ({ id: c.id, title: c.title, slug: c.slug })),
        lessonCount: lessonCountByClass.get(p.classId) || 0
      };
    }).sort((a, b) => (a.classInfo?.gradeNumber ?? 99) - (b.classInfo?.gradeNumber ?? 99));
  }
  app.get("/api/plans", async (_req, res) => {
    const rows = await loadEnrichedClassPlans();
    res.json({ plans: rows.filter((p) => p.isActive) });
  });
  app.get("/api/plans/classes", async (_req, res) => {
    const rows = await loadEnrichedClassPlans();
    res.json({ plans: rows.filter((p) => p.isActive) });
  });
  app.get("/api/subscriptions/me", requireAuth, async (req, res) => {
    const user = req.userProfile;
    const subs = await getEffectiveSubscriptionsForUser(user);
    const activeClassIds = Array.from(getActiveSubscribedClassIds(subs));
    const targetIds = Array.from(/* @__PURE__ */ new Set([user.id, ...subs.map((s) => s.studentId)]));
    const [userPayments, allClasses, allPlans] = await Promise.all([
      db.select().from(payments).where(inArray3(payments.studentId, targetIds)).orderBy(desc2(payments.createdAt)),
      db.select().from(classes),
      db.select().from(plans)
    ]);
    const classMap = new Map(allClasses.map((c) => [c.id, c]));
    const planMap = new Map(allPlans.map((p) => [p.id, p]));
    res.json({
      subscriptions: subs.map((s) => ({
        ...s,
        status: normalizeSubscriptionStatus(s.status),
        classInfo: s.classId ? classMap.get(s.classId) || null : null,
        plan: planMap.get(s.planId) || null
      })),
      payments: userPayments.map((p) => ({
        ...p,
        classInfo: p.classId ? classMap.get(p.classId) || null : null,
        plan: planMap.get(p.planId) || null
      })),
      activeClassIds
    });
  });
  app.post("/api/payments/create-order", requireAuth, rateLimit(25, 6e4), async (req, res) => {
    try {
      const user = req.userProfile;
      const body = req.body ?? {};
      if (body.amountInr !== void 0 || body.price !== void 0 || body.status !== void 0 || body.expiresAt !== void 0) {
        res.status(400).json({ error: "Pricing and subscription status are determined exclusively by the server." });
        return;
      }
      const planId = String(body.planId || "");
      const billingInterval = String(body.billingInterval || "monthly").toLowerCase();
      const targetStudentId = body.targetStudentId ? String(body.targetStudentId) : user.id;
      let beneficiaryId = user.id;
      if (targetStudentId !== user.id) {
        if (user.roleName === "parent") {
          const [link] = await db.select().from(parentStudentLinks).where(
            and3(
              eq4(parentStudentLinks.parentId, user.id),
              eq4(parentStudentLinks.studentId, targetStudentId)
            )
          ).limit(1);
          if (!link) {
            res.status(403).json({ error: "You can only purchase subscriptions for your linked child." });
            return;
          }
          beneficiaryId = targetStudentId;
        } else if (user.roleName === "super_admin") {
          beneficiaryId = targetStudentId;
        } else {
          res.status(403).json({ error: "Unauthorized target student." });
          return;
        }
      }
      const [plan] = await db.select().from(plans).where(eq4(plans.id, planId)).limit(1);
      if (!plan || !plan.isActive || !plan.classId) {
        res.status(404).json({ error: "Class subscription plan not found or inactive." });
        return;
      }
      const [classInfo] = await db.select().from(classes).where(eq4(classes.id, plan.classId)).limit(1);
      let pricing;
      try {
        pricing = resolvePlanPricing(plan, billingInterval);
      } catch (e) {
        res.status(400).json({ error: e instanceof Error ? e.message : "Invalid billing interval." });
        return;
      }
      if (pricing.isTrial && pricing.amountInr === 0) {
        const priorTrials = await db.select().from(subscriptions).where(
          and3(
            eq4(subscriptions.studentId, beneficiaryId),
            eq4(subscriptions.classId, plan.classId),
            eq4(subscriptions.isTrial, true)
          )
        );
        if (priorTrials.length > 0) {
          res.status(409).json({ error: `Free trial for ${classInfo?.name ?? "this class"} has already been used.` });
          return;
        }
        const now = /* @__PURE__ */ new Date();
        const expiresAt = new Date(now.getTime() + pricing.durationDays * 864e5);
        const [sub] = await db.insert(subscriptions).values({
          studentId: beneficiaryId,
          classId: plan.classId,
          planId: plan.id,
          status: "ACTIVE",
          billingInterval: "trial",
          isTrial: true,
          isComplimentary: false,
          startsAt: now,
          expiresAt,
          autoRenew: false
        }).returning();
        await recordSubscriptionEvent({
          subscriptionId: sub.id,
          eventType: "TRIAL_ACTIVATED",
          performedBy: user.id,
          eventData: { classId: plan.classId, className: classInfo?.name, trialDays: pricing.durationDays }
        });
        await createUserNotification({
          targetProfileId: beneficiaryId,
          targetRole: "student",
          targetClassNumber: classInfo?.gradeNumber ?? null,
          title: `${classInfo?.name ?? "Class"} Free Trial Activated`,
          body: `Your ${pricing.durationDays}-day free trial for ${classInfo?.name ?? ""} is active until ${expiresAt.toLocaleDateString("en-IN")}.`,
          createdBy: user.id
        });
        res.json({ freeActivated: true, subscription: sub, plan, classInfo });
        return;
      }
      const rzp = getRazorpayConfig();
      const receipt = `VS-${Date.now().toString().slice(-8)}`;
      let razorpayOrderId = `order_dev_${crypto4.randomBytes(6).toString("hex")}`;
      if (rzp.mode === "live") {
        const authBasic = Buffer.from(`${rzp.keyId}:${rzp.keySecret}`).toString("base64");
        const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
          method: "POST",
          headers: {
            Authorization: `Basic ${authBasic}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            amount: pricing.amountInr * 100,
            currency: "INR",
            receipt,
            notes: {
              planId: plan.id,
              classId: plan.classId,
              studentId: beneficiaryId,
              billingInterval: pricing.billingInterval
            }
          })
        });
        if (!rzpRes.ok) {
          res.status(502).json({ error: "Unable to create Razorpay payment order." });
          return;
        }
        const rzpData = await rzpRes.json();
        razorpayOrderId = rzpData.id;
      }
      const [paymentRow] = await db.insert(payments).values({
        studentId: beneficiaryId,
        planId: plan.id,
        classId: plan.classId,
        billingInterval: pricing.billingInterval,
        razorpayOrderId,
        amountInr: pricing.amountInr,
        currency: "INR",
        status: "CREATED",
        receiptNumber: receipt
      }).returning();
      res.json({
        mode: rzp.mode,
        keyId: rzp.keyId,
        orderId: razorpayOrderId,
        amountPaise: pricing.amountInr * 100,
        amountInr: pricing.amountInr,
        billingInterval: pricing.billingInterval,
        durationDays: pricing.durationDays,
        currency: "INR",
        receipt,
        plan,
        classInfo,
        paymentId: paymentRow.id
      });
    } catch (err) {
      console.error("Create order error:", err);
      res.status(500).json({ error: "Could not initialize payment order." });
    }
  });
  app.post("/api/payments/verify", requireAuth, rateLimit(30, 6e4), async (req, res) => {
    try {
      const user = req.userProfile;
      const { razorpayOrderId, razorpayPaymentId, razorpaySignature, sandboxSimulate } = req.body ?? {};
      if (!razorpayOrderId) {
        res.status(400).json({ error: "Missing order identifier." });
        return;
      }
      const [paymentRow] = await db.select().from(payments).where(eq4(payments.razorpayOrderId, String(razorpayOrderId))).limit(1);
      if (!paymentRow) {
        res.status(404).json({ error: "Payment order not found." });
        return;
      }
      if (paymentRow.studentId !== user.id && user.roleName !== "super_admin") {
        let allowedParent = false;
        if (user.roleName === "parent") {
          const [link] = await db.select().from(parentStudentLinks).where(
            and3(
              eq4(parentStudentLinks.parentId, user.id),
              eq4(parentStudentLinks.studentId, paymentRow.studentId)
            )
          ).limit(1);
          allowedParent = Boolean(link);
        }
        if (!allowedParent) {
          res.status(403).json({ error: "Forbidden: payment order belongs to another account." });
          return;
        }
      }
      const rzp = getRazorpayConfig();
      let verifiedPaymentId = String(razorpayPaymentId || "");
      let verifiedSignature = String(razorpaySignature || "");
      if (rzp.mode === "development_sandbox" && sandboxSimulate === true) {
        verifiedPaymentId = verifiedPaymentId || `pay_dev_${crypto4.randomBytes(6).toString("hex")}`;
        verifiedSignature = crypto4.createHmac("sha256", rzp.keySecret).update(`${razorpayOrderId}|${verifiedPaymentId}`).digest("hex");
      }
      const sigValid = verifyRazorpayPaymentSignature(
        String(razorpayOrderId),
        verifiedPaymentId,
        verifiedSignature,
        rzp.keySecret
      );
      if (!sigValid) {
        await db.update(payments).set({
          status: "FAILED",
          failureReason: "Payment signature verification failed.",
          updatedAt: /* @__PURE__ */ new Date()
        }).where(eq4(payments.id, paymentRow.id));
        await createUserNotification({
          targetProfileId: paymentRow.studentId,
          targetRole: "student",
          title: "Payment Verification Failed",
          body: `Payment for order ${razorpayOrderId} could not be verified. No subscription was activated.`
        });
        res.status(400).json({ error: "Payment signature verification failed." });
        return;
      }
      const result = await activatePaidSubscriptionIdempotently({
        paymentId: paymentRow.id,
        razorpayPaymentId: verifiedPaymentId,
        razorpaySignature: verifiedSignature,
        actorId: user.id
      });
      res.json({
        verified: true,
        alreadyProcessed: result.alreadyProcessed,
        payment: result.payment,
        subscription: result.subscription,
        plan: result.plan,
        classInfo: result.classInfo ?? null
      });
    } catch (err) {
      console.error("Verify payment error:", err);
      res.status(500).json({ error: "Payment verification failed." });
    }
  });
  app.post("/api/payments/fail", requireAuth, async (req, res) => {
    try {
      const user = req.userProfile;
      const { razorpayOrderId, reason } = req.body ?? {};
      if (!razorpayOrderId) {
        res.status(400).json({ error: "Order ID required." });
        return;
      }
      const [paymentRow] = await db.select().from(payments).where(eq4(payments.razorpayOrderId, String(razorpayOrderId))).limit(1);
      if (!paymentRow) {
        res.status(404).json({ error: "Order not found." });
        return;
      }
      if (paymentRow.studentId !== user.id && user.roleName !== "super_admin" && user.roleName !== "parent") {
        res.status(403).json({ error: "Forbidden." });
        return;
      }
      if (paymentRow.status === "PAID") {
        res.status(409).json({ error: "Payment already completed." });
        return;
      }
      const failureReason = String(reason || "Payment cancelled or declined by gateway.").slice(0, 240);
      const [updated] = await db.update(payments).set({
        status: "FAILED",
        failureReason,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq4(payments.id, paymentRow.id)).returning();
      await createUserNotification({
        targetProfileId: paymentRow.studentId,
        targetRole: "student",
        title: "Payment Failed",
        body: `Your payment attempt (${razorpayOrderId}) failed: ${failureReason}. Please try again to unlock access.`
      });
      res.json({ payment: updated, activated: false });
    } catch (err) {
      console.error("Record failed payment error:", err);
      res.status(500).json({ error: "Unable to record payment failure." });
    }
  });
  app.post("/api/payments/webhook", async (req, res) => {
    try {
      const rzp = getRazorpayConfig();
      const sig = req.headers["x-razorpay-signature"];
      const raw = req.rawBody ?? JSON.stringify(req.body ?? {});
      if (typeof sig !== "string" || !verifyRazorpayWebhookSignature(raw, sig, rzp.webhookSecret)) {
        res.status(400).json({ error: "Invalid Razorpay webhook signature." });
        return;
      }
      const event = req.body ?? {};
      const eventType = String(event.event || "");
      const eventId = String(req.headers["x-razorpay-event-id"] || event.id || "");
      const payEntity = event?.payload?.payment?.entity || {};
      const orderEntity = event?.payload?.order?.entity || {};
      const razorpayOrderId = String(payEntity.order_id || orderEntity.id || "");
      const razorpayPaymentId = String(payEntity.id || "");
      if (!razorpayOrderId) {
        res.json({ received: true, ignored: true });
        return;
      }
      const [paymentRow] = await db.select().from(payments).where(eq4(payments.razorpayOrderId, razorpayOrderId)).limit(1);
      if (!paymentRow) {
        res.json({ received: true, unknownOrder: true });
        return;
      }
      if (eventId && paymentRow.webhookEventId === eventId) {
        res.json({ received: true, idempotent: true });
        return;
      }
      if (eventType === "payment.captured" || eventType === "order.paid") {
        const expectedPaise = paymentRow.amountInr * 100;
        const paidPaise = Number(payEntity.amount ?? orderEntity.amount_paid ?? expectedPaise);
        if (paidPaise < expectedPaise) {
          await db.update(payments).set({
            status: "FAILED",
            failureReason: "Paid amount mismatch in webhook.",
            webhookEventId: eventId || null,
            updatedAt: /* @__PURE__ */ new Date()
          }).where(eq4(payments.id, paymentRow.id));
          res.status(400).json({ error: "Amount mismatch." });
          return;
        }
        const result = await activatePaidSubscriptionIdempotently({
          paymentId: paymentRow.id,
          razorpayPaymentId: razorpayPaymentId || paymentRow.razorpayPaymentId || void 0,
          webhookEventId: eventId || void 0,
          actorId: paymentRow.studentId
        });
        res.json({ received: true, activated: true, alreadyProcessed: result.alreadyProcessed });
        return;
      }
      if (eventType === "payment.failed") {
        if (paymentRow.status !== "PAID") {
          await db.update(payments).set({
            status: "FAILED",
            failureReason: String(payEntity.error_description || "Payment failed at gateway"),
            webhookEventId: eventId || null,
            updatedAt: /* @__PURE__ */ new Date()
          }).where(eq4(payments.id, paymentRow.id));
          await createUserNotification({
            targetProfileId: paymentRow.studentId,
            targetRole: "student",
            title: "Payment Failed",
            body: `Razorpay reported a failed payment for order ${razorpayOrderId}. Your subscription was not activated.`
          });
        }
        res.json({ received: true, failedRecorded: true });
        return;
      }
      if (eventType === "refund.processed") {
        await db.update(payments).set({
          status: "REFUNDED",
          webhookEventId: eventId || null,
          updatedAt: /* @__PURE__ */ new Date()
        }).where(eq4(payments.id, paymentRow.id));
        if (paymentRow.subscriptionId) {
          await db.update(subscriptions).set({ status: "REFUNDED", updatedAt: /* @__PURE__ */ new Date() }).where(eq4(subscriptions.id, paymentRow.subscriptionId));
          await recordSubscriptionEvent({
            subscriptionId: paymentRow.subscriptionId,
            eventType: "SUBSCRIPTION_REFUNDED",
            performedBy: null,
            eventData: { razorpayOrderId, eventId }
          });
        }
        res.json({ received: true, refunded: true });
        return;
      }
      res.json({ received: true });
    } catch (err) {
      console.error("Webhook processing error:", err);
      res.status(500).json({ error: "Webhook processing failed." });
    }
  });
  app.post("/api/subscriptions/:id/cancel", requireAuth, async (req, res) => {
    try {
      const user = req.userProfile;
      const body = req.body ?? {};
      if (body.status && String(body.status).toUpperCase() !== "CANCELLED") {
        res.status(403).json({ error: "Only cancellation is allowed on this endpoint." });
        return;
      }
      const [sub] = await db.select().from(subscriptions).where(eq4(subscriptions.id, req.params.id)).limit(1);
      if (!sub) {
        res.status(404).json({ error: "Subscription not found." });
        return;
      }
      let allowed = user.roleName === "super_admin" || sub.studentId === user.id;
      if (!allowed && user.roleName === "parent") {
        const [link] = await db.select().from(parentStudentLinks).where(
          and3(
            eq4(parentStudentLinks.parentId, user.id),
            eq4(parentStudentLinks.studentId, sub.studentId)
          )
        ).limit(1);
        allowed = Boolean(link);
      }
      if (!allowed) {
        res.status(403).json({ error: "Forbidden." });
        return;
      }
      const [updated] = await db.update(subscriptions).set({ status: "CANCELLED", autoRenew: false, updatedAt: /* @__PURE__ */ new Date() }).where(eq4(subscriptions.id, sub.id)).returning();
      await recordSubscriptionEvent({
        subscriptionId: sub.id,
        eventType: "SUBSCRIPTION_CANCELLED",
        performedBy: user.id,
        eventData: { reason: body.reason || "User requested cancellation" }
      });
      res.json({ subscription: updated });
    } catch (err) {
      console.error("Cancel subscription error:", err);
      res.status(500).json({ error: "Failed to cancel subscription." });
    }
  });
  app.get("/api/admin/overview", requireAuth, requireRole(["super_admin", "teacher"]), async (req, res) => {
    try {
      await syncExpiredSubscriptions();
      const classIdFilter = req.query.classId ? String(req.query.classId) : null;
      const [
        allProfiles,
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
        allInquiries
      ] = await Promise.all([
        db.select().from(profiles),
        db.select().from(classes).orderBy(asc2(classes.gradeNumber)),
        db.select().from(courses).where(ne2(courses.slug, PUBLIC_SAMPLE_COURSE_SLUG2)),
        db.select().from(lessons),
        db.select().from(lessonProgress),
        db.select().from(studentAnswers),
        db.select().from(payments),
        db.select().from(plans),
        db.select().from(subscriptions),
        db.select().from(auditLogs).orderBy(desc2(auditLogs.createdAt)).limit(20),
        db.select().from(activities),
        db.select().from(videoInteractions),
        db.select().from(contactInquiries).orderBy(desc2(contactInquiries.createdAt)).limit(20)
      ]);
      const classMap = new Map(allClasses.map((c) => [c.id, c]));
      const filteredSubs = classIdFilter ? allSubs.filter((s) => s.classId === classIdFilter) : allSubs;
      const filteredPayments = classIdFilter ? allPayments.filter((p) => p.classId === classIdFilter) : allPayments;
      const students = allProfiles.filter((p) => p.roleName === "student");
      const activeStudents = students.filter((s) => s.isActive).length;
      const publishedLessons = allLessons.filter((l) => l.isPublished).length;
      const completedProgress = allProgress.filter((p) => p.isCompleted).length;
      const videoCompletionRate = allProgress.length ? Math.round(completedProgress / allProgress.length * 100) : 0;
      const correctAnswers = allAnswers.filter((a) => a.isCorrect).length;
      const avgQuizScore = allAnswers.length ? Math.round(correctAnswers / allAnswers.length * 100) : 0;
      const activityStatsMap = /* @__PURE__ */ new Map();
      const actLookup = new Map(allActivities.map((a) => [a.id, a]));
      for (const ans of allAnswers) {
        const act = actLookup.get(ans.activityId);
        if (!act) continue;
        const curr = activityStatsMap.get(act.id) || { title: act.title, total: 0, wrong: 0 };
        curr.total += 1;
        if (!ans.isCorrect) curr.wrong += 1;
        activityStatsMap.set(act.id, curr);
      }
      const difficultTopics = Array.from(activityStatsMap.values()).map((s) => ({
        ...s,
        accuracyPercent: s.total ? Math.round((s.total - s.wrong) / s.total * 100) : 100
      })).sort((a, b) => a.accuracyPercent - b.accuracyPercent).slice(0, 5);
      const paidPayments = filteredPayments.filter(
        (p) => String(p.status).toUpperCase() === "PAID"
      );
      const totalRevenueInr = paidPayments.reduce((sum, p) => sum + p.amountInr, 0);
      const startOfMonth = /* @__PURE__ */ new Date();
      startOfMonth.setDate(1);
      startOfMonth.setHours(0, 0, 0, 0);
      const monthlyRevenueInr = paidPayments.filter((p) => new Date(p.createdAt) >= startOfMonth).reduce((sum, p) => sum + p.amountInr, 0);
      const activeSubscribersCount = filteredSubs.filter(
        (s) => normalizeSubscriptionStatus(s.status) === "ACTIVE" && new Date(s.expiresAt) > /* @__PURE__ */ new Date()
      ).length;
      const expiredSubscribersCount = filteredSubs.filter(
        (s) => normalizeSubscriptionStatus(s.status) === "EXPIRED"
      ).length;
      const cancelledOrRefundedCount = filteredSubs.filter(
        (s) => ["CANCELLED", "REFUNDED", "SUSPENDED"].includes(normalizeSubscriptionStatus(s.status))
      ).length;
      const classBreakdown = allClasses.map((cls) => {
        const clsSubs = allSubs.filter((s) => s.classId === cls.id);
        const clsPays = allPayments.filter(
          (p) => p.classId === cls.id && String(p.status).toUpperCase() === "PAID"
        );
        return {
          classId: cls.id,
          gradeNumber: cls.gradeNumber,
          className: cls.name,
          activeCount: clsSubs.filter(
            (s) => normalizeSubscriptionStatus(s.status) === "ACTIVE" && new Date(s.expiresAt) > /* @__PURE__ */ new Date()
          ).length,
          expiredCount: clsSubs.filter((s) => normalizeSubscriptionStatus(s.status) === "EXPIRED").length,
          revenueInr: clsPays.reduce((sum, p) => sum + p.amountInr, 0)
        };
      });
      const classPlans = allPlans.filter((p) => p.classId !== null).map((p) => ({
        ...p,
        classInfo: p.classId ? classMap.get(p.classId) || null : null
      })).sort((a, b) => (a.classInfo?.gradeNumber ?? 99) - (b.classInfo?.gradeNumber ?? 99));
      res.json({
        metrics: {
          totalStudents: students.length,
          activeStudents,
          enrolledCourses: allCourses.filter((c) => c.isPublished).length,
          publishedLessons,
          videoCompletionRate,
          activityCompletionRate: allInteractions.length ? Math.min(100, Math.round(allAnswers.length / Math.max(1, allInteractions.length) * 25)) : 0,
          avgQuizScore,
          totalRevenueInr,
          monthlyRevenueInr,
          paidOrdersCount: paidPayments.length,
          totalActivities: allActivities.length,
          activeSubscribersCount,
          expiredSubscribersCount,
          cancelledOrRefundedCount
        },
        classBreakdown,
        difficultTopics,
        plans: classPlans,
        classes: allClasses,
        recentAuditLogs: allLogs,
        inquiries: allInquiries
      });
    } catch (err) {
      console.error("Admin overview failed:", err);
      res.status(500).json({ error: "Unable to load admin analytics." });
    }
  });
  app.get("/api/admin/content-tree", requireAuth, requireRole(["super_admin", "teacher"]), async (_req, res) => {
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
        allInteractions
      ] = await Promise.all([
        db.select().from(curricula).orderBy(asc2(curricula.name)),
        db.select().from(classes).orderBy(asc2(classes.gradeNumber)),
        db.select().from(subjects).orderBy(asc2(subjects.name)),
        db.select().from(courses).where(ne2(courses.slug, PUBLIC_SAMPLE_COURSE_SLUG2)).orderBy(asc2(courses.sortOrder)),
        db.select().from(chapters).orderBy(asc2(chapters.sortOrder)),
        db.select().from(subtopics).orderBy(asc2(subtopics.sortOrder)),
        db.select().from(lessons).orderBy(asc2(lessons.sortOrder)),
        db.select().from(videos),
        db.select().from(activities).orderBy(desc2(activities.createdAt)),
        db.select().from(activityOptions).orderBy(asc2(activityOptions.sortOrder)),
        db.select().from(videoInteractions).orderBy(asc2(videoInteractions.timestampSeconds))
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
          options: allOptions.filter((o) => o.activityId === a.id)
        })),
        interactions: allInteractions
      });
    } catch (err) {
      console.error("Admin content tree error:", err);
      res.status(500).json({ error: "Failed to load content tree." });
    }
  });
  app.post("/api/admin/courses", requireAuth, requireRole(["super_admin"]), async (req, res) => {
    try {
      const { title, description, curriculumId, classId, subjectId, thumbnailUrl, isPublished } = req.body ?? {};
      if (!title || !curriculumId || !classId || !subjectId) {
        res.status(400).json({ error: "Title, curriculum, class, and subject are required." });
        return;
      }
      const slug = `${String(title).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}-${Date.now().toString().slice(-4)}`;
      const [created] = await db.insert(courses).values({
        slug,
        title: String(title).trim(),
        description: String(description || "Interactive mathematics course").trim(),
        curriculumId: String(curriculumId),
        classId: String(classId),
        subjectId: String(subjectId),
        thumbnailUrl: String(thumbnailUrl || "/src/assets/images/class_middle_puzzles_1796469964022.jpg"),
        isPublished: Boolean(isPublished ?? true),
        isFreeDemo: false
      }).returning();
      await writeAuditLog(req.userProfile.id, "CREATE_COURSE", "course", created.id, { title: created.title });
      res.status(201).json({ course: created });
    } catch (err) {
      console.error("Create course error:", err);
      res.status(500).json({ error: "Failed to create course." });
    }
  });
  app.patch("/api/admin/courses/:id", requireAuth, requireRole(["super_admin"]), async (req, res) => {
    try {
      const { title, description, isPublished } = req.body ?? {};
      const [updated] = await db.update(courses).set({
        ...title !== void 0 ? { title: String(title) } : {},
        ...description !== void 0 ? { description: String(description) } : {},
        ...isPublished !== void 0 ? { isPublished: Boolean(isPublished) } : {}
      }).where(eq4(courses.id, req.params.id)).returning();
      await writeAuditLog(req.userProfile.id, "UPDATE_COURSE", "course", req.params.id);
      res.json({ course: updated });
    } catch (err) {
      console.error("Update course error:", err);
      res.status(500).json({ error: "Failed to update course." });
    }
  });
  app.post("/api/admin/chapters", requireAuth, requireRole(["super_admin"]), async (req, res) => {
    try {
      const { courseId, title, description, sortOrder } = req.body ?? {};
      if (!courseId || !title) {
        res.status(400).json({ error: "Course and chapter title are required." });
        return;
      }
      const [created] = await db.insert(chapters).values({
        courseId: String(courseId),
        title: String(title).trim(),
        description: String(description || "Chapter concepts and practice").trim(),
        sortOrder: Number(sortOrder || 1)
      }).returning();
      await writeAuditLog(req.userProfile.id, "CREATE_CHAPTER", "chapter", created.id);
      res.status(201).json({ chapter: created });
    } catch (err) {
      console.error("Create chapter error:", err);
      res.status(500).json({ error: "Failed to create chapter." });
    }
  });
  app.post("/api/admin/lessons", requireAuth, requireRole(["super_admin", "teacher"]), async (req, res) => {
    try {
      const { chapterId, subtopicId, title, summary, durationSeconds, videoUrl, videoProvider, thumbnailUrl } = req.body ?? {};
      if (!chapterId || !title) {
        res.status(400).json({ error: "Chapter and lesson title are required." });
        return;
      }
      const [lesson] = await db.insert(lessons).values({
        chapterId: String(chapterId),
        subtopicId: subtopicId ? String(subtopicId) : null,
        title: String(title).trim(),
        summary: String(summary || "Interactive mathematics video lesson").trim(),
        durationSeconds: Number(durationSeconds || 45),
        isFreePreview: false,
        isPublished: true
      }).returning();
      const [video] = await db.insert(videos).values({
        lessonId: lesson.id,
        title: lesson.title,
        description: lesson.summary,
        provider: String(videoProvider || "html5_local"),
        videoUrl: String(videoUrl || "/videos/fractions-lesson.mp4"),
        thumbnailUrl: String(thumbnailUrl || "/src/assets/images/instructor_math_studio_1796469964825.jpg"),
        durationSeconds: lesson.durationSeconds,
        processingStatus: "ready",
        isPublished: true
      }).returning();
      await writeAuditLog(req.userProfile.id, "CREATE_LESSON", "lesson", lesson.id);
      res.status(201).json({ lesson, video });
    } catch (err) {
      console.error("Create lesson error:", err);
      res.status(500).json({ error: "Failed to create lesson." });
    }
  });
  app.post("/api/admin/activities", requireAuth, requireRole(["super_admin", "teacher"]), async (req, res) => {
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
        options: options2
      } = req.body ?? {};
      if (!title || !activityType || !question || correctAnswer === void 0) {
        res.status(400).json({ error: "Title, type, question, and correct answer are required." });
        return;
      }
      const [created] = await db.insert(activities).values({
        title: String(title).trim(),
        activityType: String(activityType),
        instructions: String(instructions || "Complete the activity below.").trim(),
        question: String(question).trim(),
        config: config && typeof config === "object" ? config : {},
        correctAnswer,
        explanation: String(explanation || "Review the step-by-step concept shown in the video.").trim(),
        hint: hint ? String(hint).trim() : null,
        difficulty: String(difficulty || "medium"),
        points: Number(points || 25),
        maxRetries: Number(maxRetries || 2),
        status: "published",
        createdBy: req.userProfile.id
      }).returning();
      if (Array.isArray(options2) && options2.length > 0) {
        await db.insert(activityOptions).values(
          options2.map((o, idx) => ({
            activityId: created.id,
            optionKey: String(o.optionKey),
            label: String(o.label),
            isCorrect: Boolean(o.isCorrect),
            sortOrder: idx + 1
          }))
        );
      }
      await writeAuditLog(req.userProfile.id, "CREATE_ACTIVITY", "activity", created.id, {
        title: created.title,
        activityType: created.activityType
      });
      res.status(201).json({ activity: created });
    } catch (err) {
      console.error("Create activity error:", err);
      res.status(500).json({ error: "Failed to create interactive activity." });
    }
  });
  app.delete("/api/admin/activities/:id", requireAuth, requireRole(["super_admin"]), async (req, res) => {
    try {
      await db.delete(activities).where(eq4(activities.id, req.params.id));
      await writeAuditLog(req.userProfile.id, "DELETE_ACTIVITY", "activity", req.params.id);
      res.json({ ok: true });
    } catch (err) {
      console.error("Delete activity error:", err);
      res.status(500).json({ error: "Failed to delete activity." });
    }
  });
  app.post("/api/admin/interactions", requireAuth, requireRole(["super_admin", "teacher"]), async (req, res) => {
    try {
      const { lessonId, videoId, activityId, timestampSeconds, isRequired, resumeMode, preventForwardSeek } = req.body ?? {};
      const ts = Math.max(1, Math.floor(Number(timestampSeconds || 0)));
      if (!lessonId || !videoId || !activityId) {
        res.status(400).json({ error: "Lesson, video, and activity are required." });
        return;
      }
      const existing = await db.select().from(videoInteractions).where(eq4(videoInteractions.videoId, String(videoId)));
      const clash = existing.find((e) => Math.abs(e.timestampSeconds - ts) < 2);
      if (clash) {
        res.status(409).json({
          error: `Another activity already exists near ${ts}s (at ${clash.timestampSeconds}s). Keep checkpoints at least 2 seconds apart.`
        });
        return;
      }
      const [created] = await db.insert(videoInteractions).values({
        lessonId: String(lessonId),
        videoId: String(videoId),
        activityId: String(activityId),
        timestampSeconds: ts,
        isRequired: Boolean(isRequired ?? true),
        resumeMode: resumeMode === "auto" ? "auto" : "explicit_continue",
        preventForwardSeek: Boolean(preventForwardSeek ?? true),
        sortOrder: existing.length + 1
      }).returning();
      await writeAuditLog(req.userProfile.id, "ADD_TIMELINE_INTERACTION", "video_interaction", created.id, {
        timestampSeconds: ts,
        lessonId
      });
      res.status(201).json({ interaction: created });
    } catch (err) {
      console.error("Add timeline interaction error:", err);
      res.status(500).json({ error: "Failed to add timeline interaction." });
    }
  });
  app.patch("/api/admin/interactions/:id", requireAuth, requireRole(["super_admin", "teacher"]), async (req, res) => {
    try {
      const { timestampSeconds, isRequired, resumeMode, preventForwardSeek } = req.body ?? {};
      const [current] = await db.select().from(videoInteractions).where(eq4(videoInteractions.id, req.params.id)).limit(1);
      if (!current) {
        res.status(404).json({ error: "Timeline interaction not found." });
        return;
      }
      const nextTs = timestampSeconds !== void 0 ? Math.max(1, Math.floor(Number(timestampSeconds))) : current.timestampSeconds;
      if (nextTs !== current.timestampSeconds) {
        const siblings = await db.select().from(videoInteractions).where(eq4(videoInteractions.videoId, current.videoId));
        const clash = siblings.find((s) => s.id !== current.id && Math.abs(s.timestampSeconds - nextTs) < 2);
        if (clash) {
          res.status(409).json({ error: `Overlaps with checkpoint at ${clash.timestampSeconds}s.` });
          return;
        }
      }
      const [updated] = await db.update(videoInteractions).set({
        timestampSeconds: nextTs,
        ...isRequired !== void 0 ? { isRequired: Boolean(isRequired) } : {},
        ...resumeMode !== void 0 ? { resumeMode: resumeMode === "auto" ? "auto" : "explicit_continue" } : {},
        ...preventForwardSeek !== void 0 ? { preventForwardSeek: Boolean(preventForwardSeek) } : {}
      }).where(eq4(videoInteractions.id, current.id)).returning();
      await writeAuditLog(req.userProfile.id, "UPDATE_TIMELINE_INTERACTION", "video_interaction", current.id);
      res.json({ interaction: updated });
    } catch (err) {
      console.error("Update timeline interaction error:", err);
      res.status(500).json({ error: "Failed to update timeline interaction." });
    }
  });
  app.delete("/api/admin/interactions/:id", requireAuth, requireRole(["super_admin", "teacher"]), async (req, res) => {
    try {
      await db.delete(videoInteractions).where(eq4(videoInteractions.id, req.params.id));
      await writeAuditLog(req.userProfile.id, "DELETE_TIMELINE_INTERACTION", "video_interaction", req.params.id);
      res.json({ ok: true });
    } catch (err) {
      console.error("Delete timeline interaction error:", err);
      res.status(500).json({ error: "Failed to remove timeline interaction." });
    }
  });
  app.get("/api/admin/users", requireAuth, requireRole(["super_admin"]), async (_req, res) => {
    await syncExpiredSubscriptions();
    const [allUsers, allXp, allSubs, allClasses] = await Promise.all([
      db.select().from(profiles).orderBy(desc2(profiles.createdAt)),
      db.select().from(studentXp),
      db.select().from(subscriptions).orderBy(desc2(subscriptions.expiresAt)),
      db.select().from(classes)
    ]);
    const xpMap = new Map(allXp.map((x) => [x.studentId, x]));
    const classMap = new Map(allClasses.map((c) => [c.id, c]));
    res.json({
      users: allUsers.map((u) => {
        const userSubs = allSubs.filter((s) => s.studentId === u.id).map((s) => ({
          ...s,
          status: normalizeSubscriptionStatus(s.status),
          className: s.classId ? classMap.get(s.classId)?.name : null
        }));
        return {
          ...sanitizeProfile(u),
          xp: xpMap.get(u.id) || null,
          subscription: userSubs[0] || null,
          subscriptions: userSubs
        };
      })
    });
  });
  app.patch("/api/admin/users/:id", requireAuth, requireRole(["super_admin"]), async (req, res) => {
    try {
      const { roleName, isActive, classNumber } = req.body ?? {};
      const updates = { updatedAt: /* @__PURE__ */ new Date() };
      if (roleName && ["student", "super_admin", "teacher", "parent"].includes(roleName)) {
        const [roleRow] = await db.select().from(roles).where(eq4(roles.name, roleName)).limit(1);
        updates.roleName = roleName;
        if (roleRow) updates.roleId = roleRow.id;
      }
      if (isActive !== void 0) updates.isActive = Boolean(isActive);
      if (classNumber !== void 0) {
        const grade = classNumber ? Number(classNumber) : null;
        updates.classNumber = grade;
        if (grade) {
          const [cls] = await db.select().from(classes).where(eq4(classes.gradeNumber, grade)).limit(1);
          updates.selectedClassId = cls?.id ?? null;
        }
      }
      const [updated] = await db.update(profiles).set(updates).where(eq4(profiles.id, req.params.id)).returning();
      await writeAuditLog(req.userProfile.id, "UPDATE_USER", "profile", req.params.id, updates);
      res.json({ user: sanitizeProfile(updated) });
    } catch (err) {
      console.error("Update user error:", err);
      res.status(500).json({ error: "Failed to update user." });
    }
  });
  app.get("/api/admin/payments", requireAuth, requireRole(["super_admin"]), async (_req, res) => {
    const [allPayments, allUsers, allPlans, allClasses] = await Promise.all([
      db.select().from(payments).orderBy(desc2(payments.createdAt)),
      db.select().from(profiles),
      db.select().from(plans),
      db.select().from(classes)
    ]);
    const userMap = new Map(allUsers.map((u) => [u.id, sanitizeProfile(u)]));
    const planMap = new Map(allPlans.map((p) => [p.id, p]));
    const classMap = new Map(allClasses.map((c) => [c.id, c]));
    res.json({
      payments: allPayments.map((p) => ({
        ...p,
        student: userMap.get(p.studentId) || null,
        plan: planMap.get(p.planId) || null,
        classInfo: p.classId ? classMap.get(p.classId) || null : null
      }))
    });
  });
  app.get("/api/admin/plans", requireAuth, requireRole(["super_admin"]), async (_req, res) => {
    const rows = await loadEnrichedClassPlans();
    res.json({ plans: rows });
  });
  app.post("/api/admin/plans", requireAuth, requireRole(["super_admin"]), async (req, res) => {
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
        isActive
      } = req.body ?? {};
      const resolvedMonthly = Number(monthlyPriceInr ?? priceInr ?? 0);
      if (!classId || !name || Number.isNaN(resolvedMonthly) || resolvedMonthly < 0) {
        res.status(400).json({ error: "Class, plan name, and valid monthly price are required." });
        return;
      }
      const [cls] = await db.select().from(classes).where(eq4(classes.id, String(classId))).limit(1);
      if (!cls) {
        res.status(404).json({ error: "Class not found." });
        return;
      }
      const existingPlan = await db.select().from(plans).where(eq4(plans.classId, cls.id)).limit(1);
      const qPrice = quarterlyPriceInr !== void 0 && quarterlyPriceInr !== null && quarterlyPriceInr !== "" ? Math.max(0, Math.round(Number(quarterlyPriceInr))) : null;
      const aPrice = annualPriceInr !== void 0 && annualPriceInr !== null && annualPriceInr !== "" ? Math.max(0, Math.round(Number(annualPriceInr))) : null;
      if (existingPlan[0]) {
        const [updated] = await db.update(plans).set({
          name: String(name).trim(),
          description: String(description || existingPlan[0].description).trim(),
          priceInr: Math.round(resolvedMonthly),
          monthlyPriceInr: Math.round(resolvedMonthly),
          quarterlyPriceInr: qPrice,
          annualPriceInr: aPrice,
          durationDays: Math.max(1, Math.round(Number(durationDays || 30))),
          trialDays: Math.max(0, Math.round(Number(trialDays ?? 0))),
          ...Array.isArray(features) ? { features } : {},
          isActive: Boolean(isActive ?? true),
          updatedAt: /* @__PURE__ */ new Date()
        }).where(eq4(plans.id, existingPlan[0].id)).returning();
        await writeAuditLog(req.userProfile.id, "UPDATE_CLASS_PLAN", "plan", updated.id);
        res.status(200).json({ plan: updated });
        return;
      }
      const code = `CLASS_${cls.gradeNumber}_PLAN_${Date.now().toString().slice(-3)}`;
      const [created] = await db.insert(plans).values({
        classId: cls.id,
        code,
        name: String(name).trim(),
        description: String(description || `Interactive Mathematics plan for ${cls.name}`).trim(),
        billingCycle: "monthly",
        billingInterval: "monthly",
        priceInr: Math.round(resolvedMonthly),
        monthlyPriceInr: Math.round(resolvedMonthly),
        quarterlyPriceInr: qPrice,
        annualPriceInr: aPrice,
        currency: "INR",
        durationDays: Math.max(1, Math.round(Number(durationDays || 30))),
        trialDays: Math.max(0, Math.round(Number(trialDays ?? 0))),
        features: Array.isArray(features) ? features : [`Full ${cls.name} Access`],
        isActive: Boolean(isActive ?? true)
      }).returning();
      await writeAuditLog(req.userProfile.id, "CREATE_CLASS_PLAN", "plan", created.id);
      res.status(201).json({ plan: created });
    } catch (err) {
      console.error("Create plan error:", err);
      res.status(500).json({ error: "Failed to save class subscription plan." });
    }
  });
  app.patch("/api/admin/plans/:id", requireAuth, requireRole(["super_admin"]), async (req, res) => {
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
        isActive
      } = req.body ?? {};
      const nextMonthly = monthlyPriceInr !== void 0 ? Math.max(0, Math.round(Number(monthlyPriceInr))) : priceInr !== void 0 ? Math.max(0, Math.round(Number(priceInr))) : void 0;
      const [updated] = await db.update(plans).set({
        ...name !== void 0 ? { name: String(name).trim() } : {},
        ...description !== void 0 ? { description: String(description).trim() } : {},
        ...nextMonthly !== void 0 ? { priceInr: nextMonthly, monthlyPriceInr: nextMonthly } : {},
        ...quarterlyPriceInr !== void 0 ? {
          quarterlyPriceInr: quarterlyPriceInr === null || quarterlyPriceInr === "" ? null : Math.max(0, Math.round(Number(quarterlyPriceInr)))
        } : {},
        ...annualPriceInr !== void 0 ? {
          annualPriceInr: annualPriceInr === null || annualPriceInr === "" ? null : Math.max(0, Math.round(Number(annualPriceInr)))
        } : {},
        ...durationDays !== void 0 ? { durationDays: Math.max(1, Math.round(Number(durationDays))) } : {},
        ...trialDays !== void 0 ? { trialDays: Math.max(0, Math.round(Number(trialDays))) } : {},
        ...isActive !== void 0 ? { isActive: Boolean(isActive) } : {},
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq4(plans.id, req.params.id)).returning();
      if (!updated) {
        res.status(404).json({ error: "Plan not found." });
        return;
      }
      await writeAuditLog(req.userProfile.id, "UPDATE_PLAN", "plan", req.params.id, req.body);
      res.json({ plan: updated });
    } catch (err) {
      console.error("Update plan error:", err);
      res.status(500).json({ error: "Failed to update plan." });
    }
  });
  app.get("/api/admin/subscriptions", requireAuth, requireRole(["super_admin"]), async (req, res) => {
    try {
      await syncExpiredSubscriptions();
      const classId = req.query.classId ? String(req.query.classId) : "";
      const statusFilter = req.query.status ? String(req.query.status).toUpperCase() : "";
      const search = req.query.search ? String(req.query.search).trim().toLowerCase() : "";
      const [allSubs, allUsers, allClasses, allPlans, allPayments, allEvents] = await Promise.all([
        db.select().from(subscriptions).orderBy(desc2(subscriptions.createdAt)),
        db.select().from(profiles),
        db.select().from(classes).orderBy(asc2(classes.gradeNumber)),
        db.select().from(plans),
        db.select().from(payments),
        db.select().from(subscriptionEvents).orderBy(desc2(subscriptionEvents.createdAt)).limit(200)
      ]);
      const userMap = new Map(allUsers.map((u) => [u.id, sanitizeProfile(u)]));
      const classMap = new Map(allClasses.map((c) => [c.id, c]));
      const planMap = new Map(allPlans.map((p) => [p.id, p]));
      const payMap = new Map(allPayments.map((p) => [p.id, p]));
      const enriched = allSubs.map((s) => {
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
          events
        };
      }).filter((item) => {
        if (classId && item.classId !== classId) return false;
        if (statusFilter && item.status !== statusFilter) return false;
        if (search) {
          const hay = `${item.student?.fullName || ""} ${item.student?.email || ""} ${item.student?.phone || ""} ${item.classInfo?.name || ""}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      });
      res.json({ subscriptions: enriched, classes: allClasses });
    } catch (err) {
      console.error("Admin subscriptions list error:", err);
      res.status(500).json({ error: "Failed to load subscriptions." });
    }
  });
  app.post("/api/admin/subscriptions/grant", requireAuth, requireRole(["super_admin"]), async (req, res) => {
    try {
      const { studentId, classId, durationDays, notes, isComplimentary } = req.body ?? {};
      const days = Math.max(1, Math.round(Number(durationDays || 30)));
      if (!studentId || !classId) {
        res.status(400).json({ error: "Student and class are required." });
        return;
      }
      const [student] = await db.select().from(profiles).where(eq4(profiles.id, String(studentId))).limit(1);
      const [cls] = await db.select().from(classes).where(eq4(classes.id, String(classId))).limit(1);
      const [plan] = await db.select().from(plans).where(eq4(plans.classId, String(classId))).limit(1);
      if (!student || !cls || !plan) {
        res.status(404).json({ error: "Student, class, or class plan not found." });
        return;
      }
      const now = /* @__PURE__ */ new Date();
      const expiresAt = new Date(now.getTime() + days * 864e5);
      const [created] = await db.insert(subscriptions).values({
        studentId: student.id,
        classId: cls.id,
        planId: plan.id,
        status: "ACTIVE",
        billingInterval: "complimentary",
        isTrial: false,
        isComplimentary: Boolean(isComplimentary ?? true),
        notes: notes ? String(notes).trim() : "Granted by Super Admin",
        startsAt: now,
        expiresAt,
        autoRenew: false
      }).returning();
      await recordSubscriptionEvent({
        subscriptionId: created.id,
        eventType: "ADMIN_GRANTED_SUBSCRIPTION",
        performedBy: req.userProfile.id,
        eventData: { classId: cls.id, className: cls.name, durationDays: days, notes }
      });
      await createUserNotification({
        targetProfileId: student.id,
        targetRole: "student",
        targetClassNumber: cls.gradeNumber,
        title: `${cls.name} Access Granted`,
        body: `An administrator granted you ${days} days of ${cls.name} Mathematics access (valid until ${expiresAt.toLocaleDateString("en-IN")}).`,
        createdBy: req.userProfile.id
      });
      res.status(201).json({ subscription: created });
    } catch (err) {
      console.error("Grant subscription error:", err);
      res.status(500).json({ error: "Failed to grant class subscription." });
    }
  });
  app.post("/api/admin/subscriptions/:id/extend", requireAuth, requireRole(["super_admin"]), async (req, res) => {
    try {
      const extraDays = Math.max(1, Math.round(Number(req.body?.extraDays || 30)));
      const [sub] = await db.select().from(subscriptions).where(eq4(subscriptions.id, req.params.id)).limit(1);
      if (!sub) {
        res.status(404).json({ error: "Subscription not found." });
        return;
      }
      const baseMs = Math.max(Date.now(), new Date(sub.expiresAt).getTime());
      const nextExpiry = new Date(baseMs + extraDays * 864e5);
      const [updated] = await db.update(subscriptions).set({ status: "ACTIVE", expiresAt: nextExpiry, updatedAt: /* @__PURE__ */ new Date() }).where(eq4(subscriptions.id, sub.id)).returning();
      await recordSubscriptionEvent({
        subscriptionId: sub.id,
        eventType: "ADMIN_EXTENDED_SUBSCRIPTION",
        performedBy: req.userProfile.id,
        eventData: { extraDays, expiresAt: nextExpiry.toISOString() }
      });
      res.json({ subscription: updated });
    } catch (err) {
      console.error("Extend subscription error:", err);
      res.status(500).json({ error: "Failed to extend subscription." });
    }
  });
  app.post("/api/admin/subscriptions/:id/suspend", requireAuth, requireRole(["super_admin"]), async (req, res) => {
    try {
      const [updated] = await db.update(subscriptions).set({ status: "SUSPENDED", updatedAt: /* @__PURE__ */ new Date() }).where(eq4(subscriptions.id, req.params.id)).returning();
      if (!updated) {
        res.status(404).json({ error: "Subscription not found." });
        return;
      }
      await recordSubscriptionEvent({
        subscriptionId: updated.id,
        eventType: "SUBSCRIPTION_SUSPENDED",
        performedBy: req.userProfile.id,
        eventData: { reason: req.body?.reason || "Suspended by administrator" }
      });
      res.json({ subscription: updated });
    } catch (err) {
      console.error("Suspend subscription error:", err);
      res.status(500).json({ error: "Failed to suspend subscription." });
    }
  });
  app.post("/api/admin/subscriptions/:id/cancel", requireAuth, requireRole(["super_admin"]), async (req, res) => {
    try {
      const [updated] = await db.update(subscriptions).set({ status: "CANCELLED", autoRenew: false, updatedAt: /* @__PURE__ */ new Date() }).where(eq4(subscriptions.id, req.params.id)).returning();
      if (!updated) {
        res.status(404).json({ error: "Subscription not found." });
        return;
      }
      await recordSubscriptionEvent({
        subscriptionId: updated.id,
        eventType: "SUBSCRIPTION_CANCELLED",
        performedBy: req.userProfile.id,
        eventData: { reason: req.body?.reason || "Cancelled by administrator" }
      });
      res.json({ subscription: updated });
    } catch (err) {
      console.error("Admin cancel subscription error:", err);
      res.status(500).json({ error: "Failed to cancel subscription." });
    }
  });
  app.post("/api/admin/subscriptions/:id/refund", requireAuth, requireRole(["super_admin"]), async (req, res) => {
    try {
      const [sub] = await db.select().from(subscriptions).where(eq4(subscriptions.id, req.params.id)).limit(1);
      if (!sub) {
        res.status(404).json({ error: "Subscription not found." });
        return;
      }
      const [updated] = await db.update(subscriptions).set({ status: "REFUNDED", autoRenew: false, updatedAt: /* @__PURE__ */ new Date() }).where(eq4(subscriptions.id, sub.id)).returning();
      if (sub.paymentId) {
        await db.update(payments).set({ status: "REFUNDED", updatedAt: /* @__PURE__ */ new Date() }).where(eq4(payments.id, sub.paymentId));
      }
      await recordSubscriptionEvent({
        subscriptionId: sub.id,
        eventType: "SUBSCRIPTION_REFUNDED",
        performedBy: req.userProfile.id,
        eventData: { reason: req.body?.reason || "Refunded by administrator" }
      });
      await createUserNotification({
        targetProfileId: sub.studentId,
        targetRole: "student",
        title: "Subscription Refunded",
        body: "Your subscription payment has been refunded and access has been closed.",
        createdBy: req.userProfile.id
      });
      res.json({ subscription: updated });
    } catch (err) {
      console.error("Refund subscription error:", err);
      res.status(500).json({ error: "Failed to refund subscription." });
    }
  });
  app.get("/api/admin/notifications", requireAuth, requireRole(["super_admin"]), async (_req, res) => {
    const rows = await db.select().from(notifications).orderBy(desc2(notifications.createdAt)).limit(40);
    res.json({ notifications: rows });
  });
  app.post("/api/admin/notifications", requireAuth, requireRole(["super_admin"]), async (req, res) => {
    try {
      const { title, body, targetRole, targetClassNumber, channel } = req.body ?? {};
      if (!title || !body) {
        res.status(400).json({ error: "Notification title and message body are required." });
        return;
      }
      const [created] = await db.insert(notifications).values({
        title: String(title).trim(),
        body: String(body).trim(),
        targetRole: String(targetRole || "student"),
        targetClassNumber: targetClassNumber ? Number(targetClassNumber) : null,
        channel: String(channel || "in_app"),
        createdBy: req.userProfile.id
      }).returning();
      await writeAuditLog(req.userProfile.id, "SEND_NOTIFICATION", "notification", created.id);
      res.status(201).json({ notification: created });
    } catch (err) {
      console.error("Send notification error:", err);
      res.status(500).json({ error: "Failed to send announcement." });
    }
  });
  app.get("/api/teacher/workspace", requireAuth, requireRole(["teacher", "super_admin"]), async (req, res) => {
    const assignments = await db.select().from(teacherAssignments).where(eq4(teacherAssignments.teacherId, req.userProfile.id));
    const courseIds = assignments.map((a) => a.courseId);
    const assignedCourses = courseIds.length ? await db.select().from(courses).where(inArray3(courses.id, courseIds)) : await db.select().from(courses).where(ne2(courses.slug, PUBLIC_SAMPLE_COURSE_SLUG2)).limit(3);
    const students = await db.select().from(profiles).where(eq4(profiles.roleName, "student"));
    res.json({
      assignedCourses,
      students: students.map(sanitizeProfile)
    });
  });
  app.get("/api/parent/children", requireAuth, requireRole(["parent", "super_admin"]), async (req, res) => {
    const links = await db.select().from(parentStudentLinks).where(eq4(parentStudentLinks.parentId, req.userProfile.id));
    const childIds = links.map((l) => l.studentId);
    if (!childIds.length) {
      res.json({ children: [] });
      return;
    }
    for (const cid of childIds) {
      await syncExpiredSubscriptions(cid);
    }
    const [childProfiles, childXps, childProg, childAns, childSubs, allClasses, allPlans] = await Promise.all([
      db.select().from(profiles).where(inArray3(profiles.id, childIds)),
      db.select().from(studentXp).where(inArray3(studentXp.studentId, childIds)),
      db.select().from(lessonProgress).where(inArray3(lessonProgress.studentId, childIds)),
      db.select().from(studentAnswers).where(inArray3(studentAnswers.studentId, childIds)),
      db.select().from(subscriptions).where(inArray3(subscriptions.studentId, childIds)).orderBy(desc2(subscriptions.expiresAt)),
      db.select().from(classes),
      db.select().from(plans)
    ]);
    const classMap = new Map(allClasses.map((c) => [c.id, c]));
    const planMap = new Map(allPlans.map((p) => [p.id, p]));
    const children = childProfiles.map((c) => {
      const xp = childXps.find((x) => x.studentId === c.id);
      const prog = childProg.filter((p) => p.studentId === c.id);
      const ans = childAns.filter((a) => a.studentId === c.id);
      const subs = childSubs.filter((s) => s.studentId === c.id).map((s) => ({
        ...s,
        status: normalizeSubscriptionStatus(s.status),
        classInfo: s.classId ? classMap.get(s.classId) || null : null,
        plan: planMap.get(s.planId) || null
      }));
      const accuracy = ans.length ? Math.round(ans.filter((a) => a.isCorrect).length / ans.length * 100) : 0;
      return {
        profile: sanitizeProfile(c),
        xp: xp || { totalXp: 0, currentLevel: 1, streakDays: 0, weeklyCompletedMinutes: 0, weeklyGoalMinutes: 90 },
        completedLessons: prog.filter((p) => p.isCompleted).length,
        inProgressLessons: prog.filter((p) => !p.isCompleted).length,
        totalAnswers: ans.length,
        accuracyPercent: accuracy,
        subscriptions: subs
      };
    });
    res.json({ children });
  });
  if (attachFrontend) {
    if (!IS_PROD) {
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: "spa"
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(process.cwd(), "dist");
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        const indexFile = path.join(distDir, "index.html");
        if (fs.existsSync(indexFile)) {
          res.sendFile(indexFile);
        } else {
          res.status(404).send("Build output not found.");
        }
      });
    }
  }
  return app;
}
var isMainEntry = typeof process.argv[1] === "string" && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMainEntry) {
  createApp({ attachFrontend: true }).then((app) => {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Vees Square server listening on http://0.0.0.0:${PORT}`);
    });
  }).catch((err) => {
    console.error("Fatal server startup error:", err);
    process.exit(1);
  });
}
export {
  createApp
};
