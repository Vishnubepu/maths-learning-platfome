import React, { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, Lock, ShieldCheck, Sparkles } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { ClassPlanItem, PlanSelection } from '../components/CheckoutModal';

interface SubscriptionsPageProps {
  initialClass?: number | null;
  targetStudentId?: string | null;
  registeredWelcome?: boolean;
  onSelectPlan: (selection: PlanSelection) => void;
  onNavigate: (path: string) => void;
}

interface UserSubscriptionRow {
  id: string;
  studentId: string;
  classId: string | null;
  status: string;
  billingInterval: string;
  isTrial: boolean;
  expiresAt: string;
  classInfo: { id: string; gradeNumber: number; name: string } | null;
}

interface ChildItem {
  profile: { id: string; fullName: string; classNumber: number | null };
  subscriptions: UserSubscriptionRow[];
}

export const SubscriptionsPage: React.FC<SubscriptionsPageProps> = ({
  initialClass = null,
  targetStudentId = null,
  registeredWelcome = false,
  onSelectPlan,
  onNavigate,
}) => {
  const { user } = useAuth();
  const [plans, setPlans] = useState<ClassPlanItem[]>([]);
  const [mySubs, setMySubs] = useState<UserSubscriptionRow[]>([]);
  const [children, setChildren] = useState<ChildItem[]>([]);
  const [selectedBeneficiaryId, setSelectedBeneficiaryId] = useState<string>(targetStudentId || '');
  const [selectedGrade, setSelectedGrade] = useState<number>(
    initialClass && initialClass >= 1 && initialClass <= 10
      ? initialClass
      : user?.classNumber || 5
  );
  const [selectedInterval, setSelectedInterval] =
    useState<PlanSelection['billingInterval']>('monthly');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialClass && initialClass >= 1 && initialClass <= 10) {
      setSelectedGrade(initialClass);
    } else if (user?.classNumber) {
      setSelectedGrade(user.classNumber);
    }
  }, [initialClass, user?.classNumber]);

  useEffect(() => {
    if (targetStudentId) {
      setSelectedBeneficiaryId(targetStudentId);
    }
  }, [targetStudentId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const reqs: Promise<void>[] = [
      apiFetch<{ plans: ClassPlanItem[] }>('/api/plans/classes')
        .then((res) => {
          if (active) setPlans(res.plans || []);
        })
        .catch((err) => {
          if (active) setError(err instanceof Error ? err.message : 'Unable to load class plans.');
        }),
    ];

    if (user) {
      reqs.push(
        apiFetch<{ subscriptions: UserSubscriptionRow[] }>('/api/subscriptions/me')
          .then((res) => {
            if (active) setMySubs(res.subscriptions || []);
          })
          .catch(() => {})
      );
      if (user.roleName === 'parent') {
        reqs.push(
          apiFetch<{ children: ChildItem[] }>('/api/parent/children')
            .then((res) => {
              if (!active) return;
              const list = res.children || [];
              setChildren(list);
              if (!selectedBeneficiaryId && list[0]) {
                setSelectedBeneficiaryId(list[0].profile.id);
              }
            })
            .catch(() => {})
        );
      }
    } else {
      setMySubs([]);
      setChildren([]);
    }

    Promise.all(reqs).finally(() => {
      if (active) setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [user, selectedBeneficiaryId]);

  const activeChild =
    user?.roleName === 'parent'
      ? children.find((c) => c.profile.id === selectedBeneficiaryId) || children[0] || null
      : null;

  const relevantSubs = activeChild ? activeChild.subscriptions : mySubs;

  const activePlan =
    plans.find((p) => p.classInfo?.gradeNumber === selectedGrade) || null;

  const getStatusForClass = (classId: string | null | undefined) => {
    if (!classId) return null;
    const matches = relevantSubs.filter((s) => s.classId === classId);
    const active = matches.find(
      (s) => s.status === 'ACTIVE' && new Date(s.expiresAt).getTime() > Date.now()
    );
    if (active) return active;
    return matches[0] || null;
  };

  const hasUsedTrialForClass = (classId: string | null | undefined) =>
    Boolean(classId && relevantSubs.some((s) => s.classId === classId && s.isTrial));

  const currentClassSub = getStatusForClass(activePlan?.classId);
  const currentClassActive =
    currentClassSub?.status === 'ACTIVE' &&
    new Date(currentClassSub.expiresAt).getTime() > Date.now();

  const resolveIntervalPrice = (
    plan: ClassPlanItem,
    interval: PlanSelection['billingInterval']
  ): number => {
    if (interval === 'trial') return 0;
    if (interval === 'quarterly') return plan.quarterlyPriceInr ?? plan.priceInr * 3;
    if (interval === 'annual') return plan.annualPriceInr ?? plan.priceInr * 10;
    return plan.monthlyPriceInr ?? plan.priceInr;
  };

  const handleSubscribe = (
    plan: ClassPlanItem,
    interval: PlanSelection['billingInterval']
  ) => {
    onSelectPlan({
      plan,
      billingInterval: interval,
      ...(activeChild
        ? {
            targetStudentId: activeChild.profile.id,
            targetStudentName: activeChild.profile.fullName,
          }
        : {}),
    });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 space-y-10">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#5269F5]">
            Class-Wise Subscriptions · Classes 1 to 10
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-[#171827] text-balance">
            Independent Subscription Plans for Every Class
          </h1>
          <p className="mt-2 max-w-2xl text-sm sm:text-base text-[#5B5E76]">
            Each class has its own dedicated subscription. Subscribing to Class 5 unlocks Class 5 interactive mathematics videos, checkpoints, and assessments only. Multiple classes can be active simultaneously.
          </p>
        </div>

        {user && (
          <button
            type="button"
            onClick={() => onNavigate(user.roleName === 'parent' ? '/parent' : '/dashboard')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-[#171827] hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Back to Workspace
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {registeredWelcome && (
        <div
          role="status"
          className="rounded-xl border border-blue-200 bg-blue-50/70 px-5 py-4 text-sm text-[#171827]"
        >
          <p className="font-semibold">
            Account created for Class {selectedGrade}
          </p>
          <p className="mt-0.5 text-xs text-slate-600">
            Choose a monthly, quarterly, annual, or free trial plan below to unlock your Class {selectedGrade} interactive mathematics lessons.
          </p>
        </div>
      )}

      {user?.roleName === 'parent' && children.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-slate-600">Purchasing Subscription For Child</p>
            <p className="text-xs text-slate-500">
              Parent payments activate the selected class directly on your child’s learning profile.
            </p>
          </div>
          <select
            aria-label="Select child student"
            value={activeChild?.profile.id || ''}
            onChange={(e) => {
              const cid = e.target.value;
              setSelectedBeneficiaryId(cid);
              const found = children.find((c) => c.profile.id === cid);
              if (found?.profile.classNumber) setSelectedGrade(found.profile.classNumber);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-[#171827]"
          >
            {children.map((c) => (
              <option key={c.profile.id} value={c.profile.id}>
                {c.profile.fullName} (Class {c.profile.classNumber || '—'})
              </option>
            ))}
          </select>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          {error}
        </div>
      )}

      {/* Class 1-10 Selector Tabs */}
      <div className="space-y-3">
        <p className="text-xs font-semibold text-slate-600">Select Class (1 to 10)</p>
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1.5">
          {Array.from({ length: 10 }, (_, idx) => idx + 1).map((grade) => {
            const planForGrade = plans.find((p) => p.classInfo?.gradeNumber === grade);
            const subForGrade = getStatusForClass(planForGrade?.classId);
            const isUnlocked =
              subForGrade?.status === 'ACTIVE' &&
              new Date(subForGrade.expiresAt).getTime() > Date.now();
            const isUnavailable = !loading && !planForGrade;
            return (
              <button
                key={grade}
                type="button"
                onClick={() => setSelectedGrade(grade)}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  selectedGrade === grade
                    ? isUnavailable
                      ? 'bg-slate-700 text-white shadow-sm'
                      : 'bg-[#5269F5] text-white shadow-sm'
                    : isUnlocked
                    ? 'bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                    : isUnavailable
                    ? 'bg-slate-100 text-slate-400 hover:bg-slate-200/70'
                    : 'bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                Class {grade}
                {isUnlocked ? ' · Active' : isUnavailable ? ' · Private' : ''}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Class Plan Spotlight */}
      {loading ? (
        <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      ) : activePlan ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 grid gap-8 lg:grid-cols-12 items-start">
          <div className="lg:col-span-7 space-y-5">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-semibold text-[#5269F5]">
                  {activePlan.classInfo?.name || `Class ${selectedGrade}`}
                </span>
                <span aria-hidden="true">·</span>
                <span>{activePlan.lessonCount || 0} Interactive Video Lessons</span>
                <span aria-hidden="true">·</span>
                <span>{activePlan.isActive ? 'Plan Available' : 'Inactive'}</span>
              </div>
              <h2 className="font-display text-2xl font-extrabold text-[#171827]">
                {activePlan.name}
              </h2>
              <p className="text-sm text-[#5B5E76]">{activePlan.description}</p>
            </div>

            {currentClassSub && (
              <div
                className={`rounded-xl border px-4 py-3 text-xs ${
                  currentClassActive
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                    : 'border-amber-200 bg-amber-50 text-amber-950'
                }`}
              >
                {currentClassActive ? (
                  <span>
                    Active subscription for {activePlan.classInfo?.name} until{' '}
                    <strong className="font-mono tabular-nums">
                      {new Date(currentClassSub.expiresAt).toLocaleDateString('en-IN')}
                    </strong>
                    . Renewing extends validity cleanly.
                  </span>
                ) : (
                  <span>
                    Previous {activePlan.classInfo?.name} subscription status: {currentClassSub.status}. Subscribe again to restore access.
                  </span>
                )}
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">Courses Included in {activePlan.classInfo?.name}</p>
              <div className="space-y-2">
                {activePlan.coursesIncluded && activePlan.coursesIncluded.length > 0 ? (
                  activePlan.coursesIncluded.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                    >
                      <span className="inline-flex items-center gap-2 font-semibold text-[#171827]">
                        <BookOpen className="h-3.5 w-3.5 text-[#5269F5]" />
                        {c.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate(`/courses/${c.slug}`)}
                        className="font-semibold text-[#5269F5] hover:underline"
                      >
                        Syllabus
                      </button>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-500">
                    Full {activePlan.classInfo?.name} Mathematics chapters, subtopics, and interactive assessments.
                  </p>
                )}
              </div>
            </div>

            <ul className="space-y-2 text-sm text-slate-700 pt-1">
              {activePlan.features.map((f) => (
                <li key={f} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Billing Interval Selector & Subscribe CTA */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-slate-50/80 p-5 space-y-4">
            <p className="text-xs font-semibold text-slate-700">Choose Billing Duration</p>

            <div className="space-y-2">
              {[
                {
                  id: 'monthly' as const,
                  label: 'Monthly Plan',
                  days: `${activePlan.durationDays || 30} days`,
                  price: resolveIntervalPrice(activePlan, 'monthly'),
                },
                ...(activePlan.quarterlyPriceInr !== null
                  ? [
                      {
                        id: 'quarterly' as const,
                        label: 'Quarterly Plan',
                        days: '90 days',
                        price: resolveIntervalPrice(activePlan, 'quarterly'),
                      },
                    ]
                  : []),
                ...(activePlan.annualPriceInr !== null
                  ? [
                      {
                        id: 'annual' as const,
                        label: 'Annual Plan',
                        days: '365 days',
                        price: resolveIntervalPrice(activePlan, 'annual'),
                      },
                    ]
                  : []),
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedInterval(opt.id)}
                  className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition-colors ${
                    selectedInterval === opt.id
                      ? 'border-[#5269F5] bg-white shadow-sm'
                      : 'border-slate-200 bg-white/70 hover:bg-white'
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold text-[#171827]">{opt.label}</p>
                    <p className="text-xs text-slate-500">{opt.days} access</p>
                  </div>
                  <span className="font-mono text-lg font-bold text-[#171827] tabular-nums">
                    ₹{opt.price}
                  </span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => handleSubscribe(activePlan, selectedInterval)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#5269F5] px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#4157E3]"
            >
              <ShieldCheck className="h-4 w-4" />
              {currentClassActive
                ? `Renew ${activePlan.classInfo?.name} (₹${resolveIntervalPrice(activePlan, selectedInterval)})`
                : `Subscribe to ${activePlan.classInfo?.name} (₹${resolveIntervalPrice(activePlan, selectedInterval)})`}
            </button>

            {activePlan.trialDays > 0 && !hasUsedTrialForClass(activePlan.classId) && !currentClassActive && (
              <button
                type="button"
                onClick={() => handleSubscribe(activePlan, 'trial')}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-[#171827] hover:bg-slate-100"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#5269F5]" />
                Start {activePlan.trialDays}-Day Free Trial for {activePlan.classInfo?.name}
              </button>
            )}

            <p className="text-[11px] text-slate-500 leading-relaxed">
              Purchasing unlocks {activePlan.classInfo?.name} only. Other classes remain locked unless subscribed separately.
            </p>
          </div>
        </section>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-3">
          <div className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500">
            <Lock className="h-5 w-5" />
          </div>
          <h2 className="font-display text-lg font-bold text-[#171827]">
            Class {selectedGrade} Plan Is Currently Private or Unavailable
          </h2>
          <p className="mx-auto max-w-md text-xs text-slate-600">
            {plans.length > 0
              ? `Subscriptions for Class ${selectedGrade} are currently disabled or set to Private by the academy administrator. Select another available class above.`
              : 'No active class plans are publicly available right now. Please check back later or contact an administrator.'}
          </p>
          {plans.length > 0 && plans[0].classInfo?.gradeNumber && (
            <button
              type="button"
              onClick={() => setSelectedGrade(plans[0].classInfo!.gradeNumber)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#5269F5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4157E3]"
            >
              View Class {plans[0].classInfo.gradeNumber} Plan
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* All Classes 1-10 Overview Table */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-[#171827]">
              All Class Plans (Class 1 – Class 10)
            </h2>
            <p className="text-xs text-slate-500">
              Server-configured monthly, quarterly, annual, and free trial options per class.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-5 py-3 font-semibold">Class</th>
                <th className="px-5 py-3 font-semibold">Monthly</th>
                <th className="px-5 py-3 font-semibold">Quarterly</th>
                <th className="px-5 py-3 font-semibold">Annual</th>
                <th className="px-5 py-3 font-semibold">Free Trial</th>
                <th className="px-5 py-3 font-semibold">Your Status</th>
                <th className="px-5 py-3 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {plans.map((p) => {
                const sub = getStatusForClass(p.classId);
                const isAct =
                  sub?.status === 'ACTIVE' && new Date(sub.expiresAt).getTime() > Date.now();
                const grade = p.classInfo?.gradeNumber ?? 0;
                return (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-semibold text-[#171827]">
                      {p.classInfo?.name || p.name}
                    </td>
                    <td className="px-5 py-3.5 font-mono tabular-nums">
                      ₹{p.monthlyPriceInr ?? p.priceInr}
                    </td>
                    <td className="px-5 py-3.5 font-mono tabular-nums">
                      {p.quarterlyPriceInr !== null ? `₹${p.quarterlyPriceInr}` : '—'}
                    </td>
                    <td className="px-5 py-3.5 font-mono tabular-nums">
                      {p.annualPriceInr !== null ? `₹${p.annualPriceInr}` : '—'}
                    </td>
                    <td className="px-5 py-3.5 font-mono tabular-nums">
                      {p.trialDays > 0 ? `${p.trialDays} days` : 'None'}
                    </td>
                    <td className="px-5 py-3.5">
                      {isAct ? (
                        <span className="font-semibold text-emerald-700">
                          Active (until {new Date(sub!.expiresAt).toLocaleDateString('en-IN')})
                        </span>
                      ) : sub ? (
                        <span className="text-amber-700 font-medium">{sub.status}</span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <Lock className="h-3 w-3" />
                          Locked
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          if (grade) setSelectedGrade(grade);
                          handleSubscribe(p, 'monthly');
                        }}
                        className="rounded-lg bg-[#171827] px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                      >
                        {isAct ? 'Renew' : 'Subscribe'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
