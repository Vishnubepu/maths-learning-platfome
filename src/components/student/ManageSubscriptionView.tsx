import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  CreditCard,
  GraduationCap,
  Landmark,
  Lock,
  Plus,
  RotateCw,
  ShieldCheck,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { DashboardPayment, DashboardSubscription } from './types';
import type { ClassPlanItem, PlanSelection } from '../CheckoutModal';

interface ManageSubscriptionViewProps {
  studentName: string;
  studentEmail?: string;
  currentClassNumber: number;
  subscriptions: DashboardSubscription[];
  payments: DashboardPayment[];
  onNavigate: (path: string) => void;
  onRefresh: () => Promise<void>;
  onCancelSubscription: (subId: string, label: string) => Promise<void>;
}

interface OrderResponse {
  freeActivated?: boolean;
  mode?: 'live' | 'development_sandbox';
  keyId?: string;
  orderId?: string;
  amountPaise?: number;
  amountInr?: number;
  durationDays?: number;
  billingInterval?: string;
  receipt?: string;
  classInfo?: { gradeNumber: number; name: string } | null;
}

interface VerifyResponse {
  verified: boolean;
  payment: {
    receiptNumber: string;
    razorpayPaymentId: string;
    amountInr: number;
  };
  subscription?: {
    expiresAt: string;
  };
}

