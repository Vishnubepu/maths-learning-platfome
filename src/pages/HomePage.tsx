import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import {
  InteractiveVideoPlayer,
  type VideoLessonInteraction,
} from '../components/InteractiveVideoPlayer';
import type { PlanSelection } from '../components/CheckoutModal';

interface HomePageProps {
  onNavigate: (path: string) => void;
  onSelectPlan?: (selection: PlanSelection) => void;
}

interface DemoLessonBundle {
  lesson: { id: string; title: string; summary: string; durationSeconds: number };
  video: { videoUrl: string; thumbnailUrl: string; durationSeconds: number } | null;
  interactions: VideoLessonInteraction[];
}

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  const { user } = useAuth();
  const [demoBundle, setDemoBundle] = useState<DemoLessonBundle | null>(null);
  const [demoLoading, setDemoLoading] = useState(true);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  useEffect(() => {
    let mounted = true;
    setDemoLoading(true);
    (async () => {
      try {
        const demoPtr = await apiFetch<{ lessonId: string }>('/api/public/demo-lesson');
        if (!mounted || !demoPtr.lessonId) return;
        const lessonData = await apiFetch<DemoLessonBundle>(`/api/lessons/${demoPtr.lessonId}`);
        if (mounted) setDemoBundle(lessonData);
      } catch {
        if (mounted) setDemoBundle(null);
      } finally {
        if (mounted) setDemoLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const primaryCtaTarget = user
    ? user.roleName === 'super_admin'
      ? '/admin'
      : user.roleName === 'teacher'
      ? '/teacher'
      : user.roleName === 'parent'
      ? '/parent'
      : '/dashboard'
    : '/register';

  return (
    <div>
      {/* First Screen: Clean 50/50 Hero Inside the Main White Container */}
      <section className="px-6 pt-4 pb-10 sm:px-10 sm:py-10 lg:px-14 lg:py-12 lg:min-h-[calc(100vh-9.5rem)] flex flex-col justify-center">
        <div className="grid gap-8 md:grid-cols-12 items-center">
          {/* Left Column */}
          <div className="md:col-span-6 flex flex-col justify-between space-y-8 sm:space-y-12">
            <div>
              <h1
                className="font-display font-extrabold tracking-tight text-[#171827]"
                style={{ fontSize: 'clamp(1.9rem, 3.05vw, 2.75rem)', lineHeight: 1.16 }}
              >
                <span className="block lg:whitespace-nowrap">Confused About Maths?</span>
                <span className="block lg:whitespace-nowrap">Learn With Us Now!</span>
              </h1>

              <p className="mt-5 max-w-md text-sm sm:text-base leading-relaxed text-[#5B5E76]">
                Discover a smarter way to learn Mathematics. Explore interactive lessons, solve fun challenges, and track your learning progress with Vees Square.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-5 sm:gap-6">
                <button
                  type="button"
                  onClick={() => onNavigate(primaryCtaTarget)}
                  className="inline-flex items-center justify-center rounded-xl bg-[#5269F5] px-7 py-3.5 text-sm font-semibold text-white shadow-[0_12px_24px_-8px_rgba(82,105,245,0.55)] hover:bg-[#4157E3] hover:-translate-y-0.5 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Start Learning
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('/subscriptions')}
                  className="group inline-flex items-center gap-1.5 text-sm font-semibold text-[#171827] hover:text-[#5269F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>View Class Plans</span>
                  <ArrowRight
                    className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>

            {/* Subtle Bottom-Left Educational Highlight */}
            <div className="flex items-start gap-3.5 pt-2">
              <span className="relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F1F0FF] font-mono text-xs font-bold text-[#5269F5] tabular-nums">
                01
              </span>
              <div>
                <p className="text-sm font-semibold text-[#171827]">
                  Interactive Mathematics Learning for Classes 1–10
                </p>
                <p className="mt-0.5 text-xs text-[#5B5E76]">
                  Making Mathematics Easy, Interactive &amp; Fun.
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Bespoke 3D Educational Illustration */}
          <div className="md:col-span-6 flex items-center justify-center">
            <div className="w-full max-w-[520px] animate-vs-float">
              {heroImgFailed ? (
                <div className="aspect-[4/3] w-full rounded-3xl bg-[#F8F8FF] border border-[#E5E3FF] flex flex-col items-center justify-center p-8 text-center">
                  <p className="font-display text-lg font-bold text-[#171827]">
                    Interactive Mathematics Studio
                  </p>
                  <p className="mt-1 text-sm text-[#5B5E76]">
                    Classes 1–10 Visual Lessons &amp; Challenges
                  </p>
                </div>
              ) : (
                <img
                  src="/src/assets/images/hero_math_3d_character_1796471537916.jpg"
                  alt="Friendly 3D student holding a mathematics book and pencil with floating pie chart, bar graph, speech bubbles, and math symbols"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-auto rounded-2xl object-contain mix-blend-multiply"
                />
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Below-the-fold Live Interactive Lesson Preview (keeps existing interactive engine accessible cleanly) */}
      <section className="border-t border-slate-100 bg-[#FAFAFF] px-6 py-12 sm:px-10 lg:px-14 lg:py-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-semibold text-[#5269F5]">Interactive Video Preview</p>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#171827]">
              Try a Live Checkpoint Lesson
            </h2>
            <p className="mt-1.5 max-w-xl text-sm text-[#5B5E76]">
              {demoBundle?.lesson?.summary ||
                'Press Play or select a checkpoint along the timeline to see how Vees Square pauses mid-lesson for hands-on maths practice.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/classes')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#5269F5] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Explore Classes 1–10
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {demoBundle && demoBundle.video ? (
          <InteractiveVideoPlayer
            lessonId={demoBundle.lesson.id}
            lessonTitle={demoBundle.lesson.title}
            videoUrl={demoBundle.video.videoUrl}
            thumbnailUrl={demoBundle.video.thumbnailUrl}
            durationSeconds={demoBundle.video.durationSeconds}
            interactions={demoBundle.interactions}
            isAuthenticated={Boolean(user)}
          />
        ) : demoLoading ? (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center text-sm text-[#5B5E76]">
            Loading interactive preview lesson...
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center space-y-3">
            <p className="font-display text-base font-bold text-[#171827]">
              Interactive Preview Temporarily Paused
            </p>
            <p className="text-sm text-[#5B5E76]">
              Explore Class 1–10 plans or sign in to access your interactive mathematics curriculum.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/subscriptions')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#5269F5] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#4157E3] cursor-pointer"
            >
              View Class Plans
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
