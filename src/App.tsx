import React, { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PublicLayout } from './components/PublicLayout';
import { CheckoutModal, type PlanSelection } from './components/CheckoutModal';
import { OfflineIndicator } from './components/PWAComponents';
import { HomePage } from './pages/HomePage';
import {
  AboutPage,
  ClassesPage,
  ContactPage,
  CourseDetailPage,
  CoursesPage,
  FaqPage,
  HowItWorksPage,
  PrivacyPage,
  TermsPage,
} from './pages/PublicPages';
import { SubscriptionsPage } from './pages/SubscriptionsPage';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import { LessonPlayerPage } from './pages/LessonPlayerPage';
import { StudentDashboard } from './pages/StudentDashboard';
import { AdminDashboard } from './pages/AdminDashboard';
import { ParentPortal, TeacherPortal } from './pages/RolePortals';

function parseLocation() {
  const pathname = window.location.pathname || '/';
  const params = new URLSearchParams(window.location.search);
  const gradeParam = params.get('class') || params.get('grade');
  const studentId = params.get('studentId');
  const registered = params.get('registered') === '1';
  return {
    pathname: pathname === '/' ? '/' : pathname.replace(/\/+$/, ''),
    grade: gradeParam ? Number(gradeParam) : null,
    studentId: studentId || null,
    registered,
  };
}

