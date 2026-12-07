import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCategoryCounts,
  calculateCurriculumStudentStats,
  calculateClassStudentStats,
  resolveStudentSubscriptionSummary,
  filterStudentsByStatus,
  validateStudentInput,
  validateSubscriptionInput,
  type BaseUser,
  type BaseSubscription,
  type EnrichedStudentRow,
} from './userManagementRules.ts';

const mockUsers: BaseUser[] = [
  {
    id: 'u-s1',
    fullName: 'Aarav Nair',
    email: 'aarav@test.edu',
    roleName: 'student',
    isActive: true,
    curriculumId: 'cur-cbse',
    selectedClassId: 'cls-6',
    classNumber: 6,
  },
  {
    id: 'u-s2',
    fullName: 'Diya Menon',
    email: 'diya@test.edu',
    roleName: 'student',
    isActive: true,
    curriculumId: 'cur-kerala',
    selectedClassId: 'cls-2',
    classNumber: 2,
  },
  {
    id: 'u-s3',
    fullName: 'Rohan Verma',
    email: 'rohan@test.edu',
    roleName: 'student',
    isActive: false, // inactive learner
    curriculumId: 'cur-cbse',
    selectedClassId: 'cls-6',
    classNumber: 6,
  },
  {
    id: 'u-t1',
    fullName: 'Priya Krishnan',
    email: 'priya@test.edu',
    roleName: 'teacher',
    isActive: true,
  },
  {
    id: 'u-a1',
    fullName: 'Vishnu Prasad',
    email: 'admin@test.edu',
    roleName: 'super_admin',
    isActive: true,
  },
  {
    id: 'u-a2',
    fullName: 'Content Coordinator',
    email: 'coord@test.edu',
    roleName: 'admin',
    isActive: false,
  },
];

const mockSubscriptions: BaseSubscription[] = [
  {
    id: 'sub-1',
    studentId: 'u-s1',
    classId: 'cls-6',
    planId: 'plan-6',
    status: 'ACTIVE',
    startsAt: new Date('2026-11-01T00:00:00Z'),
    expiresAt: new Date('2026-12-30T00:00:00Z'), // unexpired in Dec 2026
    isComplimentary: false,
  },
  {
    id: 'sub-3',
    studentId: 'u-s3',
    classId: 'cls-6',
    planId: 'plan-6',
    status: 'ACTIVE',
    startsAt: new Date('2026-09-01T00:00:00Z'),
    expiresAt: new Date('2026-10-01T00:00:00Z'), // expired relative to Dec 2026
    isComplimentary: true,
  },
];

const planMap = new Map([
  ['plan-6', { id: 'plan-6', name: 'Class 6 Comprehensive' }],
]);

test('calculateCategoryCounts accurately aggregates Students, Faculty, and Admins', () => {
  const counts = calculateCategoryCounts(mockUsers);

  assert.equal(counts.students.totalUsers, 3);
  assert.equal(counts.students.activeUsers, 2);
  assert.equal(counts.students.inactiveUsers, 1);

  assert.equal(counts.faculty.totalUsers, 1);
  assert.equal(counts.faculty.activeUsers, 1);
  assert.equal(counts.faculty.inactiveUsers, 0);

  assert.equal(counts.admins.totalUsers, 2);
  assert.equal(counts.admins.activeUsers, 1);
  assert.equal(counts.admins.inactiveUsers, 1);
});

test('calculateCurriculumStudentStats aggregates stats per curriculum', () => {
  const now = new Date('2026-12-07T00:00:00Z');
  const statsCbse = calculateCurriculumStudentStats('cur-cbse', mockUsers, mockSubscriptions, now);

  assert.equal(statsCbse.totalStudents, 2); // u-s1, u-s3
  assert.equal(statsCbse.activeSubscribers, 1); // u-s1 is active unexpired
  assert.equal(statsCbse.expiredSubscribers, 1); // u-s3 has expired sub
  assert.equal(statsCbse.notSubscribed, 0);

  const statsKerala = calculateCurriculumStudentStats('cur-kerala', mockUsers, mockSubscriptions, now);
  assert.equal(statsKerala.totalStudents, 1); // u-s2
  assert.equal(statsKerala.notSubscribed, 1); // no subs
});

