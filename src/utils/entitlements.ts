import crypto from 'node:crypto';

export const SUBSCRIPTION_STATUSES = [
  'PENDING',
  'ACTIVE',
  'EXPIRED',
  'CANCELLED',
  'REFUNDED',
  'SUSPENDED',
] as const;

export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];
export type BillingInterval = 'monthly' | 'quarterly' | 'annual' | 'trial';

export interface SubscriptionRecordLike {
  id?: string;
  studentId: string;
  classId: string | null;
  status: string;
  startsAt: Date | string;
  expiresAt: Date | string;
}

export interface ClassPlanLike {
  id: string;
  classId: string | null;
  name: string;
  priceInr: number;
  monthlyPriceInr: number | null;
  quarterlyPriceInr: number | null;
  annualPriceInr: number | null;
  durationDays: number;
  trialDays: number;
  isActive: boolean;
}

export interface PlaybackTokenPayload {
  userId: string;
  lessonId: string;
  classId: string;
  exp: number;
}

export function normalizeSubscriptionStatus(status: string | null | undefined): SubscriptionStatus {
  const s = String(status || '').trim().toUpperCase();
  if (s === 'TRIALING' || s === 'ACTIVE') return 'ACTIVE';
  if (s === 'EXPIRED') return 'EXPIRED';
  if (s === 'CANCELLED' || s === 'CANCELED') return 'CANCELLED';
  if (s === 'REFUNDED') return 'REFUNDED';
  if (s === 'SUSPENDED') return 'SUSPENDED';
  return 'PENDING';
}

export function isSubscriptionActive(
  sub: SubscriptionRecordLike | null | undefined,
  now: Date = new Date()
): boolean {
  if (!sub || !sub.classId) return false;
  const status = normalizeSubscriptionStatus(sub.status);
  if (status !== 'ACTIVE') return false;
  const expiresMs = new Date(sub.expiresAt).getTime();
  if (!Number.isFinite(expiresMs)) return false;
  return expiresMs > now.getTime();
}

export function getActiveSubscribedClassIds(
  subs: SubscriptionRecordLike[],
  now: Date = new Date()
): Set<string> {
  const active = new Set<string>();
  for (const sub of subs) {
    if (sub.classId && isSubscriptionActive(sub, now)) {
      active.add(sub.classId);
    }
  }
  return active;
}

export function hasClassEntitlement(params: {
  roleName: string;
  subscriptions: SubscriptionRecordLike[];
  targetClassId: string;
  isPublicSample?: boolean;
  now?: Date;
}): { allowed: boolean; reason?: string } {
  const { roleName, subscriptions, targetClassId, isPublicSample = false, now = new Date() } = params;

  if (isPublicSample) {
    return { allowed: true };
  }

  if (roleName === 'super_admin' || roleName === 'teacher') {
    return { allowed: true };
  }

  if (roleName !== 'student' && roleName !== 'parent') {
    return { allowed: false, reason: 'Unauthorized role.' };
  }

  const matchingForClass = subscriptions.filter((s) => s.classId === targetClassId);
  if (matchingForClass.some((s) => isSubscriptionActive(s, now))) {
    return { allowed: true };
  }

  const hasExpiredForClass = matchingForClass.some(
    (s) =>
      normalizeSubscriptionStatus(s.status) === 'EXPIRED' ||
      (normalizeSubscriptionStatus(s.status) === 'ACTIVE' &&
        new Date(s.expiresAt).getTime() <= now.getTime())
  );
  if (hasExpiredForClass) {
    return {
      allowed: false,
      reason: 'Your subscription for this class has expired. Please renew to restore access.',
    };
  }

  const hasSuspendedOrCancelled = matchingForClass.some((s) =>
    ['SUSPENDED', 'CANCELLED', 'REFUNDED'].includes(normalizeSubscriptionStatus(s.status))
  );
  if (hasSuspendedOrCancelled) {
    return {
      allowed: false,
      reason: 'Your subscription for this class is not active. Please subscribe or contact support.',
    };
  }

  return {
    allowed: false,
    reason: 'An active subscription for this specific class is required to access this content.',
  };
}

export function resolvePlanPricing(
  plan: ClassPlanLike,
  billingInterval: string
): {
  billingInterval: BillingInterval;
  amountInr: number;
  durationDays: number;
  isTrial: boolean;
} {
  if (!plan.isActive) {
    throw new Error('Selected subscription plan is currently inactive.');
  }

  const interval = String(billingInterval || 'monthly').toLowerCase();

  if (interval === 'trial') {
    if (!plan.trialDays || plan.trialDays <= 0) {
      throw new Error('Free trial is not available for this class plan.');
    }
    return {
      billingInterval: 'trial',
      amountInr: 0,
      durationDays: plan.trialDays,
      isTrial: true,
    };
  }

  if (interval === 'quarterly') {
    if (plan.quarterlyPriceInr === null || plan.quarterlyPriceInr === undefined || plan.quarterlyPriceInr <= 0) {
      throw new Error('Quarterly billing is not configured for this class.');
    }
    return {
      billingInterval: 'quarterly',
      amountInr: plan.quarterlyPriceInr,
      durationDays: 90,
      isTrial: false,
    };
  }

  if (interval === 'annual') {
    if (plan.annualPriceInr === null || plan.annualPriceInr === undefined || plan.annualPriceInr <= 0) {
      throw new Error('Annual billing is not configured for this class.');
    }
    return {
      billingInterval: 'annual',
      amountInr: plan.annualPriceInr,
      durationDays: 365,
      isTrial: false,
    };
  }

  const monthlyAmount = plan.monthlyPriceInr ?? plan.priceInr;
  if (monthlyAmount <= 0) {
    throw new Error('Monthly pricing is not configured for this class.');
  }
  return {
    billingInterval: 'monthly',
    amountInr: monthlyAmount,
    durationDays: plan.durationDays > 0 && plan.durationDays <= 45 ? plan.durationDays : 30,
    isTrial: false,
  };
}

export function isExpiringSoon(expiresAt: Date | string, now: Date = new Date(), withinDays = 5): boolean {
  const diffMs = new Date(expiresAt).getTime() - now.getTime();
  return diffMs > 0 && diffMs <= withinDays * 86400_000;
}

export function signPlaybackToken(
  payload: Omit<PlaybackTokenPayload, 'exp'>,
  secret: string,
  ttlMs = 15 * 60_000
): string {
  const full: PlaybackTokenPayload = {
    ...payload,
    exp: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyPlaybackToken(
  token: string,
  secret: string,
  expectedLessonId: string
): PlaybackTokenPayload | null {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as PlaybackTokenPayload;
    if (!decoded.exp || Date.now() > decoded.exp) return null;
    if (decoded.lessonId !== expectedLessonId) return null;
    return decoded;
  } catch {
    return null;
  }
}
