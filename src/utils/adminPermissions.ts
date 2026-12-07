export const ADMIN_PERMISSIONS = [
  {
    key: 'view_overview',
    label: 'Overview & KPIs',
    description: 'View dashboard overview metrics and class subscription summaries.',
    group: 'General',
  },
  {
    key: 'manage_courses',
    label: 'Manage Courses & Hierarchy',
    description: 'Create, edit, reorder, publish, and delete chapters and subtopics.',
    group: 'Curriculum',
  },
  {
    key: 'manage_videos',
    label: 'Manage Video Lessons',
    description: 'Upload, replace, reorder, publish, and delete video lessons.',
    group: 'Curriculum',
  },
  {
    key: 'manage_activities',
    label: 'Manage Interactive Activities',
    description: 'Create checkpoints, edit video timelines, and update question banks.',
    group: 'Curriculum',
  },
  {
    key: 'manage_users',
    label: 'Manage Students & Users',
    description: 'View class-wise students, edit profiles, and block or unblock accounts.',
    group: 'Users & Billing',
  },
  {
    key: 'manage_subscriptions',
    label: 'Manage Student Subscriptions',
    description: 'Activate, deactivate, extend, and change student class subscription plans.',
    group: 'Users & Billing',
  },
  {
    key: 'manage_payments',
    label: 'Manage Plans & Payments',
    description: 'Configure class pricing plans, view Razorpay receipts, and process refunds.',
    group: 'Users & Billing',
  },
  {
    key: 'manage_notifications',
    label: 'Send Notifications',
    description: 'Broadcast and review platform announcements for students and parents.',
    group: 'Operations',
  },
  {
    key: 'manage_analytics',
    label: 'View Analytics & Exports',
    description: 'Inspect class-wise subscription reports and export CSV analytics.',
    group: 'Operations',
  },
  {
    key: 'manage_admin_categories',
    label: 'Manage Admin Categories',
    description: 'Create and edit admin permission categories and assign staff roles.',
    group: 'Governance',
  },
  {
    key: 'manage_website_settings',
    label: 'Website Control Center',
    description: 'Enable or disable live website sections, video tiers, and auth flows.',
    group: 'Governance',
  },
] as const;

export type AdminPermissionKey = (typeof ADMIN_PERMISSIONS)[number]['key'];

export const ALL_ADMIN_PERMISSION_KEYS: AdminPermissionKey[] = ADMIN_PERMISSIONS.map((p) => p.key);

export interface WebsiteSectionDefinition {
  sectionKey:
    | 'home_page'
    | 'about_us'
    | 'courses'
    | 'free_demo_videos'
    | 'premium_videos'
    | 'activities'
    | 'tests_exams'
    | 'pricing_plans'
    | 'testimonials'
    | 'contact_us'
    | 'notifications'
    | 'student_dashboard'
    | 'registration'
    | 'login';
  label: string;
  description: string;
  category: 'Public Website' | 'Learning & Content' | 'Student Access';
  routeHint: string;
}

