import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  CheckCircle2,
  CreditCard,
  Gift,
  GraduationCap,
  Shield,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import {
  validateStudentInput,
  validateSubscriptionInput,
} from '../../utils/userManagementRules';
import type {
  DirectoryAdminCategory,
  DirectoryClass,
  DirectoryCourse,
  DirectoryCurriculum,
  DirectoryPayment,
  DirectoryPlan,
  DirectorySubscription,
  DirectoryTeacherAssignment,
  DirectoryUser,
} from './userManagementTypes';

const modalOverlayCls =
  'fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm';
const modalCardCls =
  'relative w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-[28px] border border-pink-500/30 bg-[#121420] p-6 text-white shadow-2xl shadow-black/60';
const inputCls =
  'w-full rounded-xl border border-white/15 bg-[#0B0D14] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-pink-500 focus:outline-none';
const labelCls = 'block text-xs font-semibold text-slate-300 mb-1.5';
const primaryBtnCls =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-pink-500/20 hover:from-pink-400 hover:to-rose-500 disabled:opacity-50 cursor-pointer';
const secondaryBtnCls =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-white/10 disabled:opacity-50 cursor-pointer';

// ---------------------------------------------------------------------------
// 1. CONFIRM ACTION MODAL
// ---------------------------------------------------------------------------
export interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel: string;
  tone?: 'danger' | 'warning';
  onConfirm: () => Promise<void>;
}

