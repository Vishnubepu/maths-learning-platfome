import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  CheckCircle2,
  CreditCard,
  Download,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  MonitorPlay,
  Plus,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  Trophy,
  Users,
  Video,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatSeconds } from '../utils/videoEngine';
import { VeesSquareLogo } from '../components/PublicLayout';
import {
  SinglePageLessonCreator,
  type CreatorContentTree,
} from '../components/admin/SinglePageLessonCreator';
import { HierarchicalCourseManager } from '../components/admin/HierarchicalCourseManager';
import { UsersAndRolesManager } from '../components/admin/UsersAndRolesManager';

interface AdminDashboardProps {
  onNavigate: (path: string) => void;
}

type AdminSection =
  | 'overview'
  | 'create-lesson'
  | 'landing-preview'
  | 'courses'
  | 'users'
  | 'payments'
  | 'notifications'
  | 'analytics'
  | 'settings';

interface OverviewResponse {
  metrics: {
    totalStudents: number;
    activeStudents: number;
    enrolledCourses: number;
    publishedLessons: number;
    videoCompletionRate: number;
    activityCompletionRate: number;
    avgQuizScore: number;
    totalRevenueInr: number;
    monthlyRevenueInr: number;
    paidOrdersCount: number;
    totalActivities: number;
    activeSubscribersCount: number;
    expiredSubscribersCount: number;
    cancelledOrRefundedCount: number;
  };
  classBreakdown: Array<{
    classId: string;
    gradeNumber: number;
    className: string;
    activeCount: number;
    expiredCount: number;
    revenueInr: number;
  }>;
  classes: Array<{ id: string; gradeNumber: number; name: string }>;
  difficultTopics: Array<{ title: string; total: number; wrong: number; accuracyPercent: number }>;
  plans: Array<{
    id: string;
    classId: string | null;
    name: string;
    description: string;
    billingCycle: string;
    priceInr: number;
    monthlyPriceInr: number | null;
    quarterlyPriceInr: number | null;
    annualPriceInr: number | null;
    durationDays: number;
    trialDays: number;
    isActive: boolean;
    classInfo: { id: string; gradeNumber: number; name: string } | null;
  }>;
  recentAuditLogs: Array<{
    id: string;
    action: string;
    entityType: string;
    createdAt: string;
  }>;
  inquiries: Array<{
    id: string;
    name: string;
    email: string;
    classInterest: string | null;
    message: string;
    createdAt: string;
  }>;
}

type ContentTree = CreatorContentTree;

interface AdminUserRow {
  id: string;
  email: string;
  fullName: string;
  roleName: string;
  classNumber: number | null;
  isActive: boolean;
  xp: { totalXp: number; currentLevel: number } | null;
}

interface AdminPaymentRow {
  id: string;
  amountInr: number;
  billingInterval: string;
  status: string;
  receiptNumber: string | null;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  createdAt: string;
  student: { fullName: string; email: string } | null;
  plan: { name: string } | null;
  classInfo: { gradeNumber: number; name: string } | null;
}

