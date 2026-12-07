import React, { useState } from 'react';
import { Award, BookOpen, CheckCircle, GraduationCap, Home, LogOut, Menu, PieChart, Sparkles, User, X } from 'lucide-react';
import { VeesSquareLogo } from '../PublicLayout';
import type { DashboardPayment, DashboardSubscription } from './types';

export type StudentNavSection = 'home' | 'classes' | 'plans';

interface StudentShellProps {
  activeSection: StudentNavSection;
  studentName: string;
  studentEmail?: string;
  currentClassNumber: number;
  subscriptions: DashboardSubscription[];
  payments: DashboardPayment[];
  onNavigate: (path: string) => void;
  onSwitchClass: (grade: number) => Promise<void>;
  onCancelSubscription: (subId: string, label: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  children: React.ReactNode;
}

export const StudentShell: React.FC<StudentShellProps> = ({
  activeSection,
  studentName,
  studentEmail,
  currentClassNumber,
  subscriptions,
  payments,
  onNavigate,
  onSwitchClass,
  onCancelSubscription,
  onSignOut,
  children,
}) => {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [switchingGrade, setSwitchingGrade] = useState(false);

  const initials = studentName
    ? studentName
        .split(' ')
        .map((n) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'VS';

  const handleGradeChange = async (nextGrade: number) => {
    setSwitchingGrade(true);
    try {
      await onSwitchClass(nextGrade);
    } finally {
      setSwitchingGrade(false);
    }
  };

  const activeSubs = subscriptions.filter((s) => s.status === 'ACTIVE');
  const inactiveSubs = subscriptions.filter((s) => s.status !== 'ACTIVE');

  return (
    <div className="min-h-screen flex bg-[#F1F0FF] text-[#171827]">
      {/* Sidebar (Desktop & Mobile Drawer) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-72 bg-[#FAF9FF] border-r border-[#E7E8F2] flex flex-col justify-between p-6 transition-transform duration-300 lg:translate-x-0 ${
          mobileSidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
      >
        <div className="space-y-8">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => onNavigate('/dashboard')}
              className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5269F5] rounded-xl"
            >
              <VeesSquareLogo />
            </button>
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(false)}
              className="lg:hidden rounded-xl p-1 text-[#5B5E76] hover:bg-[#F0EFFB]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Student Profile Card in Sidebar - Prominently Highlighting Class */}
          <div className="rounded-2xl border-2 border-[#5269F5]/25 bg-gradient-to-br from-white via-[#FAF9FF] to-[#F1F0FF] p-4.5 flex flex-col gap-3 shadow-md shadow-[#5269F5]/5">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#5269F5] to-[#7A5AF8] font-display font-bold text-white text-base shadow-md shadow-[#5269F5]/30">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-display text-sm font-bold text-[#171827] truncate">
                  {studentName}
                </p>
                <p className="text-[11px] text-[#5B5E76] truncate">
                  {studentEmail || 'Vees Square Student'}
                </p>
              </div>
            </div>

            {/* Prominent Class Badge */}
            <div className="flex items-center justify-between pt-2 border-t border-[#E7E8F2]">
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5269F5] to-[#7A5AF8] px-3 py-1.5 text-xs font-black tracking-wide text-white shadow-sm shadow-[#5269F5]/25">
                <GraduationCap className="h-3.5 w-3.5" />
                CLASS {currentClassNumber}
              </span>
              <span className="text-[11px] font-semibold text-[#5269F5] bg-[#5269F5]/10 px-2.5 py-1 rounded-lg">
                Mathematics
              </span>
            </div>
          </div>

          {/* Sidebar Navigation */}
          <nav className="space-y-1.5" aria-label="Student Sidebar Navigation">
            <button
              type="button"
              onClick={() => {
                setMobileSidebarOpen(false);
                onNavigate('/dashboard');
              }}
              className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold transition-colors ${
                activeSection === 'home'
                  ? 'bg-[#5269F5] text-white shadow-md shadow-[#5269F5]/25'
                  : 'text-[#171827]/80 hover:bg-[#F0EFFB] hover:text-[#171827]'
              }`}
            >
              <Home className="h-4.5 w-4.5 shrink-0" />
              <span>Home</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileSidebarOpen(false);
                onNavigate('/dashboard/classes');
              }}
              className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold transition-colors ${
                activeSection === 'classes'
                  ? 'bg-[#5269F5] text-white shadow-md shadow-[#5269F5]/25'
                  : 'text-[#171827]/80 hover:bg-[#F0EFFB] hover:text-[#171827]'
              }`}
            >
              <BookOpen className="h-4.5 w-4.5 shrink-0" />
              <span>My Classes</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileSidebarOpen(false);
                onNavigate('/dashboard/plans');
              }}
              className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold transition-colors ${
                activeSection === 'plans'
                  ? 'bg-[#5269F5] text-white shadow-md shadow-[#5269F5]/25'
                  : 'text-[#171827]/80 hover:bg-[#F0EFFB] hover:text-[#171827]'
              }`}
            >
              <User className="h-4.5 w-4.5 shrink-0" />
              <span>Profile & Plans</span>
            </button>
          </nav>
        </div>

        <div className="pt-4 border-t border-[#E7E8F2]">
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold text-rose-700 hover:bg-rose-50 transition-colors"
          >
            <LogOut className="h-4.5 w-4.5 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-72 flex flex-col min-h-screen">
        {/* Top Mobile Bar */}
        <header className="lg:hidden px-4 py-3 bg-white border-b border-[#E7E8F2] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open sidebar menu"
              className="rounded-xl p-2 text-[#171827] hover:bg-[#FAF9FF]"
            >
              <Menu className="h-6 w-6" />
            </button>
            <VeesSquareLogo />
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-[#5269F5] to-[#7A5AF8] px-2.5 py-1 text-[11px] font-black text-white shadow-sm">
              <GraduationCap className="h-3 w-3" />
              Class {currentClassNumber}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('/dashboard/plans')}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#5269F5] text-white font-bold text-xs shadow-sm"
            >
              {initials}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 lg:p-12 max-w-7xl mx-auto w-full space-y-8">
          {children}
        </main>
      </div>

      {/* Profile & Subscriptions Drawer / Modal */}
      {profileOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#171827]/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-profile-title"
        >
          <div className="w-full max-w-xl rounded-[28px] bg-white p-6 sm:p-8 shadow-2xl max-h-[90vh] overflow-y-auto space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="student-profile-title" className="font-display text-xl font-bold text-[#171827]">
                  {studentName}
                </h2>
                <p className="mt-0.5 text-sm text-[#5B5E76]">
                  {studentEmail || `Class ${currentClassNumber} Student`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProfileOpen(false)}
                aria-label="Close profile modal"
                className="rounded-xl p-2 text-[#5B5E76] hover:bg-[#F5F6FC]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Preferred Class Selector */}
            <div className="rounded-2xl border border-[#E7E8F2] bg-[#FAF9FF] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="profile-class-select" className="text-sm font-semibold text-[#171827]">
                  Active Class Preference
                </label>
                <select
                  id="profile-class-select"
                  value={currentClassNumber}
                  disabled={switchingGrade}
                  onChange={(e) => void handleGradeChange(Number(e.target.value))}
                  className="rounded-xl border border-[#DCE0EE] bg-white px-3 py-1.5 text-sm font-semibold text-[#171827] focus:border-[#5269F5] focus:outline-none"
                >
                  {Array.from({ length: 10 }, (_, idx) => idx + 1).map((g) => (
                    <option key={g} value={g}>
                      Class {g}
                    </option>
                  ))}
                </select>
              </div>
              <p className="text-xs text-[#5B5E76] leading-relaxed">
                Each class requires its own subscription plan. Switching class updates your catalog view without unlocking unsubscribed classes.
              </p>
            </div>

            {/* Class Subscriptions */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-base font-bold text-[#171827]">
                  Your Class Subscriptions
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onNavigate('/subscriptions');
                  }}
                  className="text-xs font-semibold text-[#5269F5] hover:text-[#4157E3]"
                >
                  Browse Class Plans
                </button>
              </div>

              {subscriptions.length === 0 ? (
                <div className="rounded-2xl border border-[#E7E8F2] p-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-[#5B5E76]">No class subscriptions yet.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onNavigate(`/subscriptions?class=${currentClassNumber}`);
                    }}
                    className="rounded-xl bg-[#5269F5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4157E3]"
                  >
                    Subscribe to Class {currentClassNumber}
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {[...activeSubs, ...inactiveSubs].map((sub) => {
                    const grade = sub.classInfo?.gradeNumber;
                    const label = sub.classInfo?.name || sub.plan?.name || 'Class Plan';
                    return (
                      <div
                        key={sub.id}
                        className="rounded-2xl border border-[#E7E8F2] p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <p className="font-display text-sm font-bold text-[#171827]">
                            {label}{' '}
                            <span
                              className={`ml-2 font-sans text-xs font-semibold ${
                                sub.status === 'ACTIVE' ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              · {sub.status}
                            </span>
                          </p>
                          <p className="mt-1 text-[#5B5E76] font-mono tabular-nums">
                            {sub.billingInterval} · Valid until{' '}
                            {new Date(sub.expiresAt).toLocaleDateString('en-IN')}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          {grade && (
                            <button
                              type="button"
                              onClick={() => {
                                setProfileOpen(false);
                                onNavigate(`/subscriptions?class=${grade}`);
                              }}
                              className="rounded-xl bg-[#5269F5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#4157E3]"
                            >
                              {sub.status === 'ACTIVE' ? 'Extend' : 'Resubscribe'}
                            </button>
                          )}
                          {sub.status === 'ACTIVE' && (
                            <button
                              type="button"
                              onClick={() => void onCancelSubscription(sub.id, label)}
                              className="rounded-xl border border-[#DCE0EE] px-3 py-1.5 text-xs font-semibold text-[#171827] hover:bg-[#F5F6FC]"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-[#ECEDF6] flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onNavigate('/');
                }}
                className="text-sm font-medium text-[#5B5E76] hover:text-[#171827]"
              >
                Visit Public Site
              </button>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="inline-flex items-center gap-2 rounded-xl border border-[#DCE0EE] px-4 py-2 text-sm font-semibold text-[#171827] hover:bg-[#F5F6FC]"
              >
                <LogOut className="h-4 w-4 text-[#5B5E76]" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
