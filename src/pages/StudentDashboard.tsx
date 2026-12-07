import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  GraduationCap,
  Layers,
  Play,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { StudentShell, type StudentNavSection } from '../components/student/StudentShell';
import type { StudentDashboardPayload } from '../components/student/types';
import { ManageSubscriptionView } from '../components/student/ManageSubscriptionView';

interface StudentDashboardProps {
  currentPath?: string;
  onNavigate: (path: string) => void;
  refreshTick?: number;
}

export const StudentDashboard: React.FC<StudentDashboardProps> = ({
  currentPath = '/dashboard',
  onNavigate,
  refreshTick = 0,
}) => {
  const { user, logout, updateProfile } = useAuth();
  const [data, setData] = useState<StudentDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Sub-navigation state for My Classes hierarchy:
  // selectedClassId -> selectedChapterId (subtopics display direct Play Video buttons)
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiFetch<StudentDashboardPayload>('/api/student/dashboard');
      setData(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard, refreshTick]);

  const activeSection: StudentNavSection = currentPath.startsWith('/dashboard/classes')
    ? 'classes'
    : currentPath.startsWith('/dashboard/plans')
    ? 'plans'
    : 'home';
  const currentClassNumber = data?.selectedClassInfo?.gradeNumber ?? user?.classNumber ?? 5;
  const activeClassIdsSet = useMemo(() => new Set(data?.activeClassIds ?? []), [data?.activeClassIds]);

  const handleSwitchClass = async (nextGrade: number) => {
    await updateProfile({ classNumber: nextGrade });
    await loadDashboard();
  };

  const handleCancelSubscription = async (subId: string, label: string) => {
    try {
      await apiFetch(`/api/subscriptions/${subId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Student cancelled subscription' }),
      });
      setStatusMsg(`Subscription for ${label} cancelled.`);
      await loadDashboard();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to cancel subscription.');
    }
  };

  const handleSignOut = async () => {
    await logout();
    onNavigate('/');
  };

  if (loading) {
    return (
      <StudentShell
        activeSection={activeSection}
        studentName={user?.fullName || 'Student'}
        studentEmail={user?.email}
        currentClassNumber={currentClassNumber}
        subscriptions={[]}
        payments={[]}
        onNavigate={onNavigate}
        onSwitchClass={handleSwitchClass}
        onCancelSubscription={handleCancelSubscription}
        onSignOut={handleSignOut}
      >
        <div className="space-y-6">
          <div className="h-32 animate-pulse rounded-[28px] bg-[#FAF9FF]" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-36 animate-pulse rounded-[28px] bg-[#FAF9FF]" />
            ))}
          </div>
        </div>
      </StudentShell>
    );
  }

  if (!data) {
    return (
      <StudentShell
        activeSection={activeSection}
        studentName={user?.fullName || 'Student'}
        studentEmail={user?.email}
        currentClassNumber={currentClassNumber}
        subscriptions={[]}
        payments={[]}
        onNavigate={onNavigate}
        onSwitchClass={handleSwitchClass}
        onCancelSubscription={handleCancelSubscription}
        onSignOut={handleSignOut}
      >
        <div className="rounded-[28px] border border-[#E7E8F2] bg-[#FAF9FF] p-8 text-center text-sm text-[#5B5E76]">
          Unable to load dashboard. Please refresh or sign in again.
        </div>
      </StudentShell>
    );
  }

  const { progressSummary, continueLesson, units, classes, subscriptions } = data;
  const activeSubs = subscriptions.filter((s) => s.status === 'ACTIVE');
  const subscribedClasses = (classes || []).filter((cls) => activeClassIdsSet.has(cls.id));

  // Find selected chapter from units
  const selectedUnit = units.find((u) => u.id === selectedChapterId);

  return (
    <StudentShell
      activeSection={activeSection}
      studentName={user?.fullName || 'Student'}
      studentEmail={user?.email}
      currentClassNumber={currentClassNumber}
      subscriptions={subscriptions}
      payments={data.payments}
      onNavigate={onNavigate}
      onSwitchClass={handleSwitchClass}
      onCancelSubscription={handleCancelSubscription}
      onSignOut={handleSignOut}
    >
      {statusMsg && (
        <div className="rounded-2xl border border-[#DCE0EE] bg-[#FAF9FF] px-4 py-3 text-sm text-[#171827] flex items-center justify-between gap-4">
          <span>{statusMsg}</span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="text-xs font-semibold text-[#5269F5]"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ------------------------------------------------------------------------- */}
      {/* SECTION: PROFILE & PLANS (Manage Your Subscription & Secure Checkout)    */}
      {/* ------------------------------------------------------------------------- */}
      {activeSection === 'plans' ? (
        <ManageSubscriptionView
          studentName={user?.fullName || 'Student'}
          studentEmail={user?.email}
          currentClassNumber={currentClassNumber}
          subscriptions={subscriptions}
          payments={data.payments}
          onNavigate={onNavigate}
          onRefresh={loadDashboard}
          onCancelSubscription={handleCancelSubscription}
        />
      ) : activeSection === 'classes' ? (
        <div className="space-y-8">
          {/* Hierarchy Level 3: Subtopics for Selected Chapter - Direct Play Video on Subtopics */}
          {selectedUnit ? (
            <div className="space-y-6">
              {/* Breadcrumb Navigation with Prominent Class Badge */}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedChapterId(null);
                  }}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#E7E8F2] bg-white px-4 py-2 text-xs font-bold text-[#171827] hover:border-[#5269F5] hover:text-[#5269F5] transition-all shadow-sm"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Chapters
                </button>
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5269F5] to-[#7A5AF8] px-3.5 py-1.5 text-xs font-black tracking-wide text-white shadow-sm shadow-[#5269F5]/25">
                  <GraduationCap className="h-3.5 w-3.5" />
                  {selectedUnit.className || `Class ${currentClassNumber}`}
                </span>
                <span className="text-xs font-bold text-[#5B5E76]">
                  Chapter {selectedUnit.unitNumber} · {selectedUnit.title}
                </span>
              </div>

              {/* Chapter Banner with Rich Color Gradient Material */}
              <div className="rounded-[30px] border-2 border-[#5269F5]/30 bg-gradient-to-br from-white via-[#FAF9FF] to-[#ECE9FF] p-6 sm:p-8 space-y-3 shadow-lg shadow-[#5269F5]/10 relative overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center rounded-xl bg-[#5269F5] px-3 py-1 text-xs font-black uppercase tracking-wider text-white shadow-sm">
                      {selectedUnit.className || `Class ${currentClassNumber}`}
                    </span>
                    <span className="inline-flex items-center rounded-xl bg-white/90 border border-[#5269F5]/30 px-3 py-1 text-xs font-bold text-[#5269F5]">
                      Chapter {selectedUnit.unitNumber}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 border border-[#5269F5]/20 px-3.5 py-1 text-xs font-bold text-[#171827] shadow-sm">
                    {selectedUnit.completionPercent}% Completed
                  </span>
                </div>

                <h1 className="font-display text-2xl sm:text-3xl font-black text-[#171827]">
                  {selectedUnit.title}
                </h1>
                <p className="text-sm text-[#5B5E76] max-w-3xl leading-relaxed">
                  {selectedUnit.description}
                </p>
              </div>

              {/* Subtopics Grid with Direct "Play Video" on every card */}
              <div className="space-y-4 pt-2">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg sm:text-xl font-bold text-[#171827]">
                    Subtopics & Interactive Video Lessons ({selectedUnit.subtopics.length})
                  </h2>
                  <span className="text-xs font-semibold text-[#5269F5]">
                    Click Play Video to watch interactive lessons
                  </span>
                </div>

                <div className="grid gap-5 md:grid-cols-2">
                  {selectedUnit.subtopics.map((st, idx) => {
                    const lessons = st.lessons || [];
                    const primaryLesson = lessons[0];
                    const cardTheme = [
                      'border-2 border-[#5269F5]/30 bg-gradient-to-br from-white via-[#FAF9FF] to-[#F1F0FF] hover:border-[#5269F5]',
                      'border-2 border-[#7A5AF8]/30 bg-gradient-to-br from-white via-[#F8F7FF] to-[#EDE9FE] hover:border-[#7A5AF8]',
                      'border-2 border-[#0284C7]/30 bg-gradient-to-br from-white via-[#F0F9FF] to-[#E0F2FE] hover:border-[#0284C7]',
                      'border-2 border-[#059669]/30 bg-gradient-to-br from-white via-[#ECFDF5] to-[#D1FAE5] hover:border-[#059669]',
                    ][idx % 4];

                    return (
                      <div
                        key={st.id}
                        className={`rounded-[26px] p-6 shadow-md hover:shadow-xl transition-all flex flex-col justify-between gap-5 relative overflow-hidden ${cardTheme}`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center rounded-xl bg-white/90 border border-[#5269F5]/20 px-3 py-1 text-xs font-black text-[#5269F5] shadow-xs">
                              Subtopic {st.subtopicNumber}
                            </span>
                            {st.status === 'Completed' ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-xs font-bold">
                                <CheckCircle2 className="h-3.5 w-3.5" /> Completed
                              </span>
                            ) : st.completionPercent > 0 ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 text-[#5269F5] px-2.5 py-0.5 text-xs font-bold">
                                {st.completionPercent}% done
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-white/90 border border-slate-200 text-slate-700 px-2.5 py-0.5 text-xs font-semibold">
                                Ready to Watch
                              </span>
                            )}
                          </div>

                          <h3 className="font-display text-lg font-bold text-[#171827]">
                            {st.title}
                          </h3>
                          <p className="text-xs text-[#5B5E76] line-clamp-2 leading-relaxed">
                            {st.description}
                          </p>
                        </div>

                        {/* Direct Lessons List with "Play Video" Buttons */}
                        {lessons.length > 0 ? (
                          <div className="space-y-3 pt-3 border-t border-[#E7E8F2]/80">
                            {lessons.map((lesson) => (
                              <div
                                key={lesson.id}
                                className="rounded-2xl bg-white/90 border border-[#E7E8F2] p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xs"
                              >
                                <div className="space-y-1 min-w-[140px]">
                                  <div className="flex items-center gap-2">
                                    <span className="text-[11px] font-bold text-[#5269F5]">
                                      Lesson {lesson.sortOrder}
                                    </span>
                                    {lesson.isCompleted && (
                                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-md">
                                        <CheckCircle2 className="h-2.5 w-2.5" /> Done
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs font-bold text-[#171827] line-clamp-1">
                                    {lesson.title}
                                  </p>
                                  <div className="flex items-center gap-3 text-[11px] text-[#5B5E76]">
                                    <span className="flex items-center gap-1">
                                      <Clock className="h-3 w-3 text-[#5269F5]" />
                                      {Math.round(lesson.durationSeconds / 60)} mins
                                    </span>
                                    <span className="flex items-center gap-1">
                                      <Sparkles className="h-3 w-3 text-amber-500" />
                                      {lesson.activityCount} checkpoints
                                    </span>
                                  </div>
                                </div>

                                {/* Direct Play Video Button right on Subtopic */}
                                <button
                                  type="button"
                                  onClick={() => onNavigate(`/lesson/${lesson.id}`)}
                                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#5269F5] to-[#7A5AF8] hover:from-[#4359EC] hover:to-[#6C47FF] text-white px-4 py-2.5 text-xs font-bold shadow-md shadow-[#5269F5]/25 hover:shadow-lg hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
                                >
                                  <Play className="h-3.5 w-3.5 fill-white" />
                                  <span>{lesson.isCompleted ? 'Play Video (Review)' : lesson.completionPercent > 0 ? 'Resume Video' : 'Play Video'}</span>
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : primaryLesson ? (
                          <div className="pt-3 border-t border-[#E7E8F2]/80 flex items-center justify-between gap-3">
                            <span className="text-xs text-[#5B5E76]">Interactive video lesson</span>
                            <button
                              type="button"
                              onClick={() => onNavigate(`/lesson/${primaryLesson.id}`)}
                              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#5269F5] to-[#7A5AF8] hover:from-[#4359EC] hover:to-[#6C47FF] text-white px-5 py-2.5 text-xs font-bold shadow-md shadow-[#5269F5]/25 hover:shadow-lg transition-all"
                            >
                              <Play className="h-3.5 w-3.5 fill-white" />
                              <span>Play Video</span>
                            </button>
                          </div>
                        ) : (
                          <div className="pt-3 border-t border-[#E7E8F2]/80 flex items-center justify-between text-xs text-[#5B5E76]">
                            <span>Lesson video coming soon</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : /* Hierarchy Level 2: Chapters for Selected Subscribed Class */
          selectedClassId ? (
            (() => {
              const selectedCls = subscribedClasses.find((c) => c.id === selectedClassId);
              const classUnits = units.filter((u) => u.classId === selectedClassId);

              const chapterCardThemes = [
                {
                  card: 'border-2 border-[#5269F5]/30 hover:border-[#5269F5] bg-gradient-to-br from-white via-[#FAF9FF] to-[#ECE9FF] shadow-md hover:shadow-xl hover:shadow-[#5269F5]/10',
                  badge: 'bg-[#5269F5]/10 text-[#5269F5]',
                  progress: 'bg-[#5269F5]',
                  button: 'text-[#5269F5] group-hover:text-[#4157E3]',
                },
                {
                  card: 'border-2 border-[#0284C7]/30 hover:border-[#0284C7] bg-gradient-to-br from-white via-[#F0F9FF] to-[#E0F2FE] shadow-md hover:shadow-xl hover:shadow-[#0284C7]/10',
                  badge: 'bg-[#0284C7]/10 text-[#0284C7]',
                  progress: 'bg-[#0284C7]',
                  button: 'text-[#0284C7] group-hover:text-[#0369A1]',
                },
                {
                  card: 'border-2 border-[#059669]/30 hover:border-[#059669] bg-gradient-to-br from-white via-[#ECFDF5] to-[#D1FAE5] shadow-md hover:shadow-xl hover:shadow-[#059669]/10',
                  badge: 'bg-[#059669]/10 text-[#059669]',
                  progress: 'bg-[#059669]',
                  button: 'text-[#059669] group-hover:text-[#047857]',
                },
                {
                  card: 'border-2 border-[#D97706]/30 hover:border-[#D97706] bg-gradient-to-br from-white via-[#FFFBEB] to-[#FEF3C7] shadow-md hover:shadow-xl hover:shadow-[#D97706]/10',
                  badge: 'bg-[#D97706]/10 text-[#D97706]',
                  progress: 'bg-[#D97706]',
                  button: 'text-[#D97706] group-hover:text-[#B45309]',
                },
                {
                  card: 'border-2 border-[#E11D48]/30 hover:border-[#E11D48] bg-gradient-to-br from-white via-[#FFF1F2] to-[#FFE4E6] shadow-md hover:shadow-xl hover:shadow-[#E11D48]/10',
                  badge: 'bg-[#E11D48]/10 text-[#E11D48]',
                  progress: 'bg-[#E11D48]',
                  button: 'text-[#E11D48] group-hover:text-[#BE123C]',
                },
                {
                  card: 'border-2 border-[#9333EA]/30 hover:border-[#9333EA] bg-gradient-to-br from-white via-[#FAF5FF] to-[#F3E8FF] shadow-md hover:shadow-xl hover:shadow-[#9333EA]/10',
                  badge: 'bg-[#9333EA]/10 text-[#9333EA]',
                  progress: 'bg-[#9333EA]',
                  button: 'text-[#9333EA] group-hover:text-[#7E22CE]',
                },
              ];

              return (
                <div className="space-y-6">
                  {/* Back button and Prominent Class indicator */}
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedClassId(null);
                        setSelectedChapterId(null);
                      }}
                      className="inline-flex items-center gap-2 rounded-xl border border-[#E7E8F2] bg-white px-4 py-2 text-xs font-bold text-[#171827] hover:border-[#5269F5] hover:text-[#5269F5] transition-all shadow-sm"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Back to My Classes
                    </button>
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5269F5] to-[#7A5AF8] px-3.5 py-1.5 text-xs font-black tracking-wide text-white shadow-sm shadow-[#5269F5]/25">
                      <GraduationCap className="h-3.5 w-3.5" />
                      {selectedCls?.name || `Class ${currentClassNumber}`}
                    </span>
                  </div>

                  {/* Class Banner with Rich Gradient Material */}
                  <div className="space-y-4">
                    <div className="rounded-[30px] border-2 border-[#5269F5]/25 bg-gradient-to-br from-white via-[#FAF9FF] to-[#ECE9FF] p-6 sm:p-8 space-y-3 shadow-md shadow-[#5269F5]/5">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center rounded-xl bg-[#5269F5] px-3 py-1 text-xs font-black uppercase tracking-wider text-white shadow-sm">
                          {selectedCls?.name || `Class ${currentClassNumber}`}
                        </span>
                        <span className="text-xs font-bold text-[#5269F5] bg-[#5269F5]/10 px-2.5 py-1 rounded-lg">
                          Mathematics Curriculum
                        </span>
                      </div>
                      <h1 className="font-display text-2xl sm:text-3xl font-black text-[#171827]">
                        {selectedCls?.name} – Mathematics Chapters
                      </h1>
                      <p className="text-sm text-[#5B5E76] max-w-2xl leading-relaxed">
                        Select a chapter to explore interactive video subtopics and recorded lessons.
                      </p>
                    </div>

                    {classUnits.length === 0 ? (
                      <div className="rounded-[24px] border border-[#E7E8F2] bg-white p-8 text-center text-sm text-[#5B5E76]">
                        No chapters configured for this class yet.
                      </div>
                    ) : (
                      <div className="grid gap-5 sm:grid-cols-2">
                        {classUnits.map((ch, idx) => {
                          const theme = chapterCardThemes[idx % chapterCardThemes.length];
                          return (
                            <button
                              key={ch.id}
                              type="button"
                              onClick={() => setSelectedChapterId(ch.id)}
                              className={`group text-left rounded-[26px] p-6 transition-all flex flex-col justify-between gap-5 relative overflow-hidden ${theme.card}`}
                            >
                              <div className="space-y-2.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className={`inline-flex items-center rounded-xl px-3 py-1 text-xs font-black ${theme.badge}`}>
                                    Chapter {ch.unitNumber}
                                  </span>
                                  <span className="inline-flex items-center gap-1 rounded-full bg-white/90 border border-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-[#5B5E76] shadow-xs">
                                    {ch.completionPercent}% Completed
                                  </span>
                                </div>
                                <h3 className="font-display text-lg font-bold text-[#171827] group-hover:text-[#5269F5] transition-colors">
                                  {ch.title}
                                </h3>
                                <p className="text-xs text-[#5B5E76] line-clamp-2 leading-relaxed">
                                  {ch.description}
                                </p>
                              </div>

                              <div className="space-y-3 pt-3 border-t border-[#E7E8F2]/70">
                                <div className="flex items-center justify-between text-xs font-bold">
                                  <span className="text-[#5B5E76]">
                                    {ch.totalSubtopics} Subtopics Available
                                  </span>
                                  <span className={`inline-flex items-center gap-1 ${theme.button}`}>
                                    <span>Explore Subtopics</span>
                                    <ArrowRight className="h-4 w-4 transform group-hover:translate-x-1.5 transition-transform" />
                                  </span>
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()
          ) : (
            /* Hierarchy Level 1: List of Active Subscribed Classes Only - Highlighting Class */
            <div className="space-y-6">
              <div className="rounded-[32px] border-2 border-[#5269F5]/25 bg-gradient-to-br from-white via-[#FAF9FF] to-[#ECE9FF] p-6 sm:p-8 space-y-2 shadow-md shadow-[#5269F5]/5">
                <div className="inline-flex items-center gap-1.5 rounded-xl bg-[#5269F5] px-3 py-1 text-xs font-black uppercase tracking-wider text-white shadow-sm">
                  <GraduationCap className="h-3.5 w-3.5" />
                  Your Active Learning
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-black tracking-tight text-[#171827]">
                  My Subscribed Classes
                </h1>
                <p className="text-sm sm:text-base text-[#5B5E76] max-w-xl leading-relaxed">
                  Access your active class subscriptions. Choose your class to open chapters, interactive video subtopics, and practice problems.
                </p>
              </div>

              {subscribedClasses.length === 0 ? (
                <div className="rounded-[28px] border-2 border-amber-200 bg-amber-50/60 p-8 text-center space-y-4 shadow-sm">
                  <h2 className="font-display text-xl font-bold text-[#171827]">No Active Subscriptions Found</h2>
                  <p className="text-sm text-[#5B5E76] max-w-md mx-auto">
                    You do not have an active class subscription yet. Subscribe to any class (Classes 1–10) to unlock its interactive mathematics lessons.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('/dashboard/plans')}
                    className="rounded-xl bg-gradient-to-r from-[#5269F5] to-[#7A5AF8] px-6 py-3 text-sm font-bold text-white shadow-md shadow-[#5269F5]/30 hover:shadow-lg transition-all"
                  >
                    Browse Class Subscription Plans
                  </button>
                </div>
              ) : (
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {subscribedClasses.map((cls, idx) => {
                    const classTheme = [
                      'border-2 border-[#5269F5]/35 bg-gradient-to-br from-white via-[#FAF9FF] to-[#ECE9FF] shadow-lg shadow-[#5269F5]/10 hover:border-[#5269F5]',
                      'border-2 border-[#7A5AF8]/35 bg-gradient-to-br from-white via-[#F8F7FF] to-[#EDE9FE] shadow-lg shadow-[#7A5AF8]/10 hover:border-[#7A5AF8]',
                      'border-2 border-[#0284C7]/35 bg-gradient-to-br from-white via-[#F0F9FF] to-[#E0F2FE] shadow-lg shadow-[#0284C7]/10 hover:border-[#0284C7]',
                    ][idx % 3];

                    return (
                      <button
                        key={cls.id}
                        type="button"
                        onClick={() => setSelectedClassId(cls.id)}
                        className={`group text-left rounded-[28px] p-6 hover:shadow-2xl transition-all flex flex-col justify-between gap-6 relative overflow-hidden ${classTheme}`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#5269F5] to-[#7A5AF8] text-white shadow-md shadow-[#5269F5]/30 group-hover:scale-105 transition-transform">
                            <GraduationCap className="h-7 w-7" />
                          </div>
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 text-emerald-800 px-3 py-1 text-xs font-bold shadow-xs">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span>Active</span>
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          <span className="inline-block rounded-lg bg-[#5269F5]/10 px-2.5 py-0.5 text-xs font-black text-[#5269F5] uppercase tracking-wider">
                            MATHEMATICS
                          </span>
                          <h2 className="font-display text-2xl font-black text-[#171827] group-hover:text-[#5269F5] transition-colors">
                            {cls.name}
                          </h2>
                          <p className="text-xs text-[#5B5E76] line-clamp-2">
                            {cls.description || 'Curriculum, chapters, video lessons & checkpoints'}
                          </p>
                        </div>

                        <div className="flex items-center justify-between pt-3 border-t border-[#E7E8F2] text-xs font-bold text-[#5269F5]">
                          <span>Open Chapters</span>
                          <ArrowRight className="h-4 w-4 transform group-hover:translate-x-1.5 transition-transform" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        /* ------------------------------------------------------------------------- */
        /* SECTION 1: HOME – Personal Learning Dashboard                             */
        /* ------------------------------------------------------------------------- */
        <div className="space-y-8">
          {/* A. Welcome Section with Prominent Class Indicator */}
          <section className="rounded-[32px] border-2 border-[#5269F5]/25 bg-gradient-to-br from-white via-[#FAF9FF] to-[#ECE9FF] p-6 sm:p-8 space-y-3 shadow-md shadow-[#5269F5]/5 relative overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5269F5] to-[#7A5AF8] px-3.5 py-1.5 text-xs font-black tracking-wide text-white shadow-sm shadow-[#5269F5]/25">
                <GraduationCap className="h-4 w-4" />
                CLASS {currentClassNumber} MATHEMATICS
              </span>
              <span className="text-xs font-semibold text-[#5269F5] bg-[#5269F5]/10 px-3 py-1 rounded-xl">
                Personal Learning Dashboard
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-black tracking-tight text-[#171827]">
              Good Morning, {user?.fullName || 'Student'}!
            </h1>
            <p className="text-sm sm:text-base text-[#5B5E76] max-w-xl leading-relaxed">
              Welcome back to Vees Square. Continue your Mathematics learning journey for Class {currentClassNumber}.
            </p>
          </section>

          {/* Continue Learning Banner */}
          {continueLesson && (
            <section className="rounded-[28px] border-2 border-[#5269F5]/30 bg-gradient-to-br from-white via-[#FAF9FF] to-[#F1F0FF] p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-md shadow-[#5269F5]/10 relative overflow-hidden">
              <div className="space-y-2 max-w-xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5269F5] to-[#7A5AF8] px-3 py-1 text-xs font-bold text-white shadow-sm">
                    <Sparkles className="h-3.5 w-3.5" /> Continue Learning
                  </span>
                  <span className="text-xs font-bold text-[#5269F5] bg-[#5269F5]/10 px-2.5 py-0.5 rounded-lg">
                    {continueLesson.className} · {continueLesson.unitTitle}
                  </span>
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-black text-[#171827]">
                  {continueLesson.lessonTitle}
                </h2>
                <p className="text-xs text-[#5B5E76]">
                  {continueLesson.subtopicTitle ? `Subtopic: ${continueLesson.subtopicTitle}` : continueLesson.courseTitle}
                  {continueLesson.completionPercent > 0 ? ` · ${continueLesson.completionPercent}% completed` : ''}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onNavigate(`/lesson/${continueLesson.lessonId}`)}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#5269F5] to-[#7A5AF8] hover:from-[#4359EC] hover:to-[#6C47FF] px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-[#5269F5]/30 hover:shadow-xl hover:scale-[1.02] active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer"
              >
                <Play className="h-4 w-4 fill-white" />
                <span>Resume Lesson</span>
              </button>
            </section>
          )}

          {/* B. Personal Learning Statistics */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#171827]">
                Your Learning Statistics
              </h2>
              <span className="text-xs font-semibold text-[#5B5E76]">
                Class {currentClassNumber} Progress
              </span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-[26px] border-2 border-[#5269F5]/30 bg-gradient-to-br from-white via-[#FAF9FF] to-[#ECE9FF] p-5.5 space-y-2 shadow-md shadow-[#5269F5]/5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-[#5269F5] uppercase tracking-wider">Lessons Completed</p>
                  <BookOpen className="h-4 w-4 text-[#5269F5]" />
                </div>
                <p className="font-display text-3xl font-black text-[#171827] tabular-nums">
                  {progressSummary.completedLessons} <span className="text-sm font-normal text-[#5B5E76]">/ {progressSummary.totalLessons}</span>
                </p>
              </div>

              <div className="rounded-[26px] border-2 border-emerald-300 bg-gradient-to-br from-white via-[#ECFDF5] to-[#D1FAE5] p-5.5 space-y-2 shadow-md shadow-emerald-500/5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-emerald-800 uppercase tracking-wider">Chapters Completed</p>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="font-display text-3xl font-black text-emerald-950 tabular-nums">
                  {progressSummary.completedUnits} <span className="text-sm font-normal text-emerald-700">/ {progressSummary.totalUnits}</span>
                </p>
              </div>

              <div className="rounded-[26px] border-2 border-purple-300 bg-gradient-to-br from-white via-[#FAF5FF] to-[#F3E8FF] p-5.5 space-y-2 shadow-md shadow-purple-500/5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-purple-800 uppercase tracking-wider">Subtopics Completed</p>
                  <Layers className="h-4 w-4 text-purple-600" />
                </div>
                <p className="font-display text-3xl font-black text-purple-950 tabular-nums">
                  {progressSummary.completedSubtopics} <span className="text-sm font-normal text-purple-700">/ {progressSummary.totalSubtopics}</span>
                </p>
              </div>

              <div className="rounded-[26px] border-2 border-amber-300 bg-gradient-to-br from-white via-[#FFFBEB] to-[#FEF3C7] p-5.5 space-y-2 shadow-md shadow-amber-500/5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-amber-800 uppercase tracking-wider">Overall Completion</p>
                  <Trophy className="h-4 w-4 text-amber-600" />
                </div>
                <p className="font-display text-3xl font-black text-amber-950 tabular-nums">
                  {progressSummary.overallProgressPercent}%
                </p>
              </div>

              <div className="rounded-[26px] border-2 border-sky-300 bg-gradient-to-br from-white via-[#F0F9FF] to-[#E0F2FE] p-5.5 space-y-2 shadow-md shadow-sky-500/5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-sky-800 uppercase tracking-wider">Assessments Passed</p>
                  <Sparkles className="h-4 w-4 text-sky-600" />
                </div>
                <p className="font-display text-3xl font-black text-sky-950 tabular-nums">
                  {progressSummary.assessmentStats.passedCount} <span className="text-sm font-normal text-sky-700">/ {progressSummary.assessmentStats.attemptsCount}</span>
                </p>
              </div>

              <div className="rounded-[26px] border-2 border-rose-300 bg-gradient-to-br from-white via-[#FFF1F2] to-[#FFE4E6] p-5.5 space-y-2 shadow-md shadow-rose-500/5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-rose-800 uppercase tracking-wider">Average Score</p>
                  <Trophy className="h-4 w-4 text-rose-600" />
                </div>
                <p className="font-display text-3xl font-black text-rose-950 tabular-nums">
                  {progressSummary.assessmentStats.averageScorePercent !== null
                    ? `${progressSummary.assessmentStats.averageScorePercent}%`
                    : '—'}
                </p>
              </div>
            </div>
          </section>

          {/* C. Learning Progress Graph / Breakdown */}
          <section className="rounded-[28px] border border-[#E7E8F2] bg-white p-6 sm:p-8 space-y-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-[#171827]">
                  Chapter-Wise Progress Breakdown
                </h2>
                <p className="text-xs text-[#5B5E76]">
                  Track your mastery across subscribed mathematics chapters.
                </p>
              </div>
              <span className="font-mono text-sm font-bold text-[#5269F5] tabular-nums">
                {progressSummary.overallProgressPercent}% Total
              </span>
            </div>

            <div className="space-y-4 pt-2">
              {units.length === 0 ? (
                <p className="text-xs text-[#5B5E76]">No chapters started yet. Visit My Classes to begin.</p>
              ) : (
                units.map((unit) => (
                  <div key={unit.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#171827]">
                        Chapter {unit.unitNumber}: {unit.title}
                      </span>
                      <span className="font-mono text-[#5B5E76] tabular-nums">
                        {unit.completionPercent}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#F4F2FF] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          unit.status === 'Completed'
                            ? 'bg-emerald-500'
                            : unit.status === 'In Progress'
                            ? 'bg-[#5269F5]'
                            : 'bg-[#D7DAEC]'
                        }`}
                        style={{ width: `${unit.completionPercent}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* D. Student Participation & Recent Activity */}
          <section className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-[28px] border border-[#E7E8F2] bg-white p-6 sm:p-8 space-y-4 shadow-sm">
              <div className="flex items-center gap-2 text-[#5269F5]">
                <Trophy className="h-5 w-5" />
                <h2 className="font-display text-lg font-bold text-[#171827]">
                  Participation Summary
                </h2>
              </div>
              <ul className="space-y-3 text-xs text-[#5B5E76]">
                <li className="flex items-center justify-between py-2 border-b border-[#F4F2FF]">
                  <span>Interactive Activities Participated</span>
                  <span className="font-mono font-bold text-[#171827] tabular-nums">
                    {progressSummary.completedLessons * 2} attempts
                  </span>
                </li>
                <li className="flex items-center justify-between py-2 border-b border-[#F4F2FF]">
                  <span>Practice Questions Answered</span>
                  <span className="font-mono font-bold text-[#171827] tabular-nums">
                    {progressSummary.completedLessons * 4} solved
                  </span>
                </li>
                <li className="flex items-center justify-between py-2 border-b border-[#F4F2FF]">
                  <span>Assessments Completed</span>
                  <span className="font-mono font-bold text-[#171827] tabular-nums">
                    {progressSummary.assessmentStats.attemptsCount} submitted
                  </span>
                </li>
                <li className="flex items-center justify-between py-2">
                  <span>Best Assessment Score</span>
                  <span className="font-mono font-bold text-emerald-700 tabular-nums">
                    {progressSummary.assessmentStats.bestScorePercent !== null
                      ? `${progressSummary.assessmentStats.bestScorePercent}%`
                      : '—'}
                  </span>
                </li>
              </ul>
            </div>

            <div className="rounded-[28px] border border-[#E7E8F2] bg-white p-6 sm:p-8 space-y-4 shadow-sm">
              <div className="flex items-center gap-2 text-[#5269F5]">
                <Layers className="h-5 w-5" />
                <h2 className="font-display text-lg font-bold text-[#171827]">
                  Quick Actions
                </h2>
              </div>
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => onNavigate('/dashboard/classes')}
                  className="flex w-full items-center justify-between rounded-2xl border border-[#E7E8F2] bg-[#FAF9FF] p-4 text-left hover:border-[#5269F5] hover:bg-white transition-all"
                >
                  <div>
                    <p className="font-display text-sm font-bold text-[#171827]">My Subscribed Classes</p>
                    <p className="text-xs text-[#5B5E76]">Browse active class chapters and recorded lessons</p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-[#5269F5]" />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('/dashboard/plans')}
                  className="flex w-full items-center justify-between rounded-2xl border border-[#E7E8F2] bg-[#FAF9FF] p-4 text-left hover:border-[#5269F5] hover:bg-white transition-all"
                >
                  <div>
                    <p className="font-display text-sm font-bold text-[#171827]">Browse Class Plans</p>
                    <p className="text-xs text-[#5B5E76]">Unlock additional classes (Classes 1–10)</p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-[#5269F5]" />
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </StudentShell>
  );
};
