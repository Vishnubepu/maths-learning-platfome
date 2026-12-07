import { and, asc, count, eq, inArray, isNull, ne } from 'drizzle-orm';
import { db } from './index.ts';
import {
  achievements,
  activities,
  activityOptions,
  adminCategories,
  assessments,
  chapters,
  classes,
  courses,
  curricula,
  dailyMissions,
  lessonProgress,
  lessons,
  notifications,
  parentStudentLinks,
  payments,
  plans,
  profiles,
  roles,
  studentAchievements,
  studentXp,
  subjects,
  subscriptionEvents,
  subscriptions,
  subtopics,
  teacherAssignments,
  videoInteractions,
  videos,
  websiteSettings,
} from './schema.ts';
import { WEBSITE_SECTIONS } from '../utils/adminPermissions.ts';

const PUBLIC_SAMPLE_COURSE_SLUG = 'sample-interactive-preview';

let seedPromise: Promise<void> | null = null;

export async function ensureSeedData(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

function getDefaultClassPlanPricing(grade: number) {
  if (grade <= 3) {
    return {
      monthly: 399,
      quarterly: 999,
      annual: 3299,
      trialDays: 7,
    };
  }
  if (grade <= 7) {
    return {
      monthly: 499,
      quarterly: 1299,
      annual: 3999,
      trialDays: 7,
    };
  }
  return {
    monthly: 599,
    quarterly: 1599,
    annual: 4799,
    trialDays: 7,
  };
}

async function runSeed(): Promise<void> {
  const existingRoles = await db.select({ value: count() }).from(roles);
  if (Number(existingRoles[0]?.value ?? 0) === 0) {
    await insertInitialData();
  }

  await ensureClassWiseSubscriptionsData();
}

async function insertInitialData(): Promise<void> {
  // 1. Seed Roles
  const [studentRole, adminRole, teacherRole, parentRole] = await db
    .insert(roles)
    .values([
      {
        name: 'student',
        description: 'Student learner accessing subscribed class courses and interactive video lessons',
        permissions: ['courses:read', 'lessons:play', 'activities:submit', 'xp:read'],
      },
      {
        name: 'super_admin',
        description: 'Platform owner with full administrative access across Vees Square',
        permissions: ['*'],
      },
      {
        name: 'teacher',
        description: 'Assigned educator managing lessons, questions, and student progress',
        permissions: ['courses:read', 'lessons:edit', 'activities:create', 'analytics:assigned'],
      },
      {
        name: 'parent',
        description: 'Guardian viewing linked child learning progress and managing class subscriptions',
        permissions: ['child:progress', 'reports:read', 'notifications:read', 'subscriptions:purchase'],
      },
    ])
    .returning();

  // 2. Seed Curricula
  const [cbse, kerala, icse] = await db
    .insert(curricula)
    .values([
      {
        code: 'CBSE',
        name: 'CBSE Mathematics',
        description: 'NCERT-aligned interactive mathematics curriculum for Classes 1 to 10.',
        isActive: true,
      },
      {
        code: 'KERALA',
        name: 'Kerala State Syllabus',
        description: 'SCERT Kerala mathematics curriculum with visual concept explorations.',
        isActive: true,
      },
      {
        code: 'ICSE',
        name: 'ICSE Mathematics',
        description: 'CISCE structured problem-solving mathematics curriculum.',
        isActive: true,
      },
    ])
    .returning();

  // 3. Seed Classes 1–10
  const classRows = await db
    .insert(classes)
    .values([
      { gradeNumber: 1, name: 'Class 1', ageBand: 'early', description: 'Counting, shapes, and playful number patterns.' },
      { gradeNumber: 2, name: 'Class 2', ageBand: 'early', description: 'Place value, addition, subtraction, and clock reading.' },
      { gradeNumber: 3, name: 'Class 3', ageBand: 'early', description: 'Multiplication tables, fractions intro, and measurement.' },
      { gradeNumber: 4, name: 'Class 4', ageBand: 'middle', description: 'Long division, factors, area, and symmetry.' },
      { gradeNumber: 5, name: 'Class 5', ageBand: 'middle', description: 'Decimals, percentages, volume, and data charts.' },
      { gradeNumber: 6, name: 'Class 6', ageBand: 'middle', description: 'Fractions mastery, ratios, integers, and basic algebra.' },
      { gradeNumber: 7, name: 'Class 7', ageBand: 'middle', description: 'Linear equations, triangle congruence, and rational numbers.' },
      { gradeNumber: 8, name: 'Class 8', ageBand: 'senior', description: 'Algebraic identities, quadrilaterals, exponents, and graphs.' },
      { gradeNumber: 9, name: 'Class 9', ageBand: 'senior', description: 'Polynomials, coordinate geometry, Euclid proofs, and circles.' },
      { gradeNumber: 10, name: 'Class 10', ageBand: 'senior', description: 'Quadratic equations, trigonometry, mensuration, and probability.' },
    ])
    .returning();

  const classByGrade = new Map(classRows.map((c) => [c.gradeNumber, c]));

  // 4. Seed Subjects (Mathematics first, extensible)
  const [mathSubject] = await db
    .insert(subjects)
    .values([
      {
        code: 'MATH',
        name: 'Mathematics',
        description: 'Core interactive visual mathematics from foundational numeracy to board exam mastery.',
        isActive: true,
      },
    ])
    .returning();

  // 5. Seed Demo Profiles
  const [adminUser, aaravStudent, diyaStudent, rohanStudent, priyaTeacher, meeraParent] = await db
    .insert(profiles)
    .values([
      {
        uid: 'demo-super-admin',
        email: 'vishnuprasadk85@gmail.com',
        fullName: 'Vishnu Prasad',
        roleId: adminRole.id,
        roleName: 'super_admin',
        classNumber: null,
        selectedClassId: null,
        curriculumId: cbse.id,
        ageGroup: 'senior',
        parentConsent: true,
      },
      {
        uid: 'demo-student-class6',
        email: 'aarav.class6@veessquare.edu',
        phone: '+91 98470 11223',
        parentContact: '+91 98470 99881',
        fullName: 'Aarav Nair',
        roleId: studentRole.id,
        roleName: 'student',
        classNumber: 6,
        selectedClassId: classByGrade.get(6)!.id,
        curriculumId: cbse.id,
        ageGroup: 'middle',
        parentConsent: true,
        avatarConfig: { style: 'owl', accent: '#2563EB', frame: 'indigo' },
      },
      {
        uid: 'demo-student-class2',
        email: 'diya.class2@veessquare.edu',
        phone: '+91 94471 22334',
        parentContact: '+91 94471 55667',
        fullName: 'Diya Menon',
        roleId: studentRole.id,
        roleName: 'student',
        classNumber: 2,
        selectedClassId: classByGrade.get(2)!.id,
        curriculumId: kerala.id,
        ageGroup: 'early',
        parentConsent: true,
        avatarConfig: { style: 'compass', accent: '#FACC15', frame: 'cobalt' },
      },
      {
        uid: 'demo-student-class9',
        email: 'rohan.class9@veessquare.edu',
        phone: '+91 98950 33445',
        parentContact: '+91 98950 77889',
        fullName: 'Rohan Verma',
        roleId: studentRole.id,
        roleName: 'student',
        classNumber: 9,
        selectedClassId: classByGrade.get(9)!.id,
        curriculumId: cbse.id,
        ageGroup: 'senior',
        parentConsent: true,
        avatarConfig: { style: 'polyhedron', accent: '#6D28D9', frame: 'slate' },
      },
      {
        uid: 'demo-teacher-priya',
        email: 'priya.teacher@veessquare.edu',
        fullName: 'Priya Krishnan',
        roleId: teacherRole.id,
        roleName: 'teacher',
        classNumber: null,
        selectedClassId: null,
        curriculumId: cbse.id,
        ageGroup: 'senior',
        parentConsent: true,
      },
      {
        uid: 'demo-parent-meera',
        email: 'meera.parent@veessquare.edu',
        phone: '+91 98470 99881',
        fullName: 'Meera Nair',
        roleId: parentRole.id,
        roleName: 'parent',
        classNumber: null,
        selectedClassId: null,
        curriculumId: cbse.id,
        ageGroup: 'senior',
        parentConsent: true,
      },
    ])
    .returning();

  await db.insert(parentStudentLinks).values({
    parentId: meeraParent.id,
    studentId: aaravStudent.id,
    relationship: 'Mother',
    consentVerified: true,
  });

  await db.insert(studentXp).values([
    {
      studentId: aaravStudent.id,
      totalXp: 145,
      currentLevel: 2,
      streakDays: 5,
      weeklyGoalMinutes: 90,
      weeklyCompletedMinutes: 55,
      lastActiveDate: new Date().toISOString().slice(0, 10),
    },
    {
      studentId: diyaStudent.id,
      totalXp: 80,
      currentLevel: 2,
      streakDays: 3,
      weeklyGoalMinutes: 60,
      weeklyCompletedMinutes: 30,
      lastActiveDate: new Date().toISOString().slice(0, 10),
    },
    {
      studentId: rohanStudent.id,
      totalXp: 320,
      currentLevel: 3,
      streakDays: 8,
      weeklyGoalMinutes: 120,
      weeklyCompletedMinutes: 95,
      lastActiveDate: new Date().toISOString().slice(0, 10),
    },
  ]);

  // 6. Seed Paid Courses across Class 1 to 10 (strictly subscription gated)
  const courseSpecs = [
    {
      slug: 'class-1-numbers-patterns',
      title: 'Class 1 · Counting & Visual Patterns',
      description: 'Build strong number sense with wooden block counting, number lines, and everyday shape recognition.',
      grade: 1,
      curriculumId: cbse.id,
      thumb: '/src/assets/images/class_early_visuals_1796469962984.jpg',
    },
    {
      slug: 'class-2-numbers-shapes',
      title: 'Class 2 · Place Value & Fun with Shapes',
      description: 'Explore 3-digit place value, number line jumps, and mental addition with interactive story checkpoints.',
      grade: 2,
      curriculumId: kerala.id,
      thumb: '/src/assets/images/class_early_visuals_1796469962984.jpg',
    },
    {
      slug: 'class-3-multiplication-time',
      title: 'Class 3 · Multiplication Arrays & Time',
      description: 'Understand multiplication visually through arrays, equal sharing, and interactive clock puzzles.',
      grade: 3,
      curriculumId: cbse.id,
      thumb: '/src/assets/images/class_early_visuals_1796469962984.jpg',
    },
    {
      slug: 'class-4-factors-perimeter',
      title: 'Class 4 · Factors, Multiples & Perimeter',
      description: 'Solve area and perimeter grids, factor trees, and symmetry challenges mid-lesson.',
      grade: 4,
      curriculumId: cbse.id,
      thumb: '/src/assets/images/class_middle_puzzles_1796469964022.jpg',
    },
    {
      slug: 'class-5-decimals-percentages',
      title: 'Class 5 · Decimals, Percentages & Volume',
      description: 'Connect fraction bars to decimal grids and real-world percentage word problems.',
      grade: 5,
      curriculumId: kerala.id,
      thumb: '/src/assets/images/class_middle_puzzles_1796469964022.jpg',
    },
    {
      slug: 'class-6-fractions-mastery',
      title: 'Class 6 · Fractions, Ratios & Integers',
      description: 'Our flagship interactive course. Master proper, improper, and equivalent fractions with 5 live timestamp checkpoints.',
      grade: 6,
      curriculumId: cbse.id,
      thumb: '/src/assets/images/instructor_math_studio_1796469964825.jpg',
    },
    {
      slug: 'class-7-triangles-equations',
      title: 'Class 7 · Simple Equations & Triangle Congruence',
      description: 'Balance algebraic scales visually and test ASA/SAS triangle properties directly in the video player.',
      grade: 7,
      curriculumId: cbse.id,
      thumb: '/src/assets/images/class_middle_puzzles_1796469964022.jpg',
    },
    {
      slug: 'class-8-linear-quadrilaterals',
      title: 'Class 8 · Linear Equations & Mensuration',
      description: 'Master algebraic identities, quadrilateral angle theorems, and surface area problems.',
      grade: 8,
      curriculumId: icse.id,
      thumb: '/src/assets/images/class_senior_geometry_1796469965030.jpg',
    },
    {
      slug: 'class-9-polynomials-coordinate',
      title: 'Class 9 · Polynomials & Coordinate Geometry',
      description: 'Plot Cartesian equations, factorize polynomials, and verify circle theorems interactively.',
      grade: 9,
      curriculumId: cbse.id,
      thumb: '/src/assets/images/class_senior_geometry_1796469965030.jpg',
    },
    {
      slug: 'class-10-quadratic-trigonometry',
      title: 'Class 10 · Quadratic Equations & Trigonometry',
      description: 'Board-exam mastery with interactive parabola roots, trigonometric ratios, and proof challenges.',
      grade: 10,
      curriculumId: cbse.id,
      thumb: '/src/assets/images/class_senior_geometry_1796469965030.jpg',
    },
  ];

  const insertedCourses = await db
    .insert(courses)
    .values(
      courseSpecs.map((spec, idx) => ({
        slug: spec.slug,
        title: spec.title,
        description: spec.description,
        curriculumId: spec.curriculumId,
        classId: classByGrade.get(spec.grade)!.id,
        subjectId: mathSubject.id,
        thumbnailUrl: spec.thumb,
        isPublished: true,
        isFreeDemo: false,
        sortOrder: idx + 1,
      }))
    )
    .returning();

  const courseBySlug = new Map(insertedCourses.map((c) => [c.slug, c]));
  const fractionsCourse = courseBySlug.get('class-6-fractions-mastery')!;
  const class2Course = courseBySlug.get('class-2-numbers-shapes')!;
  const class10Course = courseBySlug.get('class-10-quadratic-trigonometry')!;

  await db.insert(teacherAssignments).values({
    teacherId: priyaTeacher.id,
    courseId: fractionsCourse.id,
    classId: classByGrade.get(6)!.id,
  });

  const [fracCh1, fracCh2, c2Ch1, c10Ch1] = await db
    .insert(chapters)
    .values([
      {
        courseId: fractionsCourse.id,
        title: 'Chapter 1: Understanding & Comparing Fractions',
        description: 'Visualizing parts of a whole, proper vs improper fractions, and equivalent fraction models.',
        sortOrder: 1,
      },
      {
        courseId: fractionsCourse.id,
        title: 'Chapter 2: Operations with Unlike Fractions',
        description: 'Finding common denominators, adding fractions, and solving real-world sharing problems.',
        sortOrder: 2,
      },
      {
        courseId: class2Course.id,
        title: 'Chapter 1: Number Line Jumps & Ordering',
        description: 'Visual counting on a 0–20 number line and comparing 2-digit numbers.',
        sortOrder: 1,
      },
      {
        courseId: class10Course.id,
        title: 'Chapter 1: Quadratic Roots & Right Triangles',
        description: 'Connecting discriminant behavior to parabola intercepts and trigonometric ratios.',
        sortOrder: 1,
      },
    ])
    .returning();

  for (const c of insertedCourses) {
    if (![fractionsCourse.id, class2Course.id, class10Course.id].includes(c.id)) {
      const [ch] = await db
        .insert(chapters)
        .values({
          courseId: c.id,
          title: `Chapter 1: Core Foundations`,
          description: `Interactive visual introduction for ${c.title}.`,
          sortOrder: 1,
        })
        .returning();
      const [lsn] = await db
        .insert(lessons)
        .values({
          chapterId: ch.id,
          title: `Lesson 1: Concept Discovery & Guided Practice`,
          summary: `Interactive recorded walkthrough with mid-video checkpoints.`,
          durationSeconds: 45,
          isFreePreview: false,
          sortOrder: 1,
        })
        .returning();
      await db.insert(videos).values({
        lessonId: lsn.id,
        title: `${c.title} — Studio Lesson`,
        description: c.description,
        provider: 'html5_local',
        videoUrl: '/videos/fractions-lesson.mp4',
        thumbnailUrl: c.thumbnailUrl,
        durationSeconds: 45,
      });
    }
  }

  const [fracLesson1, fracLesson2, c2Lesson1, c10Lesson1] = await db
    .insert(lessons)
    .values([
      {
        chapterId: fracCh1.id,
        title: 'Lesson 1: Visual Fractions & Equivalents',
        summary: 'Pause at 5 interactive checkpoints: MCQ, Drag & Drop sorting, Fill in the Blanks, Matching Pairs, and a Pizza Challenge.',
        durationSeconds: 45,
        isFreePreview: false,
        sortOrder: 1,
      },
      {
        chapterId: fracCh2.id,
        title: 'Lesson 2: Adding Unlike Fractions',
        summary: 'Practice arranging fractions in order and locating sums on the number line.',
        durationSeconds: 45,
        isFreePreview: false,
        sortOrder: 1,
      },
      {
        chapterId: c2Ch1.id,
        title: 'Lesson 1: Number Line Explorer (0–10)',
        summary: 'Jump along the number line and arrange numbers from smallest to largest.',
        durationSeconds: 30,
        isFreePreview: false,
        sortOrder: 1,
      },
      {
        chapterId: c10Ch1.id,
        title: 'Lesson 1: Parabolas & Triangle Ratios',
        summary: 'Analyze quadratic roots with a maths puzzle and verify right-triangle geometry.',
        durationSeconds: 45,
        isFreePreview: false,
        sortOrder: 1,
      },
    ])
    .returning();

  const [fracVid1, fracVid2, c2Vid1, c10Vid1] = await db
    .insert(videos)
    .values([
      {
        lessonId: fracLesson1.id,
        title: 'Class 6 — Understanding & Comparing Fractions',
        description: 'Recorded lightboard lesson with 5 interactive timestamp activities.',
        provider: 'html5_local',
        videoUrl: '/videos/fractions-lesson.mp4',
        thumbnailUrl: '/src/assets/images/instructor_math_studio_1796469964825.jpg',
        durationSeconds: 45,
      },
      {
        lessonId: fracLesson2.id,
        title: 'Class 6 — Adding Unlike Fractions',
        description: 'Step-by-step LCM method with interactive ordering and number line check.',
        provider: 'html5_local',
        videoUrl: '/videos/fractions-lesson.mp4',
        thumbnailUrl: '/src/assets/images/class_middle_puzzles_1796469964022.jpg',
        durationSeconds: 45,
      },
      {
        lessonId: c2Lesson1.id,
        title: 'Class 2 — Number Line & Ordering',
        description: 'Friendly visual counting blocks and number line jumps.',
        provider: 'html5_local',
        videoUrl: '/videos/numbers-lesson.mp4',
        thumbnailUrl: '/src/assets/images/class_early_visuals_1796469962984.jpg',
        durationSeconds: 30,
      },
      {
        lessonId: c10Lesson1.id,
        title: 'Class 10 — Quadratic Roots & Geometry',
        description: 'Board-level visual proof and equation puzzle.',
        provider: 'html5_local',
        videoUrl: '/videos/quadratic-lesson.mp4',
        thumbnailUrl: '/src/assets/images/class_senior_geometry_1796469965030.jpg',
        durationSeconds: 45,
      },
    ])
    .returning();

  // 7. Seed All 10 Interactive Activity Types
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
    actMathPuzzle,
  ] = await db
    .insert(activities)
    .values([
      {
        title: 'Identify the Shaded Fraction',
        activityType: 'mcq',
        instructions: 'Choose the single best fraction that matches the shaded pizza.',
        question: 'A circular pizza is cut into 8 equal slices. Aarav eats 3 slices. What fraction of the pizza did he eat?',
        config: { visualDiagram: 'fraction_circle', numerator: 3, denominator: 8 },
        correctAnswer: 'b',
        explanation: 'The denominator (8) shows total equal slices, and the numerator (3) shows slices eaten: 3/8.',
        hint: 'Count how many total equal pieces the whole pizza has for the bottom number.',
        difficulty: 'easy',
        points: 25,
        maxRetries: 2,
        subjectId: mathSubject.id,
        classId: classByGrade.get(6)!.id,
        createdBy: adminUser.id,
      },
      {
        title: 'Sort Proper vs Improper Fractions',
        activityType: 'drag_drop',
        instructions: 'Place each fraction card into either the Proper Fraction or Improper Fraction bucket.',
        question: 'Classify these four fractions by comparing numerator and denominator:',
        config: {
          buckets: [
            { id: 'proper', label: 'Proper (Numerator < Denominator)' },
            { id: 'improper', label: 'Improper (Numerator ≥ Denominator)' },
          ],
          items: ['2/5', '7/4', '3/8', '9/5'],
        },
        correctAnswer: { proper: ['2/5', '3/8'], improper: ['7/4', '9/5'] },
        explanation: '2/5 and 3/8 are less than 1 (proper), while 7/4 and 9/5 have numerators larger than their denominators (improper).',
        hint: 'Check if the top number is smaller than the bottom number.',
        difficulty: 'medium',
        points: 35,
        maxRetries: 2,
        subjectId: mathSubject.id,
        classId: classByGrade.get(6)!.id,
        createdBy: adminUser.id,
      },
      {
        title: 'Equivalent Fraction Missing Numerator',
        activityType: 'fill_blanks',
        instructions: 'Type the missing whole number in the blank.',
        question: 'Make these fractions equivalent: 3/4 = [ ? ] / 12',
        config: { prefix: '3 / 4  =  ', suffix: ' / 12', placeholder: '?' },
        correctAnswer: '9',
        explanation: 'Since 4 × 3 = 12, multiply the numerator by 3 as well: 3 × 3 = 9, so 3/4 = 9/12.',
        hint: 'What did we multiply 4 by to get 12? Multiply the top number by the same factor.',
        difficulty: 'medium',
        points: 30,
        maxRetries: 2,
        subjectId: mathSubject.id,
        classId: classByGrade.get(6)!.id,
        createdBy: adminUser.id,
      },
      {
        title: 'Match Fractions to Decimal Values',
        activityType: 'matching_pairs',
        instructions: 'Pair each fraction on the left with its matching decimal value on the right.',
        question: 'Connect the equivalent fraction and decimal representations:',
        config: {
          leftItems: ['1/2', '1/4', '3/4'],
          rightItems: ['0.75', '0.5', '0.25'],
        },
        correctAnswer: { '1/2': '0.5', '1/4': '0.25', '3/4': '0.75' },
        explanation: '1 ÷ 2 = 0.5, 1 ÷ 4 = 0.25, and three quarters equals 0.75.',
        hint: 'Think of 1 whole as 100 paise: half is 50 paise (0.50).',
        difficulty: 'medium',
        points: 30,
        maxRetries: 2,
        subjectId: mathSubject.id,
        classId: classByGrade.get(6)!.id,
        createdBy: adminUser.id,
      },
      {
        title: 'Mini Maths Challenge: Ribbon Sharing',
        activityType: 'mini_challenge',
        instructions: 'Solve this quick word problem before the timer finishes.',
        question: 'Meera has 3/4 meter of ribbon and uses 1/2 meter for a craft. How much ribbon remains?',
        config: {
          choices: [
            { key: 'a', label: '1/4 meter' },
            { key: 'b', label: '2/2 meter' },
            { key: 'c', label: '1/2 meter' },
            { key: 'd', label: '2/6 meter' },
          ],
        },
        correctAnswer: 'a',
        explanation: 'Convert 1/2 to 2/4. Then 3/4 − 2/4 = 1/4 meter remaining.',
        hint: 'Rewrite 1/2 with denominator 4 before subtracting.',
        difficulty: 'medium',
        points: 40,
        maxRetries: 2,
        timeLimitSeconds: 45,
        subjectId: mathSubject.id,
        classId: classByGrade.get(6)!.id,
        createdBy: adminUser.id,
      },
      {
        title: 'Order Fractions Smallest to Largest',
        activityType: 'arrange_order',
        instructions: 'Arrange the fractions from smallest to largest using the up/down arrows.',
        question: 'Put these fractions in ascending order:',
        config: { initialItems: ['3/4', '1/4', '1/2'] },
        correctAnswer: ['1/4', '1/2', '3/4'],
        explanation: 'Since 1/2 = 2/4, the ascending order is 1/4 < 2/4 < 3/4.',
        hint: 'Convert 1/2 into fourths to compare all three easily.',
        difficulty: 'easy',
        points: 25,
        maxRetries: 2,
        subjectId: mathSubject.id,
        classId: classByGrade.get(6)!.id,
        createdBy: adminUser.id,
      },
      {
        title: 'Locate 7 on the Number Line',
        activityType: 'number_line',
        instructions: 'Move the marker to place the dot accurately at 7.',
        question: 'Diya starts at 4 and jumps 3 steps forward. Where does she land on the number line?',
        config: { min: 0, max: 10, step: 0.5, tolerance: 0.25 },
        correctAnswer: 7,
        explanation: 'Starting at 4 and adding 3 forward jumps lands exactly on 7.',
        hint: 'Count 3 steps to the right from 4: 5, 6, 7.',
        difficulty: 'easy',
        points: 20,
        maxRetries: 2,
        subjectId: mathSubject.id,
        classId: classByGrade.get(2)!.id,
        createdBy: adminUser.id,
      },
      {
        title: 'True or False: Even + Even Sum',
        activityType: 'true_false',
        instructions: 'Decide whether this mathematical statement is always True or False.',
        question: 'The sum of any two even whole numbers is always an even number.',
        config: {},
        correctAnswer: 'true',
        explanation: 'Every even number is a multiple of 2, so adding two multiples of 2 always gives another multiple of 2.',
        hint: 'Try testing 2 + 4 and 6 + 8.',
        difficulty: 'easy',
        points: 20,
        maxRetries: 1,
        subjectId: mathSubject.id,
        classId: classByGrade.get(2)!.id,
        createdBy: adminUser.id,
      },
      {
        title: 'Interactive Geometry: Right-Triangle Hypotenuse',
        activityType: 'interactive_geometry',
        instructions: 'Inspect the interactive right triangle and pick the side that is the hypotenuse.',
        question: 'In right triangle ABC with right angle at B (AB = 3 cm, BC = 4 cm), which side is the hypotenuse and what is its length?',
        config: {
          shape: 'right_triangle',
          sides: [
            { key: 'AB', label: 'Side AB (3 cm)' },
            { key: 'BC', label: 'Side BC (4 cm)' },
            { key: 'AC', label: 'Side AC (5 cm)' },
          ],
        },
        correctAnswer: 'AC',
        explanation: 'The hypotenuse is always opposite the 90° angle (B), which is side AC. By Pythagoras: √(3² + 4²) = 5 cm.',
        hint: 'Look directly across from the 90° square corner at B.',
        difficulty: 'medium',
        points: 35,
        maxRetries: 2,
        subjectId: mathSubject.id,
        classId: classByGrade.get(10)!.id,
        createdBy: adminUser.id,
      },
      {
        title: 'Maths Puzzle: Quadratic Sum & Product',
        activityType: 'math_puzzle',
        instructions: 'Find the positive root value that completes the puzzle.',
        question: 'For x² − 5x + 6 = 0, the roots sum to 5 and multiply to 6. If one root is 2, what is the other root?',
        config: { promptLabel: 'Second root x =' },
        correctAnswer: '3',
        explanation: '2 + 3 = 5 and 2 × 3 = 6, so the quadratic factors as (x − 2)(x − 3) = 0, giving x = 3.',
        hint: 'Which number added to 2 gives 5 and multiplied by 2 gives 6?',
        difficulty: 'medium',
        points: 35,
        maxRetries: 2,
        subjectId: mathSubject.id,
        classId: classByGrade.get(10)!.id,
        createdBy: adminUser.id,
      },
    ])
    .returning();

  await db.insert(activityOptions).values([
    { activityId: actMcq.id, optionKey: 'a', label: '5/8 of the pizza', isCorrect: false, sortOrder: 1 },
    { activityId: actMcq.id, optionKey: 'b', label: '3/8 of the pizza', isCorrect: true, sortOrder: 2 },
    { activityId: actMcq.id, optionKey: 'c', label: '8/3 of the pizza', isCorrect: false, sortOrder: 3 },
    { activityId: actMcq.id, optionKey: 'd', label: '3/5 of the pizza', isCorrect: false, sortOrder: 4 },
  ]);

  // 8. Seed Video Timeline Interactions
  await db.insert(videoInteractions).values([
    {
      lessonId: fracLesson1.id,
      videoId: fracVid1.id,
      activityId: actMcq.id,
      timestampSeconds: 5,
      isRequired: true,
      resumeMode: 'explicit_continue',
      preventForwardSeek: true,
      sortOrder: 1,
    },
    {
      lessonId: fracLesson1.id,
      videoId: fracVid1.id,
      activityId: actDragDrop.id,
      timestampSeconds: 12,
      isRequired: true,
      resumeMode: 'explicit_continue',
      preventForwardSeek: true,
      sortOrder: 2,
    },
    {
      lessonId: fracLesson1.id,
      videoId: fracVid1.id,
      activityId: actFillBlanks.id,
      timestampSeconds: 20,
      isRequired: true,
      resumeMode: 'explicit_continue',
      preventForwardSeek: true,
      sortOrder: 3,
    },
    {
      lessonId: fracLesson1.id,
      videoId: fracVid1.id,
      activityId: actMatching.id,
      timestampSeconds: 28,
      isRequired: true,
      resumeMode: 'explicit_continue',
      preventForwardSeek: true,
      sortOrder: 4,
    },
    {
      lessonId: fracLesson1.id,
      videoId: fracVid1.id,
      activityId: actMiniChallenge.id,
      timestampSeconds: 36,
      isRequired: true,
      resumeMode: 'explicit_continue',
      preventForwardSeek: true,
      sortOrder: 5,
    },
    {
      lessonId: fracLesson2.id,
      videoId: fracVid2.id,
      activityId: actArrange.id,
      timestampSeconds: 6,
      isRequired: true,
      resumeMode: 'explicit_continue',
      preventForwardSeek: true,
      sortOrder: 1,
    },
    {
      lessonId: fracLesson2.id,
      videoId: fracVid2.id,
      activityId: actFillBlanks.id,
      timestampSeconds: 18,
      isRequired: true,
      resumeMode: 'explicit_continue',
      preventForwardSeek: true,
      sortOrder: 2,
    },
    {
      lessonId: c2Lesson1.id,
      videoId: c2Vid1.id,
      activityId: actNumberLine.id,
      timestampSeconds: 5,
      isRequired: true,
      resumeMode: 'explicit_continue',
      preventForwardSeek: true,
      sortOrder: 1,
    },
    {
      lessonId: c2Lesson1.id,
      videoId: c2Vid1.id,
      activityId: actTrueFalse.id,
      timestampSeconds: 15,
      isRequired: true,
      resumeMode: 'explicit_continue',
      preventForwardSeek: true,
      sortOrder: 2,
    },
    {
      lessonId: c10Lesson1.id,
      videoId: c10Vid1.id,
      activityId: actGeometry.id,
      timestampSeconds: 6,
      isRequired: true,
      resumeMode: 'explicit_continue',
      preventForwardSeek: true,
      sortOrder: 1,
    },
    {
      lessonId: c10Lesson1.id,
      videoId: c10Vid1.id,
      activityId: actMathPuzzle.id,
      timestampSeconds: 18,
      isRequired: true,
      resumeMode: 'explicit_continue',
      preventForwardSeek: true,
      sortOrder: 2,
    },
  ]);

  await db.insert(lessonProgress).values({
    studentId: aaravStudent.id,
    lessonId: fracLesson1.id,
    lastPositionSeconds: 0,
    completedInteractionIds: [],
    completionPercent: 0,
    isCompleted: false,
  });

  // 9. Seed Achievements
  const [, , , achMaster] = await db
    .insert(achievements)
    .values([
      {
        code: 'FIRST_SPARK',
        title: 'First Video Checkpoint',
        description: 'Completed your first interactive activity inside a recorded lesson.',
        badgeType: 'milestone',
        xpBonus: 25,
        criteria: { answersRequired: 1 },
      },
      {
        code: 'FRACTION_EXPLORER',
        title: 'Fraction Explorer',
        description: 'Completed a full interactive lesson from start to finish.',
        badgeType: 'mastery',
        xpBonus: 50,
        criteria: { lessonsRequired: 1 },
      },
      {
        code: 'PRECISION_THINKER',
        title: 'Precision Thinker',
        description: 'Solved 5 activities correctly across your lessons.',
        badgeType: 'accuracy',
        xpBonus: 60,
        criteria: { correctAnswersRequired: 5 },
      },
      {
        code: 'WEEKLY_CHAMPION',
        title: 'Consistent Learner',
        description: 'Maintained a 5-day learning streak without missing concept practice.',
        badgeType: 'streak',
        xpBonus: 40,
        criteria: { streakDays: 5 },
      },
    ])
    .returning();

  await db.insert(studentAchievements).values({
    studentId: aaravStudent.id,
    achievementId: achMaster.id,
  });

  // 10. Seed Daily Missions
  await db.insert(dailyMissions).values([
    {
      title: 'Solve 2 Video Checkpoints',
      description: 'Answer 2 interactive activities inside any recorded lesson today.',
      targetCount: 2,
      xpReward: 40,
      missionType: 'activities_completed',
      isActive: true,
    },
    {
      title: 'Finish 1 Interactive Lesson',
      description: 'Complete an entire video lesson and all required checkpoints.',
      targetCount: 1,
      xpReward: 60,
      missionType: 'lessons_watched',
      isActive: true,
    },
    {
      title: 'First-Try Accuracy',
      description: 'Solve a checkpoint correctly on your very first attempt.',
      targetCount: 1,
      xpReward: 35,
      missionType: 'perfect_answer',
      isActive: true,
    },
  ]);

  // 12. Seed Welcome Notifications
  await db.insert(notifications).values([
    {
      title: 'Welcome to Vees Square Interactive Lessons',
      body: 'Open your subscribed class lesson to experience automatic video checkpoints with instant feedback and XP.',
      targetRole: 'student',
      targetClassNumber: null,
      channel: 'in_app',
      createdBy: adminUser.id,
    },
    {
      title: 'Kerala State Syllabus & CBSE Alignment Ready',
      body: 'Switch your curriculum preference anytime in your student profile settings.',
      targetRole: 'student',
      targetClassNumber: null,
      channel: 'in_app',
      createdBy: adminUser.id,
    },
  ]);
}

