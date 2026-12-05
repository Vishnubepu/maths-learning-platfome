import React, { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, LogOut, Users } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export const TeacherPortal: React.FC<{ onNavigate: (p: string) => void }> = ({ onNavigate }) => {
  const { user, logout } = useAuth();
  const [data, setData] = useState<{
    assignedCourses: Array<{ id: string; slug: string; title: string; description: string }>;
    students: Array<{ id: string; fullName: string; email: string; classNumber: number | null }>;
  } | null>(null);

  useEffect(() => {
    apiFetch<{
      assignedCourses: Array<{ id: string; slug: string; title: string; description: string }>;
      students: Array<{ id: string; fullName: string; email: string; classNumber: number | null }>;
    }>('/api/teacher/workspace')
      .then(setData)
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <span className="font-display text-lg font-extrabold text-[#0B1538]">
            Vees Square · Teacher Workspace
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/admin')}
              className="rounded-lg bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white"
            >
              Open Lesson & Activity Studio
            </button>
            <button
              type="button"
              onClick={() => void logout().then(() => onNavigate('/'))}
              className="rounded-lg border border-slate-200 p-2 text-slate-600"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h1 className="font-display text-2xl font-extrabold text-[#0B1538]">
            Welcome, {user?.fullName}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            View your assigned courses, monitor student progress, and author interactive checkpoints.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-[#0B1538] flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[#2563EB]" />
              Assigned Courses
            </h2>
            {data?.assignedCourses.map((c) => (
              <div key={c.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                <div>
                  <p className="text-sm font-semibold text-[#0B1538]">{c.title}</p>
                  <p className="text-xs text-slate-500 line-clamp-1">{c.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(`/courses/${c.slug}`)}
                  className="text-xs font-semibold text-[#2563EB] inline-flex items-center gap-1"
                >
                  Open <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-[#0B1538] flex items-center gap-2">
              <Users className="h-4 w-4 text-[#2563EB]" />
              Students
            </h2>
            {data?.students.map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-xs">
                <span className="font-semibold text-[#0B1538]">{s.fullName}</span>
                <span className="font-mono text-slate-500">
                  {s.classNumber ? `Class ${s.classNumber}` : '—'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
};

interface ChildSubscriptionRow {
  id: string;
  classId: string | null;
  status: string;
  billingInterval: string;
  isTrial: boolean;
  expiresAt: string;
  classInfo: { gradeNumber: number; name: string } | null;
  plan: { name: string } | null;
}

export const ParentPortal: React.FC<{ onNavigate: (p: string) => void; refreshTick?: number }> = ({
  onNavigate,
  refreshTick = 0,
}) => {
  const { user, logout } = useAuth();
  const [children, setChildren] = useState<
    Array<{
      profile: { id: string; fullName: string; classNumber: number | null };
      xp: { totalXp: number; currentLevel: number; streakDays: number; weeklyCompletedMinutes: number; weeklyGoalMinutes: number };
      completedLessons: number;
      inProgressLessons: number;
      totalAnswers: number;
      accuracyPercent: number;
      subscriptions: ChildSubscriptionRow[];
    }>
  >([]);

  useEffect(() => {
    apiFetch<{ children: typeof children }>('/api/parent/children')
      .then((res) => setChildren(res.children || []))
      .catch(() => {});
  }, [refreshTick]);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <span className="font-display text-lg font-extrabold text-[#0B1538]">
            Vees Square · Parent Progress Portal
          </span>
          <button
            type="button"
            onClick={() => void logout().then(() => onNavigate('/'))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h1 className="font-display text-2xl font-extrabold text-[#0B1538]">
            Welcome, {user?.fullName}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track your linked child’s interactive mathematics progress, accuracy, and class-wise subscriptions.
          </p>
        </div>

        {children.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
            No linked student accounts found yet.
          </div>
        ) : (
          <div className="grid gap-6">
            {children.map((child) => {
              const targetGrade = child.profile.classNumber || 6;
              return (
                <div key={child.profile.id} className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="font-display text-xl font-bold text-[#0B1538]">
                        {child.profile.fullName}
                      </h2>
                      <p className="text-xs text-slate-500">
                        Class {targetGrade} · Level {child.xp.currentLevel}
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="font-mono text-lg font-bold text-[#2563EB] tabular-nums">
                        {child.xp.totalXp} XP
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate(`/subscriptions?class=${targetGrade}&studentId=${child.profile.id}`)
                        }
                        className="rounded-lg bg-[#5269F5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4157E3]"
                      >
                        Subscribe / Renew Class
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-4">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                      <p className="text-xs text-slate-500">Completed Lessons</p>
                      <p className="mt-1 font-mono text-xl font-bold text-[#0B1538] tabular-nums">
                        {child.completedLessons}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                      <p className="text-xs text-slate-500">Checkpoint Accuracy</p>
                      <p className="mt-1 font-mono text-xl font-bold text-[#0B1538] tabular-nums">
                        {child.accuracyPercent}%
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                      <p className="text-xs text-slate-500">Learning Streak</p>
                      <p className="mt-1 font-mono text-xl font-bold text-[#0B1538] tabular-nums">
                        {child.xp.streakDays} days
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                      <p className="text-xs text-slate-500">Weekly Minutes</p>
                      <p className="mt-1 font-mono text-xl font-bold text-[#0B1538] tabular-nums">
                        {child.xp.weeklyCompletedMinutes}/{child.xp.weeklyGoalMinutes}
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-slate-100 pt-4 space-y-2">
                    <p className="text-xs font-semibold text-slate-700">Class Subscriptions</p>
                    {child.subscriptions.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No active class subscriptions yet for {child.profile.fullName}.
                      </p>
                    ) : (
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {child.subscriptions.map((sub) => (
                          <div
                            key={sub.id}
                            className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                          >
                            <div>
                              <p className="font-semibold text-[#0B1538]">
                                {sub.classInfo?.name || sub.plan?.name || 'Class Plan'}
                              </p>
                              <p className="font-mono text-slate-500 tabular-nums">
                                Valid until {new Date(sub.expiresAt).toLocaleDateString('en-IN')}
                              </p>
                            </div>
                            <span
                              className={`font-semibold ${
                                sub.status === 'ACTIVE' ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {sub.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};
