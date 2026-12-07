import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PWAInstallButton } from './PWAComponents';

interface PublicLayoutProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  children: React.ReactNode;
}

export const VeesSquareLogo: React.FC<{ dark?: boolean }> = ({ dark = false }) => (
  <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
    <svg
      width="34"
      height="34"
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="36" height="36" rx="18" fill={dark ? '#EC4899' : '#171827'} />
      <rect x="11" y="11" width="5.5" height="5.5" rx="1.4" fill="#FFFFFF" />
      <rect x="19.5" y="11" width="5.5" height="5.5" rx="1.4" fill={dark ? '#0B0D14' : '#5269F5'} />
      <rect x="11" y="19.5" width="5.5" height="5.5" rx="1.4" fill="#34D399" />
      <rect x="19.5" y="19.5" width="5.5" height="5.5" rx="1.4" fill="#FFFFFF" />
    </svg>
    <span className={`font-display text-lg font-bold tracking-tight ${dark ? 'text-white' : 'text-[#171827]'}`}>
      Vees Square
    </span>
  </span>
);

export const PublicLayout: React.FC<PublicLayoutProps> = ({
  currentPath,
  onNavigate,
  children,
}) => {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinkClass = (path: string) =>
    `text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 hover:text-[#5269F5] ${
      currentPath === path ? 'text-[#5269F5]' : 'text-[#171827]/80'
    }`;

  const go = (path: string) => {
    setMobileOpen(false);
    onNavigate(path);
  };

  const dashboardPath =
    user?.roleName === 'super_admin'
      ? '/admin'
      : user?.roleName === 'teacher'
      ? '/teacher'
      : user?.roleName === 'parent'
      ? '/parent'
      : '/dashboard';

  const isAuthPage = currentPath === '/login' || currentPath === '/register';

  return (
    <div className="min-h-screen flex flex-col bg-[#F1F0FF] text-[#171827] px-3 py-3 sm:px-6 sm:py-6 lg:px-10 lg:py-8">
      {/* Main Centered White Rounded Container */}
      <div className="mx-auto w-full max-w-[1220px] flex-1 flex flex-col rounded-[28px] sm:rounded-[36px] bg-white shadow-[0_24px_64px_-24px_rgba(23,24,39,0.10)] overflow-hidden">
        {/* Clean 3-Zone Top Navigation Bar (Omitted on Auth Pages) */}
        {!isAuthPage && (
          <header className="w-full px-5 sm:px-10 lg:px-14 pt-5 pb-4 sm:pt-7 sm:pb-5">
            <div className="flex items-center justify-between gap-8">
            {/* Zone 1: Vees Square geometric square logo */}
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                go('/');
              }}
              className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5269F5] rounded-lg"
            >
              <VeesSquareLogo />
            </a>

            {/* Zone 2: 4 clean centered text links */}
            <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-8">
              <a
                href="/subscriptions"
                onClick={(e) => {
                  e.preventDefault();
                  go('/subscriptions');
                }}
                className={navLinkClass('/subscriptions')}
              >
                Class Plans
              </a>
              <a
                href="/how-it-works"
                onClick={(e) => {
                  e.preventDefault();
                  go('/how-it-works');
                }}
                className={navLinkClass('/how-it-works')}
              >
                How It Works
              </a>
              <a
                href="/about"
                onClick={(e) => {
                  e.preventDefault();
                  go('/about');
                }}
                className={navLinkClass('/about')}
              >
                About Us
              </a>
              <a
                href="/contact"
                onClick={(e) => {
                  e.preventDefault();
                  go('/contact');
                }}
                className={navLinkClass('/contact')}
              >
                Contact Us
              </a>
            </nav>

            {/* Zone 3: Single Primary Action */}
            <div className="flex items-center gap-3 shrink-0">
              {user ? (
                <button
                  type="button"
                  onClick={() => go(dashboardPath)}
                  className="hidden sm:inline-flex items-center rounded-xl bg-[#5269F5] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#4157E3] transition-colors whitespace-nowrap shrink-0"
                >
                  Dashboard
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => go('/login')}
                  className="hidden sm:inline-flex items-center rounded-xl bg-[#5269F5] px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#4157E3] transition-colors whitespace-nowrap shrink-0"
                >
                  Sign In
                </button>
              )}

              <button
                type="button"
                onClick={() => setMobileOpen((o) => !o)}
                aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-expanded={mobileOpen}
                className="inline-flex md:hidden h-11 w-11 items-center justify-center rounded-xl border border-slate-200 text-[#171827] hover:bg-[#F1F0FF]/60 transition-colors"
              >
                {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </div>

          {/* Mobile Menu Drawer */}
          {mobileOpen && (
            <div className="md:hidden mt-4 rounded-2xl border border-slate-100 bg-[#F8F8FF] p-4 space-y-3">
              <div className="grid grid-cols-2 gap-2 text-sm">
                {[
                  { path: '/subscriptions', label: 'Class Plans' },
                  { path: '/classes', label: 'Classes 1–10' },
                  { path: '/how-it-works', label: 'How It Works' },
                  { path: '/about', label: 'About Us' },
                  { path: '/contact', label: 'Contact Us' },
                  { path: '/faq', label: 'FAQ' },
                ].map((item) => (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => go(item.path)}
                    className="rounded-xl bg-white border border-slate-200/80 px-3.5 py-2.5 text-left font-medium text-[#171827] hover:border-[#5269F5]"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
                {user ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void logout().then(() => go('/'))}
                      className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-[#171827]"
                    >
                      Sign Out
                    </button>
                    <button
                      type="button"
                      onClick={() => go(dashboardPath)}
                      className="rounded-xl bg-[#5269F5] px-5 py-2.5 text-sm font-semibold text-white"
                    >
                      Dashboard
                    </button>
                  </>
                ) : (
                  <>
                    <PWAInstallButton />
                    <button
                      type="button"
                      onClick={() => go('/login')}
                      className="rounded-xl bg-[#5269F5] px-5 py-2.5 text-sm font-semibold text-white"
                    >
                      Sign In
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </header>
        )}

        <main className="flex-1">{children}</main>
      </div>

      {/* Quiet Minimal Footer on Lavender Canvas */}
      <footer className="mx-auto w-full max-w-[1220px] px-4 sm:px-8 pt-8 pb-4">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 text-xs text-[#5B5E76]">
          <div className="space-y-1">
            <p className="font-display font-bold text-[#171827]">
              Vees Square · Making Mathematics Easy, Interactive &amp; Fun.
            </p>
            <p>© {new Date().getFullYear()} Vees Square EdTech · Interactive Mathematics for Classes 1–10</p>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <button type="button" onClick={() => go('/classes')} className="hover:text-[#5269F5] transition-colors">
              Classes 1–10
            </button>
            <button type="button" onClick={() => go('/subscriptions')} className="hover:text-[#5269F5] transition-colors">
              Class Plans
            </button>
            <button type="button" onClick={() => go('/how-it-works')} className="hover:text-[#5269F5] transition-colors">
              How It Works
            </button>
            <button type="button" onClick={() => go('/faq')} className="hover:text-[#5269F5] transition-colors">
              FAQ
            </button>
            <button type="button" onClick={() => go('/privacy')} className="hover:text-[#5269F5] transition-colors">
              Privacy
            </button>
            <button type="button" onClick={() => go('/terms')} className="hover:text-[#5269F5] transition-colors">
              Terms
            </button>
            <PWAInstallButton />
          </div>
        </div>
      </footer>
    </div>
  );
};