interface AdminSubscriptionRow {
  id: string;
  studentId: string;
  classId: string | null;
  status: string;
  billingInterval: string;
  isTrial: boolean;
  isComplimentary: boolean;
  notes: string | null;
  startsAt: string;
  expiresAt: string;
  student: { id: string; fullName: string; email: string; phone: string | null } | null;
  classInfo: { id: string; gradeNumber: number; name: string } | null;
  plan: { id: string; name: string } | null;
  events: Array<{ id: string; eventType: string; createdAt: string }>;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onNavigate }) => {
  const { user, logout } = useAuth();
  const [section, setSection] = useState<AdminSection>(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab');
    if (tab === 'create-video-lesson') return 'create-lesson';
    if (tab === 'landing-preview') return 'landing-preview';
    return 'overview';
  });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [overviewClassFilter, setOverviewClassFilter] = useState('');
  const [tree, setTree] = useState<ContentTree | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [payments, setPayments] = useState<AdminPaymentRow[]>([]);
  const [adminSubs, setAdminSubs] = useState<AdminSubscriptionRow[]>([]);
  const [subSearch, setSubSearch] = useState('');
  const [subClassFilter, setSubClassFilter] = useState('');
  const [subStatusFilter, setSubStatusFilter] = useState('');
  const [notifList, setNotifList] = useState<
    Array<{ id: string; title: string; body: string; targetRole: string; createdAt: string }>
  >([]);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  // Plan, Grant Subscription & Notification state
  const [planClassId, setPlanClassId] = useState('');
  const [planName, setPlanName] = useState('');
  const [planMonthly, setPlanMonthly] = useState(399);
  const [planQuarterly, setPlanQuarterly] = useState(999);
  const [planAnnual, setPlanAnnual] = useState(3499);
  const [planDays, setPlanDays] = useState(30);
  const [planTrialDays, setPlanTrialDays] = useState(7);
  const [planEdits, setPlanEdits] = useState<
    Record<
      string,
      {
        monthlyPriceInr: number;
        quarterlyPriceInr: string;
        annualPriceInr: string;
        durationDays: number;
        trialDays: number;
      }
    >
  >({});

  const [grantStudentId, setGrantStudentId] = useState('');
  const [grantClassId, setGrantClassId] = useState('');
  const [grantDays, setGrantDays] = useState(30);
  const [grantNotes, setGrantNotes] = useState('Scholarship / complimentary class access');

  const [notifTitle, setNotifTitle] = useState('');
  const [notifBody, setNotifBody] = useState('');
  const [notifRole, setNotifRole] = useState('student');
  const [notifClass, setNotifClass] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const ovUrl = overviewClassFilter
        ? `/api/admin/overview?classId=${encodeURIComponent(overviewClassFilter)}`
        : '/api/admin/overview';
      const [ov, ct] = await Promise.all([
        apiFetch<OverviewResponse>(ovUrl),
        apiFetch<ContentTree>('/api/admin/content-tree'),
      ]);
      setOverview(ov);
      setTree(ct);

      const editSeed: typeof planEdits = {};
      for (const p of ov.plans) {
        editSeed[p.id] = {
          monthlyPriceInr: p.monthlyPriceInr ?? p.priceInr,
          quarterlyPriceInr: p.quarterlyPriceInr !== null ? String(p.quarterlyPriceInr) : '',
          annualPriceInr: p.annualPriceInr !== null ? String(p.annualPriceInr) : '',
          durationDays: p.durationDays,
          trialDays: p.trialDays ?? 0,
        };
      }
      setPlanEdits(editSeed);

      if (!planClassId && ct.classes[0]) setPlanClassId(ct.classes[0].id);
      if (!grantClassId && ct.classes[0]) setGrantClassId(ct.classes[4]?.id || ct.classes[0].id);

      if (user?.roleName === 'super_admin') {
        const subParams = new URLSearchParams();
        if (subClassFilter) subParams.set('classId', subClassFilter);
        if (subStatusFilter) subParams.set('status', subStatusFilter);
        if (subSearch.trim()) subParams.set('search', subSearch.trim());
        const subsUrl = `/api/admin/subscriptions${subParams.toString() ? `?${subParams.toString()}` : ''}`;

        const [uRes, pRes, sRes, nRes] = await Promise.all([
          apiFetch<{ users: AdminUserRow[] }>('/api/admin/users'),
          apiFetch<{ payments: AdminPaymentRow[] }>('/api/admin/payments'),
          apiFetch<{ subscriptions: AdminSubscriptionRow[] }>(subsUrl),
          apiFetch<{
            notifications: Array<{
              id: string;
              title: string;
              body: string;
              targetRole: string;
              createdAt: string;
            }>;
          }>('/api/admin/notifications'),
        ]);
        setUsers(uRes.users);
        setPayments(pRes.payments);
        setAdminSubs(sRes.subscriptions || []);
        setNotifList(nRes.notifications);
        const firstStudent = uRes.users.find((u) => u.roleName === 'student');
        if (!grantStudentId && firstStudent) setGrantStudentId(firstStudent.id);
      }
    } catch (err) {
      setBanner({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to load admin workspace.',
      });
    }
  }, [
    overviewClassFilter,
    subClassFilter,
    subStatusFilter,
    subSearch,
    planClassId,
    grantClassId,
    grantStudentId,
    user?.roleName,
  ]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const bannerTimerRef = useRef<number | null>(null);
  const notify = useCallback((ok: boolean, text: string) => {
    setBanner({ ok, text });
    if (bannerTimerRef.current) {
      window.clearTimeout(bannerTimerRef.current);
    }
    bannerTimerRef.current = window.setTimeout(() => setBanner(null), 5000);
  }, []);

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/plans', {
        method: 'POST',
        body: JSON.stringify({
          classId: planClassId,
          name: planName,
          monthlyPriceInr: planMonthly,
          quarterlyPriceInr: planQuarterly,
          annualPriceInr: planAnnual,
          durationDays: planDays,
          trialDays: planTrialDays,
        }),
      });
      setPlanName('');
      notify(true, 'Class subscription plan saved.');
      await loadAll();
    } catch (err) {
      notify(false, err instanceof Error ? err.message : 'Failed to save class plan.');
    }
  };

  const handleSavePlanEdit = async (planId: string) => {
    const draft = planEdits[planId];
    if (!draft) return;
    try {
      await apiFetch(`/api/admin/plans/${planId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          monthlyPriceInr: Number(draft.monthlyPriceInr),
          quarterlyPriceInr: draft.quarterlyPriceInr === '' ? null : Number(draft.quarterlyPriceInr),
          annualPriceInr: draft.annualPriceInr === '' ? null : Number(draft.annualPriceInr),
          durationDays: Number(draft.durationDays),
          trialDays: Number(draft.trialDays),
        }),
      });
      notify(true, 'Class plan pricing updated.');
      await loadAll();
    } catch (err) {
      notify(false, err instanceof Error ? err.message : 'Failed to update class plan.');
    }
  };

  const handleGrantSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/subscriptions/grant', {
        method: 'POST',
        body: JSON.stringify({
          studentId: grantStudentId,
          classId: grantClassId,
          durationDays: grantDays,
          notes: grantNotes,
        }),
      });
      notify(true, 'Complimentary class subscription granted.');
      await loadAll();
    } catch (err) {
      notify(false, err instanceof Error ? err.message : 'Failed to grant subscription.');
    }
  };

  const handleSubAction = async (
    subId: string,
    action: 'extend' | 'suspend' | 'cancel' | 'refund'
  ) => {
    try {
      await apiFetch(`/api/admin/subscriptions/${subId}/${action}`, {
        method: 'POST',
        body: JSON.stringify(action === 'extend' ? { extraDays: 30 } : {}),
      });
      notify(true, `Subscription ${action} action completed.`);
      await loadAll();
    } catch (err) {
      notify(false, err instanceof Error ? err.message : `Failed to ${action} subscription.`);
    }
  };

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/notifications', {
        method: 'POST',
        body: JSON.stringify({
          title: notifTitle,
          body: notifBody,
          targetRole: notifRole,
          targetClassNumber: notifClass ? Number(notifClass) : null,
        }),
      });
      setNotifTitle('');
      setNotifBody('');
      notify(true, 'Notification dispatched.');
      await loadAll();
    } catch (err) {
      notify(false, err instanceof Error ? err.message : 'Failed to send notification.');
    }
  };

  const handleDownloadCsv = () => {
    if (!overview) return;
    const rows = [
      ['Metric', 'Value'],
      ['Total Students', String(overview.metrics.totalStudents)],
      ['Active Students', String(overview.metrics.activeStudents)],
      ['Published Courses', String(overview.metrics.enrolledCourses)],
      ['Published Lessons', String(overview.metrics.publishedLessons)],
      ['Video Completion Rate %', String(overview.metrics.videoCompletionRate)],
      ['Average Quiz Score %', String(overview.metrics.avgQuizScore)],
      ['Total Revenue INR', String(overview.metrics.totalRevenueInr)],
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vees-square-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const navItems: Array<{ id: AdminSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'create-lesson', label: 'Create Video Lesson', icon: Video },
    { id: 'landing-preview', label: 'Landing Page Video', icon: MonitorPlay },
    { id: 'courses', label: 'Courses & Videos', icon: BookOpen },
    { id: 'users', label: 'Users & Roles', icon: Users },
    { id: 'payments', label: 'Plans & Payments', icon: CreditCard },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
    { id: 'settings', label: 'Platform Settings', icon: Settings },
  ];

  const initials = user?.fullName
    ? user.fullName
        .split(' ')
        .map((n) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'SA';

  const inputCls =
    'mt-1 w-full rounded-xl border border-white/15 bg-[#0B0D14] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-pink-500 focus:outline-none transition-colors';
  const selectCls =
    'mt-1 w-full rounded-xl border border-white/15 bg-[#0B0D14] px-3 py-2 text-xs text-white focus:border-pink-500 focus:outline-none transition-colors';
  const cardCls =
    'rounded-[28px] border border-white/10 bg-[#141724] p-6 shadow-xl shadow-black/25';
  const tableWrapCls =
    'rounded-[28px] border border-white/10 bg-[#141724] overflow-hidden shadow-xl shadow-black/25';

  const overviewStatThemes = [
    {
      label: 'Active Subscribers',
      value: overview?.metrics.activeSubscribersCount ?? 0,
      icon: Users,
      card: 'border-2 border-pink-500/35 bg-gradient-to-br from-[#1E162B] via-[#151828] to-[#121420]',
      title: 'text-pink-400',
      iconCls: 'text-pink-400',
    },
    {
      label: 'Expired Subscriptions',
      value: overview?.metrics.expiredSubscribersCount ?? 0,
      icon: ShieldCheck,
      card: 'border-2 border-amber-500/35 bg-gradient-to-br from-[#231D14] via-[#151828] to-[#121420]',
      title: 'text-amber-400',
      iconCls: 'text-amber-400',
    },
    {
      label: 'Monthly Revenue',
      value: `₹${(overview?.metrics.monthlyRevenueInr ?? 0).toLocaleString('en-IN')}`,
      icon: CreditCard,
      card: 'border-2 border-emerald-500/35 bg-gradient-to-br from-[#12241F] via-[#151828] to-[#121420]',
      title: 'text-emerald-400',
      iconCls: 'text-emerald-400',
    },
    {
      label: 'Total Revenue',
      value: `₹${(overview?.metrics.totalRevenueInr ?? 0).toLocaleString('en-IN')}`,
      icon: TrendingUp,
      card: 'border-2 border-fuchsia-500/35 bg-gradient-to-br from-[#22152B] via-[#151828] to-[#121420]',
      title: 'text-fuchsia-400',
      iconCls: 'text-fuchsia-400',
    },
    {
      label: 'Total Students',
      value: overview?.metrics.totalStudents ?? 0,
      icon: GraduationCap,
      card: 'border-2 border-sky-500/35 bg-gradient-to-br from-[#13202E] via-[#151828] to-[#121420]',
      title: 'text-sky-400',
      iconCls: 'text-sky-400',
    },
    {
      label: 'Published Courses',
      value: overview?.metrics.enrolledCourses ?? 0,
      icon: BookOpen,
      card: 'border-2 border-indigo-500/35 bg-gradient-to-br from-[#171A2F] via-[#151828] to-[#121420]',
      title: 'text-indigo-400',
      iconCls: 'text-indigo-400',
    },
    {
      label: 'Video Completion Rate',
      value: `${overview?.metrics.videoCompletionRate ?? 0}%`,
      icon: CheckCircle2,
      card: 'border-2 border-cyan-500/35 bg-gradient-to-br from-[#12232B] via-[#151828] to-[#121420]',
      title: 'text-cyan-400',
      iconCls: 'text-cyan-400',
    },
    {
      label: 'Average Quiz Score',
      value: `${overview?.metrics.avgQuizScore ?? 0}%`,
      icon: Trophy,
      card: 'border-2 border-rose-500/35 bg-gradient-to-br from-[#26141E] via-[#151828] to-[#121420]',
      title: 'text-rose-400',
      iconCls: 'text-rose-400',
    },
  ];

  return (
    <div className="min-h-screen flex bg-[#0B0D14] text-slate-100">
      {/* Mobile Sidebar Backdrop */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/70 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Admin Sidebar (Matches Student Dashboard Sidebar Structure in Obsidian Black & Pink) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-72 bg-[#121420] border-r border-white/10 flex flex-col justify-between p-6 transition-transform duration-300 lg:translate-x-0 overflow-y-auto ${
          mobileSidebarOpen ? 'translate-x-0 shadow-2xl shadow-black' : '-translate-x-full'
        }`}
      >
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="focus:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 rounded-xl"
            >
              <VeesSquareLogo dark />
            </button>
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(false)}
              aria-label="Close admin sidebar"
              className="lg:hidden rounded-xl p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Admin Profile Card in Sidebar */}
          <div className="rounded-2xl border border-pink-500/30 bg-gradient-to-br from-[#1C182B] via-[#151828] to-[#111320] p-4 flex flex-col gap-3 shadow-lg shadow-black/30">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-pink-500 to-rose-600 font-display font-bold text-white text-base shadow-md shadow-pink-500/30">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-display text-sm font-bold text-white truncate">
                  {user?.fullName || 'Super Admin'}
                </p>
                <p className="text-[11px] text-slate-400 truncate">
                  {user?.email || 'admin@veessquare.edu'}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2.5 border-t border-white/10 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-bold text-pink-400">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                <span>{user?.roleName === 'super_admin' ? 'Super Admin' : 'Educator'}</span>
              </span>
              <span className="text-slate-400 font-medium">Control Center</span>
            </div>
          </div>

          {/* Sidebar Navigation */}
          <nav aria-label="Super Admin navigation" className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSection(item.id);
                    setMobileSidebarOpen(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-pink-500 to-rose-600 text-white shadow-md shadow-pink-500/25'
                      : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  <Icon className="h-4.5 w-4.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 mt-6 border-t border-white/10">
          <button
            type="button"
            onClick={() => void logout().then(() => onNavigate('/'))}
            className="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
          >
            <LogOut className="h-4.5 w-4.5 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div
        className={`flex-1 lg:pl-72 flex flex-col min-h-screen min-w-0 transition-colors ${
          section === 'create-lesson' || section === 'landing-preview'
            ? 'bg-[#F1F0FF] text-[#171827]'
            : ''
        }`}
      >
        {/* Top Mobile Bar */}
        <header className="lg:hidden px-4 py-3 bg-[#121420] border-b border-white/10 flex items-center justify-between text-white">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open admin menu"
              className="rounded-xl p-2 text-slate-200 hover:bg-white/10"
            >
              <Menu className="h-6 w-6" />
            </button>
            <VeesSquareLogo dark />
          </div>
          <span className="text-xs font-bold text-pink-400">Admin Console</span>
        </header>

        <main className="flex-1 p-4 sm:p-8 lg:p-10 max-w-7xl mx-auto w-full space-y-8">
          {banner && (
            <div
              role="status"
              className={`rounded-2xl border px-4 py-3.5 text-xs sm:text-sm font-medium ${
                section === 'create-lesson' || section === 'landing-preview'
                  ? banner.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-rose-200 bg-rose-50 text-rose-900'
                  : banner.ok
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                  : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
              }`}
            >
              {banner.text}
            </div>
          )}

          {/* SINGLE-PAGE CREATE VIDEO LESSON STUDIO */}
          {section === 'create-lesson' && (
            tree ? (
              <SinglePageLessonCreator
                key="standard-creator"
                tree={tree}
                userRole={user?.roleName || 'super_admin'}
                onRefreshTree={loadAll}
                onNotify={notify}
              />
            ) : (
              <div className="space-y-4">
                <div className="h-32 animate-pulse rounded-[28px] bg-white border border-slate-200" />
                <div className="h-72 animate-pulse rounded-[28px] bg-white border border-slate-200" />
              </div>
            )
          )}

          {/* LANDING PAGE PREVIEW VIDEO & ACTIVITIES STUDIO */}
          {section === 'landing-preview' && (
            <SinglePageLessonCreator
              key="landing-preview-creator"
              tree={
                tree || {
                  curricula: [],
                  classes: [],
                  subjects: [],
                  courses: [],
                  chapters: [],
                  subtopics: [],
                  lessons: [],
                  videos: [],
                  activities: [],
                  interactions: [],
                }
              }
              userRole={user?.roleName || 'super_admin'}
              mode="landing-preview"
              onNavigate={onNavigate}
              onRefreshTree={loadAll}
              onNotify={notify}
            />
          )}

          {/* LOADING SKELETON */}
          {!overview && section === 'overview' && (
            <div className="space-y-6">
              <div className="h-36 animate-pulse rounded-[32px] bg-[#141724] border border-white/10" />
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="h-28 animate-pulse rounded-[26px] bg-[#141724] border border-white/10" />
                ))}
              </div>
            </div>
          )}

          {/* OVERVIEW */}
          {section === 'overview' && overview && (
            <div className="space-y-8">
              {/* Welcome Hero Banner (Matches Student Dashboard UI) */}
              <section className="rounded-[32px] border border-pink-500/30 bg-gradient-to-br from-[#1E162B] via-[#151828] to-[#111320] p-6 sm:p-8 shadow-xl shadow-black/30 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-bold text-pink-400">
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    <span>Vees Square Admin Console</span>
                    <span className="hidden sm:inline text-slate-500" aria-hidden="true">·</span>
                    <span className="text-slate-300 font-semibold">Live Platform Metrics</span>
                  </div>
                  <h1 className="font-display text-2xl sm:text-3xl font-black tracking-tight text-white">
                    Good Morning, {user?.fullName || 'Super Admin'}!
                  </h1>
                  <p className="text-sm text-slate-300 max-w-xl leading-relaxed">
                    Manage mathematics courses, interactive checkpoints, student subscriptions, and revenue across Classes 1–10.
                  </p>
                </div>

                <div className="shrink-0 flex flex-col sm:flex-row sm:items-end gap-3">
                  <div>
                    <label htmlFor="ov-class-filter" className="block text-xs font-semibold text-slate-400 mb-1.5">
                      Filter Metrics by Class
                    </label>
                    <select
                      id="ov-class-filter"
                      value={overviewClassFilter}
                      onChange={(e) => setOverviewClassFilter(e.target.value)}
                      className="rounded-xl border border-white/15 bg-[#0B0D14] px-4 py-2.5 text-xs font-semibold text-white focus:border-pink-500 focus:outline-none min-w-[180px]"
                    >
                      <option value="">All Classes (1–10)</option>
                      {overview.classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection('create-lesson')}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#5269F5] to-[#6D28D9] px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-[#5269F5]/25 hover:from-[#4358E6] hover:to-[#5B21B6] transition-all cursor-pointer whitespace-nowrap"
                  >
                    <Video className="h-4 w-4" />
                    Create Video Lesson
                  </button>
                </div>
              </section>

              {/* Colored KPI Cards Grid */}
              <section className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                  <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                    Platform Overview Statistics
                  </h2>
                  <span className="text-xs text-slate-400">Updated from live database</span>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {overviewStatThemes.map((stat) => {
                    const StatIcon = stat.icon;
                    return (
                      <div
                        key={stat.label}
                        className={`rounded-[26px] p-5.5 space-y-2.5 shadow-lg shadow-black/25 ${stat.card}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className={`text-xs font-bold tracking-wide ${stat.title}`}>{stat.label}</p>
                          <StatIcon className={`h-4 w-4 shrink-0 ${stat.iconCls}`} />
                        </div>
                        <p className="font-mono text-2xl sm:text-3xl font-black text-white tabular-nums">
                          {stat.value}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Audit Logs & Contact Inquiries */}
              <div className="grid gap-6 lg:grid-cols-2">
                <div className={cardCls}>
                  <h2 className="font-display text-base font-bold text-white">
                    Recent Audit Logs
                  </h2>
                  <div className="mt-4 divide-y divide-white/10 text-xs">
                    {overview.recentAuditLogs.length === 0 ? (
                      <p className="py-6 text-slate-400">No admin mutations recorded yet.</p>
                    ) : (
                      overview.recentAuditLogs.map((log) => (
                        <div key={log.id} className="flex items-center justify-between py-3">
                          <span className="font-mono font-semibold text-pink-300">{log.action}</span>
                          <span className="text-slate-400">{log.entityType}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className={cardCls}>
                  <h2 className="font-display text-base font-bold text-white">
                    Contact Inquiries
                  </h2>
                  <div className="mt-4 divide-y divide-white/10 text-xs">
                    {overview.inquiries.length === 0 ? (
                      <p className="py-6 text-slate-400">No public inquiries submitted yet.</p>
                    ) : (
                      overview.inquiries.map((inq) => (
                        <div key={inq.id} className="py-3">
                          <p className="font-semibold text-white">
                            {inq.name} <span className="text-slate-400">· {inq.email}</span>
                          </p>
                          <p className="mt-1 text-slate-300 leading-relaxed">{inq.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* HIERARCHICAL COURSE, CLASS, CHAPTER, SUBTOPIC & VIDEO MANAGEMENT */}
          {section === 'courses' && tree && (
            <HierarchicalCourseManager
              tree={tree}
              onRefreshTree={loadAll}
              onNotify={(type, message) => notify(type === 'success', message)}
              onOpenSinglePageCreator={() => setSection('create-lesson')}
            />
          )}

          {/* USERS & ROLES */}
          {section === 'users' && (
            <UsersAndRolesManager
              onNotify={(type, message) => notify(type === 'success', message)}
              onRefreshParent={loadAll}
            />
          )}

          {/* CLASS SUBSCRIPTIONS, PLANS & PAYMENTS */}
          {section === 'payments' && overview && (
            <div className="space-y-6">
              <div className="rounded-[28px] border border-pink-500/25 bg-gradient-to-br from-[#1C1628] via-[#141724] to-[#111320] p-6">
                <h1 className="font-display text-2xl font-black text-white">
                  Class Subscriptions, Pricing &amp; Razorpay Payments
                </h1>
                <p className="text-sm text-slate-300 mt-1">
                  Configure per-class pricing, manage subscriber access, and inspect transaction receipts.
                </p>
              </div>

              {/* Class 1-10 Plan Pricing Configurator */}
              <div className={tableWrapCls}>
                <div className="border-b border-white/10 px-6 py-4">
                  <h2 className="font-display text-base font-bold text-white">
                    Class 1–10 Subscription Plan Pricing (Server-Configured)
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Edit monthly, quarterly, annual, duration, or trial days per class and click Save. Class plans also auto-sync to Private/Public whenever a Curriculum or Class Course is toggled in Courses &amp; Videos.
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 bg-[#1A1E30] text-slate-300">
                      <tr>
                        <th className="px-4 py-3.5 font-semibold">Class</th>
                        <th className="px-4 py-3.5 font-semibold">Monthly (₹)</th>
                        <th className="px-4 py-3.5 font-semibold">Quarterly (₹)</th>
                        <th className="px-4 py-3.5 font-semibold">Annual (₹)</th>
                        <th className="px-4 py-3.5 font-semibold">Days</th>
                        <th className="px-4 py-3.5 font-semibold">Trial Days</th>
                        <th className="px-4 py-3.5 font-semibold">Status</th>
                        <th className="px-4 py-3.5 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {overview.plans.map((p) => {
                        const draft = planEdits[p.id];
                        return (
                          <tr key={p.id} className="hover:bg-white/[0.02]">
                            <td className="px-4 py-3 font-semibold text-white">
                              {p.classInfo?.name || p.name}
                            </td>
                            <td className="px-4 py-2.5">
                              <input
                                type="number"
                                min={0}
                                aria-label={`${p.name} monthly price`}
                                value={draft?.monthlyPriceInr ?? p.priceInr}
                                onChange={(e) =>
                                  setPlanEdits((prev) => ({
                                    ...prev,
                                    [p.id]: {
                                      ...prev[p.id],
                                      monthlyPriceInr: Number(e.target.value),
                                    },
                                  }))
                                }
                                className="w-20 rounded-lg border border-white/15 bg-[#0B0D14] px-2.5 py-1.5 font-mono tabular-nums text-white focus:border-pink-500 focus:outline-none"
                              />
                            </td>
                            <td className="px-4 py-2.5">
                              <input
                                type="number"
                                min={0}
                                aria-label={`${p.name} quarterly price`}
                                value={draft?.quarterlyPriceInr ?? ''}
                                onChange={(e) =>
                                  setPlanEdits((prev) => ({
                                    ...prev,
                                    [p.id]: { ...prev[p.id], quarterlyPriceInr: e.target.value },
                                  }))
                                }
                                className="w-20 rounded-lg border border-white/15 bg-[#0B0D14] px-2.5 py-1.5 font-mono tabular-nums text-white focus:border-pink-500 focus:outline-none"
                              />
                            </td>
                            <td className="px-4 py-2.5">
                              <input
                                type="number"
                                min={0}
                                aria-label={`${p.name} annual price`}
                                value={draft?.annualPriceInr ?? ''}
                                onChange={(e) =>
                                  setPlanEdits((prev) => ({
                                    ...prev,
                                    [p.id]: { ...prev[p.id], annualPriceInr: e.target.value },
                                  }))
                                }
                                className="w-24 rounded-lg border border-white/15 bg-[#0B0D14] px-2.5 py-1.5 font-mono tabular-nums text-white focus:border-pink-500 focus:outline-none"
                              />
                            </td>
                            <td className="px-4 py-2.5">
                              <input
                                type="number"
                                min={1}
                                aria-label={`${p.name} duration days`}
                                value={draft?.durationDays ?? p.durationDays}
                                onChange={(e) =>
                                  setPlanEdits((prev) => ({
                                    ...prev,
                                    [p.id]: { ...prev[p.id], durationDays: Number(e.target.value) },
                                  }))
                                }
                                className="w-16 rounded-lg border border-white/15 bg-[#0B0D14] px-2.5 py-1.5 font-mono tabular-nums text-white focus:border-pink-500 focus:outline-none"
                              />
                            </td>
                            <td className="px-4 py-2.5">
                              <input
                                type="number"
                                min={0}
                                aria-label={`${p.name} trial days`}
                                value={draft?.trialDays ?? p.trialDays}
                                onChange={(e) =>
                                  setPlanEdits((prev) => ({
                                    ...prev,
                                    [p.id]: { ...prev[p.id], trialDays: Number(e.target.value) },
                                  }))
                                }
                                className="w-16 rounded-lg border border-white/15 bg-[#0B0D14] px-2.5 py-1.5 font-mono tabular-nums text-white focus:border-pink-500 focus:outline-none"
                              />
                            </td>
                            <td className="px-4 py-2.5">
                              <button
                                type="button"
                                aria-label={`Set ${p.name} to ${p.isActive ? 'Private' : 'Public'}`}
                                onClick={() =>
                                  void apiFetch(`/api/admin/plans/${p.id}`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({ isActive: !p.isActive }),
                                  }).then(() => loadAll())
                                }
                                className={`rounded-lg border px-2.5 py-1 font-semibold cursor-pointer whitespace-nowrap ${
                                  p.isActive
                                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                    : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                                }`}
                              >
                                {p.isActive ? 'Public (Active)' : 'Private (Inactive)'}
                              </button>
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => void handleSavePlanEdit(p.id)}
                                className="rounded-lg bg-gradient-to-r from-pink-500 to-rose-600 px-3.5 py-1.5 font-bold text-white hover:from-pink-600 hover:to-rose-700 cursor-pointer"
                              >
                                Save
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                {/* Grant Complimentary Access */}
                <form onSubmit={handleGrantSubscription} className={`${cardCls} space-y-3.5`}>
                  <h2 className="font-display text-base font-bold text-white">
                    Grant Complimentary Class Subscription
                  </h2>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="grant-stu" className="block text-xs font-semibold text-slate-300">
                        Student
                      </label>
                      <select
                        id="grant-stu"
                        value={grantStudentId}
                        onChange={(e) => setGrantStudentId(e.target.value)}
                        className={selectCls}
                      >
                        {users
                          .filter((u) => u.roleName === 'student')
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.fullName} ({s.email})
                            </option>
                          ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="grant-cls" className="block text-xs font-semibold text-slate-300">
                        Class
                      </label>
                      <select
                        id="grant-cls"
                        value={grantClassId}
                        onChange={(e) => setGrantClassId(e.target.value)}
                        className={selectCls}
                      >
                        {overview.classes.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="grant-days" className="block text-xs font-semibold text-slate-300">
                        Duration (Days)
                      </label>
                      <input
                        id="grant-days"
                        type="number"
                        min={1}
                        value={grantDays}
                        onChange={(e) => setGrantDays(Number(e.target.value))}
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                    <div>
                      <label htmlFor="grant-notes" className="block text-xs font-semibold text-slate-300">
                        Notes
                      </label>
                      <input
                        id="grant-notes"
                        value={grantNotes}
                        onChange={(e) => setGrantNotes(e.target.value)}
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="rounded-xl bg-white/10 border border-white/15 px-5 py-2.5 text-xs font-bold text-white hover:bg-white/15 transition-colors cursor-pointer"
                  >
                    Grant Class Access
                  </button>
                </form>

                {/* Create / Upsert Class Plan */}
                <form onSubmit={handleCreatePlan} className={`${cardCls} space-y-3.5`}>
                  <h2 className="font-display text-base font-bold text-white">
                    Configure Plan for Class
                  </h2>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="p-cls" className="block text-xs font-semibold text-slate-300">
                        Class
                      </label>
                      <select
                        id="p-cls"
                        value={planClassId}
                        onChange={(e) => setPlanClassId(e.target.value)}
                        className={selectCls}
                      >
                        {overview.classes.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="p-name" className="block text-xs font-semibold text-slate-300">
                        Plan Title
                      </label>
                      <input
                        id="p-name"
                        required
                        value={planName}
                        onChange={(e) => setPlanName(e.target.value)}
                        placeholder="Class 5 Maths Plan"
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label htmlFor="p-m" className="block text-xs font-semibold text-slate-300">
                        Monthly ₹
                      </label>
                      <input
                        id="p-m"
                        type="number"
                        min={0}
                        value={planMonthly}
                        onChange={(e) => setPlanMonthly(Number(e.target.value))}
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                    <div>
                      <label htmlFor="p-q" className="block text-xs font-semibold text-slate-300">
                        Quarterly ₹
                      </label>
                      <input
                        id="p-q"
                        type="number"
                        min={0}
                        value={planQuarterly}
                        onChange={(e) => setPlanQuarterly(Number(e.target.value))}
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                    <div>
                      <label htmlFor="p-a" className="block text-xs font-semibold text-slate-300">
                        Annual ₹
                      </label>
                      <input
                        id="p-a"
                        type="number"
                        min={0}
                        value={planAnnual}
                        onChange={(e) => setPlanAnnual(Number(e.target.value))}
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="p-days" className="block text-xs font-semibold text-slate-300">
                        Base Days
                      </label>
                      <input
                        id="p-days"
                        type="number"
                        min={1}
                        value={planDays}
                        onChange={(e) => setPlanDays(Number(e.target.value))}
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                    <div>
                      <label htmlFor="p-trial" className="block text-xs font-semibold text-slate-300">
                        Trial Days
                      </label>
                      <input
                        id="p-trial"
                        type="number"
                        min={0}
                        value={planTrialDays}
                        onChange={(e) => setPlanTrialDays(Number(e.target.value))}
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-pink-500/20 hover:from-pink-600 hover:to-rose-700 cursor-pointer"
                  >
                    Save Class Plan
                  </button>
                </form>
              </div>

              {/* Subscriber Management Table */}
              <div className={tableWrapCls}>
                <div className="border-b border-white/10 px-6 py-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-white">
                      Subscriber Management ({adminSubs.length})
                    </h2>
                    <p className="text-xs text-slate-400">
                      Search subscribers, filter by class/status, and extend, suspend, cancel, or refund.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="search"
                      placeholder="Search student name or email..."
                      value={subSearch}
                      onChange={(e) => setSubSearch(e.target.value)}
                      className="rounded-xl border border-white/15 bg-[#0B0D14] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-pink-500 focus:outline-none"
                    />
                    <select
                      aria-label="Filter subscribers by class"
                      value={subClassFilter}
                      onChange={(e) => setSubClassFilter(e.target.value)}
                      className="rounded-xl border border-white/15 bg-[#0B0D14] px-3 py-2 text-xs text-white focus:border-pink-500 focus:outline-none"
                    >
                      <option value="">All Classes</option>
                      {overview.classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Filter subscribers by status"
                      value={subStatusFilter}
                      onChange={(e) => setSubStatusFilter(e.target.value)}
                      className="rounded-xl border border-white/15 bg-[#0B0D14] px-3 py-2 text-xs text-white focus:border-pink-500 focus:outline-none"
                    >
                      <option value="">All Statuses</option>
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="EXPIRED">EXPIRED</option>
                      <option value="CANCELLED">CANCELLED</option>
                      <option value="SUSPENDED">SUSPENDED</option>
                      <option value="REFUNDED">REFUNDED</option>
                    </select>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 bg-[#1A1E30] text-slate-300">
                      <tr>
                        <th className="px-4 py-3.5 font-semibold">Student</th>
                        <th className="px-4 py-3.5 font-semibold">Class</th>
                        <th className="px-4 py-3.5 font-semibold">Type</th>
                        <th className="px-4 py-3.5 font-semibold">Status</th>
                        <th className="px-4 py-3.5 font-semibold">Expires</th>
                        <th className="px-4 py-3.5 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {adminSubs.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                            No matching subscriptions found.
                          </td>
                        </tr>
                      ) : (
                        adminSubs.map((sub) => (
                          <tr key={sub.id} className="hover:bg-white/[0.02]">
                            <td className="px-4 py-3.5">
                              <p className="font-semibold text-white">
                                {sub.student?.fullName || 'Student'}
                              </p>
                              <p className="text-[11px] text-slate-400">{sub.student?.email}</p>
                            </td>
                            <td className="px-4 py-3.5 font-semibold text-pink-300">
                              {sub.classInfo?.name || '—'}
                            </td>
                            <td className="px-4 py-3.5 text-slate-300">
                              {sub.billingInterval}
                              {sub.isComplimentary ? ' · Admin' : ''}
                            </td>
                            <td className="px-4 py-3.5 font-semibold text-slate-200">{sub.status}</td>
                            <td className="px-4 py-3.5 font-mono tabular-nums text-slate-300">
                              {new Date(sub.expiresAt).toLocaleDateString('en-IN')}
                            </td>
                            <td className="px-4 py-3.5 text-right">
                              <div className="inline-flex flex-wrap justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void handleSubAction(sub.id, 'extend')}
                                  className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
                                >
                                  Extend +30d
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleSubAction(sub.id, 'suspend')}
                                  className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                                >
                                  Suspend
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleSubAction(sub.id, 'cancel')}
                                  className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:bg-white/10 cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleSubAction(sub.id, 'refund')}
                                  className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                                >
                                  Refund
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Payment History */}
              <div className={tableWrapCls}>
                <div className="border-b border-white/10 px-6 py-4">
                  <h2 className="font-display text-base font-bold text-white">Razorpay Payment History</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 bg-[#1A1E30] text-slate-300">
                      <tr>
                        <th className="px-4 py-3.5 font-semibold">Receipt</th>
                        <th className="px-4 py-3.5 font-semibold">Student</th>
                        <th className="px-4 py-3.5 font-semibold">Class</th>
                        <th className="px-4 py-3.5 font-semibold">Interval</th>
                        <th className="px-4 py-3.5 font-semibold">Amount</th>
                        <th className="px-4 py-3.5 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {payments.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                            No Razorpay payments recorded yet.
                          </td>
                        </tr>
                      ) : (
                        payments.map((pay) => (
                          <tr key={pay.id} className="hover:bg-white/[0.02]">
                            <td className="px-4 py-3.5 font-mono text-pink-300">
                              {pay.receiptNumber || pay.razorpayOrderId}
                            </td>
                            <td className="px-4 py-3.5 text-white">{pay.student?.fullName || 'Student'}</td>
                            <td className="px-4 py-3.5 text-slate-300">
                              {pay.classInfo?.name || pay.plan?.name || '—'}
                            </td>
                            <td className="px-4 py-3.5 capitalize text-slate-300">{pay.billingInterval}</td>
                            <td className="px-4 py-3.5 font-mono tabular-nums text-emerald-400 font-semibold">
                              ₹{pay.amountInr.toLocaleString('en-IN')}
                            </td>
                            <td className="px-4 py-3.5 font-semibold text-slate-200">{pay.status}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* NOTIFICATIONS */}
          {section === 'notifications' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <form onSubmit={handleSendNotification} className={`lg:col-span-5 ${cardCls} space-y-4`}>
                <h1 className="font-display text-xl font-black text-white">
                  Send Platform Announcement
                </h1>
                <div>
                  <label htmlFor="n-title" className="block text-xs font-semibold text-slate-300">
                    Title
                  </label>
                  <input
                    id="n-title"
                    required
                    value={notifTitle}
                    onChange={(e) => setNotifTitle(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="n-role" className="block text-xs font-semibold text-slate-300">
                      Target Audience
                    </label>
                    <select
                      id="n-role"
                      value={notifRole}
                      onChange={(e) => setNotifRole(e.target.value)}
                      className={selectCls}
                    >
                      <option value="student">Students</option>
                      <option value="parent">Parents</option>
                      <option value="all">Everyone</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="n-class" className="block text-xs font-semibold text-slate-300">
                      Class (Optional)
                    </label>
                    <input
                      id="n-class"
                      type="number"
                      min={1}
                      max={10}
                      placeholder="All"
                      value={notifClass}
                      onChange={(e) => setNotifClass(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="n-body" className="block text-xs font-semibold text-slate-300">
                    Message
                  </label>
                  <textarea
                    id="n-body"
                    required
                    rows={4}
                    value={notifBody}
                    onChange={(e) => setNotifBody(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-pink-500/20 hover:from-pink-600 hover:to-rose-700 cursor-pointer"
                >
                  Dispatch Announcement
                </button>
              </form>

              <div className={`lg:col-span-7 ${cardCls} space-y-3`}>
                <h2 className="font-display text-base font-bold text-white">
                  Sent Announcements
                </h2>
                <div className="divide-y divide-white/10 text-xs">
                  {notifList.map((n) => (
                    <div key={n.id} className="py-3.5">
                      <p className="font-semibold text-white text-sm">{n.title}</p>
                      <p className="mt-1 text-slate-300 leading-relaxed">{n.body}</p>
                      <p className="mt-1 text-[11px] text-pink-400">Target: {n.targetRole}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ANALYTICS & REPORTS */}
          {section === 'analytics' && overview && (
            <div className="space-y-6">
              <div className="rounded-[28px] border border-pink-500/25 bg-gradient-to-br from-[#1C1628] via-[#141724] to-[#111320] p-6 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-black text-white">
                    Subscription &amp; Learning Analytics
                  </h1>
                  <p className="text-sm text-slate-300 mt-1">
                    Class-wise subscriber counts, revenue breakdown, and checkpoint accuracy from PostgreSQL.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-pink-500/25 hover:from-pink-600 hover:to-rose-700 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="h-4 w-4" />
                  Download CSV Report
                </button>
              </div>

              <div className={tableWrapCls}>
                <div className="border-b border-white/10 px-6 py-4">
                  <h2 className="font-display text-base font-bold text-white">
                    Class-Wise Subscription Breakdown (Class 1 – Class 10)
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 bg-[#1A1E30] text-slate-300">
                      <tr>
                        <th className="px-5 py-3.5 font-semibold">Class</th>
                        <th className="px-5 py-3.5 font-semibold">Active Subscriptions</th>
                        <th className="px-5 py-3.5 font-semibold">Expired</th>
                        <th className="px-5 py-3.5 font-semibold text-right">Revenue (INR)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {overview.classBreakdown.map((row) => (
                        <tr key={row.classId} className="hover:bg-white/[0.02]">
                          <td className="px-5 py-3 font-semibold text-white">{row.className}</td>
                          <td className="px-5 py-3 font-mono tabular-nums text-emerald-400 font-semibold">
                            {row.activeCount}
                          </td>
                          <td className="px-5 py-3 font-mono tabular-nums text-amber-400">
                            {row.expiredCount}
                          </td>
                          <td className="px-5 py-3 font-mono tabular-nums text-right text-pink-300 font-semibold">
                            ₹{row.revenueInr.toLocaleString('en-IN')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className={cardCls}>
                <h2 className="font-display text-base font-bold text-white">
                  Most Challenging Activities (Revision Signals)
                </h2>
                {overview.difficultTopics.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-400">
                    Students have not submitted enough checkpoint responses yet.
                  </p>
                ) : (
                  <div className="mt-4 space-y-3.5">
                    {overview.difficultTopics.map((topic) => (
                      <div key={topic.title} className="space-y-1.5">
                        <div className="flex justify-between text-xs font-medium">
                          <span className="text-white">{topic.title}</span>
                          <span className="font-mono tabular-nums text-slate-300">
                            {topic.accuracyPercent}% accuracy ({topic.total} attempts)
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-pink-500 to-rose-500"
                            style={{ width: `${topic.accuracyPercent}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SETTINGS */}
          {section === 'settings' && (
            <div className={`${cardCls} space-y-4 max-w-3xl`}>
              <h1 className="font-display text-2xl font-black text-white">
                Platform Integrations &amp; Security Configuration
              </h1>
              <div className="divide-y divide-white/10 text-sm">
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-semibold text-white">Cloud SQL PostgreSQL + Drizzle ORM</p>
                    <p className="text-xs text-slate-400">27 normalized relational tables active</p>
                  </div>
                  <span className="font-mono text-xs text-emerald-400 font-semibold">Connected</span>
                </div>
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-semibold text-white">Razorpay Payment Gateway</p>
                    <p className="text-xs text-slate-400">
                      Configure RAZORPAY_KEY_ID &amp; RAZORPAY_KEY_SECRET in environment secrets for live charges
                    </p>
                  </div>
                  <span className="font-mono text-xs text-pink-400 font-semibold">Server-Verified</span>
                </div>
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-semibold text-white">Video Hosting (HTML5 / Bunny Stream / Mux)</p>
                    <p className="text-xs text-slate-400">
                      Local studio MP4 playback active; Bunny Stream / Mux providers selectable per lesson
                    </p>
                  </div>
                  <span className="font-mono text-xs text-emerald-400 font-semibold">Ready</span>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
