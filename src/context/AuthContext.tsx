import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { apiFetch, registerTokenGetter } from '../lib/api';

export interface UserProfile {
  id: string;
  uid: string;
  email: string;
  phone?: string | null;
  parentContact?: string | null;
  fullName: string;
  roleName: 'student' | 'super_admin' | 'teacher' | 'parent' | string;
  classNumber: number | null;
  selectedClassId?: string | null;
  curriculumId: string | null;
  avatarConfig: { style: string; accent: string; frame: string };
  ageGroup: 'early' | 'middle' | 'senior' | string;
  parentConsent: boolean;
  isActive: boolean;
}

export interface RegisterStudentPayload {
  fullName: string;
  email?: string;
  phone?: string;
  parentContact?: string;
  password: string;
  classNumber: number;
  curriculumId?: string;
  parentConsent: boolean;
}

interface AuthContextValue {
  user: UserProfile | null;
  token: string | null;
  loading: boolean;
  loginWithEmail: (email: string, password: string) => Promise<UserProfile>;
  registerStudent: (
    payload: RegisterStudentPayload
  ) => Promise<{ profile: UserProfile; nextRoute: string }>;
  loginWithGoogle: () => Promise<UserProfile>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<UserProfile>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading] = useState(false);
  const tokenRef = useRef<string | null>(null);

  useEffect(() => {
    tokenRef.current = token;
    registerTokenGetter(() => tokenRef.current);
  }, [token]);

  const setSession = useCallback((nextToken: string, nextUser: UserProfile) => {
    tokenRef.current = nextToken;
    registerTokenGetter(() => tokenRef.current);
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      const res = await apiFetch<{ token: string; profile: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setSession(res.token, res.profile);
      return res.profile;
    },
    [setSession]
  );

  const registerStudent = useCallback(
    async (payload: RegisterStudentPayload) => {
      const res = await apiFetch<{
        token: string;
        profile: UserProfile;
        nextRoute?: string;
      }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setSession(res.token, res.profile);
      return {
        profile: res.profile,
        nextRoute: res.nextRoute || `/subscriptions?class=${payload.classNumber}`,
      };
    },
    [setSession]
  );

  const loginWithGoogle = useCallback(async () => {
    const result = await signInWithPopup(auth, googleAuthProvider);
    const idToken = await result.user.getIdToken();
    const res = await apiFetch<{ token: string; profile: UserProfile }>('/api/auth/firebase', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    });
    setSession(res.token, res.profile);
    return res.profile;
  }, [setSession]);

  const logout = useCallback(async () => {
    tokenRef.current = null;
    setToken(null);
    setUser(null);
    try {
      await signOut(auth);
    } catch {
      // Ignore if not signed in via Firebase
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!tokenRef.current) return;
    const res = await apiFetch<{ profile: UserProfile }>('/api/auth/me');
    setUser(res.profile);
  }, []);

  const updateProfile = useCallback(async (updates: Partial<UserProfile>) => {
    const res = await apiFetch<{ profile: UserProfile }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    setUser(res.profile);
    return res.profile;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        loginWithEmail,
        registerStudent,
        loginWithGoogle,
        logout,
        refreshProfile,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