export const WEBSITE_SECTIONS: WebsiteSectionDefinition[] = [
  {
    sectionKey: 'home_page',
    label: 'Home Page',
    description: 'Show the main Vees Square hero landing page to public visitors.',
    category: 'Public Website',
    routeHint: '/',
  },
  {
    sectionKey: 'about_us',
    label: 'About Us',
    description: 'Show the About Us navigation link and informational page.',
    category: 'Public Website',
    routeHint: '/about',
  },
  {
    sectionKey: 'courses',
    label: 'Courses',
    description: 'Expose the public Courses catalog, Classes directory, and course syllabus pages.',
    category: 'Public Website',
    routeHint: '/courses',
  },
  {
    sectionKey: 'free_demo_videos',
    label: 'Free Demo Videos',
    description: 'Allow visitors and students to stream public demo and free preview lessons.',
    category: 'Learning & Content',
    routeHint: 'Homepage Demo & Free Preview Lessons',
  },
  {
    sectionKey: 'premium_videos',
    label: 'Premium Videos',
    description: 'Allow subscribed students to stream paid class video lessons.',
    category: 'Learning & Content',
    routeHint: 'Subscribed Lesson Playback',
  },
  {
    sectionKey: 'activities',
    label: 'Activities',
    description: 'Enable interactive mid-video activity checkpoints, daily missions, and badges.',
    category: 'Learning & Content',
    routeHint: 'Interactive Checkpoints & Practice',
  },
  {
    sectionKey: 'tests_exams',
    label: 'Tests & Exams',
    description: 'Show chapter tests & assessments and allow assessment submissions.',
    category: 'Learning & Content',
    routeHint: 'Chapter Tests & Assessments',
  },
  {
    sectionKey: 'pricing_plans',
    label: 'Pricing Plans',
    description: 'Display class-wise subscription pricing plans and checkout flows.',
    category: 'Public Website',
    routeHint: '/subscriptions · /pricing',
  },
  {
    sectionKey: 'testimonials',
    label: 'Testimonials',
    description: 'Display parent and student success stories on the website.',
    category: 'Public Website',
    routeHint: 'Home Page Testimonials',
  },
  {
    sectionKey: 'contact_us',
    label: 'Contact Us',
    description: 'Enable the Contact Us navigation link, page, and inquiry submission endpoint.',
    category: 'Public Website',
    routeHint: '/contact',
  },
  {
    sectionKey: 'notifications',
    label: 'Notifications',
    description: 'Show in-app platform announcements inside student and parent dashboards.',
    category: 'Student Access',
    routeHint: 'Student Notification Feed',
  },
  {
    sectionKey: 'student_dashboard',
    label: 'Student Dashboard',
    description: 'Allow students to access the Student Dashboard workspace (/dashboard).',
    category: 'Student Access',
    routeHint: '/dashboard',
  },
  {
    sectionKey: 'registration',
    label: 'Registration',
    description: 'Allow new student account signups via /register and the signup API.',
    category: 'Student Access',
    routeHint: '/register',
  },
  {
    sectionKey: 'login',
    label: 'Login',
    description: 'Show public student/parent Sign In access (Super Admin login always stays available).',
    category: 'Student Access',
    routeHint: '/login',
  },
];

export type WebsiteSectionKey = WebsiteSectionDefinition['sectionKey'];

export type WebsiteSettingsMap = Record<WebsiteSectionKey, boolean>;

export function createDefaultWebsiteSettingsMap(): WebsiteSettingsMap {
  return WEBSITE_SECTIONS.reduce((acc, item) => {
    acc[item.sectionKey] = true;
    return acc;
  }, {} as WebsiteSettingsMap);
}

export function resolveEffectiveAdminPermissions(params: {
  roleName: string;
  categoryPermissions?: string[] | null;
}): string[] {
  if (params.roleName === 'super_admin') {
    return [...ALL_ADMIN_PERMISSION_KEYS];
  }
  if (params.roleName === 'admin' || params.roleName === 'teacher') {
    if (!Array.isArray(params.categoryPermissions)) return [];
    return params.categoryPermissions.filter((p) =>
      (ALL_ADMIN_PERMISSION_KEYS as readonly string[]).includes(p)
    );
  }
  return [];
}

export function hasAdminPermission(
  user: { roleName: string; permissions?: string[] | null } | null | undefined,
  requiredPermission: AdminPermissionKey
): boolean {
  if (!user) return false;
  if (user.roleName === 'super_admin') return true;
  if (user.roleName !== 'admin' && user.roleName !== 'teacher') return false;
  const perms = user.permissions ?? [];
  return perms.includes('*') || perms.includes(requiredPermission);
}

export function canAccessAdminWorkspace(user: { roleName: string; permissions?: string[] | null } | null | undefined): boolean {
  if (!user) return false;
  if (user.roleName === 'super_admin') return true;
  if (user.roleName === 'admin' || user.roleName === 'teacher') {
    return (user.permissions ?? []).length > 0;
  }
  return false;
}

