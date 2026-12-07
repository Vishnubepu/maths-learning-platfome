import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Edit2,
  Eye,
  Filter,
  GraduationCap,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import {
  calculateCategoryCounts,
  calculateClassStudentStats,
  calculateCurriculumStudentStats,
  filterStudentsByStatus,
  resolveStudentSubscriptionSummary,
  type SubscriptionFilterTab,
} from '../../utils/userManagementRules';
import type {
  DirectoryAdminCategory,
  DirectoryClass,
  DirectoryCurriculum,
  DirectorySubscription,
  DirectoryUser,
  EnrichedDirectoryStudent,
  UsersDirectoryPayload,
} from './userManagementTypes';
import {
  AdminFormModal,
  ConfirmActionModal,
  FacultyFormModal,
  StudentDetailsModal,
  StudentFormModal,
  SubscriptionManageModal,
  type ConfirmDialogState,
} from './UserManagementModals';

type ViewMode =
  | 'dashboard'
  | 'curricula'
  | 'classes'
  | 'class_students'
  | 'all_students'
  | 'faculty'
  | 'admins';

interface UsersAndRolesManagerProps {
  onNotify: (type: 'success' | 'error', message: string) => void;
  onRefreshParent?: () => Promise<void>;
}

const PAGE_SIZE = 10;

