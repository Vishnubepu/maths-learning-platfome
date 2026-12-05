import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  GraduationCap,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';

export interface ClassPlanItem {
  id: string;
  classId: string;
  code: string;
  name: string;
  description: string;
  billingCycle: string;
  priceInr: number;
  monthlyPriceInr: number | null;
  quarterlyPriceInr: number | null;
  annualPriceInr: number | null;
  durationDays: number;
  trialDays: number;
  features: string[];
  isActive: boolean;
  classInfo?: { id: string; gradeNumber: number; name: string } | null;
  coursesIncluded?: Array<{ id: string; title: string; slug: string }>;
  lessonCount?: number;
}

export interface PlanSelection {
  plan: ClassPlanItem;
  billingInterval: 'monthly' | 'quarterly' | 'annual' | 'trial';
  targetStudentId?: string;
  targetStudentName?: string;
}

interface CheckoutModalProps {
  selection?: PlanSelection | null;
  onClose: () => void;
  onSuccess: () => void;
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

type CheckoutStep =
  | 'select_class'
  | 'select_plan'
  | 'review'
  | 'payment_methods'
  | 'sandbox_pay'
  | 'failed'
  | 'receipt';

function resolveDisplayPricing(plan: ClassPlanItem, interval: PlanSelection['billingInterval']) {
  if (interval === 'trial') {
    return { amountInr: 0, durationDays: plan.trialDays || 7, label: 'Free Trial' };
  }
  if (interval === 'quarterly') {
    return {
      amountInr: plan.quarterlyPriceInr ?? plan.priceInr * 3,
      durationDays: 90,
      label: 'Quarterly',
    };
  }
  if (interval === 'annual') {
    return {
      amountInr: plan.annualPriceInr ?? plan.priceInr * 10,
      durationDays: 365,
      label: 'Annual',
    };
  }
  return {
    amountInr: plan.monthlyPriceInr ?? plan.priceInr,
    durationDays: plan.durationDays || 30,
    label: 'Monthly',
  };
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  selection,
  onClose,
  onSuccess,
}) => {
  const [step, setStep] = useState<CheckoutStep>(selection ? 'review' : 'select_class');
  const [plans, setPlans] = useState<ClassPlanItem[]>([]);
  const [selectedGrade, setSelectedGrade] = useState<number>(selection?.plan?.classInfo?.gradeNumber ?? 5);
  const [selectedPlanItem, setSelectedPlanItem] = useState<ClassPlanItem | null>(selection?.plan ?? null);
  const [selectedInterval, setSelectedInterval] = useState<PlanSelection['billingInterval']>(
    selection?.billingInterval ?? 'monthly'
  );
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'card' | 'netbanking' | 'wallet'>('upi');

  const [orderInfo, setOrderInfo] = useState<OrderResponse | null>(null);
  const [receipt, setReceipt] = useState<VerifyResponse['payment'] | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ plans: ClassPlanItem[] }>('/api/plans/classes')
      .then((res) => {
        const list = res.plans || [];
        setPlans(list);
        if (!selectedPlanItem && list.length > 0) {
          const defaultPlan = list.find((p) => p.classInfo?.gradeNumber === selectedGrade) || list[0];
          setSelectedPlanItem(defaultPlan);
        }
      })
      .catch(() => {});
  }, [selectedGrade, selectedPlanItem]);

  const activePlan = selectedPlanItem || plans.find((p) => p.classInfo?.gradeNumber === selectedGrade) || plans[0];
  const pricing = activePlan ? resolveDisplayPricing(activePlan, selectedInterval) : { amountInr: 0, durationDays: 30, label: 'Monthly' };
  const classLabel = activePlan?.classInfo?.name || `Class ${selectedGrade}`;

  const openRazorpayLiveWidget = (order: OrderResponse) => {
    const w = window as unknown as {
      Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
    };
    if (!w.Razorpay) {
      setOrderInfo(order);
      setStep('sandbox_pay');
      return;
    }
    const rzp = new w.Razorpay({
      key: order.keyId,
      amount: order.amountPaise,
      currency: 'INR',
      name: 'Vees Square',
      description: `${classLabel} (${pricing.label})`,
      order_id: order.orderId,
      handler: async (resp: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        setLoading(true);
        try {
          const verified = await apiFetch<VerifyResponse>('/api/payments/verify', {
            method: 'POST',
            body: JSON.stringify({
              razorpayOrderId: resp.razorpay_order_id,
              razorpayPaymentId: resp.razorpay_payment_id,
              razorpaySignature: resp.razorpay_signature,
            }),
          });
          setReceipt(verified.payment);
          setExpiresAt(verified.subscription?.expiresAt ?? null);
          setStep('receipt');
          onSuccess();
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Signature verification failed.');
          setStep('failed');
        } finally {
          setLoading(false);
        }
      },
      modal: {
        ondismiss: () => {
          if (order.orderId) {
            void apiFetch('/api/payments/fail', {
              method: 'POST',
              body: JSON.stringify({
                razorpayOrderId: order.orderId,
                reason: 'Checkout dismissed before completion',
              }),
            }).catch(() => {});
          }
        },
      },
    });
    rzp.open();
  };

  const handleStartOrder = async () => {
    if (!activePlan) return;
    setError(null);
    setLoading(true);
    try {
      const order = await apiFetch<OrderResponse>('/api/payments/create-order', {
        method: 'POST',
        body: JSON.stringify({
          planId: activePlan.id,
          billingInterval: selectedInterval,
          ...(selection?.targetStudentId ? { targetStudentId: selection.targetStudentId } : {}),
        }),
      });

      if (order.freeActivated) {
        setReceipt({
          receiptNumber: 'FREE-TRIAL',
          razorpayPaymentId: 'trial-activated',
          amountInr: 0,
        });
        setStep('receipt');
        onSuccess();
        return;
      }

      if (order.mode === 'live') {
        openRazorpayLiveWidget(order);
        return;
      }

      setOrderInfo(order);
      setStep('sandbox_pay');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start checkout.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmSandboxPayment = async () => {
    if (!orderInfo?.orderId) return;
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<VerifyResponse>('/api/payments/verify', {
        method: 'POST',
        body: JSON.stringify({
          razorpayOrderId: orderInfo.orderId,
          sandboxSimulate: true,
        }),
      });
      setReceipt(res.payment);
      setExpiresAt(res.subscription?.expiresAt ?? null);
      setStep('receipt');
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment verification failed.');
      setStep('failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSimulateFailure = async () => {
    if (!orderInfo?.orderId) return;
    setLoading(true);
    try {
      await apiFetch('/api/payments/fail', {
        method: 'POST',
        body: JSON.stringify({
          razorpayOrderId: orderInfo.orderId,
          reason: 'Simulated gateway decline in sandbox checkout',
        }),
      });
      setError('Payment declined by gateway. No subscription access was granted.');
      setStep('failed');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment failed.');
      setStep('failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-modal-title"
    >
      <div className="w-full max-w-lg rounded-[28px] border border-slate-200 bg-white p-6 sm:p-8 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#5269F5]">
              {step === 'select_class' ? 'Step 1 of 3 · Choose Class' : step === 'select_plan' ? 'Step 2 of 3 · Choose Plan' : 'Step 3 of 3 · Secure Checkout'}
            </p>
            <h2 id="checkout-modal-title" className="mt-1 font-display text-xl font-bold text-[#171827]">
              {step === 'select_class'
                ? 'Which Class Do You Want to Subscribe to?'
                : step === 'select_plan'
                ? `Select Plan for ${classLabel}`
                : `${classLabel} · Order Summary & Payment`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900">
            {error}
          </div>
        )}

        {/* STEP 1: SELECT CLASS */}
        {step === 'select_class' && (
          <div className="mt-6 space-y-4">
            <p className="text-sm text-slate-600">
              Each class requires an independent subscription. Select the grade you wish to unlock:
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {Array.from({ length: 10 }, (_, i) => i + 1).map((grade) => {
                const planMatch = plans.find((p) => p.classInfo?.gradeNumber === grade);
                const isSelected = selectedGrade === grade;
                return (
                  <button
                    key={grade}
                    type="button"
                    onClick={() => {
                      setSelectedGrade(grade);
                      if (planMatch) setSelectedPlanItem(planMatch);
                    }}
                    className={`rounded-2xl border p-4 text-left transition-all flex flex-col justify-between gap-3 ${
                      isSelected
                        ? 'border-[#5269F5] bg-[#F4F2FF] shadow-sm'
                        : 'border-slate-200 bg-white hover:border-[#5269F5]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <GraduationCap className={`h-5 w-5 ${isSelected ? 'text-[#5269F5]' : 'text-slate-400'}`} />
                      <span className="text-xs font-bold text-slate-600 font-mono">Class {grade}</span>
                    </div>
                    <div>
                      <p className="font-display text-base font-bold text-[#171827]">Class {grade}</p>
                      <p className="text-[11px] text-slate-500">
                        {planMatch ? `₹${planMatch.monthlyPriceInr ?? planMatch.priceInr}/mo` : 'Mathematics'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="pt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setStep('select_plan')}
                className="inline-flex items-center gap-2 rounded-xl bg-[#5269F5] px-6 py-3 text-sm font-semibold text-white hover:bg-[#4157E3]"
              >
                <span>Continue to Plans</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: SELECT PLAN */}
        {step === 'select_plan' && activePlan && (
          <div className="mt-6 space-y-5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-slate-700">Available Plans for {classLabel}</p>
              <button
                type="button"
                onClick={() => setStep('select_class')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#5269F5] hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Change Class
              </button>
            </div>

            <div className="space-y-3">
              {[
                { id: 'monthly' as const, label: 'Monthly Plan', price: activePlan.monthlyPriceInr ?? activePlan.priceInr, days: `${activePlan.durationDays || 30} days access` },
                ...(activePlan.quarterlyPriceInr !== null
                  ? [{ id: 'quarterly' as const, label: 'Quarterly Plan', price: activePlan.quarterlyPriceInr, days: '90 days access · Save 10%' }]
                  : []),
                ...(activePlan.annualPriceInr !== null
                  ? [{ id: 'annual' as const, label: 'Annual Plan', price: activePlan.annualPriceInr, days: '365 days access · Best Value' }]
                  : []),
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedInterval(opt.id)}
                  className={`flex w-full items-center justify-between rounded-2xl border p-4 text-left transition-all ${
                    selectedInterval === opt.id
                      ? 'border-[#5269F5] bg-[#F4F2FF] shadow-sm'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div>
                    <p className="font-display text-base font-bold text-[#171827]">{opt.label}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{opt.days}</p>
                  </div>
                  <span className="font-mono text-xl font-bold text-[#171827] tabular-nums">
                    ₹{opt.price}
                  </span>
                </button>
              ))}
            </div>

            <div className="pt-2 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep('select_class')}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => setStep('review')}
                className="inline-flex items-center gap-2 rounded-xl bg-[#5269F5] px-6 py-3 text-sm font-semibold text-white hover:bg-[#4157E3]"
              >
                <span>Review Order Summary</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: ORDER SUMMARY & PAYMENT METHODS */}
        {step === 'review' && activePlan && (
          <div className="mt-6 space-y-5">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-5 space-y-3">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <span className="text-xs font-semibold text-slate-500">Selected Item</span>
                <button
                  type="button"
                  onClick={() => setStep('select_plan')}
                  className="text-xs font-semibold text-[#5269F5] hover:underline"
                >
                  Change Plan
                </button>
              </div>
              <div className="flex items-baseline justify-between">
                <div>
                  <p className="font-display text-base font-bold text-[#171827]">{classLabel} · {pricing.label}</p>
                  <p className="text-xs text-slate-500">Duration: {pricing.durationDays} days access</p>
                </div>
                <span className="font-mono text-xl font-bold text-[#171827] tabular-nums">
                  {pricing.amountInr === 0 ? 'Free' : `₹${pricing.amountInr}`}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-200 text-xs text-slate-600 flex justify-between">
                <span>Taxes & Processing (GST 18% inclusive)</span>
                <span className="font-mono">₹0.00</span>
              </div>
              <div className="pt-2 border-t border-slate-200 text-sm font-bold text-[#171827] flex justify-between">
                <span>Total Payable Amount</span>
                <span className="font-mono text-base text-[#5269F5]">
                  {pricing.amountInr === 0 ? 'Free' : `₹${pricing.amountInr}`}
                </span>
              </div>
            </div>

            {pricing.amountInr > 0 && (
              <div className="space-y-3">
                <p className="text-xs font-semibold text-slate-700">Choose Payment Method</p>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { id: 'upi' as const, label: 'UPI / QR', icon: Smartphone },
                    { id: 'card' as const, label: 'Credit / Debit Card', icon: CreditCard },
                    { id: 'netbanking' as const, label: 'Net Banking', icon: ShieldCheck },
                    { id: 'wallet' as const, label: 'Wallets', icon: Wallet },
                  ].map((m) => {
                    const IconComp = m.icon;
                    const isSel = paymentMethod === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPaymentMethod(m.id)}
                        className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition-all ${
                          isSel ? 'border-[#5269F5] bg-[#F4F2FF] text-[#171827]' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <IconComp className={`h-4 w-4 ${isSel ? 'text-[#5269F5]' : 'text-slate-400'}`} />
                        <span className="text-xs font-semibold">{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="pt-3 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep('select_plan')}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Back
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handleStartOrder}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#5269F5] px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#4157E3] disabled:opacity-60"
              >
                <CreditCard className="h-4 w-4" />
                {loading
                  ? 'Initializing Secure Gateway...'
                  : pricing.amountInr === 0
                  ? `Start ${pricing.durationDays}-Day Free Trial`
                  : `Proceed to Pay ₹${pricing.amountInr}`}
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: SANDBOX / RAZORPAY PAYMENT SIMULATION */}
        {step === 'sandbox_pay' && orderInfo && (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-slate-700 space-y-2">
              <p className="font-semibold text-[#171827]">
                Razorpay Secure Gateway · {paymentMethod.toUpperCase()} Checkout
              </p>
              <p>
                Order ID: <span className="font-mono">{orderInfo.orderId}</span>
              </p>
              <p>
                Amount: <span className="font-mono font-bold">₹{pricing.amountInr}</span>
              </p>
              <p className="text-slate-600 pt-1">
                Verified via server-side HMAC-SHA256 signature verification. Subscription access unlocks only after verified success.
              </p>
            </div>
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={loading}
                onClick={handleConfirmSandboxPayment}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 shadow-sm"
              >
                <ShieldCheck className="h-4 w-4" />
                {loading ? 'Verifying Payment...' : `Complete Verified Payment (₹{pricing.amountInr})`}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handleSimulateFailure}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
              >
                Simulate Payment Failure / Decline
              </button>
            </div>
          </div>
        )}

        {/* PAYMENT FAILED */}
        {step === 'failed' && (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900 flex items-start gap-3">
              <AlertCircle className="h-5 w-5 shrink-0 text-rose-600 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold text-sm">Payment Could Not Be Completed</p>
                <p>
                  Your transaction was declined or cancelled. No subscription access has been granted for {classLabel}.
                </p>
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep('review');
                }}
                className="flex-1 rounded-xl bg-[#5269F5] px-4 py-3 text-sm font-semibold text-white hover:bg-[#4157E3]"
              >
                Retry Payment
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        )}

        {/* PAYMENT RECEIPT / SUCCESS */}
        {step === 'receipt' && receipt && (
          <div className="mt-6 space-y-5">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 space-y-3">
              <div className="flex items-center gap-2 text-base font-bold text-emerald-900">
                <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                Payment Successful & Subscription Activated!
              </div>
              <p className="text-xs text-emerald-800">
                {classLabel} has been successfully unlocked for your learning profile.
              </p>
              <dl className="mt-2 space-y-2 text-xs text-slate-700 pt-2 border-t border-emerald-200">
                <div className="flex justify-between">
                  <dt>Selected Class & Plan</dt>
                  <dd className="font-semibold text-[#171827]">{classLabel} · {pricing.label}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Receipt Number</dt>
                  <dd className="font-mono font-semibold">{receipt.receiptNumber}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Transaction Reference</dt>
                  <dd className="font-mono">{receipt.razorpayPaymentId}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Amount Paid</dt>
                  <dd className="font-mono font-semibold tabular-nums">₹{receipt.amountInr}</dd>
                </div>
                {expiresAt && (
                  <div className="flex justify-between">
                    <dt>Subscription Validity</dt>
                    <dd className="font-mono tabular-nums font-semibold text-emerald-800">
                      Until {new Date(expiresAt).toLocaleDateString('en-IN')}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-xl bg-[#171827] px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800 shadow-sm"
            >
              Go to Dashboard
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
