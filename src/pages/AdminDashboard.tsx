import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  Clock,
  CreditCard,
  Download,
  Film,
  LayoutDashboard,
  LogOut,
  Plus,
  Settings,
  Sliders,
  Trash2,
  Users,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatSeconds } from '../utils/videoEngine';

interface AdminDashboardProps {
  onNavigate: (path: string) => void;
}

type AdminSection =
  | 'overview'
  | 'courses'
  | 'activities'
  | 'timeline'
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

interface ContentTree {
  curricula: Array<{ id: string; code: string; name: string }>;
  classes: Array<{ id: string; gradeNumber: number; name: string }>;
  subjects: Array<{ id: string; code: string; name: string }>;
  courses: Array<{
    id: string;
    slug: string;
    title: string;
    description: string;
    classId: string;
    curriculumId: string;
    isPublished: boolean;
    isFreeDemo: boolean;
  }>;
  chapters: Array<{ id: string; courseId: string; title: string; sortOrder: number }>;
  lessons: Array<{
    id: string;
    chapterId: string;
    title: string;
    durationSeconds: number;
    isPublished: boolean;
  }>;
  videos: Array<{
    id: string;
    lessonId: string;
    title: string;
    provider: string;
    videoUrl: string;
    thumbnailUrl: string;
    durationSeconds: number;
  }>;
  activities: Array<{
    id: string;
    title: string;
    activityType: string;
    question: string;
    difficulty: string;
    points: number;
    status: string;
  }>;
  interactions: Array<{
    id: string;
    lessonId: string;
    videoId: string;
    activityId: string;
    timestampSeconds: number;
    isRequired: boolean;
    resumeMode: string;
    preventForwardSeek: boolean;
  }>;
}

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
  const [section, setSection] = useState<AdminSection>('overview');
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

  // Course / Chapter / Lesson creation states
  const [newCourseTitle, setNewCourseTitle] = useState('');
  const [newCourseDesc, setNewCourseDesc] = useState('');
  const [newCourseClassId, setNewCourseClassId] = useState('');
  const [newCourseCurrId, setNewCourseCurrId] = useState('');
  const [newCourseFreeDemo, setNewCourseFreeDemo] = useState(true);

  const [newChapterCourseId, setNewChapterCourseId] = useState('');
  const [newChapterTitle, setNewChapterTitle] = useState('');

  const [newLessonChapterId, setNewLessonChapterId] = useState('');
  const [newLessonTitle, setNewLessonTitle] = useState('');
  const [newLessonVideoUrl, setNewLessonVideoUrl] = useState('/videos/fractions-lesson.mp4');
  const [newLessonProvider, setNewLessonProvider] = useState('html5_local');

  // Activity Creator state
  const [actTitle, setActTitle] = useState('');
  const [actType, setActType] = useState('mcq');
  const [actQuestion, setActQuestion] = useState('');
  const [actInstructions, setActInstructions] = useState('Solve the question below.');
  const [actCorrect, setActCorrect] = useState('a');
  const [actHint, setActHint] = useState('');
  const [actExplanation, setActExplanation] = useState('');
  const [actPoints, setActPoints] = useState(25);
  const [actOptA, setActOptA] = useState('');
  const [actOptB, setActOptB] = useState('');
  const [actOptC, setActOptC] = useState('');
  const [actOptD, setActOptD] = useState('');

  // Video Timeline Editor state
  const timelineVideoRef = useRef<HTMLVideoElement | null>(null);
  const [selectedTimelineLessonId, setSelectedTimelineLessonId] = useState('');
  const [timelineStreamUrl, setTimelineStreamUrl] = useState<string | null>(null);
  const [timelineTime, setTimelineTime] = useState(8);
  const [timelineActivityId, setTimelineActivityId] = useState('');
  const [timelineRequired, setTimelineRequired] = useState(true);
  const [timelineResumeMode, setTimelineResumeMode] = useState<'explicit_continue' | 'auto'>(
    'explicit_continue'
  );
  const [timelineSeekLock, setTimelineSeekLock] = useState(true);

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

      if (!newCourseClassId && ct.classes[0]) setNewCourseClassId(ct.classes[5]?.id || ct.classes[0].id);
      if (!newCourseCurrId && ct.curricula[0]) setNewCourseCurrId(ct.curricula[0].id);
      if (!newChapterCourseId && ct.courses[0]) setNewChapterCourseId(ct.courses[0].id);
      if (!newLessonChapterId && ct.chapters[0]) setNewLessonChapterId(ct.chapters[0].id);
      if (!planClassId && ct.classes[0]) setPlanClassId(ct.classes[0].id);
      if (!grantClassId && ct.classes[0]) setGrantClassId(ct.classes[4]?.id || ct.classes[0].id);
      if (!selectedTimelineLessonId && ct.lessons[0]) {
        const lessonWithPins = ct.lessons.find((l) =>
          ct.interactions.some((i) => i.lessonId === l.id)
        );
        setSelectedTimelineLessonId((lessonWithPins || ct.lessons[0]).id);
      }
      if (!timelineActivityId && ct.activities[0]) setTimelineActivityId(ct.activities[0].id);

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
    newCourseClassId,
    newCourseCurrId,
    newChapterCourseId,
    newLessonChapterId,
    selectedTimelineLessonId,
    timelineActivityId,
    user?.roleName,
  ]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Fetch signed playback token for Timeline Editor video preview
  useEffect(() => {
    if (!selectedTimelineLessonId) {
      setTimelineStreamUrl(null);
      return;
    }
    let active = true;
    apiFetch<{ streamUrl: string }>(`/api/lessons/${selectedTimelineLessonId}/playback-token`)
      .then((res) => {
        if (active) setTimelineStreamUrl(res.streamUrl);
      })
      .catch(() => {
        if (active) setTimelineStreamUrl(null);
      });
    return () => {
      active = false;
    };
  }, [selectedTimelineLessonId]);

  const notify = (ok: boolean, text: string) => {
    setBanner({ ok, text });
    window.setTimeout(() => setBanner(null), 5000);
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/courses', {
        method: 'POST',
        body: JSON.stringify({
          title: newCourseTitle,
          description: newCourseDesc,
          classId: newCourseClassId,
          curriculumId: newCourseCurrId,
          subjectId: tree?.subjects[0]?.id,
          isFreeDemo: newCourseFreeDemo,
        }),
      });
      setNewCourseTitle('');
      setNewCourseDesc('');
      notify(true, 'Course created and published.');
      await loadAll();
    } catch (err) {
      notify(false, err instanceof Error ? err.message : 'Failed to create course.');
    }
  };

  const handleToggleCoursePublish = async (courseId: string, current: boolean) => {
    await apiFetch(`/api/admin/courses/${courseId}`, {
      method: 'PATCH',
      body: JSON.stringify({ isPublished: !current }),
    });
    notify(true, `Course ${!current ? 'published' : 'unpublished'}.`);
    await loadAll();
  };

  const handleCreateChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/chapters', {
        method: 'POST',
        body: JSON.stringify({ courseId: newChapterCourseId, title: newChapterTitle }),
      });
      setNewChapterTitle('');
      notify(true, 'Chapter added.');
      await loadAll();
    } catch (err) {
      notify(false, err instanceof Error ? err.message : 'Failed to create chapter.');
    }
  };

  const handleCreateLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/lessons', {
        method: 'POST',
        body: JSON.stringify({
          chapterId: newLessonChapterId,
          title: newLessonTitle,
          videoUrl: newLessonVideoUrl,
          videoProvider: newLessonProvider,
          durationSeconds: 45,
          isFreePreview: true,
        }),
      });
      setNewLessonTitle('');
      notify(true, 'Lesson and video created.');
      await loadAll();
    } catch (err) {
      notify(false, err instanceof Error ? err.message : 'Failed to create lesson.');
    }
  };

  const handleCreateActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const options =
        actType === 'mcq'
          ? [
              { optionKey: 'a', label: actOptA || 'Option A', isCorrect: actCorrect === 'a' },
              { optionKey: 'b', label: actOptB || 'Option B', isCorrect: actCorrect === 'b' },
              { optionKey: 'c', label: actOptC || 'Option C', isCorrect: actCorrect === 'c' },
              { optionKey: 'd', label: actOptD || 'Option D', isCorrect: actCorrect === 'd' },
            ]
          : [];

      const config =
        actType === 'number_line'
          ? { min: 0, max: 10, step: 0.5, tolerance: 0.25 }
          : actType === 'fill_blanks'
          ? { placeholder: '?' }
          : {};

      await apiFetch('/api/admin/activities', {
        method: 'POST',
        body: JSON.stringify({
          title: actTitle,
          activityType: actType,
          instructions: actInstructions,
          question: actQuestion,
          config,
          correctAnswer: actType === 'number_line' ? Number(actCorrect) : actCorrect,
          hint: actHint,
          explanation: actExplanation || 'Review the visual concept from the lesson.',
          points: actPoints,
          options,
        }),
      });
      setActTitle('');
      setActQuestion('');
      notify(true, 'Interactive activity saved to Question Bank.');
      await loadAll();
    } catch (err) {
      notify(false, err instanceof Error ? err.message : 'Failed to create activity.');
    }
  };

  const selectedLessonObj = tree?.lessons.find((l) => l.id === selectedTimelineLessonId);
  const selectedVideoObj = tree?.videos.find((v) => v.lessonId === selectedTimelineLessonId);
  const selectedTimelineInteractions =
    tree?.interactions
      .filter((i) => i.lessonId === selectedTimelineLessonId)
      .sort((a, b) => a.timestampSeconds - b.timestampSeconds) || [];

  const handleAddTimelineInteraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVideoObj || !selectedLessonObj) return;
    try {
      await apiFetch('/api/admin/interactions', {
        method: 'POST',
        body: JSON.stringify({
          lessonId: selectedLessonObj.id,
          videoId: selectedVideoObj.id,
          activityId: timelineActivityId,
          timestampSeconds: timelineTime,
          isRequired: timelineRequired,
          resumeMode: timelineResumeMode,
          preventForwardSeek: timelineSeekLock,
        }),
      });
      notify(true, `Added activity checkpoint at ${formatSeconds(timelineTime)}.`);
      await loadAll();
    } catch (err) {
      notify(false, err instanceof Error ? err.message : 'Could not attach timeline checkpoint.');
    }
  };

  const handleDeleteTimelineInteraction = async (id: string) => {
    await apiFetch(`/api/admin/interactions/${id}`, { method: 'DELETE' });
    notify(true, 'Checkpoint removed from video timeline.');
    await loadAll();
  };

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
    { id: 'courses', label: 'Courses & Videos', icon: BookOpen },
    { id: 'activities', label: 'Activity Creator', icon: Sliders },
    { id: 'timeline', label: 'Video Timeline Editor', icon: Film },
    { id: 'users', label: 'Users & Roles', icon: Users },
    { id: 'payments', label: 'Plans & Payments', icon: CreditCard },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
    { id: 'settings', label: 'Platform Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Admin Sidebar */}
      <aside className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 bg-white p-4 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between lg:justify-start gap-2.5 px-2 pb-4 border-b border-slate-100">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="flex items-center gap-2 font-display text-base font-extrabold text-[#0B1538]"
            >
              <img src="/icon.svg" alt="" className="h-6 w-6 rounded" />
              <span>Vees Square Admin</span>
            </button>
          </div>

          <nav aria-label="Super Admin navigation" className="mt-4 flex lg:flex-col gap-1 overflow-x-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                    section === item.id
                      ? 'bg-[#0B1538] text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="hidden lg:block border-t border-slate-100 pt-4 space-y-2">
          <p className="px-2 text-xs font-semibold text-[#0B1538] truncate">{user?.fullName}</p>
          <p className="px-2 text-[11px] text-slate-500 truncate">{user?.email}</p>
          <button
            type="button"
            onClick={() => void logout().then(() => onNavigate('/'))}
            className="flex w-full items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6">
        {banner && (
          <div
            role="status"
            className={`rounded-lg border px-4 py-3 text-xs sm:text-sm font-medium ${
              banner.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                : 'border-rose-200 bg-rose-50 text-rose-950'
            }`}
          >
            {banner.text}
          </div>
        )}

        {/* OVERVIEW */}
        {section === 'overview' && overview && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-extrabold text-[#0B1538]">
                  Platform Overview
                </h1>
                <p className="text-sm text-slate-600">
                  Real-time PostgreSQL metrics across courses, checkpoints, and class subscriptions.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="ov-class-filter" className="text-xs font-semibold text-slate-600">
                  Filter by Class
                </label>
                <select
                  id="ov-class-filter"
                  value={overviewClassFilter}
                  onChange={(e) => setOverviewClassFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
                >
                  <option value="">All Classes (1–10)</option>
                  {overview.classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: 'Active Subscribers', value: overview.metrics.activeSubscribersCount },
                { label: 'Expired Subscriptions', value: overview.metrics.expiredSubscribersCount },
                { label: 'Monthly Revenue', value: `₹${overview.metrics.monthlyRevenueInr}` },
                { label: 'Total Revenue', value: `₹${overview.metrics.totalRevenueInr}` },
                { label: 'Total Students', value: overview.metrics.totalStudents },
                { label: 'Published Courses', value: overview.metrics.enrolledCourses },
                { label: 'Video Completion Rate', value: `${overview.metrics.videoCompletionRate}%` },
                { label: 'Average Quiz Score', value: `${overview.metrics.avgQuizScore}%` },
              ].map((stat) => (
                <div key={stat.label} className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">{stat.label}</p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-[#0B1538] tabular-nums">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="font-display text-base font-bold text-[#0B1538]">
                  Recent Audit Logs
                </h2>
                <div className="mt-3 divide-y divide-slate-100 text-xs">
                  {overview.recentAuditLogs.length === 0 ? (
                    <p className="py-4 text-slate-500">No admin mutations recorded yet.</p>
                  ) : (
                    overview.recentAuditLogs.map((log) => (
                      <div key={log.id} className="flex items-center justify-between py-2.5">
                        <span className="font-mono font-semibold text-slate-800">{log.action}</span>
                        <span className="text-slate-500">{log.entityType}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="font-display text-base font-bold text-[#0B1538]">
                  Contact Inquiries
                </h2>
                <div className="mt-3 divide-y divide-slate-100 text-xs">
                  {overview.inquiries.length === 0 ? (
                    <p className="py-4 text-slate-500">No public inquiries submitted yet.</p>
                  ) : (
                    overview.inquiries.map((inq) => (
                      <div key={inq.id} className="py-2.5">
                        <p className="font-semibold text-[#0B1538]">
                          {inq.name} · {inq.email}
                        </p>
                        <p className="mt-0.5 text-slate-600">{inq.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* COURSES, CHAPTERS, LESSONS & VIDEOS */}
        {section === 'courses' && tree && (
          <div className="space-y-6">
            <h1 className="font-display text-2xl font-extrabold text-[#0B1538]">
              Course, Chapter, Lesson & Video Management
            </h1>

            <div className="grid gap-6 lg:grid-cols-3">
              {/* Create Course */}
              <form
                onSubmit={handleCreateCourse}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
              >
                <h2 className="font-display text-base font-bold text-[#0B1538]">Create Course</h2>
                <div>
                  <label htmlFor="c-title" className="block text-xs font-semibold text-slate-600">
                    Course Title
                  </label>
                  <input
                    id="c-title"
                    required
                    value={newCourseTitle}
                    onChange={(e) => setNewCourseTitle(e.target.value)}
                    placeholder="Class 6 · Decimals Explorer"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="c-class" className="block text-xs font-semibold text-slate-600">
                      Class
                    </label>
                    <select
                      id="c-class"
                      value={newCourseClassId}
                      onChange={(e) => setNewCourseClassId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs"
                    >
                      {tree.classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="c-curr" className="block text-xs font-semibold text-slate-600">
                      Curriculum
                    </label>
                    <select
                      id="c-curr"
                      value={newCourseCurrId}
                      onChange={(e) => setNewCourseCurrId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs"
                    >
                      {tree.curricula.map((cur) => (
                        <option key={cur.id} value={cur.id}>
                          {cur.code}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="c-desc" className="block text-xs font-semibold text-slate-600">
                    Description
                  </label>
                  <textarea
                    id="c-desc"
                    rows={2}
                    value={newCourseDesc}
                    onChange={(e) => setNewCourseDesc(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={newCourseFreeDemo}
                    onChange={(e) => setNewCourseFreeDemo(e.target.checked)}
                  />
                  Allow Free Demo preview
                </label>
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Save & Publish Course
                </button>
              </form>

              {/* Create Chapter */}
              <form
                onSubmit={handleCreateChapter}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
              >
                <h2 className="font-display text-base font-bold text-[#0B1538]">Add Chapter</h2>
                <div>
                  <label htmlFor="ch-course" className="block text-xs font-semibold text-slate-600">
                    Course
                  </label>
                  <select
                    id="ch-course"
                    value={newChapterCourseId}
                    onChange={(e) => setNewChapterCourseId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs"
                  >
                    {tree.courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="ch-title" className="block text-xs font-semibold text-slate-600">
                    Chapter Title
                  </label>
                  <input
                    id="ch-title"
                    required
                    value={newChapterTitle}
                    onChange={(e) => setNewChapterTitle(e.target.value)}
                    placeholder="Chapter 3: Equivalent Ratios"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#0B1538] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Add Chapter
                </button>
              </form>

              {/* Create Lesson + Video */}
              <form
                onSubmit={handleCreateLesson}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
              >
                <h2 className="font-display text-base font-bold text-[#0B1538]">
                  Add Lesson & Video
                </h2>
                <div>
                  <label htmlFor="l-ch" className="block text-xs font-semibold text-slate-600">
                    Chapter
                  </label>
                  <select
                    id="l-ch"
                    value={newLessonChapterId}
                    onChange={(e) => setNewLessonChapterId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs"
                  >
                    {tree.chapters.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        {ch.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="l-title" className="block text-xs font-semibold text-slate-600">
                    Lesson Title
                  </label>
                  <input
                    id="l-title"
                    required
                    value={newLessonTitle}
                    onChange={(e) => setNewLessonTitle(e.target.value)}
                    placeholder="Lesson 2: Ratio Word Problems"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="l-prov" className="block text-xs font-semibold text-slate-600">
                      Video Host
                    </label>
                    <select
                      id="l-prov"
                      value={newLessonProvider}
                      onChange={(e) => setNewLessonProvider(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs"
                    >
                      <option value="html5_local">Studio HTML5</option>
                      <option value="bunny_stream">Bunny Stream</option>
                      <option value="mux">Mux Video</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="l-url" className="block text-xs font-semibold text-slate-600">
                      Video Source
                    </label>
                    <select
                      id="l-url"
                      value={newLessonVideoUrl}
                      onChange={(e) => setNewLessonVideoUrl(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs"
                    >
                      <option value="/videos/fractions-lesson.mp4">Fractions Studio MP4</option>
                      <option value="/videos/numbers-lesson.mp4">Numbers Visual MP4</option>
                      <option value="/videos/quadratic-lesson.mp4">Quadratic Geometry MP4</option>
                    </select>
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Create Lesson & Attach Video
                </button>
              </form>
            </div>

            {/* Existing Courses Table */}
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="border-b border-slate-200 px-5 py-3">
                <h2 className="font-display text-sm font-bold text-[#0B1538]">All Courses</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Course Title</th>
                      <th className="px-4 py-3 font-semibold">Slug</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tree.courses.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-semibold text-[#0B1538]">{c.title}</td>
                        <td className="px-4 py-3 font-mono text-slate-500">{c.slug}</td>
                        <td className="px-4 py-3">
                          {c.isPublished ? 'Published' : 'Draft'}
                          {c.isFreeDemo ? ' · Demo' : ''}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => void handleToggleCoursePublish(c.id, c.isPublished)}
                            className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            {c.isPublished ? 'Unpublish' : 'Publish'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ACTIVITY CREATOR & QUESTION BANK */}
        {section === 'activities' && tree && (
          <div className="space-y-6">
            <h1 className="font-display text-2xl font-extrabold text-[#0B1538]">
              Interactive Activity Creator & Question Bank
            </h1>

            <form
              onSubmit={handleCreateActivity}
              className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
            >
              <h2 className="font-display text-base font-bold text-[#0B1538]">
                Create Reusable Activity
              </h2>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="act-title" className="block text-xs font-semibold text-slate-700">
                    Activity Title
                  </label>
                  <input
                    id="act-title"
                    required
                    value={actTitle}
                    onChange={(e) => setActTitle(e.target.value)}
                    placeholder="Simplify 6/8"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="act-type" className="block text-xs font-semibold text-slate-700">
                    Activity Type
                  </label>
                  <select
                    id="act-type"
                    value={actType}
                    onChange={(e) => {
                      setActType(e.target.value);
                      if (e.target.value === 'true_false') setActCorrect('true');
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="mcq">Multiple Choice</option>
                    <option value="true_false">True or False</option>
                    <option value="fill_blanks">Fill in the Blanks</option>
                    <option value="number_line">Number Line</option>
                    <option value="math_puzzle">Maths Puzzle</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="act-pts" className="block text-xs font-semibold text-slate-700">
                    XP Points
                  </label>
                  <input
                    id="act-pts"
                    type="number"
                    min={5}
                    max={100}
                    value={actPoints}
                    onChange={(e) => setActPoints(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="act-q" className="block text-xs font-semibold text-slate-700">
                  Question Prompt
                </label>
                <input
                  id="act-q"
                  required
                  value={actQuestion}
                  onChange={(e) => setActQuestion(e.target.value)}
                  placeholder="What is 6/8 in its simplest fraction form?"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {actType === 'mcq' && (
                <div className="grid gap-3 sm:grid-cols-4">
                  <input
                    placeholder="Option A"
                    value={actOptA}
                    onChange={(e) => setActOptA(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                  <input
                    placeholder="Option B"
                    value={actOptB}
                    onChange={(e) => setActOptB(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                  <input
                    placeholder="Option C"
                    value={actOptC}
                    onChange={(e) => setActOptC(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                  <input
                    placeholder="Option D"
                    value={actOptD}
                    onChange={(e) => setActOptD(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="act-ans" className="block text-xs font-semibold text-slate-700">
                    Correct Answer ({actType === 'mcq' ? 'a / b / c / d' : 'value'})
                  </label>
                  <input
                    id="act-ans"
                    required
                    value={actCorrect}
                    onChange={(e) => setActCorrect(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="act-hint" className="block text-xs font-semibold text-slate-700">
                    Hint
                  </label>
                  <input
                    id="act-hint"
                    value={actHint}
                    onChange={(e) => setActHint(e.target.value)}
                    placeholder="Divide numerator and denominator by 2"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="act-exp" className="block text-xs font-semibold text-slate-700">
                    Explanation
                  </label>
                  <input
                    id="act-exp"
                    value={actExplanation}
                    onChange={(e) => setActExplanation(e.target.value)}
                    placeholder="6÷2 = 3 and 8÷2 = 4, giving 3/4."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" />
                Save Activity to Bank
              </button>
            </form>

            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="border-b border-slate-200 px-5 py-3">
                <h2 className="font-display text-sm font-bold text-[#0B1538]">
                  Question Bank ({tree.activities.length} activities)
                </h2>
              </div>
              <div className="divide-y divide-slate-100">
                {tree.activities.map((a) => (
                  <div key={a.id} className="flex items-center justify-between gap-4 px-5 py-3.5 text-xs">
                    <div>
                      <p className="font-semibold text-[#0B1538] text-sm">{a.title}</p>
                      <p className="text-slate-500">
                        {a.activityType} · {a.difficulty} ·{' '}
                        <span className="font-mono">{a.points} XP</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void apiFetch(`/api/admin/activities/${a.id}`, { method: 'DELETE' }).then(() => loadAll())}
                      aria-label={`Delete ${a.title}`}
                      className="rounded-md border border-slate-200 p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* VISUAL VIDEO TIMELINE EDITOR */}
        {section === 'timeline' && tree && (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-2xl font-extrabold text-[#0B1538]">
                Visual Video Timeline Editor
              </h1>
              <p className="text-sm text-slate-600">
                Play or scrub any lesson video, click Capture Timestamp, and attach an interactive checkpoint.
              </p>
            </div>

            <div className="grid gap-6 lg:grid-cols-12 items-start">
              <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <div>
                  <label htmlFor="tl-lesson" className="block text-xs font-semibold text-slate-700">
                    Select Lesson
                  </label>
                  <select
                    id="tl-lesson"
                    value={selectedTimelineLessonId}
                    onChange={(e) => setSelectedTimelineLessonId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {tree.lessons.map((l) => {
                      const ch = tree.chapters.find((c) => c.id === l.chapterId);
                      const crs = ch ? tree.courses.find((co) => co.id === ch.courseId) : undefined;
                      const pinCount = tree.interactions.filter((i) => i.lessonId === l.id).length;
                      return (
                        <option key={l.id} value={l.id}>
                          {crs ? `${crs.title} — ` : ''}
                          {l.title} ({pinCount} checkpoints)
                        </option>
                      );
                    })}
                  </select>
                </div>

                {selectedVideoObj ? (
                  <>
                    <video
                      ref={timelineVideoRef}
                      src={timelineStreamUrl || undefined}
                      poster={selectedVideoObj.thumbnailUrl}
                      controls
                      onTimeUpdate={(e) => setTimelineTime(Math.floor(e.currentTarget.currentTime))}
                      className="aspect-video w-full rounded-lg bg-slate-950"
                    />

                    {/* Visual Markers Bar */}
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <div className="flex items-center justify-between text-xs text-slate-600 mb-2">
                        <span>Timeline Checkpoints</span>
                        <span className="font-mono tabular-nums">
                          Current: {formatSeconds(timelineTime)} /{' '}
                          {formatSeconds(selectedVideoObj.durationSeconds)}
                        </span>
                      </div>
                      <div className="relative h-3 w-full rounded-full bg-slate-200">
                        {selectedTimelineInteractions.map((inter) => {
                          const leftPct = Math.min(
                            97,
                            Math.max(2, (inter.timestampSeconds / Math.max(1, selectedVideoObj.durationSeconds)) * 100)
                          );
                          return (
                            <button
                              key={inter.id}
                              type="button"
                              onClick={() => {
                                if (timelineVideoRef.current) {
                                  timelineVideoRef.current.currentTime = inter.timestampSeconds;
                                }
                                setTimelineTime(inter.timestampSeconds);
                              }}
                              style={{ left: `${leftPct}%` }}
                              title={`${formatSeconds(inter.timestampSeconds)}`}
                              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-4 w-4 rounded-full border-2 border-white bg-[#2563EB]"
                            />
                          );
                        })}
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-slate-500">No video attached to this lesson.</p>
                )}

                {selectedLessonObj && (
                  <button
                    type="button"
                    onClick={() => onNavigate(`/lesson/${selectedLessonObj.id}`)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-[#0B1538] hover:bg-slate-50"
                  >
                    Preview Full Student Experience
                  </button>
                )}
              </div>

              {/* Add / Manage Checkpoints */}
              <div className="lg:col-span-5 space-y-5">
                <form
                  onSubmit={handleAddTimelineInteraction}
                  className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
                >
                  <h2 className="font-display text-base font-bold text-[#0B1538]">
                    Add Interaction at Timestamp
                  </h2>
                  <div className="flex items-end gap-2">
                    <div className="flex-1">
                      <label htmlFor="tl-ts" className="block text-xs font-semibold text-slate-600">
                        Timestamp (seconds)
                      </label>
                      <input
                        id="tl-ts"
                        type="number"
                        min={1}
                        max={selectedVideoObj?.durationSeconds || 900}
                        value={timelineTime}
                        onChange={(e) => setTimelineTime(Number(e.target.value))}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (timelineVideoRef.current) {
                          setTimelineTime(Math.max(1, Math.floor(timelineVideoRef.current.currentTime)));
                        }
                      }}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Use Video Time
                    </button>
                  </div>

                  <div>
                    <label htmlFor="tl-act" className="block text-xs font-semibold text-slate-600">
                      Select Activity
                    </label>
                    <select
                      id="tl-act"
                      value={timelineActivityId}
                      onChange={(e) => setTimelineActivityId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                    >
                      {tree.activities.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.title} ({a.activityType})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <label className="flex items-center gap-2 text-slate-700">
                      <input
                        type="checkbox"
                        checked={timelineRequired}
                        onChange={(e) => setTimelineRequired(e.target.checked)}
                      />
                      Required checkpoint
                    </label>
                    <label className="flex items-center gap-2 text-slate-700">
                      <input
                        type="checkbox"
                        checked={timelineSeekLock}
                        onChange={(e) => setTimelineSeekLock(e.target.checked)}
                      />
                      Lock forward seek
                    </label>
                  </div>

                  <div>
                    <label htmlFor="tl-resume" className="block text-xs font-semibold text-slate-600">
                      Resume Behavior
                    </label>
                    <select
                      id="tl-resume"
                      value={timelineResumeMode}
                      onChange={(e) =>
                        setTimelineResumeMode(e.target.value as 'explicit_continue' | 'auto')
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                    >
                      <option value="explicit_continue">Student clicks Resume Video</option>
                      <option value="auto">Auto-resume after feedback</option>
                    </select>
                  </div>

                  <button
                    type="submit"
                    className="w-full rounded-lg bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    Save Timeline Checkpoint
                  </button>
                </form>

                {/* Existing Checkpoints */}
                <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                  <h3 className="font-display text-sm font-bold text-[#0B1538]">
                    Configured Checkpoints ({selectedTimelineInteractions.length})
                  </h3>
                  <div className="space-y-2">
                    {selectedTimelineInteractions.map((inter) => {
                      const act = tree.activities.find((a) => a.id === inter.activityId);
                      return (
                        <div
                          key={inter.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-[#0B1538]">
                              <span className="font-mono text-[#2563EB] mr-2">
                                {formatSeconds(inter.timestampSeconds)}
                              </span>
                              {act?.title || 'Activity'}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {inter.isRequired ? 'Required' : 'Optional'} · {inter.resumeMode}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleDeleteTimelineInteraction(inter.id)}
                            aria-label={`Remove checkpoint at ${formatSeconds(inter.timestampSeconds)}`}
                            className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* USERS & ROLES */}
        {section === 'users' && (
          <div className="space-y-6">
            <h1 className="font-display text-2xl font-extrabold text-[#0B1538]">
              Students, Teachers, Parents & Staff
            </h1>
            <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Name</th>
                    <th className="px-4 py-3 font-semibold">Email</th>
                    <th className="px-4 py-3 font-semibold">Role</th>
                    <th className="px-4 py-3 font-semibold">Class</th>
                    <th className="px-4 py-3 font-semibold">XP</th>
                    <th className="px-4 py-3 font-semibold text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3 font-semibold text-[#0B1538]">{u.fullName}</td>
                      <td className="px-4 py-3 text-slate-600">{u.email}</td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Role for ${u.fullName}`}
                          value={u.roleName}
                          onChange={(e) =>
                            void apiFetch(`/api/admin/users/${u.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ roleName: e.target.value }),
                            }).then(() => loadAll())
                          }
                          className="rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                        >
                          <option value="student">student</option>
                          <option value="teacher">teacher</option>
                          <option value="parent">parent</option>
                          <option value="super_admin">super_admin</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 font-mono">{u.classNumber ? `Class ${u.classNumber}` : '—'}</td>
                      <td className="px-4 py-3 font-mono tabular-nums">{u.xp?.totalXp ?? '—'}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            void apiFetch(`/api/admin/users/${u.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ isActive: !u.isActive }),
                            }).then(() => loadAll())
                          }
                          className="rounded border border-slate-200 px-2.5 py-1 text-xs font-medium hover:bg-slate-50"
                        >
                          {u.isActive ? 'Active' : 'Disabled'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* CLASS SUBSCRIPTIONS, PLANS & PAYMENTS */}
        {section === 'payments' && overview && (
          <div className="space-y-6">
            <h1 className="font-display text-2xl font-extrabold text-[#0B1538]">
              Class Subscriptions, Pricing &amp; Razorpay Payments
            </h1>

            {/* Class 1-10 Plan Pricing Configurator */}
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="border-b border-slate-200 px-5 py-3.5">
                <h2 className="font-display text-base font-bold text-[#0B1538]">
                  Class 1–10 Subscription Plan Pricing (Server-Configured)
                </h2>
                <p className="text-xs text-slate-500">
                  Edit monthly, quarterly, annual, duration, or trial days per class and click Save.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Class</th>
                      <th className="px-4 py-3 font-semibold">Monthly (₹)</th>
                      <th className="px-4 py-3 font-semibold">Quarterly (₹)</th>
                      <th className="px-4 py-3 font-semibold">Annual (₹)</th>
                      <th className="px-4 py-3 font-semibold">Days</th>
                      <th className="px-4 py-3 font-semibold">Trial Days</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {overview.plans.map((p) => {
                      const draft = planEdits[p.id];
                      return (
                        <tr key={p.id}>
                          <td className="px-4 py-3 font-semibold text-[#0B1538]">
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
                              className="w-20 rounded border border-slate-300 px-2 py-1 font-mono tabular-nums"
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
                              className="w-20 rounded border border-slate-300 px-2 py-1 font-mono tabular-nums"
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
                              className="w-24 rounded border border-slate-300 px-2 py-1 font-mono tabular-nums"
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
                              className="w-16 rounded border border-slate-300 px-2 py-1 font-mono tabular-nums"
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
                              className="w-16 rounded border border-slate-300 px-2 py-1 font-mono tabular-nums"
                            />
                          </td>
                          <td className="px-4 py-2.5">
                            <button
                              type="button"
                              onClick={() =>
                                void apiFetch(`/api/admin/plans/${p.id}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ isActive: !p.isActive }),
                                }).then(() => loadAll())
                              }
                              className="rounded border border-slate-300 px-2.5 py-1 font-medium"
                            >
                              {p.isActive ? 'Active' : 'Inactive'}
                            </button>
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => void handleSavePlanEdit(p.id)}
                              className="rounded bg-[#2563EB] px-3 py-1 font-semibold text-white hover:bg-blue-700"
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
              <form
                onSubmit={handleGrantSubscription}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
              >
                <h2 className="font-display text-base font-bold text-[#0B1538]">
                  Grant Complimentary Class Subscription
                </h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="grant-stu" className="block text-xs font-semibold text-slate-600">
                      Student
                    </label>
                    <select
                      id="grant-stu"
                      value={grantStudentId}
                      onChange={(e) => setGrantStudentId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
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
                    <label htmlFor="grant-cls" className="block text-xs font-semibold text-slate-600">
                      Class
                    </label>
                    <select
                      id="grant-cls"
                      value={grantClassId}
                      onChange={(e) => setGrantClassId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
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
                    <label htmlFor="grant-days" className="block text-xs font-semibold text-slate-600">
                      Duration (Days)
                    </label>
                    <input
                      id="grant-days"
                      type="number"
                      min={1}
                      value={grantDays}
                      onChange={(e) => setGrantDays(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="grant-notes" className="block text-xs font-semibold text-slate-600">
                      Notes
                    </label>
                    <input
                      id="grant-notes"
                      value={grantNotes}
                      onChange={(e) => setGrantNotes(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0B1538] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Grant Class Access
                </button>
              </form>

              {/* Create / Upsert Class Plan */}
              <form
                onSubmit={handleCreatePlan}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
              >
                <h2 className="font-display text-base font-bold text-[#0B1538]">
                  Configure Plan for Class
                </h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="p-cls" className="block text-xs font-semibold text-slate-600">
                      Class
                    </label>
                    <select
                      id="p-cls"
                      value={planClassId}
                      onChange={(e) => setPlanClassId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                    >
                      {overview.classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="p-name" className="block text-xs font-semibold text-slate-600">
                      Plan Title
                    </label>
                    <input
                      id="p-name"
                      required
                      value={planName}
                      onChange={(e) => setPlanName(e.target.value)}
                      placeholder="Class 5 Maths Plan"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label htmlFor="p-m" className="block text-xs font-semibold text-slate-600">
                      Monthly ₹
                    </label>
                    <input
                      id="p-m"
                      type="number"
                      min={0}
                      value={planMonthly}
                      onChange={(e) => setPlanMonthly(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="p-q" className="block text-xs font-semibold text-slate-600">
                      Quarterly ₹
                    </label>
                    <input
                      id="p-q"
                      type="number"
                      min={0}
                      value={planQuarterly}
                      onChange={(e) => setPlanQuarterly(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="p-a" className="block text-xs font-semibold text-slate-600">
                      Annual ₹
                    </label>
                    <input
                      id="p-a"
                      type="number"
                      min={0}
                      value={planAnnual}
                      onChange={(e) => setPlanAnnual(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-mono"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="p-days" className="block text-xs font-semibold text-slate-600">
                      Base Days
                    </label>
                    <input
                      id="p-days"
                      type="number"
                      min={1}
                      value={planDays}
                      onChange={(e) => setPlanDays(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="p-trial" className="block text-xs font-semibold text-slate-600">
                      Trial Days
                    </label>
                    <input
                      id="p-trial"
                      type="number"
                      min={0}
                      value={planTrialDays}
                      onChange={(e) => setPlanTrialDays(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-mono"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Save Class Plan
                </button>
              </form>
            </div>

            {/* Subscriber Management Table */}
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="border-b border-slate-200 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-sm font-bold text-[#0B1538]">
                    Subscriber Management ({adminSubs.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Search subscribers, filter by class/status, and extend, suspend, cancel, or refund.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="search"
                    placeholder="Search student name or email..."
                    value={subSearch}
                    onChange={(e) => setSubSearch(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <select
                    aria-label="Filter subscribers by class"
                    value={subClassFilter}
                    onChange={(e) => setSubClassFilter(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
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
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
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
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Student</th>
                      <th className="px-4 py-3 font-semibold">Class</th>
                      <th className="px-4 py-3 font-semibold">Type</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold">Expires</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {adminSubs.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                          No matching subscriptions found.
                        </td>
                      </tr>
                    ) : (
                      adminSubs.map((sub) => (
                        <tr key={sub.id}>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#0B1538]">
                              {sub.student?.fullName || 'Student'}
                            </p>
                            <p className="text-[11px] text-slate-500">{sub.student?.email}</p>
                          </td>
                          <td className="px-4 py-3 font-semibold">{sub.classInfo?.name || '—'}</td>
                          <td className="px-4 py-3">
                            {sub.billingInterval}
                            {sub.isComplimentary ? ' · Admin' : ''}
                          </td>
                          <td className="px-4 py-3 font-semibold">{sub.status}</td>
                          <td className="px-4 py-3 font-mono tabular-nums">
                            {new Date(sub.expiresAt).toLocaleDateString('en-IN')}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex flex-wrap justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleSubAction(sub.id, 'extend')}
                                className="rounded border border-slate-300 px-2 py-1 text-[11px] font-medium hover:bg-slate-50"
                              >
                                Extend +30d
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleSubAction(sub.id, 'suspend')}
                                className="rounded border border-amber-300 px-2 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-50"
                              >
                                Suspend
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleSubAction(sub.id, 'cancel')}
                                className="rounded border border-slate-300 px-2 py-1 text-[11px] font-medium hover:bg-slate-50"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleSubAction(sub.id, 'refund')}
                                className="rounded border border-rose-300 px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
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
            <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
              <div className="border-b border-slate-200 px-5 py-3">
                <h2 className="font-display text-sm font-bold text-[#0B1538]">Razorpay Payment History</h2>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Receipt</th>
                    <th className="px-4 py-3 font-semibold">Student</th>
                    <th className="px-4 py-3 font-semibold">Class</th>
                    <th className="px-4 py-3 font-semibold">Interval</th>
                    <th className="px-4 py-3 font-semibold">Amount</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                        No Razorpay payments recorded yet.
                      </td>
                    </tr>
                  ) : (
                    payments.map((pay) => (
                      <tr key={pay.id}>
                        <td className="px-4 py-3 font-mono">{pay.receiptNumber || pay.razorpayOrderId}</td>
                        <td className="px-4 py-3">{pay.student?.fullName || 'Student'}</td>
                        <td className="px-4 py-3">{pay.classInfo?.name || pay.plan?.name || '—'}</td>
                        <td className="px-4 py-3 capitalize">{pay.billingInterval}</td>
                        <td className="px-4 py-3 font-mono tabular-nums">₹{pay.amountInr}</td>
                        <td className="px-4 py-3 font-semibold">{pay.status}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* NOTIFICATIONS */}
        {section === 'notifications' && (
          <div className="grid gap-6 lg:grid-cols-12">
            <form
              onSubmit={handleSendNotification}
              className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-4"
            >
              <h1 className="font-display text-xl font-extrabold text-[#0B1538]">
                Send Platform Announcement
              </h1>
              <div>
                <label htmlFor="n-title" className="block text-xs font-semibold text-slate-700">
                  Title
                </label>
                <input
                  id="n-title"
                  required
                  value={notifTitle}
                  onChange={(e) => setNotifTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="n-role" className="block text-xs font-semibold text-slate-700">
                    Target Audience
                  </label>
                  <select
                    id="n-role"
                    value={notifRole}
                    onChange={(e) => setNotifRole(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="student">Students</option>
                    <option value="parent">Parents</option>
                    <option value="all">Everyone</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="n-class" className="block text-xs font-semibold text-slate-700">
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
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="n-body" className="block text-xs font-semibold text-slate-700">
                  Message
                </label>
                <textarea
                  id="n-body"
                  required
                  rows={4}
                  value={notifBody}
                  onChange={(e) => setNotifBody(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Dispatch Announcement
              </button>
            </form>

            <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 space-y-3">
              <h2 className="font-display text-base font-bold text-[#0B1538]">
                Sent Announcements
              </h2>
              <div className="divide-y divide-slate-100 text-xs">
                {notifList.map((n) => (
                  <div key={n.id} className="py-3">
                    <p className="font-semibold text-[#0B1538] text-sm">{n.title}</p>
                    <p className="mt-1 text-slate-600">{n.body}</p>
                    <p className="mt-1 text-[11px] text-slate-400">Target: {n.targetRole}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ANALYTICS & REPORTS */}
        {section === 'analytics' && overview && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-extrabold text-[#0B1538]">
                  Subscription &amp; Learning Analytics
                </h1>
                <p className="text-sm text-slate-600">
                  Class-wise subscriber counts, revenue breakdown, and checkpoint accuracy from PostgreSQL.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadCsv}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0B1538] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Download className="h-4 w-4" />
                Download CSV Report
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
              <div className="border-b border-slate-200 px-5 py-3">
                <h2 className="font-display text-base font-bold text-[#0B1538]">
                  Class-Wise Subscription Breakdown (Class 1 – Class 10)
                </h2>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Class</th>
                    <th className="px-4 py-3 font-semibold">Active Subscriptions</th>
                    <th className="px-4 py-3 font-semibold">Expired</th>
                    <th className="px-4 py-3 font-semibold text-right">Revenue (INR)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {overview.classBreakdown.map((row) => (
                    <tr key={row.classId}>
                      <td className="px-4 py-2.5 font-semibold text-[#0B1538]">{row.className}</td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-emerald-700 font-semibold">
                        {row.activeCount}
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-amber-700">
                        {row.expiredCount}
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-right">
                        ₹{row.revenueInr}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="font-display text-base font-bold text-[#0B1538]">
                Most Challenging Activities (Revision Signals)
              </h2>
              {overview.difficultTopics.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">
                  Students have not submitted enough checkpoint responses yet.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {overview.difficultTopics.map((topic) => (
                    <div key={topic.title} className="space-y-1">
                      <div className="flex justify-between text-xs font-medium">
                        <span className="text-[#0B1538]">{topic.title}</span>
                        <span className="font-mono tabular-nums text-slate-600">
                          {topic.accuracyPercent}% accuracy ({topic.total} attempts)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-[#2563EB]"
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
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 max-w-3xl">
            <h1 className="font-display text-2xl font-extrabold text-[#0B1538]">
              Platform Integrations & Security Configuration
            </h1>
            <div className="divide-y divide-slate-100 text-sm">
              <div className="py-3 flex items-center justify-between">
                <div>
                  <p className="font-semibold text-[#0B1538]">Cloud SQL PostgreSQL + Drizzle ORM</p>
                  <p className="text-xs text-slate-500">27 normalized relational tables active</p>
                </div>
                <span className="font-mono text-xs text-emerald-700 font-semibold">Connected</span>
              </div>
              <div className="py-3 flex items-center justify-between">
                <div>
                  <p className="font-semibold text-[#0B1538]">Razorpay Payment Gateway</p>
                  <p className="text-xs text-slate-500">
                    Configure RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET in environment secrets for live charges
                  </p>
                </div>
                <span className="font-mono text-xs text-[#2563EB] font-semibold">Server-Verified</span>
              </div>
              <div className="py-3 flex items-center justify-between">
                <div>
                  <p className="font-semibold text-[#0B1538]">Video Hosting (HTML5 / Bunny Stream / Mux)</p>
                  <p className="text-xs text-slate-500">
                    Local studio MP4 playback active; Bunny Stream / Mux providers selectable per lesson
                  </p>
                </div>
                <span className="font-mono text-xs text-emerald-700 font-semibold">Ready</span>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
