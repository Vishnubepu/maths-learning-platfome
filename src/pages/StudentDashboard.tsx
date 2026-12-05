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
  // selectedClassId -> selectedChapterId -> selectedSubtopicId
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(null);
  const [selectedSubtopicId, setSelectedSubtopicId] = useState<string | null>(null);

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

  // Find selected chapter, subtopic, etc. from units
  const selectedUnit = units.find((u) => u.id === selectedChapterId);
  const selectedSubtopic = selectedUnit?.subtopics.find((st) => st.id === selectedSubtopicId);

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
          {/* Hierarchy Level 4: Recorded Classes / Lessons for Selected Subtopic */}
          {selectedSubtopic && selectedUnit ? (
            <div className="space-y-6">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedSubtopicId(null)}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#E7E8F2] bg-white px-3.5 py-2 text-xs font-semibold text-[#171827] hover:border-[#5269F5] hover:text-[#5269F5] transition-colors"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Subtopics
                </button>
                <span className="text-xs text-[#5B5E76]">
                  {selectedUnit.className} · {selectedUnit.title} · Subtopic {selectedSubtopic.subtopicNumber}
                </span>
              </div>

              <div className="rounded-[28px] border border-[#E7E8F2] bg-white p-6 sm:p-8 space-y-4">
                <div>
                  <span className="text-xs font-semibold text-[#5269F5]">Subtopic {selectedSubtopic.subtopicNumber}</span>
                  <h1 className="font-display text-2xl font-bold text-[#171827] mt-0.5">
                    {selectedSubtopic.title}
                  </h1>
                  <p className="text-sm text-[#5B5E76] mt-1">{selectedSubtopic.description}</p>
                </div>

                <div className="space-y-3 pt-2">
                  <h2 className="font-display text-lg font-bold text-[#171827]">
                    Recorded Classes & Lessons ({selectedSubtopic.lessons.length})
                  </h2>
                  <div className="space-y-3">
                    {selectedSubtopic.lessons.map((lesson) => (
                      <div
                        key={lesson.id}
                        className="rounded-2xl border border-[#E7E8F2] bg-[#FAF9FF] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-[#5269F5]">
                              Lesson {lesson.sortOrder}
                            </span>
                            {lesson.isCompleted ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                                <CheckCircle2 className="h-3 w-3" /> Completed
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                                {lesson.completionPercent}% done
                              </span>
                            )}
                          </div>
                          <h3 className="font-display text-base font-bold text-[#171827]">
                            {lesson.title}
                          </h3>
                          <p className="text-xs text-[#5B5E76] flex items-center gap-3">
                            <span className="flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" /> {Math.round(lesson.durationSeconds / 60)} mins
                            </span>
                            <span>{lesson.activityCount} interactive checkpoints</span>
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => onNavigate(`/lesson/${lesson.id}`)}
                          className="inline-flex items-center gap-2 rounded-xl bg-[#5269F5] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#4157E3] transition-colors shadow-sm"
                        >
                          <Play className="h-4 w-4 fill-white" />
                          <span>{lesson.isCompleted ? 'Review Lesson' : lesson.completionPercent > 0 ? 'Resume Lesson' : 'Start Lesson'}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : /* Hierarchy Level 3: Subtopics for Selected Chapter */
          selectedUnit ? (
            <div className="space-y-6">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedChapterId(null)}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#E7E8F2] bg-white px-3.5 py-2 text-xs font-semibold text-[#171827] hover:border-[#5269F5] hover:text-[#5269F5] transition-colors"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Chapters
                </button>
                <span className="text-xs text-[#5B5E76]">
                  {selectedUnit.className} · Unit {selectedUnit.unitNumber}
                </span>
              </div>

              <div className="rounded-[28px] border border-[#E7E8F2] bg-white p-6 sm:p-8 space-y-4">
                <div>
                  <span className="text-xs font-semibold text-[#5269F5]">Chapter {selectedUnit.unitNumber}</span>
                  <h1 className="font-display text-2xl font-bold text-[#171827] mt-0.5">
                    {selectedUnit.title}
                  </h1>
                  <p className="text-sm text-[#5B5E76] mt-1">{selectedUnit.description}</p>
                </div>

                <div className="space-y-3 pt-2">
                  <h2 className="font-display text-lg font-bold text-[#171827]">
                    Subtopics ({selectedUnit.subtopics.length})
                  </h2>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {selectedUnit.subtopics.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setSelectedSubtopicId(st.id)}
                        className="group text-left rounded-2xl border border-[#E7E8F2] bg-[#FAF9FF] p-5 hover:border-[#5269F5] hover:bg-white transition-all flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-[#5269F5]">
                              Subtopic {st.subtopicNumber}
                            </span>
                            <span className="text-xs font-semibold text-[#5B5E76]">
                              {st.completedLessons} / {st.totalLessons} lessons
                            </span>
                          </div>
                          <h3 className="font-display text-base font-bold text-[#171827] group-hover:text-[#5269F5] transition-colors">
                            {st.title}
                          </h3>
                          <p className="text-xs text-[#5B5E76] line-clamp-2">{st.description}</p>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-[#E7E8F2] text-xs font-semibold text-[#5269F5]">
                          <span>Open Subtopic</span>
                          <ArrowRight className="h-4 w-4 transform group-hover:translate-x-1 transition-transform" />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : /* Hierarchy Level 2: Chapters for Selected Subscribed Class */
          selectedClassId ? (
            (() => {
              const selectedCls = subscribedClasses.find((c) => c.id === selectedClassId);
              const classUnits = units.filter((u) => u.classId === selectedClassId);
              return (
                <div className="space-y-6">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedClassId(null)}
                      className="inline-flex items-center gap-2 rounded-xl border border-[#E7E8F2] bg-white px-3.5 py-2 text-xs font-semibold text-[#171827] hover:border-[#5269F5] hover:text-[#5269F5] transition-colors"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Back to My Classes
                    </button>
                    <span className="text-xs font-semibold text-[#5269F5]">
                      {selectedCls?.name || 'Subscribed Class'}
                    </span>
                  </div>

                  <div className="space-y-4">
                    <div className="rounded-[28px] border border-[#E7E8F2] bg-gradient-to-r from-[#FAF9FF] via-[#F4F2FF] to-[#FAF9FF] p-6 sm:p-8 space-y-2">
                      <h1 className="font-display text-2xl font-bold text-[#171827]">
                        {selectedCls?.name} – Mathematics Chapters
                      </h1>
                      <p className="text-sm text-[#5B5E76]">
                        Select a chapter to explore subtopics, recorded lessons, and interactive activities.
                      </p>
                    </div>

                    {classUnits.length === 0 ? (
                      <div className="rounded-[24px] border border-[#E7E8F2] bg-white p-8 text-center text-sm text-[#5B5E76]">
                        No chapters configured for this class yet.
                      </div>
                    ) : (
                      <div className="grid gap-4 sm:grid-cols-2">
                        {classUnits.map((ch) => (
                          <button
                            key={ch.id}
                            type="button"
                            onClick={() => setSelectedChapterId(ch.id)}
                            className="group text-left rounded-[24px] border border-[#E7E8F2] bg-white p-6 hover:border-[#5269F5] hover:shadow-lg transition-all flex flex-col justify-between gap-5"
                          >
                            <div className="space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-[#5269F5]">
                                  Chapter {ch.unitNumber}
                                </span>
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#FAF9FF] px-2.5 py-1 text-[11px] font-semibold text-[#5B5E76]">
                                  {ch.completionPercent}% Completed
                                </span>
                              </div>
                              <h3 className="font-display text-lg font-bold text-[#171827] group-hover:text-[#5269F5] transition-colors">
                                {ch.title}
                              </h3>
                              <p className="text-xs text-[#5B5E76] line-clamp-2">{ch.description}</p>
                            </div>

                            <div className="flex items-center justify-between pt-3 border-t border-[#F0EFFB] text-xs font-semibold text-[#5269F5]">
                              <span>Open Chapter</span>
                              <ArrowRight className="h-4 w-4 transform group-hover:translate-x-1 transition-transform" />
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()
          ) : (
            /* Hierarchy Level 1: List of Active Subscribed Classes Only */
            <div className="space-y-6">
              <div className="rounded-[32px] border border-[#E7E8F2] bg-gradient-to-r from-[#FAF9FF] via-[#F4F2FF] to-[#FAF9FF] p-6 sm:p-8 space-y-2">
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#171827]">
                  My Subscribed Classes
                </h1>
                <p className="text-sm sm:text-base text-[#5B5E76] max-w-xl">
                  Access your active class subscriptions. Each class contains its own dedicated mathematics curriculum.
                </p>
              </div>

              {subscribedClasses.length === 0 ? (
                <div className="rounded-[28px] border border-amber-200 bg-amber-50/50 p-8 text-center space-y-4">
                  <h2 className="font-display text-xl font-bold text-[#171827]">No Active Subscriptions Found</h2>
                  <p className="text-sm text-[#5B5E76] max-w-md mx-auto">
                    You do not have an active class subscription yet. Subscribe to any class (Classes 1–10) to unlock its interactive mathematics lessons.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('/dashboard/plans')}
                    className="rounded-xl bg-[#5269F5] px-6 py-3 text-sm font-semibold text-white hover:bg-[#4157E3]"
                  >
                    Browse Class Subscription Plans
                  </button>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {subscribedClasses.map((cls) => (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => setSelectedClassId(cls.id)}
                      className="group text-left rounded-[24px] border border-emerald-200 bg-white p-6 hover:border-[#5269F5] hover:shadow-xl hover:shadow-[#5269F5]/10 transition-all flex flex-col justify-between gap-6 relative overflow-hidden"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F4F2FF] text-[#5269F5] group-hover:bg-[#5269F5] group-hover:text-white transition-colors">
                          <GraduationCap className="h-6 w-6" />
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3 shrink-0" />
                          <span>Active Subscription</span>
                        </span>
                      </div>

                      <div className="space-y-1">
                        <p className="font-display text-xl font-bold text-[#171827]">
                          {cls.name}
                        </p>
                        <p className="text-xs text-[#5B5E76]">Mathematics Curriculum & Chapters</p>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-[#F0EFFB] text-xs font-semibold text-[#5269F5]">
                        <span>Open Chapters</span>
                        <ArrowRight className="h-4 w-4 transform group-hover:translate-x-1 transition-transform" />
                      </div>
                    </button>
                  ))}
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
          {/* A. Welcome Section */}
          <section className="rounded-[32px] border border-[#E7E8F2] bg-gradient-to-r from-[#FAF9FF] via-[#F4F2FF] to-[#FAF9FF] p-6 sm:p-8 space-y-2 shadow-sm">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#171827]">
              Good Morning, {user?.fullName || 'Student'}!
            </h1>
            <p className="text-sm sm:text-base text-[#5B5E76] max-w-xl leading-relaxed">
              Welcome back to Vees Square. Continue your Mathematics learning journey.
            </p>
          </section>

          {/* Continue Learning Banner */}
          {continueLesson && (
            <section className="rounded-[28px] border border-[#5269F5]/30 bg-white p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-sm relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-[#5269F5]/5 rounded-bl-full pointer-events-none" />
              <div className="space-y-2 max-w-xl">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F4F2FF] px-3 py-1 text-xs font-semibold text-[#5269F5]">
                    <Sparkles className="h-3.5 w-3.5" /> Continue Learning
                  </span>
                  <span className="text-xs font-semibold text-[#5B5E76]">
                    {continueLesson.className} · {continueLesson.unitTitle}
                  </span>
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#171827]">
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
                className="inline-flex items-center gap-2 rounded-2xl bg-[#5269F5] px-6 py-3.5 text-sm font-semibold text-white shadow-md shadow-[#5269F5]/25 hover:bg-[#4157E3] transition-all whitespace-nowrap"
              >
                <Play className="h-4 w-4 fill-white" />
                <span>Resume Lesson</span>
              </button>
            </section>
          )}

          {/* B. Personal Learning Statistics */}
          <section className="space-y-4">
            <h2 className="font-display text-lg font-bold text-[#171827]">
              Your Learning Statistics
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-[24px] border border-[#DCE0EE] bg-gradient-to-br from-[#F4F2FF] to-[#ECE9FF] p-5 space-y-2 shadow-sm">
                <p className="text-xs font-semibold text-[#5269F5]">Lessons Completed</p>
                <p className="font-display text-2xl font-bold text-[#171827] tabular-nums">
                  {progressSummary.completedLessons} <span className="text-sm font-normal text-[#5B5E76]">/ {progressSummary.totalLessons}</span>
                </p>
              </div>

              <div className="rounded-[24px] border border-emerald-200 bg-gradient-to-br from-emerald-50 to-emerald-100/60 p-5 space-y-2 shadow-sm">
                <p className="text-xs font-semibold text-emerald-800">Chapters Completed</p>
                <p className="font-display text-2xl font-bold text-emerald-950 tabular-nums">
                  {progressSummary.completedUnits} <span className="text-sm font-normal text-emerald-700">/ {progressSummary.totalUnits}</span>
                </p>
              </div>

              <div className="rounded-[24px] border border-purple-200 bg-gradient-to-br from-purple-50 to-purple-100/60 p-5 space-y-2 shadow-sm">
                <p className="text-xs font-semibold text-purple-800">Subtopics Completed</p>
                <p className="font-display text-2xl font-bold text-purple-950 tabular-nums">
                  {progressSummary.completedSubtopics} <span className="text-sm font-normal text-purple-700">/ {progressSummary.totalSubtopics}</span>
                </p>
              </div>

              <div className="rounded-[24px] border border-amber-200 bg-gradient-to-br from-amber-50 to-amber-100/60 p-5 space-y-2 shadow-sm">
                <p className="text-xs font-semibold text-amber-800">Overall Completion</p>
                <p className="font-display text-2xl font-bold text-amber-950 tabular-nums">
                  {progressSummary.overallProgressPercent}%
                </p>
              </div>

              <div className="rounded-[24px] border border-sky-200 bg-gradient-to-br from-sky-50 to-sky-100/60 p-5 space-y-2 shadow-sm">
                <p className="text-xs font-semibold text-sky-800">Assessments Passed</p>
                <p className="font-display text-2xl font-bold text-sky-950 tabular-nums">
                  {progressSummary.assessmentStats.passedCount} <span className="text-sm font-normal text-sky-700">/ {progressSummary.assessmentStats.attemptsCount}</span>
                </p>
              </div>

              <div className="rounded-[24px] border border-rose-200 bg-gradient-to-br from-rose-50 to-rose-100/60 p-5 space-y-2 shadow-sm">
                <p className="text-xs font-semibold text-rose-800">Average Assessment Score</p>
                <p className="font-display text-2xl font-bold text-rose-950 tabular-nums">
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