async function ensureClassWiseSubscriptionsData(): Promise<void> {
  const [allClasses, allCourses, allCurricula, allSubjects, allPlans, allProfiles, existingSubs, existingAssessments] =
    await Promise.all([
      db.select().from(classes),
      db.select().from(courses),
      db.select().from(curricula),
      db.select().from(subjects),
      db.select().from(plans),
      db.select().from(profiles),
      db.select().from(subscriptions),
      db.select().from(assessments),
    ]);

  const classByGrade = new Map(allClasses.map((c) => [c.gradeNumber, c]));
  const classById = new Map(allClasses.map((c) => [c.id, c]));

  // 1. Ensure all Class 1–10 courses & lessons enforce paid subscription gating (no class bypass)
  await db
    .update(courses)
    .set({ isFreeDemo: false })
    .where(ne(courses.slug, PUBLIC_SAMPLE_COURSE_SLUG));

  const paidCourseIds = allCourses
    .filter((c) => c.slug !== PUBLIC_SAMPLE_COURSE_SLUG)
    .map((c) => c.id);
  if (paidCourseIds.length > 0) {
    const paidChapters = await db
      .select()
      .from(chapters)
      .where(inArray(chapters.courseId, paidCourseIds));
    const paidChapterIds = paidChapters.map((ch) => ch.id);
    if (paidChapterIds.length > 0) {
      await db
        .update(lessons)
        .set({ isFreePreview: false })
        .where(inArray(lessons.chapterId, paidChapterIds));
    }
  }

  // 2. Ensure dedicated standalone public sample preview course exists for HomePage demo
  const sampleExists = allCourses.some((c) => c.slug === PUBLIC_SAMPLE_COURSE_SLUG);
  if (!sampleExists && allClasses.length > 0 && allCurricula.length > 0 && allSubjects.length > 0) {
    const c6 = classByGrade.get(6) || allClasses[0];
    const [sampleCourse] = await db
      .insert(courses)
      .values({
        slug: PUBLIC_SAMPLE_COURSE_SLUG,
        title: 'Interactive Studio Sample · Understanding Fractions',
        description: 'Public 45-second interactive lesson preview showcasing automatic timestamp checkpoints.',
        curriculumId: allCurricula[0].id,
        classId: c6.id,
        subjectId: allSubjects[0].id,
        thumbnailUrl: '/src/assets/images/instructor_math_studio_1796469964825.jpg',
        isPublished: false, // Excluded from paid Class 1-10 course catalog
        isFreeDemo: true,
        sortOrder: 99,
      })
      .returning();

    const [sampleCh] = await db
      .insert(chapters)
      .values({
        courseId: sampleCourse.id,
        title: 'Sample Preview Chapter',
        description: 'Public demonstration of interactive checkpoint learning.',
        sortOrder: 1,
      })
      .returning();

    const [sampleLesson] = await db
      .insert(lessons)
      .values({
        chapterId: sampleCh.id,
        title: 'Interactive Preview: Visual Fractions & Equivalents',
        summary: 'Try 5 automatic timestamp checkpoints right from the homepage.',
        durationSeconds: 45,
        isFreePreview: true,
        isPublished: true,
        sortOrder: 1,
      })
      .returning();

    const [sampleVid] = await db
      .insert(videos)
      .values({
        lessonId: sampleLesson.id,
        title: 'Interactive Sample — Fractions',
        description: 'Public studio demo lesson.',
        provider: 'html5_local',
        videoUrl: '/videos/fractions-lesson.mp4',
        thumbnailUrl: '/src/assets/images/instructor_math_studio_1796469964825.jpg',
        durationSeconds: 45,
      })
      .returning();

    // Attach existing Class 6 activities as sample checkpoints
    const existingActs = await db.select().from(activities).limit(10);
    const desiredTitles = [
      'Identify the Shaded Fraction',
      'Sort Proper vs Improper Fractions',
      'Equivalent Fraction Missing Numerator',
      'Match Fractions to Decimal Values',
      'Mini Maths Challenge: Ribbon Sharing',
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
        resumeMode: 'explicit_continue',
        preventForwardSeek: true,
        sortOrder: idx + 1,
      });
    }
  }

  // 3. Ensure every student profile has selectedClassId matching classNumber
  for (const prof of allProfiles) {
    if (prof.roleName === 'student' && prof.classNumber && !prof.selectedClassId) {
      const cls = classByGrade.get(prof.classNumber);
      if (cls) {
        await db
          .update(profiles)
          .set({ selectedClassId: cls.id })
          .where(eq(profiles.id, prof.id));
      }
    }
  }

  // 4. Disable legacy non-class-specific plans and ensure Class 1–10 plans exist
  const legacyPlans = allPlans.filter((p) => !p.classId && p.isActive);
  for (const lp of legacyPlans) {
    await db.update(plans).set({ isActive: false }).where(eq(plans.id, lp.id));
  }

  const classPlanByClassId = new Map<string, typeof plans.$inferSelect>();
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
      const [createdPlan] = await db
        .insert(plans)
        .values({
          classId: cls.id,
          code: `CLASS_${cls.gradeNumber}_PLAN`,
          name: `${cls.name} Mathematics Plan`,
          description: `Complete interactive recorded lessons, subtopics, checkpoints, and chapter assessments for ${cls.name} only.`,
          billingCycle: 'monthly',
          billingInterval: 'monthly',
          priceInr: pricing.monthly,
          monthlyPriceInr: pricing.monthly,
          quarterlyPriceInr: pricing.quarterly,
          annualPriceInr: pricing.annual,
          currency: 'INR',
          durationDays: 30,
          trialDays: pricing.trialDays,
          allowedCourseIds: classCourses.map((c) => c.id),
          features: [
            `Full ${cls.name} Mathematics chapters & subtopics`,
            'Interactive timestamp video checkpoints & hints',
            `${cls.name} chapter assessments & mastery reports`,
          ],
          isActive: true,
        })
        .returning();
      classPlanByClassId.set(cls.id, createdPlan);
    } else if (!existingClassPlan.monthlyPriceInr) {
      await db
        .update(plans)
        .set({
          monthlyPriceInr: existingClassPlan.priceInr || pricing.monthly,
          quarterlyPriceInr: existingClassPlan.quarterlyPriceInr ?? pricing.quarterly,
          annualPriceInr: existingClassPlan.annualPriceInr ?? pricing.annual,
          allowedCourseIds: classCourses.map((c) => c.id),
        })
        .where(eq(plans.id, existingClassPlan.id));
    }
  }

  // 5. Seed & Backfill Units (Chapters), Subtopics, Lessons, Videos, Checkpoints & Assessments across Class 1–10
  const UNIT_TOPICS_BY_GRADE: Record<
    number,
    Array<{ title: string; description: string; subtopics: [string, string] }>
  > = {
    1: [
      { title: 'Unit 1: Counting & Number Sense', description: 'Count objects up to 100 and recognize number patterns visually.', subtopics: ['Counting Visual Blocks', 'Before, After & Comparing'] },
      { title: 'Unit 2: Addition & Subtraction Stories', description: 'Combine and take away groups with visual manipulatives.', subtopics: ['Adding Single-Digit Numbers', 'Taking Away & Number Bonds'] },
      { title: 'Unit 3: Shapes & Everyday Patterns', description: 'Spot circles, squares, triangles, and repeating sequences.', subtopics: ['Flat & Solid Shapes', 'Repeating Shape Patterns'] },
    ],
    2: [
      { title: 'Unit 1: Number Line Jumps & Ordering', description: 'Visual counting on a 0–20 number line and comparing 2-digit numbers.', subtopics: ['Jumping Along the Number Line', 'Even & Odd Number Patterns'] },
      { title: 'Unit 2: Place Value & Mental Math', description: 'Build tens and ones blocks and practice fast mental addition.', subtopics: ['Tens and Ones Blocks', 'Two-Digit Addition Strategies'] },
      { title: 'Unit 3: Measurement & Clock Reading', description: 'Compare lengths, weights, and read half-hour clock faces.', subtopics: ['Measuring Length & Weight', 'Telling Time on Clocks'] },
    ],
    3: [
      { title: 'Unit 1: Place Value up to 1,000', description: 'Read, expand, and compare 3-digit numbers using visual models.', subtopics: ['Hundreds, Tens & Ones', 'Comparing & Rounding Numbers'] },
      { title: 'Unit 2: Multiplication Arrays & Tables', description: 'Connect repeated addition and grid arrays to multiplication.', subtopics: ['Building Multiplication Arrays', 'Times Tables Mastery'] },
      { title: 'Unit 3: Equal Sharing & Calendar', description: 'Understand division as fair sharing and read calendar dates.', subtopics: ['Division by Equal Grouping', 'Hours, Days & Calendars'] },
    ],
    4: [
      { title: 'Unit 1: Factors, Multiples & Primes', description: 'Discover factor pairs, common multiples, and divisibility rules.', subtopics: ['Factor Trees & Pairs', 'Common Multiples & Primes'] },
      { title: 'Unit 2: Fractions & Visual Equivalence', description: 'Compare unit fractions and shade equivalent fraction bars.', subtopics: ['Shading Parts of a Whole', 'Finding Equivalent Fractions'] },
      { title: 'Unit 3: Perimeter, Area & Symmetry', description: 'Measure polygon borders, square-unit areas, and mirror lines.', subtopics: ['Counting Perimeter & Area', 'Lines of Symmetry'] },
    ],
    5: [
      { title: 'Unit 1: Decimals & Place Value', description: 'Connect tenths and hundredths grids to everyday decimal numbers.', subtopics: ['Tenths & Hundredths Grids', 'Comparing & Adding Decimals'] },
      { title: 'Unit 2: Fractions & Percentages', description: 'Convert simple fractions into percentages with visual bars.', subtopics: ['Fraction to Percent Models', 'Real-World Percentage Problems'] },
      { title: 'Unit 3: Volume, Angles & Geometry', description: 'Measure angles with a protractor and count unit cubes for volume.', subtopics: ['Measuring Angles & Triangles', 'Counting Volume in Unit Cubes'] },
    ],
    6: [
      { title: 'Chapter 1: Understanding & Comparing Fractions', description: 'Visualizing parts of a whole, proper vs improper fractions, and equivalent fraction models.', subtopics: ['Core Concept Visuals', 'Comparing & Ordering Fractions'] },
      { title: 'Chapter 2: Operations with Unlike Fractions', description: 'Finding common denominators, adding fractions, and solving real-world sharing problems.', subtopics: ['LCM & Equivalent Conversion', 'Adding & Subtracting Fractions'] },
      { title: 'Chapter 3: Ratios, Proportions & Integers', description: 'Compare quantities using ratios and place positive and negative integers on a line.', subtopics: ['Understanding Ratios & Rates', 'Integers on the Number Line'] },
    ],
    7: [
      { title: 'Unit 1: Integers & Rational Operations', description: 'Add, subtract, and multiply positive and negative numbers.', subtopics: ['Integer Rules on Number Lines', 'Operations with Rational Numbers'] },
      { title: 'Unit 2: Simple Linear Equations', description: 'Balance algebraic scales visually to solve one-variable equations.', subtopics: ['Balancing Unknowns Visually', 'Solving Word Problem Equations'] },
      { title: 'Unit 3: Triangle Congruence & Angles', description: 'Verify SSS, SAS, and ASA congruence and angle-sum properties.', subtopics: ['Parallel Lines & Transversals', 'Congruence Criteria Explorer'] },
    ],
    8: [
      { title: 'Unit 1: Linear Equations in One Variable', description: 'Translate real-world situations into linear equations and solve step by step.', subtopics: ['Variables on Both Sides', 'Applied Linear Word Problems'] },
      { title: 'Unit 2: Algebraic Identities & Squares', description: 'Explore square numbers, cube roots, and visual binomial identities.', subtopics: ['Visualizing (a + b)² Areas', 'Factorizing Quadratic Expressions'] },
      { title: 'Unit 3: Quadrilaterals & Mensuration', description: 'Calculate surface area and volume of cylinders, cubes, and prisms.', subtopics: ['Polygon Angle Sums', 'Surface Area & Volume Models'] },
    ],
    9: [
      { title: 'Unit 1: Number Systems & Polynomials', description: 'Classify irrational numbers and factorize multi-term polynomials.', subtopics: ['Laws of Exponents & Surds', 'Remainder & Factor Theorems'] },
      { title: 'Unit 2: Coordinate Geometry & Linear Graphs', description: 'Plot Cartesian points and graph linear equations in two variables.', subtopics: ['Quadrants & Plotting Coordinates', 'Graphing Two-Variable Lines'] },
      { title: 'Unit 3: Circles, Triangles & Heron Formula', description: 'Prove chord and arc theorems and compute triangle areas cleanly.', subtopics: ['Angle Subtended by Chords', 'Heron Formula Applications'] },
    ],
    10: [
      { title: 'Chapter 1: Quadratic Roots & Right Triangles', description: 'Connecting discriminant behavior to parabola intercepts and trigonometric ratios.', subtopics: ['Discriminant & Parabola Roots', 'Right-Triangle Ratios Intro'] },
      { title: 'Unit 2: Arithmetic Progressions', description: 'Identify common differences, nth terms, and sum formulas visually.', subtopics: ['Finding the nth Term of an AP', 'Sum of First n Terms'] },
      { title: 'Unit 3: Trigonometric Identities & Heights', description: 'Apply complementary angles, fundamental identities, and elevation angles.', subtopics: ['Fundamental Trig Identities', 'Heights & Distances Problems'] },
    ],
  };

  const paidCourses = allCourses.filter((c) => c.slug !== PUBLIC_SAMPLE_COURSE_SLUG);
  const allActs = await db.select().from(activities);

  for (const crs of paidCourses) {
    const cls = classById.get(crs.classId);
    const grade = cls?.gradeNumber ?? 6;
    const specs = UNIT_TOPICS_BY_GRADE[grade] || UNIT_TOPICS_BY_GRADE[6];
    let crsChapters = await db
      .select()
      .from(chapters)
      .where(eq(chapters.courseId, crs.id))
      .orderBy(asc(chapters.sortOrder));

    // Ensure at least 3 meaningful units per paid Mathematics course
    while (crsChapters.length < specs.length) {
      const nextIdx = crsChapters.length;
      const spec = specs[nextIdx];
      const [newCh] = await db
        .insert(chapters)
        .values({
          courseId: crs.id,
          title: spec.title,
          description: spec.description,
          sortOrder: nextIdx + 1,
        })
        .returning();
      crsChapters.push(newCh);
    }

    const videoUrl =
      grade <= 3
        ? '/videos/numbers-lesson.mp4'
        : grade >= 8
        ? '/videos/quadratic-lesson.mp4'
        : '/videos/fractions-lesson.mp4';

    const gradeActs = allActs.filter((a) => a.classId === crs.classId);
    const fallbackActs = gradeActs.length >= 2 ? gradeActs : allActs.slice(0, 3);

    for (let chIdx = 0; chIdx < crsChapters.length; chIdx++) {
      const ch = crsChapters[chIdx];
      const unitSpec = specs[chIdx] || specs[0];

      // Ensure 2 subtopics per unit
      let chSubtopics = await db
        .select()
        .from(subtopics)
        .where(eq(subtopics.chapterId, ch.id))
        .orderBy(asc(subtopics.sortOrder));

      if (chSubtopics.length === 0) {
        chSubtopics = await db
          .insert(subtopics)
          .values([
            {
              chapterId: ch.id,
              title: unitSpec.subtopics[0],
              description: 'Visual concept explanation with interactive video checkpoints.',
              sortOrder: 1,
            },
            {
              chapterId: ch.id,
              title: unitSpec.subtopics[1],
              description: 'Guided problem solving and practice checkpoints.',
              sortOrder: 2,
            },
          ])
          .returning();
      } else if (chSubtopics.length === 1) {
        const [secondSub] = await db
          .insert(subtopics)
          .values({
            chapterId: ch.id,
            title: unitSpec.subtopics[1],
            description: 'Guided problem solving and practice checkpoints.',
            sortOrder: 2,
          })
          .returning();
        chSubtopics.push(secondSub);
      }

      // Assign any existing chapter lessons missing subtopicId to subtopic 1
      let chLessons = await db
        .select()
        .from(lessons)
        .where(eq(lessons.chapterId, ch.id))
        .orderBy(asc(lessons.sortOrder));

      for (const lsn of chLessons) {
        if (!lsn.subtopicId && chSubtopics[0]) {
          await db
            .update(lessons)
            .set({ subtopicId: chSubtopics[0].id })
            .where(eq(lessons.id, lsn.id));
          lsn.subtopicId = chSubtopics[0].id;
        }
      }

      // Ensure every subtopic has at least 1 published lesson with video + interactive checkpoints
      for (let subIdx = 0; subIdx < chSubtopics.length; subIdx++) {
        const sub = chSubtopics[subIdx];
        const subLessons = chLessons.filter((l) => l.subtopicId === sub.id && l.isPublished);
        if (subLessons.length === 0) {
          const [createdLesson] = await db
            .insert(lessons)
            .values({
              chapterId: ch.id,
              subtopicId: sub.id,
              title: `Lesson ${chIdx + 1}.${subIdx + 1}: ${sub.title}`,
              summary: `Interactive recorded walkthrough covering ${sub.title.toLowerCase()} with live checkpoints.`,
              durationSeconds: 45,
              isFreePreview: false,
              isPublished: true,
              sortOrder: chLessons.length + 1,
            })
            .returning();
          chLessons.push(createdLesson);

          const [createdVideo] = await db
            .insert(videos)
            .values({
              lessonId: createdLesson.id,
              title: `${cls?.name ?? 'Class'} — ${sub.title}`,
              description: createdLesson.summary,
              provider: 'html5_local',
              videoUrl,
              thumbnailUrl: crs.thumbnailUrl,
              durationSeconds: 45,
            })
            .returning();

          const checkpoints = fallbackActs.slice(0, 2);
          for (let iIdx = 0; iIdx < checkpoints.length; iIdx++) {
            await db.insert(videoInteractions).values({
              lessonId: createdLesson.id,
              videoId: createdVideo.id,
              activityId: checkpoints[iIdx].id,
              timestampSeconds: iIdx === 0 ? 6 : 18,
              isRequired: true,
              resumeMode: 'explicit_continue',
              preventForwardSeek: true,
              sortOrder: iIdx + 1,
            });
          }
        }
      }

      // Ensure every unit has an assessment
      const existingChAssess = existingAssessments.filter((a) => a.chapterId === ch.id);
      if (existingChAssess.length === 0) {
        const chAssessCheck = await db
          .select({ id: assessments.id })
          .from(assessments)
          .where(eq(assessments.chapterId, ch.id))
          .limit(1);
        if (chAssessCheck.length === 0) {
          await db.insert(assessments).values({
            classId: crs.classId,
            chapterId: ch.id,
            title: `${cls?.name ?? 'Class'} Assessment · ${ch.title}`,
            description: `Check your understanding of ${ch.title} with instant grading.`,
            passingPercent: 60,
            isPublished: true,
            questions: [
              {
                id: `q1-${grade}-${chIdx + 1}`,
                prompt:
                  grade <= 3
                    ? 'Which number comes right after 19?'
                    : grade <= 6
                    ? 'Which fraction is equivalent to 1/2?'
                    : 'If 2x + 3 = 11, what is the value of x?',
                options:
                  grade <= 3
                    ? ['18', '20', '21', '29']
                    : grade <= 6
                    ? ['2/3', '3/6', '4/6', '5/8']
                    : ['3', '4', '5', '6'],
                correctIndex: 1,
                explanation:
                  grade <= 3
                    ? '20 comes right after 19.'
                    : grade <= 6
                    ? 'Multiplying numerator and denominator of 1/2 by 3 gives 3/6.'
                    : 'Subtract 3 to get 2x = 8, so x = 4.',
              },
              {
                id: `q2-${grade}-${chIdx + 1}`,
                prompt:
                  grade <= 3
                    ? 'How many sides does a rectangle have?'
                    : grade <= 6
                    ? 'In 5/8, what number is the denominator?'
                    : 'What is the sum of interior angles of any triangle?',
                options:
                  grade <= 3
                    ? ['3', '4', '5', '6']
                    : grade <= 6
                    ? ['5', '8', '13', '3']
                    : ['90°', '180°', '270°', '360°'],
                correctIndex: 1,
                explanation:
                  grade <= 3
                    ? 'A rectangle has 4 sides.'
                    : grade <= 6
                    ? 'The bottom number in a fraction is the denominator (8).'
                    : 'The interior angles of every triangle sum to 180°.',
              },
            ],
          });
        }
      }
    }
  }

  // 6. Migrate legacy subscriptions so Aarav has Class 6 ACTIVE and Rohan has Class 9 ACTIVE
  const aarav = allProfiles.find((p) => p.email === 'aarav.class6@veessquare.edu');
  const rohan = allProfiles.find((p) => p.email === 'rohan.class9@veessquare.edu');
  const c6 = classByGrade.get(6);
  const c9 = classByGrade.get(9);

  for (const sub of existingSubs) {
    const profile = allProfiles.find((p) => p.id === sub.studentId);
    const inferredGrade = profile?.classNumber ?? 6;
    const inferredClass = classByGrade.get(inferredGrade) || c6;
    const targetClassId = sub.classId || inferredClass?.id || null;
    const targetPlanId = (targetClassId && classPlanByClassId.get(targetClassId)?.id) || sub.planId;
    const upperStatus =
      sub.status === 'active' || sub.status === 'trialing'
        ? 'ACTIVE'
        : sub.status.toUpperCase();

    if (!sub.classId || sub.status !== upperStatus || sub.planId !== targetPlanId) {
      await db
        .update(subscriptions)
        .set({
          classId: targetClassId,
          planId: targetPlanId,
          status: upperStatus,
          isTrial: sub.status === 'trialing',
          updatedAt: new Date(),
        })
        .where(eq(subscriptions.id, sub.id));
    }
  }

  // Ensure Aarav (Class 6) and Rohan (Class 9) have clean active class-scoped subscriptions + baseline payments
  const updatedSubs = await db.select().from(subscriptions);
  const existingPayments = await db.select().from(payments);

  if (aarav && c6 && classPlanByClassId.get(c6.id)) {
    const c6Plan = classPlanByClassId.get(c6.id)!;
    let aaravSub = updatedSubs.find((s) => s.studentId === aarav.id && s.classId === c6.id);
    if (!aaravSub) {
      [aaravSub] = await db
        .insert(subscriptions)
        .values({
          studentId: aarav.id,
          classId: c6.id,
          planId: c6Plan.id,
          status: 'ACTIVE',
          billingInterval: 'monthly',
          isTrial: false,
          startsAt: new Date(),
          expiresAt: new Date(Date.now() + 30 * 86400_000),
          autoRenew: true,
        })
        .returning();
    }
    const aaravPaid = existingPayments.some((p) => p.studentId === aarav.id && p.classId === c6.id);
    if (!aaravPaid) {
      const [payRow] = await db
        .insert(payments)
        .values({
          studentId: aarav.id,
          planId: c6Plan.id,
          classId: c6.id,
          subscriptionId: aaravSub.id,
          billingInterval: 'monthly',
          razorpayOrderId: 'order_seed_class6_aarav',
          razorpayPaymentId: 'pay_seed_class6_aarav',
          amountInr: c6Plan.monthlyPriceInr ?? c6Plan.priceInr,
          currency: 'INR',
          status: 'PAID',
          receiptNumber: 'VS-C6-1001',
          verifiedAt: new Date(),
        })
        .returning();
      await db
        .update(subscriptions)
        .set({ paymentId: payRow.id })
        .where(eq(subscriptions.id, aaravSub.id));
      await db.insert(subscriptionEvents).values({
        subscriptionId: aaravSub.id,
        eventType: 'SUBSCRIPTION_ACTIVATED',
        performedBy: aarav.id,
        eventData: { className: 'Class 6', amountInr: payRow.amountInr, seeded: true },
      });
    }
  }

  if (rohan && c9 && classPlanByClassId.get(c9.id)) {
    const c9Plan = classPlanByClassId.get(c9.id)!;
    let rohanSub = updatedSubs.find((s) => s.studentId === rohan.id && s.classId === c9.id);
    if (!rohanSub) {
      [rohanSub] = await db
        .insert(subscriptions)
        .values({
          studentId: rohan.id,
          classId: c9.id,
          planId: c9Plan.id,
          status: 'ACTIVE',
          billingInterval: 'annual',
          isTrial: false,
          startsAt: new Date(),
          expiresAt: new Date(Date.now() + 365 * 86400_000),
          autoRenew: true,
        })
        .returning();
    }
    const rohanPaid = existingPayments.some((p) => p.studentId === rohan.id && p.classId === c9.id);
    if (!rohanPaid) {
      const [payRow] = await db
        .insert(payments)
        .values({
          studentId: rohan.id,
          planId: c9Plan.id,
          classId: c9.id,
          subscriptionId: rohanSub.id,
          billingInterval: 'annual',
          razorpayOrderId: 'order_seed_class9_rohan',
          razorpayPaymentId: 'pay_seed_class9_rohan',
          amountInr: c9Plan.annualPriceInr ?? 4799,
          currency: 'INR',
          status: 'PAID',
          receiptNumber: 'VS-C9-1002',
          verifiedAt: new Date(),
        })
        .returning();
      await db
        .update(subscriptions)
        .set({ paymentId: payRow.id })
        .where(eq(subscriptions.id, rohanSub.id));
      await db.insert(subscriptionEvents).values({
        subscriptionId: rohanSub.id,
        eventType: 'SUBSCRIPTION_ACTIVATED',
        performedBy: rohan.id,
        eventData: { className: 'Class 9', amountInr: payRow.amountInr, seeded: true },
      });
    }
  }

  // 7. Ensure Admin Role, Admin Categories, and 14 Website Control Center settings exist idempotently
  await ensureAdminCategoriesAndWebsiteSettings();

  // Clean unused import warning if any
  void isNull;
}