export const UsersAndRolesManager: React.FC<UsersAndRolesManagerProps> = ({
  onNotify,
  onRefreshParent,
}) => {
  const [directory, setDirectory] = useState<UsersDirectoryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncingSubs, setSyncingSubs] = useState(false);

  // Navigation state
  const [viewMode, setViewMode] = useState<ViewMode>('dashboard');
  const [selectedCurriculumId, setSelectedCurriculumId] = useState<string | null>(null);
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);

  // Search, Filter, Pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<SubscriptionFilterTab>('all');
  const [page, setPage] = useState(1);
  const [showAuditLogs, setShowAuditLogs] = useState(false);

  // Modals state
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<DirectoryUser | null>(null);
  const [studentDefaultCurr, setStudentDefaultCurr] = useState<string | undefined>(undefined);
  const [studentDefaultCls, setStudentDefaultCls] = useState<string | undefined>(undefined);

  const [detailsStudent, setDetailsStudent] = useState<DirectoryUser | null>(null);

  const [subModalOpen, setSubModalOpen] = useState(false);
  const [subModalStudent, setSubModalStudent] = useState<DirectoryUser | null>(null);
  const [subModalClassId, setSubModalClassId] = useState<string | undefined>(undefined);
  const [subModalExisting, setSubModalExisting] = useState<DirectorySubscription | null>(null);

  const [facultyModalOpen, setFacultyModalOpen] = useState(false);
  const [editingFaculty, setEditingFaculty] = useState<DirectoryUser | null>(null);

  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState<DirectoryUser | null>(null);

  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<UsersDirectoryPayload>('/api/admin/users-directory');
      setDirectory(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Users & Roles directory.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  const handleActionSuccess = async (message: string) => {
    onNotify('success', message);
    await loadDirectory();
    if (onRefreshParent) await onRefreshParent();
  };

  const handleSyncExpired = async () => {
    setSyncingSubs(true);
    try {
      const res = await apiFetch<{ expiredCount: number }>('/api/admin/subscriptions/sync', {
        method: 'POST',
      });
      await handleActionSuccess(
        `Subscription status check complete. ${res.expiredCount} expired subscription(s) updated.`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to sync subscriptions.');
    } finally {
      setSyncingSubs(false);
    }
  };

  const users = directory?.users ?? [];
  const curricula = directory?.curricula ?? [];
  const classes = directory?.classes ?? [];
  const plans = directory?.plans ?? [];
  const subscriptions = directory?.subscriptions ?? [];
  const courses = directory?.courses ?? [];
  const adminCategories = directory?.adminCategories ?? [];
  const teacherAssignments = directory?.teacherAssignments ?? [];
  const payments = directory?.payments ?? [];
  const recentLogs = directory?.recentLogs ?? [];

  const categoryCounts = useMemo(() => {
    return directory?.summary || calculateCategoryCounts(users);
  }, [directory?.summary, users]);

  const planMap = useMemo(() => new Map(plans.map((p) => [p.id, p])), [plans]);

  const selectedCurriculum = useMemo(
    () => curricula.find((c) => c.id === selectedCurriculumId) || null,
    [curricula, selectedCurriculumId]
  );

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) || null,
    [classes, selectedClassId]
  );

  // Navigation helpers
  const goToDashboard = () => {
    setViewMode('dashboard');
    setSelectedCurriculumId(null);
    setSelectedClassId(null);
    setSearchQuery('');
    setStatusFilter('all');
    setPage(1);
  };

  const goToCurricula = () => {
    setViewMode('curricula');
    setSelectedCurriculumId(null);
    setSelectedClassId(null);
    setSearchQuery('');
    setStatusFilter('all');
    setPage(1);
  };

  const goToClasses = (curriculumId: string) => {
    setViewMode('classes');
    setSelectedCurriculumId(curriculumId);
    setSelectedClassId(null);
    setSearchQuery('');
    setStatusFilter('all');
    setPage(1);
  };

  const goToClassStudents = (classId: string) => {
    setViewMode('class_students');
    setSelectedClassId(classId);
    setSearchQuery('');
    setStatusFilter('all');
    setPage(1);
  };

  const goToAllStudents = () => {
    setViewMode('all_students');
    setSelectedCurriculumId(null);
    setSelectedClassId(null);
    setSearchQuery('');
    setStatusFilter('all');
    setPage(1);
  };

  const goToFaculty = () => {
    setViewMode('faculty');
    setSelectedCurriculumId(null);
    setSelectedClassId(null);
    setSearchQuery('');
    setPage(1);
  };

  const goToAdmins = () => {
    setViewMode('admins');
    setSelectedCurriculumId(null);
    setSelectedClassId(null);
    setSearchQuery('');
    setPage(1);
  };

  // Enrich students for Class-Wise or All-Students Directory
  const directoryStudents = useMemo<EnrichedDirectoryStudent[]>(() => {
    const allStudents = users.filter((u) => u.roleName === 'student');

    const scoped = allStudents.filter((s) => {
      if (viewMode === 'class_students' && selectedCurriculum && selectedClass) {
        const matchesCurr = !s.curriculumId || s.curriculumId === selectedCurriculum.id;
        const matchesClass = s.selectedClassId
          ? s.selectedClassId === selectedClass.id
          : s.classNumber === selectedClass.gradeNumber;
        return matchesCurr && matchesClass;
      }
      return true;
    });

    return scoped.map((s) => {
      const targetClsId =
        viewMode === 'class_students' && selectedClass
          ? selectedClass.id
          : s.selectedClassId || classes.find((c) => c.gradeNumber === s.classNumber)?.id || '';
      const summary = resolveStudentSubscriptionSummary(
        s.id,
        targetClsId,
        subscriptions,
        planMap
      );
      return {
        ...s,
        subscriptionSummary: summary,
      };
    });
  }, [users, viewMode, selectedCurriculum, selectedClass, classes, subscriptions, planMap]);

  // Filter counts for the 6 tabs
  const statusCounts = useMemo(() => {
    const counts = {
      all: directoryStudents.length,
      active: 0,
      expired: 0,
      not_subscribed: 0,
      pending: 0,
      suspended: 0,
    };
    for (const st of directoryStudents) {
      const status = st.subscriptionSummary.status;
      if (status === 'ACTIVE') counts.active++;
      else if (status === 'EXPIRED') counts.expired++;
      else if (status === 'NOT_SUBSCRIBED') counts.not_subscribed++;
      else if (status === 'PENDING') counts.pending++;
      else if (status === 'SUSPENDED') counts.suspended++;
    }
    return counts;
  }, [directoryStudents]);

  // Filtered + Searched + Paginated Students
  const filteredStudents = useMemo(() => {
    const byStatus = filterStudentsByStatus(directoryStudents, statusFilter);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return byStatus;
    return byStatus.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        (s.curriculumName || '').toLowerCase().includes(q) ||
        (s.className || '').toLowerCase().includes(q)
    );
  }, [directoryStudents, statusFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / PAGE_SIZE));
  const paginatedStudents = useMemo(() => {
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredStudents.slice(start, start + PAGE_SIZE);
  }, [filteredStudents, page, totalPages]);

  // Faculty filtered
  const facultyUsers = useMemo(() => {
    const list = users.filter((u) => u.roleName === 'teacher' || u.roleName === 'faculty');
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (u) => u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
    );
  }, [users, searchQuery]);

  // Admins filtered
  const adminUsers = useMemo(() => {
    const list = users.filter(
      (u) => u.roleName === 'super_admin' || u.roleName === 'admin' || u.roleName.includes('admin')
    );
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (u) => u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
    );
  }, [users, searchQuery]);

  // Student Quick Actions
  const handleToggleUserStatus = (target: DirectoryUser) => {
    const nextState = !target.isActive;
    setConfirmDialog({
      title: nextState ? `Restore ${target.fullName}?` : `Deactivate ${target.fullName}?`,
      message: nextState
        ? `${target.fullName} will regain access to sign in.`
        : `${target.fullName} will be blocked from signing in, while preserving all learning and payment records.`,
      confirmLabel: nextState ? 'Restore Account' : 'Deactivate Account',
      tone: nextState ? 'warning' : 'danger',
      onConfirm: async () => {
        await apiFetch(`/api/admin/users/${target.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ isActive: nextState }),
        });
        await handleActionSuccess(
          `${target.fullName} is now ${nextState ? 'active' : 'deactivated'}.`
        );
      },
    });
  };

  const handleDeleteUser = (target: DirectoryUser) => {
    setConfirmDialog({
      title: `Delete Account: ${target.fullName}?`,
      message:
        'Deletion is only permitted if this user has no payment transactions or active paid subscriptions. Otherwise, deactivate the account instead.',
      confirmLabel: 'Delete Permanently',
      tone: 'danger',
      onConfirm: async () => {
        try {
          await apiFetch(`/api/admin/users/${target.id}`, { method: 'DELETE' });
          await handleActionSuccess(`Deleted account for ${target.fullName}.`);
        } catch (err) {
          onNotify('error', err instanceof Error ? err.message : 'Unable to delete user.');
        }
      },
    });
  };

  const handleRevokeStudentSub = (student: DirectoryUser, subId: string) => {
    setConfirmDialog({
      title: `Revoke Subscription for ${student.fullName}?`,
      message:
        'This will immediately cancel access for this class while preserving payment receipts and audit logs.',
      confirmLabel: 'Revoke Subscription',
      tone: 'danger',
      onConfirm: async () => {
        await apiFetch(`/api/admin/subscriptions/${subId}`, {
          method: 'DELETE',
          body: JSON.stringify({ reason: 'Revoked from Student Directory' }),
        });
        await handleActionSuccess(`Subscription revoked for ${student.fullName}.`);
      },
    });
  };

  const handleQuickExtend = async (student: DirectoryUser, subId: string) => {
    try {
      await apiFetch(`/api/admin/subscriptions/${subId}/extend`, {
        method: 'POST',
        body: JSON.stringify({ extraDays: 30 }),
      });
      await handleActionSuccess(`Extended subscription by +30 days for ${student.fullName}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to extend subscription.');
    }
  };

  const handleQuickRenew = async (student: DirectoryUser, subId: string) => {
    try {
      await apiFetch(`/api/admin/subscriptions/${subId}/renew`, {
        method: 'POST',
        body: JSON.stringify({ days: 30 }),
      });
      await handleActionSuccess(`Renewed subscription for ${student.fullName}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to renew subscription.');
    }
  };

  const openAddStudentModal = (currId?: string, clsId?: string) => {
    setEditingStudent(null);
    setStudentDefaultCurr(currId);
    setStudentDefaultCls(clsId);
    setStudentModalOpen(true);
  };

  const openManageSubModal = (
    student: DirectoryUser,
    existingSub?: DirectorySubscription | null,
    clsId?: string
  ) => {
    setSubModalStudent(student);
    setSubModalExisting(existingSub || null);
    setSubModalClassId(clsId || selectedClassId || student.selectedClassId || undefined);
    setSubModalOpen(true);
  };

  // Status badge styling
  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'ACTIVE':
        return (
          <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
            <CheckCircle2 className="h-3 w-3" /> ACTIVE
          </span>
        );
      case 'EXPIRED':
        return (
          <span className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-300">
            <Clock className="h-3 w-3" /> EXPIRED
          </span>
        );
      case 'PENDING':
        return (
          <span className="inline-flex items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-500/15 px-2.5 py-1 text-[11px] font-bold text-sky-300">
            <Clock className="h-3 w-3" /> PENDING
          </span>
        );
      case 'SUSPENDED':
        return (
          <span className="inline-flex items-center gap-1 rounded-lg border border-orange-500/30 bg-orange-500/15 px-2.5 py-1 text-[11px] font-bold text-orange-300">
            <ShieldAlert className="h-3 w-3" /> SUSPENDED
          </span>
        );
      case 'CANCELLED':
      case 'REFUNDED':
        return (
          <span className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-300">
            <XCircle className="h-3 w-3" /> {status}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-slate-400">
            NOT SUBSCRIBED
          </span>
        );
    }
  };

  if (loading && !directory) {
    return (
      <div className="space-y-6">
        <div className="rounded-[28px] border border-pink-500/20 bg-[#121420] p-8 text-center">
          <RefreshCw className="mx-auto h-7 w-7 animate-spin text-pink-400" />
          <p className="mt-3 text-sm font-semibold text-slate-300">
            Loading Users &amp; Subscriptions Directory...
          </p>
        </div>
      </div>
    );
  }

  if (error && !directory) {
    return (
      <div className="rounded-[28px] border border-rose-500/30 bg-rose-500/10 p-6 text-center">
        <AlertCircle className="mx-auto h-8 w-8 text-rose-400" />
        <p className="mt-2 text-sm font-bold text-white">{error}</p>
        <button
          type="button"
          onClick={() => void loadDirectory()}
          className="mt-4 rounded-xl bg-pink-600 px-4 py-2 text-xs font-bold text-white hover:bg-pink-500 cursor-pointer"
        >
          Retry Loading
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="users-roles-manager">
      {/* Header Banner + Breadcrumb Navigation */}
      <div className="rounded-[28px] border border-pink-500/25 bg-gradient-to-br from-[#1C1628] via-[#141724] to-[#111320] p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            {/* Breadcrumb Trail */}
            <nav aria-label="Users and Roles Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={goToDashboard}
                className={`font-semibold transition-colors cursor-pointer ${
                  viewMode === 'dashboard'
                    ? 'text-pink-400'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Users &amp; Roles
              </button>

              {(viewMode === 'curricula' ||
                viewMode === 'classes' ||
                viewMode === 'class_students' ||
                viewMode === 'all_students') && (
                <>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
                  <button
                    type="button"
                    onClick={goToCurricula}
                    className={`font-semibold transition-colors cursor-pointer ${
                      viewMode === 'curricula'
                        ? 'text-pink-400'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Students
                  </button>
                </>
              )}

              {viewMode === 'all_students' && (
                <>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
                  <span className="font-semibold text-pink-400">All Registered Students</span>
                </>
              )}

              {(viewMode === 'classes' || viewMode === 'class_students') && selectedCurriculum && (
                <>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
                  <button
                    type="button"
                    onClick={() => goToClasses(selectedCurriculum.id)}
                    className={`font-semibold transition-colors cursor-pointer ${
                      viewMode === 'classes'
                        ? 'text-pink-400'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {selectedCurriculum.code}
                  </button>
                </>
              )}

              {viewMode === 'class_students' && selectedClass && (
                <>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
                  <span className="font-semibold text-pink-400">{selectedClass.name}</span>
                </>
              )}

              {viewMode === 'faculty' && (
                <>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
                  <span className="font-semibold text-pink-400">Faculty &amp; Teachers</span>
                </>
              )}

              {viewMode === 'admins' && (
                <>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
                  <span className="font-semibold text-pink-400">Admins &amp; RBAC Roles</span>
                </>
              )}
            </nav>

            <h1 className="mt-2 font-display text-2xl font-black text-white">
              {viewMode === 'dashboard' && 'Users, Roles & Subscription Directory'}
              {viewMode === 'curricula' && 'Student Management — Select Curriculum'}
              {viewMode === 'classes' && `${selectedCurriculum?.name || 'Curriculum'} — Classes`}
              {viewMode === 'class_students' &&
                `${selectedCurriculum?.code || ''} · ${selectedClass?.name || ''} Student Directory`}
              {viewMode === 'all_students' && 'All Registered Students Directory'}
              {viewMode === 'faculty' && 'Faculty & Educator Management'}
              {viewMode === 'admins' && 'Admins, Role Categories & Audit Logs'}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-300">
              {viewMode === 'dashboard' &&
                'Unified hub for student enrollments, class-isolated subscriptions, faculty assignments, and admin permissions.'}
              {viewMode === 'curricula' &&
                'Browse curricula from the database to view registered students and subscriber breakdowns.'}
              {viewMode === 'classes' &&
                'Click any class card to inspect student names, subscription plans, payment statuses, and actions.'}
              {viewMode === 'class_students' &&
                'Manage individual student records, class-specific subscriptions, renewals, and account access.'}
              {viewMode === 'all_students' &&
                'Complete roster of every student across all curricula and classes.'}
              {viewMode === 'faculty' &&
                'Add educators, assign classes & courses, and control faculty account access.'}
              {viewMode === 'admins' &&
                'Manage Super Admins, scoped RBAC Admin roles, and review recent administrative logs.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {viewMode !== 'dashboard' && (
              <button
                type="button"
                onClick={() => {
                  if (viewMode === 'class_students' && selectedCurriculum) {
                    goToClasses(selectedCurriculum.id);
                  } else if (viewMode === 'classes' || viewMode === 'all_students') {
                    goToCurricula();
                  } else {
                    goToDashboard();
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" /> Back
              </button>
            )}

            <button
              type="button"
              onClick={handleSyncExpired}
              disabled={syncingSubs}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncingSubs ? 'animate-spin' : ''}`} />
              Sync Subscriptions
            </button>

            {(viewMode === 'curricula' ||
              viewMode === 'classes' ||
              viewMode === 'class_students' ||
              viewMode === 'all_students') && (
              <button
                type="button"
                onClick={() =>
                  openAddStudentModal(
                    selectedCurriculum?.id || curricula[0]?.id,
                    selectedClass?.id
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-pink-500/20 hover:from-pink-400 hover:to-rose-500 cursor-pointer"
              >
                <UserPlus className="h-4 w-4" /> Add Student
              </button>
            )}

            {viewMode === 'faculty' && (
              <button
                type="button"
                onClick={() => {
                  setEditingFaculty(null);
                  setFacultyModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-pink-500/20 hover:from-pink-400 hover:to-rose-500 cursor-pointer"
              >
                <UserPlus className="h-4 w-4" /> Add Faculty
              </button>
            )}

            {viewMode === 'admins' && (
              <button
                type="button"
                onClick={() => {
                  setEditingAdmin(null);
                  setAdminModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-pink-500/20 hover:from-pink-400 hover:to-rose-500 cursor-pointer"
              >
                <Shield className="h-4 w-4" /> Add Admin
              </button>
            )}
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* VIEW 1: MAIN DASHBOARD (3 CATEGORY CARDS)                           */}
      {/* =================================================================== */}
      {viewMode === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid gap-6 md:grid-cols-3">
            {/* Card 1: Students */}
            <div className="group flex flex-col justify-between rounded-[26px] border border-pink-500/25 bg-[#121420] p-6 shadow-xl shadow-black/30 transition hover:border-pink-500/50">
              <div>
                <div className="flex items-start justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-pink-500/25 to-rose-600/25 border border-pink-500/30 text-pink-400">
                    <GraduationCap className="h-6 w-6" />
                  </div>
                  <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                    {categoryCounts.students.activeUsers} Active
                  </span>
                </div>
                <h2 className="mt-4 font-display text-xl font-black text-white">Students</h2>
                <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                  {categoryCounts.students.description}
                </p>

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-white/10 bg-[#0B0D14] p-3">
                    <p className="text-[11px] text-slate-400">Total Users</p>
                    <p className="mt-0.5 font-mono text-2xl font-black text-white">
                      {categoryCounts.students.totalUsers}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#0B0D14] p-3">
                    <p className="text-[11px] text-slate-400">Active Subs</p>
                    <p className="mt-0.5 font-mono text-2xl font-black text-pink-400">
                      {subscriptions.filter((s) => s.status === 'ACTIVE').length}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={goToCurricula}
                  className="flex-1 rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 px-4 py-2.5 text-xs font-bold text-white hover:from-pink-400 hover:to-rose-500 cursor-pointer"
                >
                  View All Students
                </button>
                <button
                  type="button"
                  onClick={() => openAddStudentModal()}
                  className="rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
                >
                  + Add
                </button>
              </div>
            </div>

            {/* Card 2: Faculty */}
            <div className="group flex flex-col justify-between rounded-[26px] border border-white/10 bg-[#121420] p-6 shadow-xl shadow-black/30 transition hover:border-pink-500/40">
              <div>
                <div className="flex items-start justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-500/15 border border-sky-500/30 text-sky-400">
                    <BookOpen className="h-6 w-6" />
                  </div>
                  <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                    {categoryCounts.faculty.activeUsers} Active
                  </span>
                </div>
                <h2 className="mt-4 font-display text-xl font-black text-white">Faculty</h2>
                <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                  {categoryCounts.faculty.description}
                </p>

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-white/10 bg-[#0B0D14] p-3">
                    <p className="text-[11px] text-slate-400">Total Faculty</p>
                    <p className="mt-0.5 font-mono text-2xl font-black text-white">
                      {categoryCounts.faculty.totalUsers}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#0B0D14] p-3">
                    <p className="text-[11px] text-slate-400">Course Links</p>
                    <p className="mt-0.5 font-mono text-2xl font-black text-sky-400">
                      {teacherAssignments.length}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={goToFaculty}
                  className="flex-1 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/10 cursor-pointer"
                >
                  View All Faculty
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingFaculty(null);
                    setFacultyModalOpen(true);
                  }}
                  className="rounded-xl border border-pink-500/30 bg-pink-500/10 px-3.5 py-2.5 text-xs font-semibold text-pink-300 hover:bg-pink-500/20 cursor-pointer"
                >
                  + Add
                </button>
              </div>
            </div>

            {/* Card 3: Admins */}
            <div className="group flex flex-col justify-between rounded-[26px] border border-white/10 bg-[#121420] p-6 shadow-xl shadow-black/30 transition hover:border-pink-500/40">
              <div>
                <div className="flex items-start justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-500/15 border border-purple-500/30 text-purple-400">
                    <ShieldCheck className="h-6 w-6" />
                  </div>
                  <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                    {categoryCounts.admins.activeUsers} Active
                  </span>
                </div>
                <h2 className="mt-4 font-display text-xl font-black text-white">Admins</h2>
                <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                  {categoryCounts.admins.description}
                </p>

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-white/10 bg-[#0B0D14] p-3">
                    <p className="text-[11px] text-slate-400">Total Admins</p>
                    <p className="mt-0.5 font-mono text-2xl font-black text-white">
                      {categoryCounts.admins.totalUsers}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#0B0D14] p-3">
                    <p className="text-[11px] text-slate-400">RBAC Tiers</p>
                    <p className="mt-0.5 font-mono text-2xl font-black text-purple-400">
                      {adminCategories.length + 1}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={goToAdmins}
                  className="flex-1 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/10 cursor-pointer"
                >
                  View All Admins
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingAdmin(null);
                    setAdminModalOpen(true);
                  }}
                  className="rounded-xl border border-pink-500/30 bg-pink-500/10 px-3.5 py-2.5 text-xs font-semibold text-pink-300 hover:bg-pink-500/20 cursor-pointer"
                >
                  + Add
                </button>
              </div>
            </div>
          </div>

          {/* Quick Directory Jump & Subscription Health Bar */}
          <div className="rounded-[24px] border border-white/10 bg-[#121420] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-pink-500/15 text-pink-400">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">
                  Direct Student Roster Access
                </h3>
                <p className="text-xs text-slate-400">
                  Need to look up any student across curricula immediately? Open the unified all-students table.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={goToAllStudents}
              className="rounded-xl border border-pink-500/30 bg-pink-500/10 px-4 py-2.5 text-xs font-bold text-pink-300 hover:bg-pink-500/20 cursor-pointer shrink-0"
            >
              Browse All {categoryCounts.students.totalUsers} Students →
            </button>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* VIEW 2: STUDENTS -> CURRICULUM CARDS                                */}
      {/* =================================================================== */}
      {viewMode === 'curricula' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter curricula (e.g. CBSE, Kerala, ICSE)..."
                aria-label="Search curricula"
                className="w-full rounded-xl border border-white/15 bg-[#121420] pl-10 pr-4 py-2.5 text-xs text-white placeholder-slate-500 focus:border-pink-500 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={goToAllStudents}
              className="rounded-xl border border-white/15 bg-[#121420] px-4 py-2.5 text-xs font-semibold text-slate-200 hover:border-pink-500/40 hover:text-white cursor-pointer"
            >
              View All Students ({categoryCounts.students.totalUsers})
            </button>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {curricula
              .filter((c) => {
                const q = searchQuery.trim().toLowerCase();
                if (!q) return true;
                return (
                  c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)
                );
              })
              .map((curr) => {
                const stats = calculateCurriculumStudentStats(
                  curr.id,
                  users,
                  subscriptions
                );
                return (
                  <div
                    key={curr.id}
                    className="flex flex-col justify-between rounded-[26px] border border-white/10 bg-[#121420] p-6 shadow-lg shadow-black/25 transition hover:border-pink-500/40"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="rounded-lg border border-pink-500/30 bg-pink-500/15 px-2.5 py-1 font-mono text-[11px] font-bold text-pink-300">
                          {curr.code}
                        </span>
                        <span className="text-xs font-semibold text-slate-400">
                          Classes 1–10
                        </span>
                      </div>
                      <h2 className="mt-3.5 font-display text-lg font-bold text-white">
                        {curr.name}
                      </h2>
                      <p className="mt-1 text-xs text-slate-400 line-clamp-2">
                        {curr.description}
                      </p>

                      <div className="mt-4 grid grid-cols-2 gap-2.5">
                        <div className="rounded-xl border border-white/10 bg-[#0B0D14] p-2.5">
                          <p className="text-[10px] text-slate-400">Registered</p>
                          <p className="font-mono text-lg font-black text-white">
                            {stats.totalStudents}
                          </p>
                        </div>
                        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-2.5">
                          <p className="text-[10px] text-emerald-300">Active Subs</p>
                          <p className="font-mono text-lg font-black text-emerald-300">
                            {stats.activeSubscribers}
                          </p>
                        </div>
                        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-2.5">
                          <p className="text-[10px] text-amber-300">Expired Subs</p>
                          <p className="font-mono text-lg font-black text-amber-300">
                            {stats.expiredSubscribers}
                          </p>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-[#0B0D14] p-2.5">
                          <p className="text-[10px] text-slate-400">Not Subscribed</p>
                          <p className="font-mono text-lg font-black text-slate-300">
                            {stats.notSubscribed}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-5 flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => goToClasses(curr.id)}
                        className="flex-1 rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 px-3.5 py-2.5 text-xs font-bold text-white hover:from-pink-400 hover:to-rose-500 cursor-pointer"
                      >
                        View Classes &amp; Students
                      </button>
                      <button
                        type="button"
                        onClick={() => openAddStudentModal(curr.id)}
                        className="rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
                      >
                        + Student
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* VIEW 3: CURRICULUM -> CLASS CARDS                                   */}
      {/* =================================================================== */}
      {viewMode === 'classes' && selectedCurriculum && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter classes (e.g. Class 6)..."
                aria-label="Search classes"
                className="w-full rounded-xl border border-white/15 bg-[#121420] pl-10 pr-4 py-2.5 text-xs text-white placeholder-slate-500 focus:border-pink-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {classes
              .filter((cls) => {
                const q = searchQuery.trim().toLowerCase();
                if (!q) return true;
                return cls.name.toLowerCase().includes(q) || String(cls.gradeNumber).includes(q);
              })
              .map((cls) => {
                const stats = calculateClassStudentStats(
                  cls.id,
                  cls.gradeNumber,
                  selectedCurriculum.id,
                  users,
                  subscriptions
                );
                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => goToClassStudents(cls.id)}
                    className="group flex flex-col justify-between rounded-[22px] border border-white/10 bg-[#121420] p-5 text-left transition hover:border-pink-500/50 hover:bg-[#171A2B] cursor-pointer"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="rounded-lg bg-pink-500/15 px-2.5 py-1 font-mono text-xs font-bold text-pink-300">
                          {selectedCurriculum.code}
                        </span>
                        <span className="text-[11px] font-medium text-slate-400 capitalize">
                          {cls.ageBand}
                        </span>
                      </div>
                      <h3 className="mt-3 font-display text-lg font-black text-white group-hover:text-pink-300 transition-colors">
                        {cls.name}
                      </h3>

                      <div className="mt-4 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">Total Students</span>
                          <span className="font-mono font-bold text-white">{stats.totalStudents}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-emerald-400/90">Active</span>
                          <span className="font-mono font-bold text-emerald-300">
                            {stats.activeSubscribers}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-amber-400/90">Expired</span>
                          <span className="font-mono font-bold text-amber-300">
                            {stats.expiredSubscribers}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">Not Subscribed</span>
                          <span className="font-mono font-bold text-slate-300">
                            {stats.notSubscribed}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 border-t border-white/10 pt-3 flex items-center justify-between text-xs font-semibold text-pink-400">
                      <span>Open Student Directory</span>
                      <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </div>
                  </button>
                );
              })}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* VIEW 4: CLASS-WISE STUDENT DIRECTORY & ALL STUDENTS                 */}
      {/* =================================================================== */}
      {(viewMode === 'class_students' || viewMode === 'all_students') && (
        <div className="space-y-5">
          {/* 6 Subscription Status Filter Cards / Tabs */}
          <div className="grid gap-2.5 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { id: 'all', label: 'All Students', count: statusCounts.all, accent: 'pink' },
              { id: 'active', label: 'Active Subs', count: statusCounts.active, accent: 'emerald' },
              { id: 'expired', label: 'Expired Subs', count: statusCounts.expired, accent: 'amber' },
              {
                id: 'not_subscribed',
                label: 'Not Subscribed',
                count: statusCounts.not_subscribed,
                accent: 'slate',
              },
              { id: 'pending', label: 'Payment Pending', count: statusCounts.pending, accent: 'sky' },
              { id: 'suspended', label: 'Suspended', count: statusCounts.suspended, accent: 'rose' },
            ].map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.id as SubscriptionFilterTab);
                    setPage(1);
                  }}
                  className={`rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                    active
                      ? 'border-pink-500 bg-pink-500/15 shadow-lg shadow-pink-500/10'
                      : 'border-white/10 bg-[#121420] hover:border-white/25'
                  }`}
                >
                  <p className="text-[11px] font-semibold text-slate-300">{tab.label}</p>
                  <p className="mt-1 font-mono text-xl font-black text-white">{tab.count}</p>
                </button>
              );
            })}
          </div>

          {/* Search & Info Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search student name, email, or student ID..."
                aria-label="Search student directory"
                className="w-full rounded-xl border border-white/15 bg-[#121420] pl-10 pr-4 py-2.5 text-xs text-white placeholder-slate-500 focus:border-pink-500 focus:outline-none"
              />
            </div>
            <p className="text-xs text-slate-400">
              Showing <span className="font-bold text-white">{paginatedStudents.length}</span> of{' '}
              <span className="font-bold text-white">{filteredStudents.length}</span> matching student(s)
            </p>
          </div>

          {filteredStudents.length === 0 ? (
            <div className="rounded-[24px] border border-white/10 bg-[#121420] p-10 text-center">
              <Users className="mx-auto h-10 w-10 text-slate-500" />
              <h3 className="mt-3 font-display text-base font-bold text-white">
                No Students Found
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                No registered students match the current curriculum, class, or subscription filter.
              </p>
              <button
                type="button"
                onClick={() =>
                  openAddStudentModal(selectedCurriculum?.id, selectedClass?.id)
                }
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <UserPlus className="h-4 w-4" /> Register Student Here
              </button>
            </div>
          ) : (
            <>
              {/* Desktop Student Table */}
              <div className="hidden lg:block overflow-hidden rounded-[24px] border border-white/10 bg-[#121420]">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 bg-[#1A1E30] text-[11px] text-slate-300">
                      <tr>
                        <th className="px-3 py-3 font-semibold whitespace-nowrap">Student</th>
                        <th className="px-3 py-3 font-semibold whitespace-nowrap">Email &amp; ID</th>
                        <th className="px-3 py-3 font-semibold whitespace-nowrap">Board &amp; Class</th>
                        <th className="px-3 py-3 font-semibold whitespace-nowrap">Plan</th>
                        <th className="px-3 py-3 font-semibold whitespace-nowrap">Status</th>
                        <th className="px-3 py-3 font-semibold whitespace-nowrap">Start → Expiry</th>
                        <th className="px-3 py-3 font-semibold whitespace-nowrap">Payment</th>
                        <th className="px-3 py-3 font-semibold text-right whitespace-nowrap">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {paginatedStudents.map((st) => {
                        const sub = st.subscriptionSummary;
                        const matchingSubObj = sub.subscriptionId
                          ? st.subscriptions.find((s) => s.id === sub.subscriptionId) || null
                          : null;
                        return (
                          <tr key={st.id} className="hover:bg-white/[0.03] align-middle">
                            <td className="px-3 py-3 whitespace-nowrap">
                              <div className="flex items-center gap-2.5">
                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-pink-500 to-rose-600 text-xs font-black text-white">
                                  {st.fullName.charAt(0).toUpperCase()}
                                </div>
                                <div>
                                  <p
                                    className="max-w-[130px] truncate font-bold text-white text-[13px]"
                                    title={st.fullName}
                                  >
                                    {st.fullName}
                                  </p>
                                  <span
                                    className={`text-[10px] font-semibold whitespace-nowrap ${
                                      st.isActive ? 'text-emerald-400' : 'text-rose-400'
                                    }`}
                                  >
                                    {st.isActive ? '● Active' : '● Disabled'}
                                  </span>
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-3">
                              <p
                                className="max-w-[165px] truncate text-[11px] text-slate-200"
                                title={st.email}
                              >
                                {st.email}
                              </p>
                              <p className="font-mono text-[10px] text-slate-500 whitespace-nowrap">
                                ID: {st.id.slice(0, 8).toUpperCase()}
                              </p>
                            </td>
                            <td className="px-3 py-3 whitespace-nowrap">
                              <p className="font-semibold text-white">
                                {st.curriculumCode || st.curriculumName || 'Unassigned'}
                              </p>
                              <p className="text-[11px] text-pink-300">
                                {st.className || (st.classNumber ? `Class ${st.classNumber}` : '—')}
                              </p>
                            </td>
                            <td className="px-3 py-3">
                              <p
                                className="max-w-[130px] truncate font-medium text-white"
                                title={sub.planName}
                              >
                                {sub.planName}
                              </p>
                              {sub.isComplimentary && (
                                <span className="text-[10px] text-purple-300 block whitespace-nowrap">
                                  Complimentary
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-3 whitespace-nowrap">
                              {renderStatusBadge(sub.status)}
                            </td>
                            <td className="px-3 py-3 font-mono text-[10px] text-slate-300 whitespace-nowrap">
                              {sub.startsAt && sub.expiresAt ? (
                                <div className="space-y-0.5">
                                  <div>
                                    <span className="text-slate-500 mr-1">Start:</span>
                                    {new Date(sub.startsAt).toLocaleDateString('en-IN')}
                                  </div>
                                  <div className="text-slate-300">
                                    <span className="text-slate-500 mr-1">Exp:</span>
                                    {new Date(sub.expiresAt).toLocaleDateString('en-IN')}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-slate-500">—</span>
                              )}
                            </td>
                            <td className="px-3 py-3 whitespace-nowrap">
                              <span
                                className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${
                                  sub.paymentStatus === 'PAID'
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : sub.paymentStatus === 'COMPLIMENTARY'
                                    ? 'bg-purple-500/15 text-purple-300'
                                    : sub.paymentStatus === 'PENDING'
                                    ? 'bg-sky-500/15 text-sky-300'
                                    : 'bg-white/5 text-slate-400'
                                }`}
                              >
                                {sub.paymentStatus}
                              </span>
                            </td>
                            <td className="px-3 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex flex-col items-end gap-1.5">
                                <div className="flex items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openManageSubModal(
                                        st,
                                        matchingSubObj,
                                        selectedClass?.id || st.selectedClassId || undefined
                                      )
                                    }
                                    className="rounded-lg border border-pink-500/30 bg-pink-500/15 px-2 py-1 text-[11px] font-bold text-pink-300 hover:bg-pink-500/25 cursor-pointer"
                                  >
                                    {sub.hasSubscription ? 'Manage Sub' : '+ Add Sub'}
                                  </button>

                                  {sub.subscriptionId && sub.status === 'ACTIVE' && (
                                    <button
                                      type="button"
                                      title="Extend +30 days"
                                      onClick={() => handleQuickExtend(st, sub.subscriptionId!)}
                                      className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                                    >
                                      +30d
                                    </button>
                                  )}

                                  {sub.subscriptionId && sub.status === 'EXPIRED' && (
                                    <button
                                      type="button"
                                      title="Renew Subscription"
                                      onClick={() => handleQuickRenew(st, sub.subscriptionId!)}
                                      className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2 py-1 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/20 cursor-pointer"
                                    >
                                      Renew
                                    </button>
                                  )}
                                </div>

                                <div className="flex items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    title="View Details"
                                    aria-label={`View details for ${st.fullName}`}
                                    onClick={() => setDetailsStudent(st)}
                                    className="rounded-lg border border-white/10 bg-white/5 p-1 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    title="Edit Student"
                                    aria-label={`Edit ${st.fullName}`}
                                    onClick={() => {
                                      setEditingStudent(st);
                                      setStudentModalOpen(true);
                                    }}
                                    className="rounded-lg border border-white/10 bg-white/5 p-1 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
                                  >
                                    <Edit2 className="h-3.5 w-3.5" />
                                  </button>

                                  {sub.subscriptionId && sub.status === 'ACTIVE' && (
                                    <button
                                      type="button"
                                      title="Revoke Subscription"
                                      aria-label={`Revoke subscription for ${st.fullName}`}
                                      onClick={() => handleRevokeStudentSub(st, sub.subscriptionId!)}
                                      className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-1 text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                                    >
                                      <XCircle className="h-3.5 w-3.5" />
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    title={st.isActive ? 'Deactivate Student' : 'Restore Student'}
                                    aria-label={`${st.isActive ? 'Deactivate' : 'Restore'} ${st.fullName}`}
                                    onClick={() => handleToggleUserStatus(st)}
                                    className="rounded-lg border border-white/10 bg-white/5 p-1 text-slate-300 hover:bg-white/10 cursor-pointer"
                                  >
                                    {st.isActive ? (
                                      <UserMinus className="h-3.5 w-3.5 text-rose-300" />
                                    ) : (
                                      <UserCheck className="h-3.5 w-3.5 text-emerald-300" />
                                    )}
                                  </button>

                                  <button
                                    type="button"
                                    title="Delete Student"
                                    aria-label={`Delete ${st.fullName}`}
                                    onClick={() => handleDeleteUser(st)}
                                    className="rounded-lg border border-rose-500/20 bg-rose-500/10 p-1 text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobile Student Cards */}
              <div className="space-y-3 lg:hidden">
                {paginatedStudents.map((st) => {
                  const sub = st.subscriptionSummary;
                  const matchingSubObj = sub.subscriptionId
                    ? st.subscriptions.find((s) => s.id === sub.subscriptionId) || null
                    : null;
                  return (
                    <div
                      key={st.id}
                      className="rounded-[22px] border border-white/10 bg-[#121420] p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-pink-500 to-rose-600 text-sm font-black text-white">
                            {st.fullName.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="font-bold text-white text-sm truncate">{st.fullName}</h3>
                              <span
                                className={`text-[10px] font-semibold ${
                                  st.isActive ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {st.isActive ? '● Active' : '● Disabled'}
                              </span>
                            </div>
                            <p className="text-xs text-slate-400 truncate">{st.email}</p>
                            <p className="text-[11px] text-pink-300">
                              {st.curriculumCode || 'Curriculum'} · {st.className || `Class ${st.classNumber || '—'}`}
                            </p>
                          </div>
                        </div>
                        <div className="shrink-0">{renderStatusBadge(sub.status)}</div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-[#0B0D14] p-3 text-xs">
                        <div>
                          <span className="text-[10px] text-slate-400 block">Plan</span>
                          <span className="font-semibold text-white">{sub.planName}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">Payment</span>
                          <span className="font-semibold text-slate-200">{sub.paymentStatus}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">Start Date</span>
                          <span className="font-mono text-[11px] text-slate-300">
                            {sub.startsAt ? new Date(sub.startsAt).toLocaleDateString('en-IN') : '—'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">Expiry Date</span>
                          <span className="font-mono text-[11px] text-slate-300">
                            {sub.expiresAt ? new Date(sub.expiresAt).toLocaleDateString('en-IN') : '—'}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            openManageSubModal(
                              st,
                              matchingSubObj,
                              selectedClass?.id || st.selectedClassId || undefined
                            )
                          }
                          className="rounded-lg bg-gradient-to-r from-pink-500 to-rose-600 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                        >
                          {sub.hasSubscription ? 'Manage Sub' : '+ Add Sub'}
                        </button>
                        {sub.subscriptionId && sub.status === 'ACTIVE' && (
                          <button
                            type="button"
                            onClick={() => handleQuickExtend(st, sub.subscriptionId!)}
                            className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 cursor-pointer"
                          >
                            +30d
                          </button>
                        )}
                        {sub.subscriptionId && sub.status === 'EXPIRED' && (
                          <button
                            type="button"
                            onClick={() => handleQuickRenew(st, sub.subscriptionId!)}
                            className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1.5 text-xs font-semibold text-sky-300 cursor-pointer"
                          >
                            Renew
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDetailsStudent(st)}
                          className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                        >
                          Details
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingStudent(st);
                            setStudentModalOpen(true);
                          }}
                          className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                        >
                          Edit
                        </button>
                        {sub.subscriptionId && sub.status === 'ACTIVE' && (
                          <button
                            type="button"
                            onClick={() => handleRevokeStudentSub(st, sub.subscriptionId!)}
                            className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs font-semibold text-amber-300 cursor-pointer"
                          >
                            Revoke
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleToggleUserStatus(st)}
                          className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-slate-300 cursor-pointer"
                        >
                          {st.isActive ? 'Disable' : 'Restore'}
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${st.fullName}`}
                          onClick={() => handleDeleteUser(st)}
                          className="rounded-lg border border-rose-500/20 bg-rose-500/10 p-1.5 text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Pagination Controls */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#121420] px-4 py-3 text-xs">
                  <span className="text-slate-400">
                    Page <strong className="text-white">{page}</strong> of{' '}
                    <strong className="text-white">{totalPages}</strong>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 font-semibold text-white disabled:opacity-40 cursor-pointer"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 font-semibold text-white disabled:opacity-40 cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* VIEW 5: FACULTY MANAGEMENT                                          */}
      {/* =================================================================== */}
      {viewMode === 'faculty' && (
        <div className="space-y-5">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search faculty by name or email..."
              aria-label="Search faculty"
              className="w-full rounded-xl border border-white/15 bg-[#121420] pl-10 pr-4 py-2.5 text-xs text-white placeholder-slate-500 focus:border-pink-500 focus:outline-none"
            />
          </div>

          {facultyUsers.length === 0 ? (
            <div className="rounded-[24px] border border-white/10 bg-[#121420] p-10 text-center">
              <BookOpen className="mx-auto h-10 w-10 text-slate-500" />
              <p className="mt-3 text-sm font-bold text-white">No Faculty Members Found</p>
              <button
                type="button"
                onClick={() => {
                  setEditingFaculty(null);
                  setFacultyModalOpen(true);
                }}
                className="mt-4 rounded-xl bg-pink-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                + Add First Faculty Member
              </button>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {facultyUsers.map((fac) => {
                const assignments = teacherAssignments.filter((a) => a.teacherId === fac.id);
                return (
                  <div
                    key={fac.id}
                    className="flex flex-col justify-between rounded-[24px] border border-white/10 bg-[#121420] p-5 shadow-lg shadow-black/25"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-500/20 border border-sky-500/30 text-sm font-black text-sky-300">
                            {fac.fullName.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <h3 className="font-display text-base font-bold text-white">
                              {fac.fullName}
                            </h3>
                            <p className="text-xs text-slate-400">{fac.email}</p>
                          </div>
                        </div>
                        <span
                          className={`rounded-lg px-2.5 py-1 text-[10px] font-bold ${
                            fac.isActive
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          {fac.isActive ? 'ACTIVE' : 'DISABLED'}
                        </span>
                      </div>

                      <div className="mt-4 rounded-xl border border-white/10 bg-[#0B0D14] p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                          Assigned Classes &amp; Courses ({assignments.length})
                        </p>
                        {assignments.length === 0 ? (
                          <p className="text-xs text-slate-500">No classes assigned yet.</p>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {assignments.map((a) => {
                              const prefixNeeded =
                                a.className &&
                                !a.courseTitle.toLowerCase().includes(a.className.toLowerCase());
                              return (
                                <span
                                  key={a.id}
                                  className="rounded-md border border-pink-500/30 bg-pink-500/10 px-2 py-0.5 text-[11px] font-medium text-pink-200"
                                >
                                  {prefixNeeded ? `${a.className} · ${a.courseTitle}` : a.courseTitle}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-5 flex items-center gap-2 border-t border-white/10 pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingFaculty(fac);
                          setFacultyModalOpen(true);
                        }}
                        className="flex-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
                      >
                        Edit &amp; Assign Classes
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleUserStatus(fac)}
                        className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/10 cursor-pointer"
                      >
                        {fac.isActive ? 'Deactivate' : 'Restore'}
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete faculty ${fac.fullName}`}
                        onClick={() => handleDeleteUser(fac)}
                        className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-2 text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* VIEW 6: ADMINS & RBAC ROLE MANAGEMENT                               */}
      {/* =================================================================== */}
      {viewMode === 'admins' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search administrators by name or email..."
                aria-label="Search admins"
                className="w-full rounded-xl border border-white/15 bg-[#121420] pl-10 pr-4 py-2.5 text-xs text-white placeholder-slate-500 focus:border-pink-500 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowAuditLogs((v) => !v)}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold cursor-pointer ${
                showAuditLogs
                  ? 'border-pink-500 bg-pink-500/15 text-pink-300'
                  : 'border-white/15 bg-[#121420] text-slate-200 hover:bg-white/5'
              }`}
            >
              <Activity className="h-4 w-4" />
              {showAuditLogs ? 'Hide Audit Logs' : `View Audit Logs (${recentLogs.length})`}
            </button>
          </div>

          {/* Admin Cards */}
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {adminUsers.map((adm) => {
              const cat: DirectoryAdminCategory | undefined = adminCategories.find(
                (c) => c.id === adm.adminCategoryId
              );
              const isSuper = adm.roleName === 'super_admin';
              return (
                <div
                  key={adm.id}
                  className="flex flex-col justify-between rounded-[24px] border border-white/10 bg-[#121420] p-5 shadow-lg shadow-black/25"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-11 w-11 items-center justify-center rounded-2xl text-sm font-black ${
                            isSuper
                              ? 'bg-gradient-to-br from-pink-500 to-rose-600 text-white'
                              : 'bg-purple-500/20 border border-purple-500/30 text-purple-300'
                          }`}
                        >
                          {adm.fullName.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <h3 className="font-display text-base font-bold text-white">
                            {adm.fullName}
                          </h3>
                          <p className="text-xs text-slate-400">{adm.email}</p>
                        </div>
                      </div>
                      <span
                        className={`rounded-lg px-2.5 py-1 text-[10px] font-bold ${
                          adm.isActive
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {adm.isActive ? 'ACTIVE' : 'DISABLED'}
                      </span>
                    </div>

                    <div className="mt-4 rounded-xl border border-white/10 bg-[#0B0D14] p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Role Tier
                        </span>
                        <span className="rounded-md bg-pink-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-pink-300">
                          {isSuper ? 'SUPER ADMIN' : cat?.name || 'SCOPED ADMIN'}
                        </span>
                      </div>

                      {isSuper ? (
                        <p className="text-xs text-slate-300">
                          Full unrestricted platform permissions across users, courses, billing, and system settings.
                        </p>
                      ) : cat ? (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {cat.permissions.map((p) => (
                            <span
                              key={p}
                              className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-slate-300"
                            >
                              {p}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400">No RBAC permission group assigned.</p>
                      )}
                    </div>
                  </div>

                  <div className="mt-5 flex items-center gap-2 border-t border-white/10 pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAdmin(adm);
                        setAdminModalOpen(true);
                      }}
                      className="flex-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
                    >
                      Edit Role &amp; Permissions
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleUserStatus(adm)}
                      className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/10 cursor-pointer"
                    >
                      {adm.isActive ? 'Deactivate' : 'Restore'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* RBAC Permission Categories Overview */}
          {adminCategories.length > 0 && (
            <div className="rounded-[24px] border border-white/10 bg-[#121420] p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-bold text-white">
                    RBAC Permission Categories
                  </h3>
                  <p className="text-xs text-slate-400">
                    Scoped administrative permission groups available when creating or editing Admin accounts.
                  </p>
                </div>
                <span className="rounded-lg border border-purple-500/30 bg-purple-500/10 px-2.5 py-1 text-[11px] font-semibold text-purple-300 self-start sm:self-auto">
                  {adminCategories.length} Configured Groups
                </span>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                {adminCategories.map((cat) => {
                  const assignedCount = users.filter(
                    (u) => u.roleName === 'admin' && u.adminCategoryId === cat.id
                  ).length;
                  return (
                    <div
                      key={cat.id}
                      className="rounded-2xl border border-white/10 bg-[#0B0D14] p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="font-display text-sm font-bold text-white">{cat.name}</h4>
                        <span className="rounded-md bg-white/5 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-300 shrink-0">
                          {assignedCount} {assignedCount === 1 ? 'admin' : 'admins'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">{cat.description}</p>
                      <div className="flex flex-wrap gap-1 pt-1">
                        {cat.permissions.map((perm) => (
                          <span
                            key={perm}
                            className="rounded bg-pink-500/10 border border-pink-500/20 px-1.5 py-0.5 font-mono text-[10px] text-pink-200"
                          >
                            {perm}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Audit Logs Drawer */}
          {showAuditLogs && (
            <div className="rounded-[24px] border border-white/10 bg-[#121420] overflow-hidden">
              <div className="border-b border-white/10 px-6 py-4 flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-white">
                  Recent Administrative Audit Logs
                </h3>
                <span className="text-xs text-slate-400">Latest {recentLogs.length} events</span>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-white/10 text-xs">
                {recentLogs.map((log) => (
                  <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 px-6 py-3">
                    <div>
                      <span className="font-mono font-bold text-pink-300">{log.action}</span>
                      <span className="mx-2 text-slate-500">·</span>
                      <span className="text-white font-semibold">{log.actorName}</span>
                      <span className="ml-2 text-slate-400">({log.entityType})</span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-400">
                      {new Date(log.createdAt).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* MODALS                                                              */}
      {/* =================================================================== */}
      <StudentFormModal
        open={studentModalOpen}
        editingStudent={editingStudent}
        defaultCurriculumId={studentDefaultCurr}
        defaultClassId={studentDefaultCls}
        curricula={curricula}
        classes={classes}
        onClose={() => setStudentModalOpen(false)}
        onSuccess={handleActionSuccess}
        onError={(msg) => onNotify('error', msg)}
      />

      <StudentDetailsModal
        open={Boolean(detailsStudent)}
        student={detailsStudent}
        classes={classes}
        plans={plans}
        payments={payments}
        onClose={() => setDetailsStudent(null)}
        onManageSubscription={(st, sub) => openManageSubModal(st, sub)}
        onEditStudent={(st) => {
          setEditingStudent(st);
          setStudentModalOpen(true);
        }}
      />

      <SubscriptionManageModal
        open={subModalOpen}
        student={subModalStudent}
        targetClassId={subModalClassId}
        existingSubscription={subModalExisting}
        classes={classes}
        plans={plans}
        onClose={() => setSubModalOpen(false)}
        onSuccess={handleActionSuccess}
        onError={(msg) => onNotify('error', msg)}
        onRequestConfirm={(d) => setConfirmDialog(d)}
      />

      <FacultyFormModal
        open={facultyModalOpen}
        editingFaculty={editingFaculty}
        courses={courses}
        existingAssignments={teacherAssignments}
        onClose={() => setFacultyModalOpen(false)}
        onSuccess={handleActionSuccess}
        onError={(msg) => onNotify('error', msg)}
      />

      <AdminFormModal
        open={adminModalOpen}
        editingAdmin={editingAdmin}
        adminCategories={adminCategories}
        onClose={() => setAdminModalOpen(false)}
        onSuccess={handleActionSuccess}
        onError={(msg) => onNotify('error', msg)}
      />

      <ConfirmActionModal dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />
    </div>
  );
};