const AppRouter: React.FC = () => {
  const { user, loading, refreshProfile } = useAuth();
  const [loc, setLoc] = useState(parseLocation);
  const [selectedPlan, setSelectedPlan] = useState<PlanSelection | null>(null);
  const [pendingPlan, setPendingPlan] = useState<PlanSelection | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const onPopState = () => setLoc(parseLocation());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string) => {
    const url = new URL(to, window.location.origin);
    if (
      url.pathname !== window.location.pathname ||
      url.search !== window.location.search
    ) {
      window.history.pushState({}, '', `${url.pathname}${url.search}`);
    }
    setLoc(parseLocation());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Open pending checkout automatically after signing in
  useEffect(() => {
    if (user && pendingPlan) {
      setSelectedPlan(pendingPlan);
      setPendingPlan(null);
    }
  }, [user, pendingPlan]);

  const handleSelectPlan = useCallback(
    (selection: PlanSelection) => {
      if (!user) {
        setPendingPlan(selection);
        navigate('/login');
        return;
      }
      setSelectedPlan(selection);
    },
    [user, navigate]
  );

  const { pathname, grade, studentId, registered } = loc;

  const renderRoute = () => {
    if (pathname === '/dashboard' || pathname.startsWith('/dashboard/')) {
      if (loading) {
        return <div className="min-h-screen bg-[#F1F0FF] p-8" />;
      }
      if (!user) {
        return (
          <PublicLayout currentPath="/login" onNavigate={navigate}>
            <LoginPage onNavigate={navigate} />
          </PublicLayout>
        );
      }
      if (user.roleName === 'super_admin') {
        return <AdminDashboard onNavigate={navigate} />;
      }
      if (user.roleName === 'teacher') {
        return <TeacherPortal onNavigate={navigate} />;
      }
      if (user.roleName === 'parent') {
        return <ParentPortal onNavigate={navigate} refreshTick={refreshTick} />;
      }
      return (
        <StudentDashboard
          currentPath={pathname}
          onNavigate={navigate}
          refreshTick={refreshTick}
        />
      );
    }

    if (pathname === '/admin') {
      if (loading) {
        return <div className="min-h-screen bg-slate-50 p-8" />;
      }
      if (!user) {
        return (
          <PublicLayout currentPath="/login" onNavigate={navigate}>
            <LoginPage onNavigate={navigate} />
          </PublicLayout>
        );
      }
      if (user.roleName !== 'super_admin' && user.roleName !== 'teacher') {
        return <StudentDashboard onNavigate={navigate} refreshTick={refreshTick} />;
      }
      return <AdminDashboard onNavigate={navigate} />;
    }

    if (pathname === '/teacher') {
      if (loading) {
        return <div className="min-h-screen bg-slate-50 p-8" />;
      }
      if (!user) {
        return (
          <PublicLayout currentPath="/login" onNavigate={navigate}>
            <LoginPage onNavigate={navigate} />
          </PublicLayout>
        );
      }
      if (user.roleName !== 'teacher' && user.roleName !== 'super_admin') {
        return <StudentDashboard onNavigate={navigate} refreshTick={refreshTick} />;
      }
      return <TeacherPortal onNavigate={navigate} />;
    }

    if (pathname === '/parent') {
      if (loading) {
        return <div className="min-h-screen bg-slate-50 p-8" />;
      }
      if (!user) {
        return (
          <PublicLayout currentPath="/login" onNavigate={navigate}>
            <LoginPage onNavigate={navigate} />
          </PublicLayout>
        );
      }
      if (user.roleName !== 'parent' && user.roleName !== 'super_admin') {
        return <StudentDashboard onNavigate={navigate} refreshTick={refreshTick} />;
      }
      return <ParentPortal onNavigate={navigate} refreshTick={refreshTick} />;
    }

    if (pathname.startsWith('/lesson/')) {
      const lessonId = pathname.slice('/lesson/'.length);
      return <LessonPlayerPage lessonId={lessonId} onNavigate={navigate} />;
    }

    let publicView: React.ReactNode;

    if (pathname === '/') {
      publicView = <HomePage onNavigate={navigate} onSelectPlan={handleSelectPlan} />;
    } else if (pathname === '/about') {
      publicView = <AboutPage onNavigate={navigate} />;
    } else if (pathname === '/classes') {
      publicView = <ClassesPage onNavigate={navigate} />;
    } else if (pathname === '/courses') {
      publicView = <CoursesPage initialGrade={grade} onNavigate={navigate} />;
    } else if (pathname.startsWith('/courses/')) {
      const slug = pathname.slice('/courses/'.length);
      publicView = <CourseDetailPage slug={slug} onNavigate={navigate} />;
    } else if (pathname === '/how-it-works') {
      publicView = <HowItWorksPage onNavigate={navigate} />;
    } else if (pathname === '/subscriptions' || pathname === '/pricing') {
      publicView = (
        <SubscriptionsPage
          key={`subs-${refreshTick}-${user?.id || 'anon'}`}
          initialClass={grade}
          targetStudentId={studentId}
          registeredWelcome={registered}
          onSelectPlan={handleSelectPlan}
          onNavigate={navigate}
        />
      );
    } else if (pathname === '/contact') {
      publicView = <ContactPage />;
    } else if (pathname === '/faq') {
      publicView = <FaqPage />;
    } else if (pathname === '/login') {
      publicView = <LoginPage onNavigate={navigate} />;
    } else if (pathname === '/register') {
      publicView = <RegisterPage onNavigate={navigate} />;
    } else if (pathname === '/privacy') {
      publicView = <PrivacyPage />;
    } else if (pathname === '/terms') {
      publicView = <TermsPage />;
    } else {
      publicView = <HomePage onNavigate={navigate} onSelectPlan={handleSelectPlan} />;
    }

    return (
      <PublicLayout currentPath={pathname} onNavigate={navigate}>
        {publicView}
      </PublicLayout>
    );
  };

  return (
    <>
      {renderRoute()}
      {selectedPlan && (
        <CheckoutModal
          selection={selectedPlan}
          onClose={() => {
            setSelectedPlan(null);
            if (user && (pathname === '/subscriptions' || pathname === '/pricing')) {
              navigate(user.roleName === 'parent' ? '/parent' : '/dashboard');
            }
          }}
          onSuccess={() => {
            setRefreshTick((t) => t + 1);
            void refreshProfile();
          }}
        />
      )}
      <OfflineIndicator />
    </>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <AppRouter />
    </AuthProvider>
  );
}