async function ensureAdminCategoriesAndWebsiteSettings(): Promise<void> {
  await db
    .insert(roles)
    .values({
      name: 'admin',
      description: 'Category-scoped administrator with granular RBAC permissions',
      permissions: ['admin:scoped'],
    })
    .onConflictDoNothing({ target: roles.name });

  const defaultCategories = [
    {
      name: 'Curriculum Manager',
      description: 'Manage Classes 1–10 chapters, subtopics, video lessons, and interactive checkpoints.',
      permissions: ['view_overview', 'manage_courses', 'manage_videos', 'manage_activities'],
    },
    {
      name: 'Student Support & Billing',
      description: 'Manage class-wise student accounts, subscription extensions, payments, and announcements.',
      permissions: [
        'view_overview',
        'manage_users',
        'manage_subscriptions',
        'manage_payments',
        'manage_notifications',
      ],
    },
    {
      name: 'Analytics & Insights',
      description: 'Monitor platform analytics, tricky checkpoints, and download CSV reports.',
      permissions: ['view_overview', 'manage_analytics'],
    },
  ];

  for (const cat of defaultCategories) {
    await db
      .insert(adminCategories)
      .values(cat)
      .onConflictDoNothing({ target: adminCategories.name });
  }

  // Assign demo teacher Priya to Curriculum Manager if unassigned
  const [curriculumCat] = await db
    .select()
    .from(adminCategories)
    .where(eq(adminCategories.name, 'Curriculum Manager'))
    .limit(1);
  if (curriculumCat) {
    const [priya] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, 'priya.teacher@veessquare.edu'))
      .limit(1);
    if (priya && !priya.adminCategoryId) {
      await db
        .update(profiles)
        .set({ adminCategoryId: curriculumCat.id, updatedAt: new Date() })
        .where(eq(profiles.id, priya.id));
    }
  }

  for (const sec of WEBSITE_SECTIONS) {
    await db
      .insert(websiteSettings)
      .values({
        sectionKey: sec.sectionKey,
        label: sec.label,
        description: sec.description,
        isEnabled: true,
      })
      .onConflictDoNothing({ target: websiteSettings.sectionKey });
  }
}