export interface StudentRosterRecord {
  id: string;
  fullName: string;
  email: string;
  phone?: string | null;
  classNumber: number | null;
  selectedClassId?: string | null;
  isActive: boolean;
  planName: string | null;
  subscriptionStatus: 'ACTIVE' | 'EXPIRED' | 'PENDING' | 'CANCELLED' | 'SUSPENDED' | 'REFUNDED' | 'NONE';
  paymentStatus: 'PAID' | 'FAILED' | 'CREATED' | 'REFUNDED' | 'NONE';
  expiresAt: string | null;
  createdAt?: string;
}

export interface ClassStudentSummaryStats {
  gradeNumber: number;
  classId: string;
  className: string;
  totalStudents: number;
  activeSubscriptions: number;
  expiredSubscriptions: number;
  pendingPayments: number;
}

export function buildClassStudentStats(params: {
  classes: Array<{ id: string; gradeNumber: number; name: string }>;
  students: StudentRosterRecord[];
}): ClassStudentSummaryStats[] {
  return [...params.classes]
    .sort((a, b) => a.gradeNumber - b.gradeNumber)
    .map((cls) => {
      const classStudents = params.students.filter(
        (st) => st.selectedClassId === cls.id || st.classNumber === cls.gradeNumber
      );
      return {
        gradeNumber: cls.gradeNumber,
        classId: cls.id,
        className: cls.name,
        totalStudents: classStudents.length,
        activeSubscriptions: classStudents.filter((st) => st.subscriptionStatus === 'ACTIVE').length,
        expiredSubscriptions: classStudents.filter((st) => st.subscriptionStatus === 'EXPIRED').length,
        pendingPayments: classStudents.filter(
          (st) =>
            st.subscriptionStatus === 'PENDING' ||
            st.paymentStatus === 'CREATED' ||
            st.paymentStatus === 'FAILED'
        ).length,
      };
    });
}

export interface StudentFilterCriteria {
  classGrade?: number | null;
  search?: string;
  subscriptionStatus?: string;
  paymentStatus?: string;
  accountStatus?: 'all' | 'active' | 'blocked';
  sortField?: 'fullName' | 'subscriptionStatus' | 'paymentStatus' | 'expiresAt';
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export function filterAndPaginateStudents(
  students: StudentRosterRecord[],
  criteria: StudentFilterCriteria
) {
  const search = (criteria.search || '').trim().toLowerCase();
  const filtered = students.filter((st) => {
    if (criteria.classGrade && st.classNumber !== criteria.classGrade) return false;
    if (criteria.subscriptionStatus && criteria.subscriptionStatus !== 'ALL') {
      if (st.subscriptionStatus !== criteria.subscriptionStatus) return false;
    }
    if (criteria.paymentStatus && criteria.paymentStatus !== 'ALL') {
      if (st.paymentStatus !== criteria.paymentStatus) return false;
    }
    if (criteria.accountStatus === 'active' && !st.isActive) return false;
    if (criteria.accountStatus === 'blocked' && st.isActive) return false;
    if (search) {
      const hay = `${st.fullName} ${st.email} ${st.phone || ''} ${st.planName || ''}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  const sortField = criteria.sortField || 'fullName';
  const dir = criteria.sortDir === 'desc' ? -1 : 1;

  const sorted = [...filtered].sort((a, b) => {
    if (sortField === 'expiresAt') {
      const ta = a.expiresAt ? new Date(a.expiresAt).getTime() : 0;
      const tb = b.expiresAt ? new Date(b.expiresAt).getTime() : 0;
      return (ta - tb) * dir;
    }
    const va = String(a[sortField] || '').toLowerCase();
    const vb = String(b[sortField] || '').toLowerCase();
    return va.localeCompare(vb) * dir;
  });

  const pageSize = Math.max(1, criteria.pageSize || 10);
  const totalItems = sorted.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, criteria.page || 1), totalPages);
  const startIdx = (safePage - 1) * pageSize;

  return {
    items: sorted.slice(startIdx, startIdx + pageSize),
    totalItems,
    totalPages,
    page: safePage,
    pageSize,
  };
}
