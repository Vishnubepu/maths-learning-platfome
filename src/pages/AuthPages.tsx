import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useAuth, type UserProfile } from '../context/AuthContext';
import { apiFetch } from '../lib/api';

interface AuthPageProps {
  onNavigate: (path: string) => void;
}

function getLandingRouteForUser(profile: UserProfile): string {
  if (profile.roleName === 'super_admin') return '/admin';
  if (profile.roleName === 'teacher') return '/teacher';
  if (profile.roleName === 'parent') return '/parent';
  return '/dashboard';
}

export const LoginPage: React.FC<AuthPageProps> = ({ onNavigate }) => {
  const { loginWithEmail, loginWithGoogle } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const profile = await loginWithEmail(email, password);
      onNavigate(getLandingRouteForUser(profile));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setLoading(true);
    try {
      const profile = await loginWithGoogle();
      onNavigate(getLandingRouteForUser(profile));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In could not complete.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
        <h1 className="font-display text-2xl font-extrabold text-[#171827]">
          Sign in to Vees Square
        </h1>
        <p className="mt-1.5 text-sm text-[#5B5E76]">
          Access your interactive mathematics lessons, class subscriptions, or workspace.
        </p>

        <button
          type="button"
          disabled={loading}
          onClick={handleGoogle}
          className="mt-6 flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#171827] hover:bg-slate-50 transition-colors"
        >
          Continue with Google
        </button>

        <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
          <span className="h-px flex-1 bg-slate-200" />
          <span>or sign in with email</span>
          <span className="h-px flex-1 bg-slate-200" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700">
              Email Address
            </label>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#5269F5] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#5269F5] focus:outline-none"
            />
          </div>

          {error && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#5269F5] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#4157E3] disabled:opacity-60 transition-colors"
          >
            Sign In
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-[#5B5E76]">
          New student?{' '}
          <button
            type="button"
            onClick={() => onNavigate('/register')}
            className="font-semibold text-[#5269F5] hover:underline"
          >
            Create a student account
          </button>
        </p>
      </div>
    </div>
  );
};

export const RegisterPage: React.FC<AuthPageProps> = ({ onNavigate }) => {
  const { registerStudent, loginWithGoogle } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [parentContact, setParentContact] = useState('');
  const [password, setPassword] = useState('');
  const [classNumber, setClassNumber] = useState(5);
  const [curriculumId, setCurriculumId] = useState('');
  const [curricula, setCurricula] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [parentConsent, setParentConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiFetch<{ curricula: Array<{ id: string; code: string; name: string }> }>('/api/public/catalog')
      .then((res) => {
        setCurricula(res.curricula || []);
        if (res.curricula?.[0]) setCurriculumId(res.curricula[0].id);
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await registerStudent({
        fullName,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        parentContact: parentContact.trim() || undefined,
        password,
        classNumber,
        curriculumId: curriculumId || undefined,
        parentConsent,
      });
      onNavigate(`${res.nextRoute}&registered=1`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-12 sm:px-6 lg:px-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
        <h1 className="font-display text-2xl font-extrabold text-[#171827]">
          Start Learning on Vees Square
        </h1>
        <p className="mt-1.5 text-sm text-[#5B5E76]">
          Create your student profile, select your class, and view subscription plans tailored to your grade.
        </p>

        <button
          type="button"
          onClick={() =>
            void loginWithGoogle()
              .then(() => onNavigate('/subscriptions'))
              .catch((e) => setError(e.message))
          }
          className="mt-5 flex w-full items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#171827] hover:bg-slate-50"
        >
          Sign up with Google
        </button>

        <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
          <span className="h-px flex-1 bg-slate-200" />
          <span>or register with student details</span>
          <span className="h-px flex-1 bg-slate-200" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="reg-name" className="block text-xs font-semibold text-slate-700">
              Student Full Name
            </label>
            <input
              id="reg-name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g., Ananya Nair"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#5269F5] focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-700">
                Email Address
              </label>
              <input
                id="reg-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@example.com"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#5269F5] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="reg-phone" className="block text-xs font-semibold text-slate-700">
                Phone Number (Optional if email given)
              </label>
              <input
                id="reg-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98470 00000"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#5269F5] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-parent-contact" className="block text-xs font-semibold text-slate-700">
              Parent / Guardian Contact (Phone or Email)
            </label>
            <input
              id="reg-parent-contact"
              required
              value={parentContact}
              onChange={(e) => setParentContact(e.target.value)}
              placeholder="Parent phone or email for progress & billing alerts"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#5269F5] focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="reg-class" className="block text-xs font-semibold text-slate-700">
                Class (Each class has its own plan)
              </label>
              <select
                id="reg-class"
                value={classNumber}
                onChange={(e) => setClassNumber(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {Array.from({ length: 10 }, (_, i) => i + 1).map((g) => (
                  <option key={g} value={g}>
                    Class {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="reg-curr" className="block text-xs font-semibold text-slate-700">
                Curriculum
              </label>
              <select
                id="reg-curr"
                value={curriculumId}
                onChange={(e) => setCurriculumId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {curricula.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="reg-password" className="block text-xs font-semibold text-slate-700">
              Password (minimum 8 characters)
            </label>
            <input
              id="reg-password"
              type="password"
              minLength={8}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#5269F5] focus:outline-none"
            />
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[#5B5E76] cursor-pointer">
            <input
              type="checkbox"
              checked={parentConsent}
              onChange={(e) => setParentConsent(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-[#5269F5]"
            />
            <span>
              I confirm parent or guardian consent for this student account and agree to the Vees Square Privacy Policy and Terms.
            </span>
          </label>

          {error && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#5269F5] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#4157E3] disabled:opacity-60"
          >
            {loading ? 'Creating Account...' : `Continue to Class ${classNumber} Plans`}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-[#5B5E76]">
          Already registered?{' '}
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="font-semibold text-[#5269F5] hover:underline"
          >
            Sign in here
          </button>
        </p>
      </div>
    </div>
  );
};