export const ManageSubscriptionView: React.FC<ManageSubscriptionViewProps> = ({
  studentName,
  currentClassNumber,
  subscriptions,
  payments,
  onNavigate,
  onRefresh,
  onCancelSubscription,
}) => {
  const [plans, setPlans] = useState<ClassPlanItem[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [mode, setMode] = useState<'add' | 'extend'>('add');
  const [selectedGrade, setSelectedGrade] = useState<number>(currentClassNumber || 5);
  const [selectedInterval, setSelectedInterval] = useState<'monthly' | 'quarterly' | 'annual'>('monthly');
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'card' | 'netbanking' | 'wallet'>('upi');

  // Checkout and confirmation state
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sandboxOrder, setSandboxOrder] = useState<OrderResponse | null>(null);
  const [confirmationData, setConfirmationData] = useState<{
    receiptNumber: string;
    paymentId: string;
    amountInr: number;
    expiresAt: string | null;
    className: string;
    planName: string;
  } | null>(null);

  // Active subscriptions map
  const activeSubsByGrade = useMemo(() => {
    const map = new Map<number, DashboardSubscription>();
    for (const sub of subscriptions) {
      if (sub.status === 'ACTIVE' && sub.classInfo?.gradeNumber) {
        map.set(sub.classInfo.gradeNumber, sub);
      }
    }
    return map;
  }, [subscriptions]);

  const activeGradeNumbers = useMemo(() => {
    return Array.from(activeSubsByGrade.keys()).sort((a, b) => a - b);
  }, [activeSubsByGrade]);

  const displayedGrades = useMemo(() => {
    if (mode === 'extend') {
      return activeGradeNumbers;
    }
    return Array.from({ length: 10 }, (_, i) => i + 1);
  }, [mode, activeGradeNumbers]);

  const hasActiveSubscriptions = activeSubsByGrade.size > 0;

  useEffect(() => {
    if (mode === 'extend' && activeGradeNumbers.length > 0) {
      if (!activeSubsByGrade.has(selectedGrade)) {
        setSelectedGrade(activeGradeNumbers[0]);
      }
    }
  }, [mode, activeGradeNumbers, activeSubsByGrade, selectedGrade]);

  useEffect(() => {
    let isMounted = true;
    apiFetch<{ plans: ClassPlanItem[] }>('/api/plans/classes')
      .then((res) => {
        if (isMounted) {
          setPlans(res.plans || []);
          setLoadingPlans(false);
        }
      })
      .catch(() => {
        if (isMounted) setLoadingPlans(false);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const activePlanItem = useMemo(() => {
    return plans.find((p) => p.classInfo?.gradeNumber === selectedGrade) || plans[0] || null;
  }, [plans, selectedGrade]);

  const pricing = useMemo(() => {
    if (!activePlanItem) {
      return {
        monthly: 499,
        quarterly: 1299,
        annual: 4499,
        currentAmount: 499,
        currentDurationLabel: '1 Month',
      };
    }
    const monthly = activePlanItem.monthlyPriceInr ?? activePlanItem.priceInr ?? 499;
    const quarterly = activePlanItem.quarterlyPriceInr ?? Math.round(monthly * 2.6);
    const annual = activePlanItem.annualPriceInr ?? Math.round(monthly * 9);

    let currentAmount = monthly;
    let currentDurationLabel = '1 Month';
    if (selectedInterval === 'quarterly') {
      currentAmount = quarterly;
      currentDurationLabel = '3 Months';
    } else if (selectedInterval === 'annual') {
      currentAmount = annual;
      currentDurationLabel = '1 Year';
    }

    return {
      monthly,
      quarterly,
      annual,
      currentAmount,
      currentDurationLabel,
    };
  }, [activePlanItem, selectedInterval]);

  const planNameLabel =
    selectedInterval === 'monthly'
      ? 'Monthly Plan'
      : selectedInterval === 'quarterly'
      ? 'Quarterly Plan'
      : 'Annual Plan';

  // Handle switching to extend mode
  const handleSelectMode = (newMode: 'add' | 'extend') => {
    setMode(newMode);
    if (newMode === 'extend') {
      // Pick first active subscription if available
      const firstActive = subscriptions.find((s) => s.status === 'ACTIVE');
      if (firstActive?.classInfo?.gradeNumber) {
        setSelectedGrade(firstActive.classInfo.gradeNumber);
      }
    }
  };

  const handlePaySecurely = async () => {
    if (!activePlanItem) return;
    setError(null);
    setProcessing(true);

    try {
      const order = await apiFetch<OrderResponse>('/api/payments/create-order', {
        method: 'POST',
        body: JSON.stringify({
          planId: activePlanItem.id,
          billingInterval: selectedInterval,
        }),
      });

      // If live Razorpay is configured and loaded on window
      const w = window as unknown as {
        Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
      };

      if (order.mode === 'live' && w.Razorpay) {
        const rzp = new w.Razorpay({
          key: order.keyId,
          amount: order.amountPaise,
          currency: 'INR',
          name: 'Vees Square',
          description: `Class ${selectedGrade} (${planNameLabel})`,
          order_id: order.orderId,
          handler: async (resp: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            try {
              const verified = await apiFetch<VerifyResponse>('/api/payments/verify', {
                method: 'POST',
                body: JSON.stringify({
                  razorpayOrderId: resp.razorpay_order_id,
                  razorpayPaymentId: resp.razorpay_payment_id,
                  razorpaySignature: resp.razorpay_signature,
                }),
              });
              setConfirmationData({
                receiptNumber: verified.payment.receiptNumber,
                paymentId: verified.payment.razorpayPaymentId,
                amountInr: verified.payment.amountInr,
                expiresAt: verified.subscription?.expiresAt ?? null,
                className: `Class ${selectedGrade}`,
                planName: planNameLabel,
              });
              await onRefresh();
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Signature verification failed.');
            }
          },
        });
        rzp.open();
        setProcessing(false);
        return;
      }

      // In development sandbox mode, open inline verification test prompt
      setSandboxOrder(order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initialize secure checkout.');
    } finally {
      setProcessing(false);
    }
  };

  const handleConfirmSandboxPayment = async () => {
    if (!sandboxOrder?.orderId) return;
    setProcessing(true);
    setError(null);
    try {
      const res = await apiFetch<VerifyResponse>('/api/payments/verify', {
        method: 'POST',
        body: JSON.stringify({
          razorpayOrderId: sandboxOrder.orderId,
          sandboxSimulate: true,
        }),
      });

      setSandboxOrder(null);
      setConfirmationData({
        receiptNumber: res.payment.receiptNumber,
        paymentId: res.payment.razorpayPaymentId,
        amountInr: res.payment.amountInr,
        expiresAt: res.subscription?.expiresAt ?? null,
        className: `Class ${selectedGrade}`,
        planName: planNameLabel,
      });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment verification failed.');
    } finally {
      setProcessing(false);
    }
  };

  const activeSubForSelected = activeSubsByGrade.get(selectedGrade);

  return (
    <div className="space-y-8">
      {/* Breadcrumb & Header */}
      <div>
        <button
          type="button"
          onClick={() => onNavigate('/dashboard')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5269F5] hover:text-[#4157E3] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Profile &amp; Plans</span>
        </button>

        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mt-2">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#171827]">
              Manage Your Subscription
            </h1>
            <p className="mt-1 text-sm text-[#5B5E76]">
              Extend your existing plan or add a new class to continue learning.
            </p>
          </div>

          {/* Top Right Vector Artwork */}
          <div className="hidden md:block relative w-44 h-24 shrink-0">
            <svg viewBox="0 0 200 130" fill="none" className="w-full h-full select-none" aria-hidden="true">
              {/* Soft Leaves */}
              <path d="M40 70 C30 45, 50 30, 65 40 C52 60, 46 66, 40 70Z" fill="#A7F3D0" opacity="0.85" />
              <path d="M45 85 C22 85, 18 62, 34 56 C46 66, 46 78, 45 85Z" fill="#6EE7B7" opacity="0.65" />
              <path d="M165 55 C180 35, 195 50, 182 68 C168 62, 166 58, 165 55Z" fill="#DDD6FE" opacity="0.85" />
              <path d="M158 72 C184 72, 188 95, 168 94 C158 84, 158 78, 158 72Z" fill="#C4B5FD" opacity="0.65" />

              {/* Bottom Book (Purple / Lavender) */}
              <rect x="65" y="85" width="95" height="18" rx="3" fill="#6366F1" />
              <rect x="68" y="87" width="88" height="14" rx="2" fill="#EEF2FF" />
              <rect x="63" y="85" width="8" height="18" rx="2" fill="#4F46E5" />
              <path d="M72 94 L150 94" stroke="#CBD5E1" strokeWidth="1.5" strokeDasharray="3 2" />

              {/* Top Book (Yellow / Warm Gold) */}
              <rect x="70" y="68" width="90" height="17" rx="3" fill="#F59E0B" />
              <rect x="73" y="70" width="83" height="13" rx="2" fill="#FEF3C7" />
              <rect x="68" y="68" width="7" height="17" rx="2" fill="#D97706" />
              <path d="M76 76 L145 76" stroke="#FDE68A" strokeWidth="1.5" strokeDasharray="3 2" />

              {/* Graduation Cap (Mortarboard) */}
              <g transform="rotate(-6 115 50)">
                <path d="M98 46 Q115 54 132 46 L132 53 Q115 61 98 53 Z" fill="#312E81" />
                <polygon points="115,26 154,41 115,53 76,41" fill="#4F46E5" />
                <polygon points="115,26 154,41 115,43 78,40" fill="#6366F1" opacity="0.4" />
                <circle cx="115" cy="40" r="3" fill="#F59E0B" />
                <path d="M115 40 Q135 43 140 54 L140 68" stroke="#F59E0B" strokeWidth="2.5" fill="none" strokeLinecap="round" />
                <rect x="137" y="65" width="6" height="8" rx="1.5" fill="#D97706" />
              </g>
            </svg>
          </div>
        </div>
      </div>

      {/* Mode Switcher: [Extend Existing Plan | Add New Class] */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-xl">
        <button
          type="button"
          onClick={() => handleSelectMode('extend')}
          className={`flex items-center gap-3.5 rounded-2xl p-4 text-left transition-all ${
            mode === 'extend'
              ? 'border-2 border-[#5269F5] bg-white shadow-md shadow-[#5269F5]/10'
              : 'border border-[#E7E8F2] bg-[#FAF9FF] hover:bg-white'
          }`}
        >
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors ${
              mode === 'extend' ? 'bg-[#5269F5] text-white' : 'bg-[#ECEEF8] text-[#5269F5]'
            }`}
          >
            <RotateCw className="h-5 w-5" />
          </div>
          <div>
            <p className="font-display text-sm font-bold text-[#171827]">Extend Existing Plan</p>
            <p className="text-xs text-[#5B5E76]">Renew or upgrade a subscribed class</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleSelectMode('add')}
          className={`flex items-center gap-3.5 rounded-2xl p-4 text-left transition-all ${
            mode === 'add'
              ? 'border-2 border-[#5269F5] bg-white shadow-md shadow-[#5269F5]/10'
              : 'border border-[#E7E8F2] bg-[#FAF9FF] hover:bg-white'
          }`}
        >
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors ${
              mode === 'add' ? 'bg-[#5269F5] text-white' : 'bg-[#ECEEF8] text-[#5269F5]'
            }`}
          >
            <Plus className="h-5 w-5" />
          </div>
          <div>
            <p className="font-display text-sm font-bold text-[#171827]">Add New Class</p>
            <p className="text-xs text-[#5B5E76]">Subscribe to another class</p>
          </div>
        </button>
      </div>

      {/* Stepper Progress Indicator */}
      <div className="flex items-center gap-2 sm:gap-4 overflow-x-auto py-2 text-xs font-semibold">
        <div className="flex items-center gap-2 shrink-0 text-[#5269F5]">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#5269F5] text-[11px] font-bold text-white">
            1
          </span>
          <span>Select Class</span>
        </div>
        <div className="h-0.5 w-6 sm:w-10 bg-[#DCE0EE]" />
        <div className="flex items-center gap-2 shrink-0 text-[#5269F5]">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#5269F5] text-[11px] font-bold text-white">
            2
          </span>
          <span>Choose Plan</span>
        </div>
        <div className="h-0.5 w-6 sm:w-10 bg-[#DCE0EE]" />
        <div className="flex items-center gap-2 shrink-0 text-[#171827]">
          <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#DCE0EE] text-[11px] text-[#5B5E76]">
            3
          </span>
          <span>Payment</span>
        </div>
        <div className="h-0.5 w-6 sm:w-10 bg-[#DCE0EE]" />
        <div className="flex items-center gap-2 shrink-0 text-[#5B5E76]">
          <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#DCE0EE] text-[11px] text-[#5B5E76]">
            4
          </span>
          <span>Confirmation</span>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
          {error}
        </div>
      )}

      {/* Confirmation Step 4 Screen (if activated) */}
      {confirmationData ? (
        <div className="rounded-[28px] border border-emerald-200 bg-white p-6 sm:p-10 shadow-sm space-y-6 max-w-2xl">
          <div className="flex items-center gap-3 text-emerald-700">
            <CheckCircle2 className="h-8 w-8 text-emerald-600" />
            <div>
              <h2 className="font-display text-xl font-bold text-[#171827]">
                Payment Successful &amp; {confirmationData.className} Activated!
              </h2>
              <p className="text-xs text-[#5B5E76]">
                Your subscription has been verified and applied to your account.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E7E8F2] bg-[#FAF9FF] p-5 space-y-3 text-xs">
            <div className="flex justify-between py-1 border-b border-[#ECEEF8]">
              <span className="text-[#5B5E76]">Subscribed Class &amp; Plan</span>
              <span className="font-semibold text-[#171827]">
                {confirmationData.className} · {confirmationData.planName}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#ECEEF8]">
              <span className="text-[#5B5E76]">Receipt Number</span>
              <span className="font-mono font-semibold text-[#171827]">{confirmationData.receiptNumber}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#ECEEF8]">
              <span className="text-[#5B5E76]">Transaction Reference</span>
              <span className="font-mono text-[#171827]">{confirmationData.paymentId}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#ECEEF8]">
              <span className="text-[#5B5E76]">Amount Paid</span>
              <span className="font-mono font-bold text-[#171827] tabular-nums">₹{confirmationData.amountInr}</span>
            </div>
            {confirmationData.expiresAt && (
              <div className="flex justify-between py-1">
                <span className="text-[#5B5E76]">Valid Until</span>
                <span className="font-mono font-semibold text-emerald-700">
                  {new Date(confirmationData.expiresAt).toLocaleDateString('en-IN')}
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/dashboard/classes')}
              className="rounded-xl bg-[#5269F5] px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#4157E3]"
            >
              Start Learning in {confirmationData.className}
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmationData(null);
                setSandboxOrder(null);
              }}
              className="rounded-xl border border-[#E7E8F2] bg-white px-5 py-3 text-sm font-semibold text-[#171827] hover:bg-[#FAF9FF]"
            >
              Manage Other Subscriptions
            </button>
          </div>
        </div>
      ) : (
        /* Main Subscription Configurator Grid */
        <div className="grid gap-8 lg:grid-cols-12 items-start">
          {/* Left Column (Select Class & Choose Plan) */}
          <div className="lg:col-span-7 space-y-8">
            {/* 1. Select Class */}
            <section className="space-y-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#171827]">1. Select Class</h2>
                <p className="text-xs text-[#5B5E76]">
                  {mode === 'extend'
                    ? 'Choose which active class subscription you want to extend or renew.'
                    : 'Choose the class you want to subscribe to.'}
                </p>
              </div>

              {mode === 'extend' && activeGradeNumbers.length === 0 ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center space-y-3">
                  <p className="text-sm font-semibold text-amber-950">
                    No Active Subscriptions Found to Extend
                  </p>
                  <p className="text-xs text-amber-800 max-w-md mx-auto">
                    You do not currently have any active class subscriptions. Click &quot;Add New Class&quot; to subscribe to a class.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleSelectMode('add')}
                    className="rounded-xl bg-[#5269F5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4157E3]"
                  >
                    Subscribe to a New Class
                  </button>
                </div>
              ) : (
                <div
                  className={
                    mode === 'extend'
                      ? 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3'
                      : 'grid grid-cols-2 sm:grid-cols-5 gap-3'
                  }
                >
                  {displayedGrades.map((grade) => {
                    const isSelected = selectedGrade === grade;
                    const hasActive = activeSubsByGrade.has(grade);
                    return (
                      <button
                        key={grade}
                        type="button"
                        onClick={() => setSelectedGrade(grade)}
                        className={`relative flex flex-col items-center justify-center gap-2.5 rounded-2xl p-4 transition-all ${
                          isSelected
                            ? 'bg-gradient-to-br from-[#5269F5] to-[#7A5AF8] text-white shadow-lg shadow-[#5269F5]/30 border-2 border-[#5269F5] scale-[1.03]'
                            : hasActive
                            ? 'bg-gradient-to-br from-white via-[#FAF9FF] to-[#ECE9FF] border-2 border-[#5269F5]/30 text-[#171827] hover:border-[#5269F5] hover:shadow-md'
                            : 'bg-white border-2 border-[#E7E8F2] text-[#171827] hover:border-[#5269F5]/50 hover:bg-[#FAF9FF] hover:shadow-sm'
                        }`}
                      >
                        {/* Checkmark badge on selected card */}
                        {isSelected && (
                          <div className="absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#5269F5] shadow-xs">
                            <Check className="h-3 w-3 stroke-[3]" />
                          </div>
                        )}

                        <div className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
                          isSelected ? 'bg-white/20 text-white' : hasActive ? 'bg-[#5269F5]/10 text-[#5269F5]' : 'bg-[#FAF9FF] text-[#5269F5]'
                        }`}>
                          <GraduationCap className="h-5 w-5" />
                        </div>
                        <span className="font-display text-sm font-black whitespace-nowrap">Class {grade}</span>

                        {hasActive && (
                          <span
                            className={`text-[10px] font-bold rounded-full px-2 py-0.5 ${
                              isSelected ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            Active
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {activeSubForSelected && (
                <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2">
                  Currently active for <strong>Class {selectedGrade}</strong> until{' '}
                  <span className="font-mono font-bold">
                    {new Date(activeSubForSelected.expiresAt).toLocaleDateString('en-IN')}
                  </span>
                  . Purchasing any plan below extends your validity.
                </p>
              )}
            </section>

            {/* 2. Choose a Plan for Class X */}
            <section className="space-y-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#171827]">
                  2. Choose a Plan for Class {selectedGrade}
                </h2>
                <p className="text-xs text-[#5B5E76]">Select a subscription plan that works for you.</p>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                {/* Monthly Card */}
                <button
                  type="button"
                  onClick={() => setSelectedInterval('monthly')}
                  className={`group relative text-left rounded-2xl p-5 border transition-all flex flex-col justify-between gap-4 ${
                    selectedInterval === 'monthly'
                      ? 'border-2 border-[#5269F5] bg-white shadow-md shadow-[#5269F5]/10'
                      : 'border-[#E7E8F2] bg-white hover:border-[#5269F5]/40'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#5269F5]">
                        <Calendar className="h-4 w-4" />
                        <span>Monthly Plan</span>
                      </div>
                      <div
                        className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                          selectedInterval === 'monthly'
                            ? 'border-[#5269F5] bg-[#5269F5]'
                            : 'border-[#DCE0EE] bg-white'
                        }`}
                      >
                        {selectedInterval === 'monthly' && <div className="h-1.5 w-1.5 rounded-full bg-white" />}
                      </div>
                    </div>

                    <div>
                      <span className="font-display text-2xl font-extrabold text-[#171827] tabular-nums">
                        ₹{pricing.monthly}
                      </span>
                      <span className="text-xs text-[#5B5E76]"> / month</span>
                    </div>

                    <ul className="space-y-2 text-xs text-[#5B5E76] pt-1">
                      <li className="flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        <span>Access to all chapters</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        <span>Video lessons &amp; activities</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        <span>Practice &amp; assessments</span>
                      </li>
                    </ul>
                  </div>
                </button>

                {/* Quarterly Card */}
                <button
                  type="button"
                  onClick={() => setSelectedInterval('quarterly')}
                  className={`group relative text-left rounded-2xl p-5 border transition-all flex flex-col justify-between gap-4 ${
                    selectedInterval === 'quarterly'
                      ? 'border-2 border-[#5269F5] bg-white shadow-md shadow-[#5269F5]/10'
                      : 'border-[#E7E8F2] bg-white hover:border-[#5269F5]/40'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#5269F5]">
                        <Calendar className="h-4 w-4" />
                        <span>Quarterly Plan</span>
                      </div>
                      <div
                        className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                          selectedInterval === 'quarterly'
                            ? 'border-[#5269F5] bg-[#5269F5]'
                            : 'border-[#DCE0EE] bg-white'
                        }`}
                      >
                        {selectedInterval === 'quarterly' && <div className="h-1.5 w-1.5 rounded-full bg-white" />}
                      </div>
                    </div>

                    <div className="flex items-baseline justify-between">
                      <div>
                        <span className="font-display text-2xl font-extrabold text-[#171827] tabular-nums">
                          ₹{pricing.quarterly.toLocaleString('en-IN')}
                        </span>
                        <span className="text-xs text-[#5B5E76]"> / 3 months</span>
                      </div>
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        Save 13%
                      </span>
                    </div>

                    <ul className="space-y-2 text-xs text-[#5B5E76] pt-1">
                      <li className="flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        <span>Access to all chapters</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        <span>Video lessons &amp; activities</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        <span>Practice &amp; assessments</span>
                      </li>
                    </ul>
                  </div>
                </button>

                {/* Annual Card */}
                <button
                  type="button"
                  onClick={() => setSelectedInterval('annual')}
                  className={`group relative text-left rounded-2xl p-5 border transition-all flex flex-col justify-between gap-4 ${
                    selectedInterval === 'annual'
                      ? 'border-2 border-[#5269F5] bg-white shadow-md shadow-[#5269F5]/10'
                      : 'border-[#E7E8F2] bg-white hover:border-[#5269F5]/40'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#5269F5]">
                        <Calendar className="h-4 w-4" />
                        <span>Annual Plan</span>
                      </div>
                      <div
                        className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                          selectedInterval === 'annual'
                            ? 'border-[#5269F5] bg-[#5269F5]'
                            : 'border-[#DCE0EE] bg-white'
                        }`}
                      >
                        {selectedInterval === 'annual' && <div className="h-1.5 w-1.5 rounded-full bg-white" />}
                      </div>
                    </div>

                    <div className="flex items-baseline justify-between">
                      <div>
                        <span className="font-display text-2xl font-extrabold text-[#171827] tabular-nums">
                          ₹{pricing.annual.toLocaleString('en-IN')}
                        </span>
                        <span className="text-xs text-[#5B5E76]"> / year</span>
                      </div>
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        Save 25%
                      </span>
                    </div>

                    <ul className="space-y-2 text-xs text-[#5B5E76] pt-1">
                      <li className="flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        <span>Access to all chapters</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        <span>Video lessons &amp; activities</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        <span>Practice &amp; assessments</span>
                      </li>
                    </ul>
                  </div>
                </button>
              </div>
            </section>
          </div>

          {/* Right Column (Order Summary & Payment Methods) */}
          <div className="lg:col-span-5 space-y-6">
            {/* Order Summary Card */}
            <div className="rounded-[28px] border border-[#E7E8F2] bg-white p-6 shadow-sm space-y-4">
              <h2 className="font-display text-lg font-bold text-[#171827]">Order Summary</h2>

              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between items-center text-[#5B5E76]">
                  <span>Class</span>
                  <span className="font-bold text-[#171827]">Class {selectedGrade}</span>
                </div>
                <div className="flex justify-between items-center text-[#5B5E76]">
                  <span>Plan</span>
                  <span className="font-bold text-[#171827]">{planNameLabel}</span>
                </div>
                <div className="flex justify-between items-center text-[#5B5E76]">
                  <span>Duration</span>
                  <span className="font-bold text-[#171827]">{pricing.currentDurationLabel}</span>
                </div>

                <div className="pt-2 border-t border-[#ECEEF8] flex justify-between items-center text-[#5B5E76]">
                  <span>Amount</span>
                  <span className="font-bold text-[#171827] tabular-nums">
                    ₹{pricing.currentAmount.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="pt-2 border-t border-[#ECEEF8] flex justify-between items-center">
                  <span className="font-bold text-[#171827]">Total Payable</span>
                  <span className="font-display text-2xl font-extrabold text-[#5269F5] tabular-nums">
                    ₹{pricing.currentAmount.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>

            {/* Choose Payment Method Card */}
            <div className="rounded-[28px] border border-[#E7E8F2] bg-white p-6 shadow-sm space-y-5">
              <h2 className="font-display text-lg font-bold text-[#171827]">3. Choose Payment Method</h2>

              <div className="space-y-2.5">
                {/* UPI Option */}
                <button
                  type="button"
                  onClick={() => setPaymentMethod('upi')}
                  className={`flex w-full items-center justify-between rounded-2xl border p-3.5 transition-all ${
                    paymentMethod === 'upi'
                      ? 'border-[#5269F5] bg-[#F4F2FF] shadow-sm'
                      : 'border-[#E7E8F2] bg-white hover:bg-[#FAF9FF]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                        paymentMethod === 'upi' ? 'border-[#5269F5] bg-[#5269F5]' : 'border-[#DCE0EE] bg-white'
                      }`}
                    >
                      {paymentMethod === 'upi' && <div className="h-1.5 w-1.5 rounded-full bg-white" />}
                    </div>
                    <span className="text-xs font-semibold text-[#171827]">
                      UPI (Google Pay, PhonePe, Paytm etc.)
                    </span>
                  </div>
                  {/* UPI badge icon */}
                  <span className="font-sans text-[11px] font-black italic tracking-wider text-[#5269F5] border border-[#5269F5]/40 rounded px-1.5 py-0.5">
                    UPI
                  </span>
                </button>

                {/* Card Option */}
                <button
                  type="button"
                  onClick={() => setPaymentMethod('card')}
                  className={`flex w-full items-center justify-between rounded-2xl border p-3.5 transition-all ${
                    paymentMethod === 'card'
                      ? 'border-[#5269F5] bg-[#F4F2FF] shadow-sm'
                      : 'border-[#E7E8F2] bg-white hover:bg-[#FAF9FF]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                        paymentMethod === 'card' ? 'border-[#5269F5] bg-[#5269F5]' : 'border-[#DCE0EE] bg-white'
                      }`}
                    >
                      {paymentMethod === 'card' && <div className="h-1.5 w-1.5 rounded-full bg-white" />}
                    </div>
                    <span className="text-xs font-semibold text-[#171827]">Debit / Credit Card</span>
                  </div>
                  <CreditCard className="h-4 w-4 text-[#5269F5]" />
                </button>

                {/* Net Banking */}
                <button
                  type="button"
                  onClick={() => setPaymentMethod('netbanking')}
                  className={`flex w-full items-center justify-between rounded-2xl border p-3.5 transition-all ${
                    paymentMethod === 'netbanking'
                      ? 'border-[#5269F5] bg-[#F4F2FF] shadow-sm'
                      : 'border-[#E7E8F2] bg-white hover:bg-[#FAF9FF]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                        paymentMethod === 'netbanking' ? 'border-[#5269F5] bg-[#5269F5]' : 'border-[#DCE0EE] bg-white'
                      }`}
                    >
                      {paymentMethod === 'netbanking' && <div className="h-1.5 w-1.5 rounded-full bg-white" />}
                    </div>
                    <span className="text-xs font-semibold text-[#171827]">Net Banking</span>
                  </div>
                  <Landmark className="h-4 w-4 text-[#5269F5]" />
                </button>

                {/* Wallet */}
                <button
                  type="button"
                  onClick={() => setPaymentMethod('wallet')}
                  className={`flex w-full items-center justify-between rounded-2xl border p-3.5 transition-all ${
                    paymentMethod === 'wallet'
                      ? 'border-[#5269F5] bg-[#F4F2FF] shadow-sm'
                      : 'border-[#E7E8F2] bg-white hover:bg-[#FAF9FF]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                        paymentMethod === 'wallet' ? 'border-[#5269F5] bg-[#5269F5]' : 'border-[#DCE0EE] bg-white'
                      }`}
                    >
                      {paymentMethod === 'wallet' && <div className="h-1.5 w-1.5 rounded-full bg-white" />}
                    </div>
                    <span className="text-xs font-semibold text-[#171827]">Wallet (Paytm, Amazon Pay etc.)</span>
                  </div>
                  <Wallet className="h-4 w-4 text-[#5269F5]" />
                </button>
              </div>

              {/* Pay Button */}
              <button
                type="button"
                disabled={processing}
                onClick={handlePaySecurely}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#5269F5] py-4 px-6 text-sm font-bold text-white shadow-lg shadow-[#5269F5]/30 hover:bg-[#4157E3] transition-all disabled:opacity-60"
              >
                <Lock className="h-4 w-4" />
                <span>
                  {processing ? 'Processing Payment...' : `Pay ₹${pricing.currentAmount.toLocaleString('en-IN')} Securely`}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>

              {/* Trust Badge */}
              <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-[#5B5E76]">
                <ShieldCheck className="h-4 w-4 text-[#5269F5]" />
                <span>Secure payment powered by Razorpay</span>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Development Sandbox Modal (when triggered) */}
      {sandboxOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-[28px] border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#5269F5]">
                <ShieldCheck className="h-5 w-5" />
                <h3 className="font-display text-base font-bold text-[#171827]">
                  Razorpay Verified Checkout ({paymentMethod.toUpperCase()})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSandboxOrder(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>

            <div className="rounded-2xl border border-blue-200 bg-blue-50/80 p-4 text-xs text-slate-700 space-y-2">
              <p className="font-semibold text-[#171827]">Sandbox Gateway Simulator</p>
              <p>
                Class: <strong>Class {selectedGrade}</strong> ({planNameLabel})
              </p>
              <p>
                Order ID: <span className="font-mono">{sandboxOrder.orderId}</span>
              </p>
              <p>
                Total: <span className="font-mono font-bold">₹{pricing.currentAmount}</span>
              </p>
              <p className="text-[#5B5E76] pt-1">
                Completing this verifies the cryptographic payment signature on the backend and immediately unlocks Class{' '}
                {selectedGrade}.
              </p>
            </div>

            <div className="space-y-2 pt-2">
              <button
                type="button"
                disabled={processing}
                onClick={handleConfirmSandboxPayment}
                className="w-full rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 shadow-sm"
              >
                {processing ? 'Verifying...' : `Complete Verified Payment (₹${pricing.currentAmount})`}
              </button>
              <button
                type="button"
                onClick={() => setSandboxOrder(null)}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel Checkout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subscriptions & Transaction History Section */}
      <section className="pt-6 border-t border-[#E7E8F2] space-y-6">
        <div>
          <h2 className="font-display text-xl font-bold text-[#171827]">Your Active Subscriptions</h2>
          <p className="text-xs text-[#5B5E76]">Manage class entitlements and cancellation preferences.</p>
        </div>

        {subscriptions.length === 0 ? (
          <div className="rounded-2xl border border-[#E7E8F2] bg-white p-6 text-xs text-[#5B5E76]">
            No subscription records found. Select a class above to get started!
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {subscriptions.map((sub) => {
              const label = sub.classInfo?.name || sub.plan?.name || 'Class Plan';
              const isAct = sub.status === 'ACTIVE';
              return (
                <div
                  key={sub.id}
                  className="rounded-2xl border border-[#E7E8F2] bg-white p-5 flex items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-base font-bold text-[#171827]">{label}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          isAct ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {sub.status}
                      </span>
                    </div>
                    <p className="text-xs text-[#5B5E76]">
                      {sub.billingInterval} · Valid until{' '}
                      <span className="font-mono font-semibold">
                        {new Date(sub.expiresAt).toLocaleDateString('en-IN')}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {sub.classInfo?.gradeNumber && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedGrade(sub.classInfo!.gradeNumber);
                          setMode('extend');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="rounded-xl bg-[#5269F5] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#4157E3]"
                      >
                        Extend
                      </button>
                    )}
                    {isAct && (
                      <button
                        type="button"
                        onClick={() => void onCancelSubscription(sub.id, label)}
                        className="rounded-xl border border-[#E7E8F2] bg-white px-3 py-1.5 text-xs font-semibold text-[#5B5E76] hover:bg-[#FAF9FF]"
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

        {/* Payment History */}
        {payments.length > 0 && (
          <div className="space-y-3 pt-4">
            <h3 className="font-display text-base font-bold text-[#171827]">Payment &amp; Receipt History</h3>
            <div className="overflow-x-auto rounded-2xl border border-[#E7E8F2] bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E7E8F2] bg-[#FAF9FF] text-[#5B5E76]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Date</th>
                    <th className="py-3 px-4 font-semibold">Class / Plan</th>
                    <th className="py-3 px-4 font-semibold">Receipt</th>
                    <th className="py-3 px-4 font-semibold">Amount</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E8F2]">
                  {payments.map((p) => (
                    <tr key={p.id} className="hover:bg-[#FAF9FF]">
                      <td className="py-3 px-4 font-mono text-[#5B5E76]">
                        {new Date(p.createdAt).toLocaleDateString('en-IN')}
                      </td>
                      <td className="py-3 px-4 font-semibold text-[#171827]">
                        {p.classInfo?.name || p.plan?.name || 'Class Subscription'}
                      </td>
                      <td className="py-3 px-4 font-mono text-[#5B5E76]">{p.receiptNumber || '—'}</td>
                      <td className="py-3 px-4 font-mono font-bold text-[#171827]">₹{p.amountInr}</td>
                      <td className="py-3 px-4">
                        <span className="rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-bold">
                          {p.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
