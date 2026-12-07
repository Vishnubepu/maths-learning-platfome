import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALL_ADMIN_PERMISSION_KEYS,
  WEBSITE_SECTIONS,
  buildClassStudentStats,
  canAccessAdminWorkspace,
  createDefaultWebsiteSettingsMap,
  filterAndPaginateStudents,
  hasAdminPermission,
  resolveEffectiveAdminPermissions,
  type StudentRosterRecord,
} from './adminPermissions.ts';

test('super_admin receives all granular permissions regardless of category', () => {
  const perms = resolveEffectiveAdminPermissions({
    roleName: 'super_admin',
    categoryPermissions: [],
  });
  assert.equal(perms.length, ALL_ADMIN_PERMISSION_KEYS.length);
  assert.equal(hasAdminPermission({ roleName: 'super_admin', permissions: perms }, 'manage_website_settings'), true);
  assert.equal(hasAdminPermission({ roleName: 'super_admin', permissions: perms }, 'manage_admin_categories'), true);
  assert.equal(canAccessAdminWorkspace({ roleName: 'super_admin', permissions: perms }), true);
});

test('category-assigned admin is restricted strictly to assigned category permissions', () => {
  const perms = resolveEffectiveAdminPermissions({
    roleName: 'admin',
    categoryPermissions: ['view_overview', 'manage_courses', 'invalid_injected_perm'],
  });
  assert.deepEqual(perms, ['view_overview', 'manage_courses']);
  assert.equal(hasAdminPermission({ roleName: 'admin', permissions: perms }, 'manage_courses'), true);
  assert.equal(hasAdminPermission({ roleName: 'admin', permissions: perms }, 'manage_users'), false);
  assert.equal(hasAdminPermission({ roleName: 'admin', permissions: perms }, 'manage_website_settings'), false);
  assert.equal(canAccessAdminWorkspace({ roleName: 'admin', permissions: perms }), true);
});

test('students and unassigned admins cannot access admin permissions', () => {
  assert.deepEqual(
    resolveEffectiveAdminPermissions({
      roleName: 'student',
      categoryPermissions: ['manage_courses'],
    }),
    []
  );
  assert.equal(canAccessAdminWorkspace({ roleName: 'student', permissions: ['manage_courses'] }), false);
  assert.equal(canAccessAdminWorkspace({ roleName: 'admin', permissions: [] }), false);
});

test('website control center defines all 14 required section keys with enabled defaults', () => {
  const expectedKeys = [
    'home_page',
    'about_us',
    'courses',
    'free_demo_videos',
    'premium_videos',
    'activities',
    'tests_exams',
    'pricing_plans',
    'testimonials',
    'contact_us',
    'notifications',
    'student_dashboard',
    'registration',
    'login',
  ];
  assert.equal(WEBSITE_SECTIONS.length, 14);
  const actualKeys = WEBSITE_SECTIONS.map((s) => s.sectionKey);
  assert.deepEqual(actualKeys, expectedKeys);

  const defaults = createDefaultWebsiteSettingsMap();
  for (const key of expectedKeys) {
    assert.equal(defaults[key as keyof typeof defaults], true);
  }
});

test('buildClassStudentStats aggregates class-wise counts accurately across Classes 1-10', () => {
  const classes = [
    { id: 'c1', gradeNumber: 1, name: 'Class 1' },
    { id: 'c6', gradeNumber: 6, name: 'Class 6' },
  ];
  const students: StudentRosterRecord[] = [
    {
      id: 's1',
      fullName: 'Aarav',
      email: 'aarav@example.com',
      classNumber: 6,
      selectedClassId: 'c6',
      isActive: true,
      planName: 'Class 6 Plan',
      subscriptionStatus: 'ACTIVE',
      paymentStatus: 'PAID',
      expiresAt: '2027-01-01T00:00:00.000Z',
    },
    {
      id: 's2',
      fullName: 'Meera',
      email: 'meera@example.com',
      classNumber: 6,
      selectedClassId: 'c6',
      isActive: true,
      planName: 'Class 6 Plan',
      subscriptionStatus: 'EXPIRED',
      paymentStatus: 'PAID',
      expiresAt: '2025-01-01T00:00:00.000Z',
    },
    {
      id: 's3',
      fullName: 'Dev',
      email: 'dev@example.com',
      classNumber: 6,
      selectedClassId: 'c6',
      isActive: false,
      planName: null,
      subscriptionStatus: 'PENDING',
      paymentStatus: 'FAILED',
      expiresAt: null,
    },
  ];

  const stats = buildClassStudentStats({ classes, students });
  assert.equal(stats[0].totalStudents, 0);
  assert.equal(stats[1].totalStudents, 3);
  assert.equal(stats[1].activeSubscriptions, 1);
  assert.equal(stats[1].expiredSubscriptions, 1);
  assert.equal(stats[1].pendingPayments, 1);
});

test('filterAndPaginateStudents filters by search, status, account state, sorts, and paginates cleanly', () => {
  const roster: StudentRosterRecord[] = [
    {
      id: '1',
      fullName: 'Zara Khan',
      email: 'zara@edu.in',
      classNumber: 6,
      isActive: true,
      planName: 'Class 6 Plan',
      subscriptionStatus: 'ACTIVE',
      paymentStatus: 'PAID',
      expiresAt: '2027-03-01T00:00:00.000Z',
    },
    {
      id: '2',
      fullName: 'Aarav Nair',
      email: 'aarav@edu.in',
      classNumber: 6,
      isActive: true,
      planName: 'Class 6 Plan',
      subscriptionStatus: 'ACTIVE',
      paymentStatus: 'PAID',
      expiresAt: '2027-02-01T00:00:00.000Z',
    },
    {
      id: '3',
      fullName: 'Kabir blocked',
      email: 'kabir@edu.in',
      classNumber: 6,
      isActive: false,
      planName: 'Class 6 Plan',
      subscriptionStatus: 'EXPIRED',
      paymentStatus: 'FAILED',
      expiresAt: '2025-02-01T00:00:00.000Z',
    },
  ];

  const page1 = filterAndPaginateStudents(roster, {
    classGrade: 6,
    subscriptionStatus: 'ACTIVE',
    accountStatus: 'active',
    sortField: 'fullName',
    sortDir: 'asc',
    page: 1,
    pageSize: 1,
  });

  assert.equal(page1.totalItems, 2);
  assert.equal(page1.totalPages, 2);
  assert.equal(page1.items[0].fullName, 'Aarav Nair');

  const blockedSearch = filterAndPaginateStudents(roster, {
    search: 'kabir',
    accountStatus: 'blocked',
  });
  assert.equal(blockedSearch.totalItems, 1);
  assert.equal(blockedSearch.items[0].id, '3');
});
