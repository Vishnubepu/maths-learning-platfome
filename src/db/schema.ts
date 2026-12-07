import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

// 1. Roles
export const roles = pgTable('roles', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull().unique(), // 'student' | 'super_admin' | 'teacher' | 'parent'
  description: text('description').notNull(),
  permissions: jsonb('permissions').$type<string[]>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 1b. Admin Categories (Granular RBAC Permission Groups)
export const adminCategories = pgTable('admin_categories', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull().unique(),
  description: text('description').notNull(),
  permissions: jsonb('permissions').$type<string[]>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 2. Curricula
export const curricula = pgTable('curricula', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: text('code').notNull().unique(), // 'CBSE', 'KERALA', 'ICSE'
  name: text('name').notNull(),
  description: text('description').notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 3. Classes (Class 1 to Class 10)
export const classes = pgTable('classes', {
  id: uuid('id').defaultRandom().primaryKey(),
  gradeNumber: integer('grade_number').notNull().unique(),
  name: text('name').notNull(), // 'Class 1' .. 'Class 10'
  ageBand: text('age_band').notNull(), // 'early' (1-3) | 'middle' (4-7) | 'senior' (8-10)
  description: text('description').notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 4. Subjects
export const subjects = pgTable('subjects', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: text('code').notNull().unique(), // 'MATH'
  name: text('name').notNull(),
  description: text('description').notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 5. Profiles
export const profiles = pgTable(
  'profiles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    uid: text('uid').notNull().unique(), // Firebase UID or server auth UID
    email: text('email').notNull().unique(),
    phone: text('phone'),
    parentContact: text('parent_contact'),
    fullName: text('full_name').notNull(),
    roleId: uuid('role_id').references(() => roles.id),
    roleName: text('role_name').notNull().default('student'),
    adminCategoryId: uuid('admin_category_id').references(() => adminCategories.id, { onDelete: 'set null' }),
    classNumber: integer('class_number').default(6),
    selectedClassId: uuid('selected_class_id').references(() => classes.id),
    curriculumId: uuid('curriculum_id').references(() => curricula.id),
    avatarConfig: jsonb('avatar_config')
      .$type<{ style: string; accent: string; frame: string }>()
      .default({ style: 'owl', accent: '#2563EB', frame: 'indigo' })
      .notNull(),
    ageGroup: text('age_group').default('middle').notNull(),
    parentConsent: boolean('parent_consent').default(false).notNull(),
    passwordHash: text('password_hash'),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('profiles_role_idx').on(table.roleName),
    index('profiles_selected_class_idx').on(table.selectedClassId),
    index('profiles_admin_category_idx').on(table.adminCategoryId),
  ]
);

// 6. Courses
export const courses = pgTable(
  'courses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull().unique(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    curriculumId: uuid('curriculum_id')
      .references(() => curricula.id)
      .notNull(),
    classId: uuid('class_id')
      .references(() => classes.id)
      .notNull(),
    subjectId: uuid('subject_id')
      .references(() => subjects.id)
      .notNull(),
    thumbnailUrl: text('thumbnail_url').notNull(),
    isPublished: boolean('is_published').default(true).notNull(),
    isFreeDemo: boolean('is_free_demo').default(false).notNull(),
    sortOrder: integer('sort_order').default(0).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('courses_class_idx').on(table.classId),
    index('courses_curriculum_idx').on(table.curriculumId),
  ]
);

// 7. Chapters
export const chapters = pgTable(
  'chapters',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    courseId: uuid('course_id')
      .references(() => courses.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    thumbnailUrl: text('thumbnail_url')
      .default('/src/assets/images/class_middle_puzzles_1796469964022.jpg')
      .notNull(),
    isPublished: boolean('is_published').default(true).notNull(),
    sortOrder: integer('sort_order').default(0).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('chapters_course_idx').on(table.courseId)]
);

// 7b. Subtopics (Chapter -> Subtopic -> Lesson hierarchy)
export const subtopics = pgTable(
  'subtopics',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    chapterId: uuid('chapter_id')
      .references(() => chapters.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    isPublished: boolean('is_published').default(true).notNull(),
    sortOrder: integer('sort_order').default(0).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('subtopics_chapter_idx').on(table.chapterId)]
);

// 8. Lessons
export const lessons = pgTable(
  'lessons',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    chapterId: uuid('chapter_id')
      .references(() => chapters.id, { onDelete: 'cascade' })
      .notNull(),
    subtopicId: uuid('subtopic_id').references(() => subtopics.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    summary: text('summary').notNull(),
    durationSeconds: integer('duration_seconds').default(900).notNull(),
    isFreePreview: boolean('is_free_preview').default(false).notNull(),
    isPublished: boolean('is_published').default(true).notNull(),
    sortOrder: integer('sort_order').default(0).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('lessons_chapter_idx').on(table.chapterId),
    index('lessons_subtopic_idx').on(table.subtopicId),
  ]
);

// 9. Videos
export const videos = pgTable(
  'videos',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    lessonId: uuid('lesson_id')
      .references(() => lessons.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    provider: text('provider').default('html5_local').notNull(), // 'html5_local' | 'bunny_stream' | 'mux'
    videoUrl: text('video_url').notNull(),
    thumbnailUrl: text('thumbnail_url').notNull(),
    durationSeconds: integer('duration_seconds').default(45).notNull(),
    processingStatus: text('processing_status').default('ready').notNull(),
    isFreeDemo: boolean('is_free_demo').default(false).notNull(),
    sortOrder: integer('sort_order').default(0).notNull(),
    isPublished: boolean('is_published').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('videos_lesson_idx').on(table.lessonId)]
);

// 10. Activities
export const activities = pgTable('activities', {
  id: uuid('id').defaultRandom().primaryKey(),
  title: text('title').notNull(),
  activityType: text('activity_type').notNull(),
  instructions: text('instructions').notNull(),
  question: text('question').notNull(),
  config: jsonb('config').$type<Record<string, unknown>>().notNull().default({}),
  correctAnswer: jsonb('correct_answer').$type<unknown>().notNull(),
  explanation: text('explanation').notNull(),
  hint: text('hint'),
  difficulty: text('difficulty').default('medium').notNull(),
  points: integer('points').default(25).notNull(),
  maxRetries: integer('max_retries').default(2).notNull(),
  timeLimitSeconds: integer('time_limit_seconds'),
  status: text('status').default('published').notNull(), // 'draft' | 'published'
  subjectId: uuid('subject_id').references(() => subjects.id),
  classId: uuid('class_id').references(() => classes.id),
  createdBy: uuid('created_by').references(() => profiles.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 11. Activity Options
export const activityOptions = pgTable(
  'activity_options',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    activityId: uuid('activity_id')
      .references(() => activities.id, { onDelete: 'cascade' })
      .notNull(),
    optionKey: text('option_key').notNull(),
    label: text('label').notNull(),
    isCorrect: boolean('is_correct').default(false).notNull(),
    sortOrder: integer('sort_order').default(0).notNull(),
  },
  (table) => [index('activity_options_activity_idx').on(table.activityId)]
);

// 12. Video Interactions
export const videoInteractions = pgTable(
  'video_interactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    lessonId: uuid('lesson_id')
      .references(() => lessons.id, { onDelete: 'cascade' })
      .notNull(),
    videoId: uuid('video_id')
      .references(() => videos.id, { onDelete: 'cascade' })
      .notNull(),
    activityId: uuid('activity_id')
      .references(() => activities.id, { onDelete: 'cascade' })
      .notNull(),
    timestampSeconds: integer('timestamp_seconds').notNull(),
    isRequired: boolean('is_required').default(true).notNull(),
    resumeMode: text('resume_mode').default('explicit_continue').notNull(), // 'auto' | 'explicit_continue'
    preventForwardSeek: boolean('prevent_forward_seek').default(true).notNull(),
    sortOrder: integer('sort_order').default(0).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('video_interactions_unique_ts_idx').on(table.videoId, table.timestampSeconds),
    index('video_interactions_lesson_idx').on(table.lessonId),
  ]
);

// 12b. Chapter / Lesson Assessments
export interface AssessmentQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export const assessments = pgTable(
  'assessments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    classId: uuid('class_id')
      .references(() => classes.id, { onDelete: 'cascade' })
      .notNull(),
    chapterId: uuid('chapter_id')
      .references(() => chapters.id, { onDelete: 'cascade' })
      .notNull(),
    lessonId: uuid('lesson_id').references(() => lessons.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    description: text('description').notNull(),
    passingPercent: integer('passing_percent').default(60).notNull(),
    questions: jsonb('questions').$type<AssessmentQuestion[]>().default([]).notNull(),
    isPublished: boolean('is_published').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('assessments_class_idx').on(table.classId),
    index('assessments_chapter_idx').on(table.chapterId),
  ]
);

// 12c. Assessment Submissions
export const assessmentSubmissions = pgTable(
  'assessment_submissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    assessmentId: uuid('assessment_id')
      .references(() => assessments.id, { onDelete: 'cascade' })
      .notNull(),
    studentId: uuid('student_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    answers: jsonb('answers').$type<number[]>().default([]).notNull(),
    scorePercent: integer('score_percent').notNull(),
    passed: boolean('passed').notNull(),
    submittedAt: timestamp('submitted_at').defaultNow().notNull(),
  },
  (table) => [index('assessment_submissions_student_idx').on(table.studentId, table.assessmentId)]
);

// 13. Student Answers
export const studentAnswers = pgTable(
  'student_answers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    studentId: uuid('student_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    lessonId: uuid('lesson_id')
      .references(() => lessons.id, { onDelete: 'cascade' })
      .notNull(),
    interactionId: uuid('interaction_id').references(() => videoInteractions.id, {
      onDelete: 'set null',
    }),
    activityId: uuid('activity_id')
      .references(() => activities.id, { onDelete: 'cascade' })
      .notNull(),
    submittedAnswer: jsonb('submitted_answer').$type<unknown>().notNull(),
    isCorrect: boolean('is_correct').notNull(),
    attemptNumber: integer('attempt_number').default(1).notNull(),
    xpAwarded: integer('xp_awarded').default(0).notNull(),
    answeredAt: timestamp('answered_at').defaultNow().notNull(),
  },
  (table) => [index('student_answers_student_lesson_idx').on(table.studentId, table.lessonId)]
);

// 14. Lesson Progress
export const lessonProgress = pgTable(
  'lesson_progress',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    studentId: uuid('student_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    lessonId: uuid('lesson_id')
      .references(() => lessons.id, { onDelete: 'cascade' })
      .notNull(),
    lastPositionSeconds: integer('last_position_seconds').default(0).notNull(),
    completedInteractionIds: jsonb('completed_interaction_ids').$type<string[]>().default([]).notNull(),
    completionPercent: integer('completion_percent').default(0).notNull(),
    isCompleted: boolean('is_completed').default(false).notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('lesson_progress_student_lesson_uidx').on(table.studentId, table.lessonId)]
);

// 15. Student XP
export const studentXp = pgTable('student_xp', {
  id: uuid('id').defaultRandom().primaryKey(),
  studentId: uuid('student_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  totalXp: integer('total_xp').default(0).notNull(),
  currentLevel: integer('current_level').default(1).notNull(),
  streakDays: integer('streak_days').default(1).notNull(),
  weeklyGoalMinutes: integer('weekly_goal_minutes').default(90).notNull(),
  weeklyCompletedMinutes: integer('weekly_completed_minutes').default(15).notNull(),
  claimedMissions: jsonb('claimed_missions').$type<Record<string, string>>().default({}).notNull(),
  mysteryRewardsClaimed: integer('mystery_rewards_claimed').default(0).notNull(),
  lastActiveDate: text('last_active_date'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 16. Achievements
export const achievements = pgTable('achievements', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: text('code').notNull().unique(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  badgeType: text('badge_type').notNull(),
  xpBonus: integer('xp_bonus').default(50).notNull(),
  criteria: jsonb('criteria').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 17. Student Achievements
export const studentAchievements = pgTable(
  'student_achievements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    studentId: uuid('student_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    achievementId: uuid('achievement_id')
      .references(() => achievements.id, { onDelete: 'cascade' })
      .notNull(),
    earnedAt: timestamp('earned_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('student_achievements_uidx').on(table.studentId, table.achievementId)]
);

// 18. Daily Missions
export const dailyMissions = pgTable('daily_missions', {
  id: uuid('id').defaultRandom().primaryKey(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  targetCount: integer('target_count').default(1).notNull(),
  xpReward: integer('xp_reward').default(40).notNull(),
  missionType: text('mission_type').notNull(), // 'activities_completed' | 'lessons_watched' | 'perfect_answer'
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 19. Class-Wise Subscription Plans (reuses existing `plans` table)
export const plans = pgTable(
  'plans',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    classId: uuid('class_id').references(() => classes.id, { onDelete: 'cascade' }),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    description: text('description').notNull(),
    billingCycle: text('billing_cycle').notNull(), // 'monthly' | 'quarterly' | 'annual' | 'free_demo'
    billingInterval: text('billing_interval').default('monthly').notNull(),
    priceInr: integer('price_inr').notNull(),
    monthlyPriceInr: integer('monthly_price_inr'),
    quarterlyPriceInr: integer('quarterly_price_inr'),
    annualPriceInr: integer('annual_price_inr'),
    currency: text('currency').default('INR').notNull(),
    durationDays: integer('duration_days').notNull(),
    trialDays: integer('trial_days').default(0).notNull(),
    allowedCourseIds: jsonb('allowed_course_ids').$type<string[]>().default([]).notNull(),
    features: jsonb('features').$type<string[]>().default([]).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('plans_class_idx').on(table.classId)]
);

// 20. Class-Wise Subscriptions
// Statuses: PENDING | ACTIVE | EXPIRED | CANCELLED | REFUNDED | SUSPENDED
export const subscriptions = pgTable(
  'subscriptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    studentId: uuid('student_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    classId: uuid('class_id').references(() => classes.id, { onDelete: 'cascade' }),
    planId: uuid('plan_id')
      .references(() => plans.id)
      .notNull(),
    status: text('status').notNull().default('PENDING'), // PENDING | ACTIVE | EXPIRED | CANCELLED | REFUNDED | SUSPENDED
    billingInterval: text('billing_interval').default('monthly').notNull(),
    isTrial: boolean('is_trial').default(false).notNull(),
    isComplimentary: boolean('is_complimentary').default(false).notNull(),
    paymentId: uuid('payment_id'),
    notes: text('notes'),
    startsAt: timestamp('starts_at').defaultNow().notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    autoRenew: boolean('auto_renew').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('subscriptions_student_idx').on(table.studentId),
    index('subscriptions_student_class_status_idx').on(
      table.studentId,
      table.classId,
      table.status
    ),
  ]
);

// 21. Payments
export const payments = pgTable(
  'payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    studentId: uuid('student_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    planId: uuid('plan_id')
      .references(() => plans.id)
      .notNull(),
    classId: uuid('class_id').references(() => classes.id),
    subscriptionId: uuid('subscription_id').references(() => subscriptions.id),
    billingInterval: text('billing_interval').default('monthly').notNull(),
    razorpayOrderId: text('razorpay_order_id').unique(),
    razorpayPaymentId: text('razorpay_payment_id'),
    razorpaySignature: text('razorpay_signature'),
    webhookEventId: text('webhook_event_id'),
    amountInr: integer('amount_inr').notNull(),
    currency: text('currency').default('INR').notNull(),
    status: text('status').notNull(), // 'CREATED' | 'PAID' | 'FAILED' | 'REFUNDED'
    failureReason: text('failure_reason'),
    receiptNumber: text('receipt_number'),
    verifiedAt: timestamp('verified_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('payments_student_idx').on(table.studentId),
    index('payments_class_idx').on(table.classId),
  ]
);

// 21b. Subscription Audit Events
export const subscriptionEvents = pgTable(
  'subscription_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    subscriptionId: uuid('subscription_id')
      .references(() => subscriptions.id, { onDelete: 'cascade' })
      .notNull(),
    eventType: text('event_type').notNull(),
    performedBy: uuid('performed_by').references(() => profiles.id, { onDelete: 'set null' }),
    eventData: jsonb('event_data').$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('subscription_events_sub_idx').on(table.subscriptionId)]
);

// 22. Notifications
export const notifications = pgTable('notifications', {
  id: uuid('id').defaultRandom().primaryKey(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  targetRole: text('target_role').default('student').notNull(),
  targetProfileId: uuid('target_profile_id').references(() => profiles.id, { onDelete: 'cascade' }),
  targetClassNumber: integer('target_class_number'),
  channel: text('channel').default('in_app').notNull(), // 'in_app' | 'web_push' | 'email'
  scheduledFor: timestamp('scheduled_for'),
  sentAt: timestamp('sent_at').defaultNow(),
  createdBy: uuid('created_by').references(() => profiles.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 23. Notification Reads
export const notificationReads = pgTable(
  'notification_reads',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    notificationId: uuid('notification_id')
      .references(() => notifications.id, { onDelete: 'cascade' })
      .notNull(),
    profileId: uuid('profile_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    readAt: timestamp('read_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('notification_reads_uidx').on(table.notificationId, table.profileId)]
);

// 24. Parent Student Links
export const parentStudentLinks = pgTable(
  'parent_student_links',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    parentId: uuid('parent_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    studentId: uuid('student_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    relationship: text('relationship').default('parent').notNull(),
    consentVerified: boolean('consent_verified').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('parent_student_links_uidx').on(table.parentId, table.studentId)]
);

// 25. Teacher Assignments
export const teacherAssignments = pgTable(
  'teacher_assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    teacherId: uuid('teacher_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    courseId: uuid('course_id')
      .references(() => courses.id, { onDelete: 'cascade' })
      .notNull(),
    classId: uuid('class_id').references(() => classes.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('teacher_assignments_uidx').on(table.teacherId, table.courseId)]
);

// 26. Audit Logs
export const auditLogs = pgTable('audit_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  actorId: uuid('actor_id').references(() => profiles.id, { onDelete: 'set null' }),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id'),
  details: jsonb('details').$type<Record<string, unknown>>(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 27. Contact Inquiries
export const contactInquiries = pgTable('contact_inquiries', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  classInterest: text('class_interest'),
  message: text('message').notNull(),
  status: text('status').default('new').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 28. Website Control Center Settings
export const websiteSettings = pgTable('website_settings', {
  id: uuid('id').defaultRandom().primaryKey(),
  sectionKey: text('section_key').notNull().unique(),
  label: text('label').notNull(),
  description: text('description').notNull(),
  isEnabled: boolean('is_enabled').default(true).notNull(),
  updatedBy: uuid('updated_by').references(() => profiles.id, { onDelete: 'set null' }),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Relations
export const coursesRelations = relations(courses, ({ one, many }) => ({
  curriculum: one(curricula, { fields: [courses.curriculumId], references: [curricula.id] }),
  classLevel: one(classes, { fields: [courses.classId], references: [classes.id] }),
  subject: one(subjects, { fields: [courses.subjectId], references: [subjects.id] }),
  chapters: many(chapters),
}));

export const chaptersRelations = relations(chapters, ({ one, many }) => ({
  course: one(courses, { fields: [chapters.courseId], references: [courses.id] }),
  subtopics: many(subtopics),
  lessons: many(lessons),
  assessments: many(assessments),
}));

export const subtopicsRelations = relations(subtopics, ({ one, many }) => ({
  chapter: one(chapters, { fields: [subtopics.chapterId], references: [chapters.id] }),
  lessons: many(lessons),
}));

export const lessonsRelations = relations(lessons, ({ one, many }) => ({
  chapter: one(chapters, { fields: [lessons.chapterId], references: [chapters.id] }),
  subtopic: one(subtopics, { fields: [lessons.subtopicId], references: [subtopics.id] }),
  videos: many(videos),
  interactions: many(videoInteractions),
}));

export const activitiesRelations = relations(activities, ({ many }) => ({
  options: many(activityOptions),
}));

export const activityOptionsRelations = relations(activityOptions, ({ one }) => ({
  activity: one(activities, { fields: [activityOptions.activityId], references: [activities.id] }),
}));

export const videoInteractionsRelations = relations(videoInteractions, ({ one }) => ({
  lesson: one(lessons, { fields: [videoInteractions.lessonId], references: [lessons.id] }),
  video: one(videos, { fields: [videoInteractions.videoId], references: [videos.id] }),
  activity: one(activities, { fields: [videoInteractions.activityId], references: [activities.id] }),
}));