export const ConfirmActionModal: React.FC<{
  dialog: ConfirmDialogState | null;
  onClose: () => void;
}> = ({ dialog, onClose }) => {
  const [busy, setBusy] = useState(false);

  if (!dialog) return null;

  const handleConfirm = async () => {
    setBusy(true);
    try {
      await dialog.onConfirm();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={modalOverlayCls} role="dialog" aria-modal="true" aria-labelledby="confirm-dialog-title">
      <div className="w-full max-w-md rounded-[24px] border border-rose-500/30 bg-[#121420] p-6 text-white shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <h3 id="confirm-dialog-title" className="font-display text-lg font-bold text-white">
              {dialog.title}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{dialog.message}</p>
          </div>
        </div>
        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button type="button" onClick={onClose} disabled={busy} className={secondaryBtnCls}>
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-50 cursor-pointer"
          >
            {busy ? 'Processing...' : dialog.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 2. ADD / EDIT STUDENT MODAL
// ---------------------------------------------------------------------------
export const StudentFormModal: React.FC<{
  open: boolean;
  editingStudent: DirectoryUser | null;
  defaultCurriculumId?: string;
  defaultClassId?: string;
  curricula: DirectoryCurriculum[];
  classes: DirectoryClass[];
  onClose: () => void;
  onSuccess: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}> = ({
  open,
  editingStudent,
  defaultCurriculumId,
  defaultClassId,
  curricula,
  classes,
  onClose,
  onSuccess,
  onError,
}) => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [curriculumId, setCurriculumId] = useState('');
  const [classId, setClassId] = useState('');
  const [phone, setPhone] = useState('');
  const [parentContact, setParentContact] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [formErr, setFormErr] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFormErr('');
    if (editingStudent) {
      setFullName(editingStudent.fullName || '');
      setEmail(editingStudent.email || '');
      setCurriculumId(editingStudent.curriculumId || curricula[0]?.id || '');
      const matchedCls =
        classes.find((c) => c.id === editingStudent.selectedClassId) ||
        classes.find((c) => c.gradeNumber === editingStudent.classNumber);
      setClassId(matchedCls?.id || classes[0]?.id || '');
      setPhone(editingStudent.phone || '');
      setParentContact(editingStudent.parentContact || '');
      setIsActive(editingStudent.isActive);
    } else {
      setFullName('');
      setEmail('');
      setCurriculumId(defaultCurriculumId || curricula[0]?.id || '');
      setClassId(defaultClassId || classes[5]?.id || classes[0]?.id || '');
      setPhone('');
      setParentContact('');
      setIsActive(true);
    }
  }, [open, editingStudent, defaultCurriculumId, defaultClassId, curricula, classes]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');
    const check = validateStudentInput({ fullName, email, curriculumId, classId });
    if (!check.isValid) {
      setFormErr(check.error || 'Please check student fields.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingStudent) {
        await apiFetch(`/api/admin/users/${editingStudent.id}/student`, {
          method: 'PATCH',
          body: JSON.stringify({
            fullName: fullName.trim(),
            email: email.trim(),
            curriculumId,
            classId,
            phone: phone.trim() || null,
            parentContact: parentContact.trim() || null,
            isActive,
          }),
        });
        await onSuccess(`Updated student profile for ${fullName.trim()}.`);
      } else {
        await apiFetch('/api/admin/users/students', {
          method: 'POST',
          body: JSON.stringify({
            fullName: fullName.trim(),
            email: email.trim(),
            curriculumId,
            classId,
            phone: phone.trim() || null,
            parentContact: parentContact.trim() || null,
            isActive,
          }),
        });
        await onSuccess(`Student ${fullName.trim()} registered (No active subscription auto-granted).`);
      }
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save student.';
      setFormErr(msg);
      onError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={modalOverlayCls} role="dialog" aria-modal="true" aria-labelledby="student-modal-title">
      <div className={modalCardCls}>
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <h2 id="student-modal-title" className="font-display text-lg font-bold text-white">
              {editingStudent ? 'Edit Student Profile' : 'Add New Student'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {editingStudent
                ? `Student ID: ${editingStudent.id.slice(0, 8).toUpperCase()}`
                : 'Registering a student creates an account without auto-activating a paid subscription.'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close student modal"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {formErr && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              {formErr}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="student-fullname" className={labelCls}>
                Student Full Name *
              </label>
              <input
                id="student-fullname"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Aarav Nair"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="student-email" className={labelCls}>
                Email Address *
              </label>
              <input
                id="student-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@example.com"
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="student-curriculum" className={labelCls}>
                Curriculum *
              </label>
              <select
                id="student-curriculum"
                value={curriculumId}
                onChange={(e) => setCurriculumId(e.target.value)}
                className={inputCls}
              >
                {curricula.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="student-class" className={labelCls}>
                Assigned Class *
              </label>
              <select
                id="student-class"
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className={inputCls}
              >
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="student-phone" className={labelCls}>
                Student Contact Number
              </label>
              <input
                id="student-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="student-parent-contact" className={labelCls}>
                Parent / Guardian Contact
              </label>
              <input
                id="student-parent-contact"
                type="text"
                value={parentContact}
                onChange={(e) => setParentContact(e.target.value)}
                placeholder="Parent phone or email"
                className={inputCls}
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B0D14] px-4 py-3">
            <div>
              <p className="text-xs font-semibold text-white">Account Activation Status</p>
              <p className="text-[11px] text-slate-400">
                Disabled students cannot sign in to the student workspace.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded border-white/20 bg-white/10 text-pink-500 focus:ring-pink-500"
              />
              <span className="text-xs font-semibold text-emerald-300">
                {isActive ? 'Active' : 'Disabled'}
              </span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className={secondaryBtnCls}>
              Cancel
            </button>
            <button type="submit" disabled={submitting} className={primaryBtnCls}>
              {submitting ? 'Saving...' : editingStudent ? 'Save Changes' : 'Register Student'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 3. INDIVIDUAL SUBSCRIPTION MANAGEMENT MODAL
// ---------------------------------------------------------------------------
export const SubscriptionManageModal: React.FC<{
  open: boolean;
  student: DirectoryUser | null;
  targetClassId?: string;
  existingSubscription?: DirectorySubscription | null;
  classes: DirectoryClass[];
  plans: DirectoryPlan[];
  onClose: () => void;
  onSuccess: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
}> = ({
  open,
  student,
  targetClassId,
  existingSubscription,
  classes,
  plans,
  onClose,
  onSuccess,
  onError,
  onRequestConfirm,
}) => {
  const [classId, setClassId] = useState('');
  const [planId, setPlanId] = useState('');
  const [durationDays, setDurationDays] = useState(30);
  const [startsAt, setStartsAt] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [status, setStatus] = useState('ACTIVE');
  const [isComplimentary, setIsComplimentary] = useState(true);
  const [paymentStatus, setPaymentStatus] = useState<'PAID' | 'COMPLIMENTARY' | 'PENDING'>('COMPLIMENTARY');
  const [paymentReference, setPaymentReference] = useState('');
  const [notes, setNotes] = useState('');
  const [formErr, setFormErr] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const toDateInput = (d: Date | string) => {
    const dt = new Date(d);
    if (Number.isNaN(dt.getTime())) return new Date().toISOString().slice(0, 10);
    return dt.toISOString().slice(0, 10);
  };

  useEffect(() => {
    if (!open || !student) return;
    setFormErr('');

    const initClassId =
      existingSubscription?.classId ||
      targetClassId ||
      student.selectedClassId ||
      classes[0]?.id ||
      '';
    setClassId(initClassId);

    const matchingPlan =
      plans.find((p) => p.id === existingSubscription?.planId) ||
      plans.find((p) => p.classId === initClassId) ||
      plans[0];
    setPlanId(matchingPlan?.id || '');

    if (existingSubscription) {
      setStartsAt(toDateInput(existingSubscription.startsAt));
      setExpiresAt(toDateInput(existingSubscription.expiresAt));
      const diffDays = Math.max(
        1,
        Math.round(
          (new Date(existingSubscription.expiresAt).getTime() -
            new Date(existingSubscription.startsAt).getTime()) /
            86400_000
        )
      );
      setDurationDays(diffDays);
      setStatus(existingSubscription.status || 'ACTIVE');
      setIsComplimentary(Boolean(existingSubscription.isComplimentary));
      setPaymentStatus(existingSubscription.isComplimentary ? 'COMPLIMENTARY' : 'PAID');
      setNotes(existingSubscription.notes || '');
      setPaymentReference('');
    } else {
      const now = new Date();
      const days = matchingPlan?.durationDays || 30;
      const exp = new Date(now.getTime() + days * 86400_000);
      setStartsAt(toDateInput(now));
      setExpiresAt(toDateInput(exp));
      setDurationDays(days);
      setStatus('ACTIVE');
      setIsComplimentary(true);
      setPaymentStatus('COMPLIMENTARY');
      setNotes('Admin managed class subscription');
      setPaymentReference('');
    }
  }, [open, student, targetClassId, existingSubscription, classes, plans]);

  if (!open || !student) return null;

  const classPlans = plans.filter((p) => !p.classId || p.classId === classId);
  const availablePlans = classPlans.length > 0 ? classPlans : plans;

  const handleClassChange = (nextClassId: string) => {
    setClassId(nextClassId);
    const nextPlan = plans.find((p) => p.classId === nextClassId) || plans[0];
    if (nextPlan) setPlanId(nextPlan.id);
  };

  const handleDurationPreset = (days: number) => {
    setDurationDays(days);
    const base = startsAt ? new Date(startsAt) : new Date();
    const exp = new Date(base.getTime() + days * 86400_000);
    setExpiresAt(toDateInput(exp));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');
    const check = validateSubscriptionInput({
      studentId: student.id,
      classId,
      planId,
      durationDays: Number(durationDays),
    });
    if (!check.isValid) {
      setFormErr(check.error || 'Please check subscription fields.');
      return;
    }

    setSubmitting(true);
    try {
      if (existingSubscription) {
        await apiFetch(`/api/admin/subscriptions/${existingSubscription.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            classId,
            planId,
            status,
            startsAt: new Date(startsAt).toISOString(),
            expiresAt: new Date(expiresAt).toISOString(),
            isComplimentary,
            notes,
          }),
        });
        await onSuccess(`Subscription updated for ${student.fullName}.`);
      } else {
        await apiFetch('/api/admin/subscriptions/custom', {
          method: 'POST',
          body: JSON.stringify({
            studentId: student.id,
            classId,
            planId,
            durationDays: Number(durationDays),
            startsAt: new Date(startsAt).toISOString(),
            expiresAt: new Date(expiresAt).toISOString(),
            isComplimentary,
            status,
            notes,
            paymentStatus: isComplimentary ? 'COMPLIMENTARY' : paymentStatus,
            paymentReference: paymentReference.trim() || undefined,
          }),
        });
        await onSuccess(`Subscription assigned for ${student.fullName}.`);
      }
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save subscription.';
      setFormErr(msg);
      onError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickLifecycle = async (action: 'extend' | 'renew' | 'suspend' | 'refund') => {
    if (!existingSubscription) return;
    setSubmitting(true);
    try {
      if (action === 'extend') {
        await apiFetch(`/api/admin/subscriptions/${existingSubscription.id}/extend`, {
          method: 'POST',
          body: JSON.stringify({ extraDays: 30 }),
        });
        await onSuccess(`Extended subscription by 30 days for ${student.fullName}.`);
      } else if (action === 'renew') {
        await apiFetch(`/api/admin/subscriptions/${existingSubscription.id}/renew`, {
          method: 'POST',
          body: JSON.stringify({ days: durationDays || 30 }),
        });
        await onSuccess(`Renewed subscription for ${student.fullName}.`);
      } else if (action === 'suspend') {
        await apiFetch(`/api/admin/subscriptions/${existingSubscription.id}/suspend`, {
          method: 'POST',
          body: JSON.stringify({ reason: notes || 'Suspended by administrator' }),
        });
        await onSuccess(`Suspended subscription for ${student.fullName}.`);
      } else if (action === 'refund') {
        await apiFetch(`/api/admin/subscriptions/${existingSubscription.id}/refund`, {
          method: 'POST',
          body: JSON.stringify({ reason: notes || 'Refunded by administrator' }),
        });
        await onSuccess(`Refunded subscription for ${student.fullName}.`);
      }
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Subscription action failed.';
      setFormErr(msg);
      onError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = () => {
    if (!existingSubscription) return;
    onRequestConfirm({
      title: 'Revoke Student Subscription?',
      message: `Are you sure you want to revoke ${student.fullName}'s subscription for this class? Payment records and audit logs will be preserved.`,
      confirmLabel: 'Revoke Subscription',
      tone: 'danger',
      onConfirm: async () => {
        await apiFetch(`/api/admin/subscriptions/${existingSubscription.id}`, {
          method: 'DELETE',
          body: JSON.stringify({ reason: notes || 'Revoked via Admin Users & Roles' }),
        });
        await onSuccess(`Revoked subscription for ${student.fullName}.`);
        onClose();
      },
    });
  };

  return (
    <div className={modalOverlayCls} role="dialog" aria-modal="true" aria-labelledby="sub-modal-title">
      <div className={modalCardCls}>
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <h2 id="sub-modal-title" className="font-display text-lg font-bold text-white">
              {existingSubscription ? 'Manage Class Subscription' : 'Assign Class Subscription'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Student: <span className="font-semibold text-pink-300">{student.fullName}</span> ({student.email})
            </p>
          </div>
          <button
            type="button"
            aria-label="Close subscription modal"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-pink-500/20 bg-pink-500/5 px-3.5 py-2.5 text-[11px] text-pink-200">
          Class-Specific Isolation: Assigning or expiring a subscription here affects ONLY the selected class and keeps other class subscriptions isolated.
        </div>

        <form onSubmit={handleSave} className="mt-4 space-y-4">
          {formErr && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              {formErr}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sub-class-select" className={labelCls}>
                Target Class *
              </label>
              <select
                id="sub-class-select"
                value={classId}
                onChange={(e) => handleClassChange(e.target.value)}
                className={inputCls}
              >
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sub-plan-select" className={labelCls}>
                Subscription Plan *
              </label>
              <select
                id="sub-plan-select"
                value={planId}
                onChange={(e) => setPlanId(e.target.value)}
                className={inputCls}
              >
                {availablePlans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (₹{p.priceInr})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <span className={labelCls}>Quick Duration Presets</span>
            <div className="flex flex-wrap gap-2">
              {[
                { label: '7 Days (Trial)', days: 7 },
                { label: '30 Days (Monthly)', days: 30 },
                { label: '90 Days (Quarterly)', days: 90 },
                { label: '365 Days (Annual)', days: 365 },
              ].map((preset) => (
                <button
                  key={preset.days}
                  type="button"
                  onClick={() => handleDurationPreset(preset.days)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    durationDays === preset.days
                      ? 'border-pink-500 bg-pink-500/20 text-pink-300'
                      : 'border-white/10 bg-[#0B0D14] text-slate-300 hover:bg-white/5'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="sub-start-date" className={labelCls}>
                Start Date
              </label>
              <input
                id="sub-start-date"
                type="date"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="sub-expiry-date" className={labelCls}>
                Expiry Date
              </label>
              <input
                id="sub-expiry-date"
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="sub-status-select" className={labelCls}>
                Subscription Status
              </label>
              <select
                id="sub-status-select"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className={inputCls}
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="PENDING">PENDING</option>
                <option value="EXPIRED">EXPIRED</option>
                <option value="SUSPENDED">SUSPENDED</option>
                <option value="CANCELLED">CANCELLED</option>
              </select>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#0B0D14] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Gift className="h-4 w-4 text-pink-400" />
                <div>
                  <p className="text-xs font-semibold text-white">Complimentary / Scholarship Access</p>
                  <p className="text-[11px] text-slate-400">
                    Distinguishes admin-granted complimentary access from Razorpay paid plans.
                  </p>
                </div>
              </div>
              <input
                aria-label="Complimentary subscription toggle"
                type="checkbox"
                checked={isComplimentary}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setIsComplimentary(checked);
                  setPaymentStatus(checked ? 'COMPLIMENTARY' : 'PAID');
                }}
                className="h-4 w-4 rounded border-white/20 bg-white/10 text-pink-500"
              />
            </div>

            {!isComplimentary && !existingSubscription && (
              <div className="grid gap-3 pt-2 border-t border-white/10 sm:grid-cols-2">
                <div>
                  <label htmlFor="sub-payment-status" className={labelCls}>
                    Payment Status
                  </label>
                  <select
                    id="sub-payment-status"
                    value={paymentStatus}
                    onChange={(e) => setPaymentStatus(e.target.value as 'PAID' | 'PENDING')}
                    className={inputCls}
                  >
                    <option value="PAID">Verified Paid</option>
                    <option value="PENDING">Payment Pending</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="sub-payment-ref" className={labelCls}>
                    Payment Reference / Receipt ID
                  </label>
                  <input
                    id="sub-payment-ref"
                    type="text"
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    placeholder="pay_xxxx or bank ref"
                    className={inputCls}
                  />
                </div>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="sub-notes" className={labelCls}>
              Admin Notes / Issue Resolution Summary
            </label>
            <textarea
              id="sub-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Verified offline payment receipt #1024 or scholarship extension"
              className={inputCls}
            />
          </div>

          {existingSubscription && (
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Quick Lifecycle Controls
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleQuickLifecycle('extend')}
                  className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                >
                  +30 Days Extend
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleQuickLifecycle('renew')}
                  className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/20 cursor-pointer"
                >
                  Renew Plan
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleQuickLifecycle('suspend')}
                  className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                >
                  Suspend
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleRevoke}
                  className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                >
                  Revoke Subscription
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className={secondaryBtnCls}>
              Cancel
            </button>
            <button type="submit" disabled={submitting} className={primaryBtnCls}>
              {submitting
                ? 'Saving...'
                : existingSubscription
                ? 'Update Subscription'
                : 'Activate Subscription'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 4. STUDENT DETAILS MODAL (Multi-class isolation + Payment history)
// ---------------------------------------------------------------------------
export const StudentDetailsModal: React.FC<{
  open: boolean;
  student: DirectoryUser | null;
  classes: DirectoryClass[];
  plans: DirectoryPlan[];
  payments: DirectoryPayment[];
  onClose: () => void;
  onManageSubscription: (student: DirectoryUser, sub?: DirectorySubscription | null) => void;
  onEditStudent: (student: DirectoryUser) => void;
}> = ({
  open,
  student,
  classes,
  plans,
  payments,
  onClose,
  onManageSubscription,
  onEditStudent,
}) => {
  if (!open || !student) return null;

  const studentPayments = payments.filter((p) => p.studentId === student.id);
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const planMap = new Map(plans.map((p) => [p.id, p]));

  return (
    <div className={modalOverlayCls} role="dialog" aria-modal="true" aria-labelledby="student-details-title">
      <div className={`${modalCardCls} max-w-2xl`}>
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-pink-500 to-rose-600 text-lg font-black text-white">
              {student.fullName.charAt(0).toUpperCase()}
            </div>
            <div>
              <h2 id="student-details-title" className="font-display text-lg font-bold text-white">
                {student.fullName}
              </h2>
              <p className="text-xs text-slate-400">
                {student.email} · ID: <span className="font-mono">{student.id.slice(0, 8).toUpperCase()}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close student details"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-white/10 bg-[#0B0D14] p-3">
            <p className="text-[11px] text-slate-400">Curriculum</p>
            <p className="mt-1 text-xs font-bold text-white">{student.curriculumName || 'Not set'}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0B0D14] p-3">
            <p className="text-[11px] text-slate-400">Primary Class</p>
            <p className="mt-1 text-xs font-bold text-pink-300">
              {student.className || (student.classNumber ? `Class ${student.classNumber}` : '—')}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0B0D14] p-3">
            <p className="text-[11px] text-slate-400">Learning XP</p>
            <p className="mt-1 font-mono text-xs font-bold text-emerald-300">
              {student.xp?.totalXp ?? 0} XP (Lvl {student.xp?.currentLevel ?? 1})
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0B0D14] p-3">
            <p className="text-[11px] text-slate-400">Account State</p>
            <p className={`mt-1 text-xs font-bold ${student.isActive ? 'text-emerald-400' : 'text-rose-400'}`}>
              {student.isActive ? 'Active' : 'Deactivated'}
            </p>
          </div>
        </div>

        <div className="mt-5">
          <div className="flex items-center justify-between mb-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Class-Wise Isolated Subscriptions ({student.subscriptions.length})
            </h3>
            <button
              type="button"
              onClick={() => {
                onClose();
                onManageSubscription(student, null);
              }}
              className="text-xs font-semibold text-pink-400 hover:text-pink-300 cursor-pointer"
            >
              + Assign Class Plan
            </button>
          </div>

          {student.subscriptions.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-[#0B0D14] p-4 text-xs text-slate-400">
              No class subscriptions recorded yet. Student currently has free-preview access only.
            </div>
          ) : (
            <div className="space-y-2.5">
              {student.subscriptions.map((sub) => {
                const cls = sub.classId ? classMap.get(sub.classId) : null;
                const pl = planMap.get(sub.planId);
                return (
                  <div
                    key={sub.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0B0D14] p-3.5"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white">
                          {cls?.name || sub.className || 'Class Subscription'}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                            sub.status === 'ACTIVE'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : sub.status === 'EXPIRED'
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          {sub.status}
                        </span>
                        {sub.isComplimentary && (
                          <span className="rounded-md bg-purple-500/15 px-2 py-0.5 text-[10px] font-semibold text-purple-300">
                            Complimentary
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {pl?.name || 'Class Plan'} · Valid {new Date(sub.startsAt).toLocaleDateString('en-IN')} →{' '}
                        {new Date(sub.expiresAt).toLocaleDateString('en-IN')}
                      </p>
                      {sub.notes && <p className="mt-0.5 text-[11px] text-slate-500 italic">{sub.notes}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onManageSubscription(student, sub);
                      }}
                      className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
                    >
                      Manage
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2.5">
            Payment History ({studentPayments.length})
          </h3>
          {studentPayments.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-[#0B0D14] p-4 text-xs text-slate-400">
              No financial payment transactions on file.
            </div>
          ) : (
            <div className="space-y-2 max-h-40 overflow-y-auto">
              {studentPayments.map((pay) => (
                <div
                  key={pay.id}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B0D14] px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-white">
                      ₹{pay.amountInr} · {pay.receiptNumber || pay.razorpayPaymentId || 'Transaction'}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {new Date(pay.createdAt).toLocaleDateString('en-IN')}
                    </p>
                  </div>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                      pay.status === 'PAID'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : pay.status === 'REFUNDED'
                        ? 'bg-rose-500/15 text-rose-300'
                        : 'bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    {pay.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={() => {
              onClose();
              onEditStudent(student);
            }}
            className={secondaryBtnCls}
          >
            Edit Profile
          </button>
          <button type="button" onClick={onClose} className={primaryBtnCls}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 5. ADD / EDIT FACULTY MODAL
// ---------------------------------------------------------------------------
export const FacultyFormModal: React.FC<{
  open: boolean;
  editingFaculty: DirectoryUser | null;
  courses: DirectoryCourse[];
  existingAssignments: DirectoryTeacherAssignment[];
  onClose: () => void;
  onSuccess: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}> = ({
  open,
  editingFaculty,
  courses,
  existingAssignments,
  onClose,
  onSuccess,
  onError,
}) => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>([]);
  const [formErr, setFormErr] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFormErr('');
    if (editingFaculty) {
      setFullName(editingFaculty.fullName || '');
      setEmail(editingFaculty.email || '');
      setPhone(editingFaculty.phone || '');
      setIsActive(editingFaculty.isActive);
      const assigned = existingAssignments
        .filter((a) => a.teacherId === editingFaculty.id)
        .map((a) => a.courseId);
      setSelectedCourseIds(assigned);
    } else {
      setFullName('');
      setEmail('');
      setPhone('');
      setIsActive(true);
      setSelectedCourseIds([]);
    }
  }, [open, editingFaculty, existingAssignments]);

  if (!open) return null;

  const toggleCourse = (courseId: string) => {
    setSelectedCourseIds((prev) =>
      prev.includes(courseId) ? prev.filter((id) => id !== courseId) : [...prev, courseId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');
    if (!fullName.trim() || !email.trim()) {
      setFormErr('Faculty name and email are required.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingFaculty) {
        await apiFetch(`/api/admin/users/faculty/${editingFaculty.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            fullName: fullName.trim(),
            email: email.trim(),
            phone: phone.trim() || null,
            isActive,
            assignedCourseIds: selectedCourseIds,
          }),
        });
        await onSuccess(`Updated faculty assignments for ${fullName.trim()}.`);
      } else {
        await apiFetch('/api/admin/users/faculty', {
          method: 'POST',
          body: JSON.stringify({
            fullName: fullName.trim(),
            email: email.trim(),
            phone: phone.trim() || null,
            isActive,
            assignedCourseIds: selectedCourseIds,
          }),
        });
        await onSuccess(`Added faculty member ${fullName.trim()}.`);
      }
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save faculty member.';
      setFormErr(msg);
      onError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={modalOverlayCls} role="dialog" aria-modal="true" aria-labelledby="faculty-modal-title">
      <div className={modalCardCls}>
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <h2 id="faculty-modal-title" className="font-display text-lg font-bold text-white">
              {editingFaculty ? 'Edit Faculty & Class Assignments' : 'Add Faculty Member'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Assign curricula, classes, and Mathematics courses to this educator.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close faculty modal"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {formErr && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              {formErr}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="faculty-name" className={labelCls}>
                Full Name *
              </label>
              <input
                id="faculty-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Priya Krishnan"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="faculty-email" className={labelCls}>
                Email Address *
              </label>
              <input
                id="faculty-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="teacher@veessquare.edu"
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="faculty-phone" className={labelCls}>
                Contact Number
              </label>
              <input
                id="faculty-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 00000"
                className={inputCls}
              />
            </div>
            <div className="flex items-end pb-1">
              <label className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#0B0D14] px-4 py-2.5 w-full cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-white/20 text-pink-500"
                />
                <span className="text-xs font-semibold text-white">
                  {isActive ? 'Faculty Account Active' : 'Faculty Disabled'}
                </span>
              </label>
            </div>
          </div>

          <div>
            <span className={labelCls}>
              Assign Classes &amp; Courses ({selectedCourseIds.length} selected)
            </span>
            <div className="max-h-52 overflow-y-auto rounded-xl border border-white/10 bg-[#0B0D14] p-3 space-y-2">
              {courses.map((crs) => {
                const checked = selectedCourseIds.includes(crs.id);
                return (
                  <label
                    key={crs.id}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs cursor-pointer ${
                      checked
                        ? 'border-pink-500/40 bg-pink-500/10 text-white'
                        : 'border-white/5 bg-white/[0.02] text-slate-300 hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCourse(crs.id)}
                        className="h-3.5 w-3.5 rounded text-pink-500"
                      />
                      <div>
                        <p className="font-semibold">{crs.title}</p>
                        <p className="text-[10px] text-slate-400">
                          {crs.curriculumName || 'Curriculum'} · {crs.className || 'Class'}
                        </p>
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className={secondaryBtnCls}>
              Cancel
            </button>
            <button type="submit" disabled={submitting} className={primaryBtnCls}>
              {submitting ? 'Saving...' : editingFaculty ? 'Save Faculty' : 'Create Faculty'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 6. ADD / EDIT ADMIN MODAL
// ---------------------------------------------------------------------------
export const AdminFormModal: React.FC<{
  open: boolean;
  editingAdmin: DirectoryUser | null;
  adminCategories: DirectoryAdminCategory[];
  onClose: () => void;
  onSuccess: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}> = ({ open, editingAdmin, adminCategories, onClose, onSuccess, onError }) => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [roleName, setRoleName] = useState<'admin' | 'super_admin'>('admin');
  const [adminCategoryId, setAdminCategoryId] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [formErr, setFormErr] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFormErr('');
    if (editingAdmin) {
      setFullName(editingAdmin.fullName || '');
      setEmail(editingAdmin.email || '');
      setPhone(editingAdmin.phone || '');
      setRoleName(editingAdmin.roleName === 'super_admin' ? 'super_admin' : 'admin');
      setAdminCategoryId(editingAdmin.adminCategoryId || adminCategories[0]?.id || '');
      setIsActive(editingAdmin.isActive);
    } else {
      setFullName('');
      setEmail('');
      setPhone('');
      setRoleName('admin');
      setAdminCategoryId(adminCategories[0]?.id || '');
      setIsActive(true);
    }
  }, [open, editingAdmin, adminCategories]);

  if (!open) return null;

  const activeCategory = adminCategories.find((c) => c.id === adminCategoryId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');
    if (!fullName.trim() || !email.trim()) {
      setFormErr('Admin name and email are required.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim() || null,
        roleName,
        adminCategoryId: roleName === 'super_admin' ? null : adminCategoryId || null,
        isActive,
      };

      if (editingAdmin) {
        await apiFetch(`/api/admin/users/admins/${editingAdmin.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        await onSuccess(`Updated role & permissions for ${fullName.trim()}.`);
      } else {
        await apiFetch('/api/admin/users/admins', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        await onSuccess(`Added administrator ${fullName.trim()}.`);
      }
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save admin account.';
      setFormErr(msg);
      onError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={modalOverlayCls} role="dialog" aria-modal="true" aria-labelledby="admin-modal-title">
      <div className={modalCardCls}>
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <h2 id="admin-modal-title" className="font-display text-lg font-bold text-white">
              {editingAdmin ? 'Edit Admin & Role Permissions' : 'Add Platform Administrator'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Assign Super Admin full control or scoped Admin RBAC category permissions.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close admin modal"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {formErr && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              {formErr}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="admin-name" className={labelCls}>
                Full Name *
              </label>
              <input
                id="admin-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Anjali Nair"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="admin-email" className={labelCls}>
                Email Address *
              </label>
              <input
                id="admin-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@veessquare.edu"
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="admin-role-select" className={labelCls}>
                Privilege Tier
              </label>
              <select
                id="admin-role-select"
                value={roleName}
                onChange={(e) => setRoleName(e.target.value as 'admin' | 'super_admin')}
                className={inputCls}
              >
                <option value="admin">Scoped Admin (Category RBAC)</option>
                <option value="super_admin">Super Admin (Full Platform Access)</option>
              </select>
            </div>
            <div>
              <label htmlFor="admin-phone" className={labelCls}>
                Contact Number
              </label>
              <input
                id="admin-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 00000"
                className={inputCls}
              />
            </div>
          </div>

          {roleName === 'admin' && (
            <div className="rounded-xl border border-white/10 bg-[#0B0D14] p-4 space-y-3">
              <div>
                <label htmlFor="admin-category-select" className={labelCls}>
                  Admin Role Category
                </label>
                <select
                  id="admin-category-select"
                  value={adminCategoryId}
                  onChange={(e) => setAdminCategoryId(e.target.value)}
                  className={inputCls}
                >
                  {adminCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
              {activeCategory && (
                <div>
                  <p className="text-[11px] text-slate-400">{activeCategory.description}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {activeCategory.permissions.map((perm) => (
                      <span
                        key={perm}
                        className="rounded-md border border-pink-500/30 bg-pink-500/10 px-2 py-0.5 font-mono text-[10px] text-pink-300"
                      >
                        {perm}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B0D14] px-4 py-3">
            <span className="text-xs font-semibold text-white">Account Active</span>
            <input
              aria-label="Admin account active toggle"
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded text-pink-500"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className={secondaryBtnCls}>
              Cancel
            </button>
            <button type="submit" disabled={submitting} className={primaryBtnCls}>
              {submitting ? 'Saving...' : editingAdmin ? 'Update Admin' : 'Create Admin'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
