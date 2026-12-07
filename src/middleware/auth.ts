import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { adminCategories, profiles, roles, studentXp } from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  hasAdminPermission,
  resolveEffectiveAdminPermissions,
  type AdminPermissionKey,
} from '../utils/adminPermissions.ts';

// Ephemeral fallback secret per process if SESSION_SECRET is unset (never hardcoded)
const IN_MEMORY_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

export function getSessionSecret(): string {
  return process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : IN_MEMORY_SESSION_SECRET;
}

export interface SessionPayload {
  profileId: string;
  uid: string;
  email: string;
  roleName: string;
  exp: number;
}

export interface AuthRequest extends Request {
  userProfile?: typeof profiles.$inferSelect;
  userPermissions?: string[];
  adminCategory?: { id: string; name: string } | null;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export function signSessionToken(payload: Omit<SessionPayload, 'exp'>): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `vs.${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  if (!token.startsWith('vs.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function resolveProfilePermissions(profile: typeof profiles.$inferSelect): Promise<{
  permissions: string[];
  adminCategory: { id: string; name: string } | null;
}> {
  if (profile.roleName === 'super_admin') {
    return {
      permissions: resolveEffectiveAdminPermissions({ roleName: 'super_admin' }),
      adminCategory: null,
    };
  }
  if (profile.adminCategoryId) {
    const [cat] = await db
      .select()
      .from(adminCategories)
      .where(eq(adminCategories.id, profile.adminCategoryId))
      .limit(1);
    if (cat) {
      return {
        permissions: resolveEffectiveAdminPermissions({
          roleName: profile.roleName,
          categoryPermissions: cat.permissions,
        }),
        adminCategory: { id: cat.id, name: cat.name },
      };
    }
  }
  return {
    permissions: resolveEffectiveAdminPermissions({
      roleName: profile.roleName,
      categoryPermissions: [],
    }),
    adminCategory: null,
  };
}

export async function resolveUserFromToken(
  token: string
): Promise<typeof profiles.$inferSelect | null> {
  // 1. Check server-issued session token
  const session = verifySessionToken(token);
  if (session) {
    const found = await db
      .select()
      .from(profiles)
      .where(eq(profiles.id, session.profileId))
      .limit(1);
    return found[0] ?? null;
  }

  // 2. Check Firebase ID token
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email || `${decoded.uid}@veessquare.local`).toLowerCase();
    const existing = await db.select().from(profiles).where(eq(profiles.uid, decoded.uid)).limit(1);
    if (existing[0]) {
      return existing[0];
    }
    const existingByEmail = await db.select().from(profiles).where(eq(profiles.email, email)).limit(1);
    if (existingByEmail[0]) {
      const [updated] = await db
        .update(profiles)
        .set({ uid: decoded.uid, updatedAt: new Date() })
        .where(eq(profiles.id, existingByEmail[0].id))
        .returning();
      return updated;
    }

    const isOwner = email === 'vishnuprasadk85@gmail.com';
    const roleName = isOwner ? 'super_admin' : 'student';
    const [roleRow] = await db.select().from(roles).where(eq(roles.name, roleName)).limit(1);

    const [created] = await db
      .insert(profiles)
      .values({
        uid: decoded.uid,
        email,
        fullName: decoded.name || email.split('@')[0],
        roleId: roleRow?.id,
        roleName,
        classNumber: roleName === 'student' ? 6 : null,
        ageGroup: 'middle',
        parentConsent: true,
      })
      .onConflictDoUpdate({
        target: profiles.email,
        set: { uid: decoded.uid, updatedAt: new Date() },
      })
      .returning();

    if (created && created.roleName === 'student') {
      await db
        .insert(studentXp)
        .values({ studentId: created.id, totalXp: 50, currentLevel: 2, streakDays: 1 })
        .onConflictDoNothing();
    }
    return created;
  } catch {
    return null;
  }
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const profile = await resolveUserFromToken(token);
  if (!profile || !profile.isActive) {
    res.status(401).json({ error: 'Invalid, blocked, or expired session' });
    return;
  }
  const resolved = await resolveProfilePermissions(profile);
  req.userProfile = profile;
  req.userPermissions = resolved.permissions;
  req.adminCategory = resolved.adminCategory;
  next();
};

export const optionalAuth = async (req: AuthRequest, _res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    const profile = await resolveUserFromToken(token);
    if (profile && profile.isActive) {
      const resolved = await resolveProfilePermissions(profile);
      req.userProfile = profile;
      req.userPermissions = resolved.permissions;
      req.adminCategory = resolved.adminCategory;
    }
  }
  next();
};

export const requireRole = (allowedRoles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.userProfile) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!allowedRoles.includes(req.userProfile.roleName)) {
      res.status(403).json({ error: 'Insufficient permissions for this action' });
      return;
    }
    next();
  };
};

export const requireAdminPermission = (permission: AdminPermissionKey) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.userProfile) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (
      !hasAdminPermission(
        { roleName: req.userProfile.roleName, permissions: req.userPermissions },
        permission
      )
    ) {
      res.status(403).json({
        error: 'Insufficient permissions: your admin category cannot perform this action.',
      });
      return;
    }
    next();
  };
};

export const requireAnyAdminPermission = (permissionsList: AdminPermissionKey[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.userProfile) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const allowed = permissionsList.some((perm) =>
      hasAdminPermission(
        { roleName: req.userProfile!.roleName, permissions: req.userPermissions },
        perm
      )
    );
    if (!allowed) {
      res.status(403).json({
        error: 'Insufficient permissions: your admin category cannot access this resource.',
      });
      return;
    }
    next();
  };
};

// Lightweight in-memory rate limiter for auth & payment routes
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(maxRequests = 40, windowMs = 60_000) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${req.path}:${ip}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (bucket.count >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    bucket.count += 1;
    next();
  };
}