test('calculateClassStudentStats computes exact numbers for a class and curriculum', () => {
  const now = new Date('2026-12-07T00:00:00Z');
  const cls6Stats = calculateClassStudentStats('cls-6', 6, 'cur-cbse', mockUsers, mockSubscriptions, now);

  assert.equal(cls6Stats.totalStudents, 2);
  assert.equal(cls6Stats.activeSubscribers, 1);
  assert.equal(cls6Stats.expiredSubscribers, 1);
  assert.equal(cls6Stats.notSubscribed, 0);
});

test('resolveStudentSubscriptionSummary correctly parses active and expired statuses', () => {
  const now = new Date('2026-12-07T00:00:00Z');

  // u-s1: active
  const summary1 = resolveStudentSubscriptionSummary('u-s1', 'cls-6', mockSubscriptions, planMap, now);
  assert.equal(summary1.status, 'ACTIVE');
  assert.equal(summary1.planName, 'Class 6 Comprehensive');
  assert.equal(summary1.paymentStatus, 'PAID');
  assert.equal(summary1.hasSubscription, true);

  // u-s3: expired (even if raw was ACTIVE, expiration date is past)
  const summary3 = resolveStudentSubscriptionSummary('u-s3', 'cls-6', mockSubscriptions, planMap, now);
  assert.equal(summary3.status, 'EXPIRED');
  assert.equal(summary3.isComplimentary, true);
  assert.equal(summary3.paymentStatus, 'COMPLIMENTARY');

  // u-s2: not subscribed
  const summary2 = resolveStudentSubscriptionSummary('u-s2', 'cls-2', mockSubscriptions, planMap, now);
  assert.equal(summary2.status, 'NOT_SUBSCRIBED');
  assert.equal(summary2.hasSubscription, false);
});

test('filterStudentsByStatus filters by active, expired, not_subscribed', () => {
  const students: EnrichedStudentRow[] = [
    {
      ...mockUsers[0],
      subscriptionSummary: {
        hasSubscription: true,
        status: 'ACTIVE',
        planId: 'plan-6',
        planName: 'Class 6',
        startsAt: '2026-11-01',
        expiresAt: '2026-12-30',
        isComplimentary: false,
        billingInterval: 'monthly',
        paymentStatus: 'PAID',
        subscriptionId: 'sub-1',
      },
    },
    {
      ...mockUsers[1],
      subscriptionSummary: {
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
      },
    },
    {
      ...mockUsers[2],
      subscriptionSummary: {
        hasSubscription: true,
        status: 'EXPIRED',
        planId: 'plan-6',
        planName: 'Class 6',
        startsAt: '2026-09-01',
        expiresAt: '2026-10-01',
        isComplimentary: true,
        billingInterval: 'monthly',
        paymentStatus: 'COMPLIMENTARY',
        subscriptionId: 'sub-3',
      },
    },
  ];

  assert.equal(filterStudentsByStatus(students, 'all').length, 3);
  assert.equal(filterStudentsByStatus(students, 'active').length, 1);
  assert.equal(filterStudentsByStatus(students, 'active')[0].fullName, 'Aarav Nair');
  assert.equal(filterStudentsByStatus(students, 'not_subscribed').length, 1);
  assert.equal(filterStudentsByStatus(students, 'not_subscribed')[0].fullName, 'Diya Menon');
  assert.equal(filterStudentsByStatus(students, 'expired').length, 1);
  assert.equal(filterStudentsByStatus(students, 'expired')[0].fullName, 'Rohan Verma');
});

test('validateStudentInput enforces clean full name, email, curriculum and class', () => {
  const valid = validateStudentInput({
    fullName: 'Aditi Sharma',
    email: 'aditi@veessquare.edu',
    curriculumId: 'cur-cbse',
    classId: 'cls-6',
  });
  assert.equal(valid.isValid, true);

  const missingEmail = validateStudentInput({
    fullName: 'Aditi Sharma',
    curriculumId: 'cur-cbse',
    classId: 'cls-6',
  });
  assert.equal(missingEmail.isValid, false);
  assert.match(missingEmail.error!, /valid email/i);
});

test('validateSubscriptionInput enforces positive duration days', () => {
  const valid = validateSubscriptionInput({
    studentId: 's-1',
    classId: 'c-1',
    planId: 'p-1',
    durationDays: 30,
  });
  assert.equal(valid.isValid, true);

  const invalid = validateSubscriptionInput({
    studentId: 's-1',
    classId: 'c-1',
    planId: 'p-1',
    durationDays: 0,
  });
  assert.equal(invalid.isValid, false);
});
