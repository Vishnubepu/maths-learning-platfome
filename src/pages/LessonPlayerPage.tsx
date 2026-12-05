import React, { useEffect, useState } from 'react';
import { ArrowLeft, BookOpen, CheckCircle2, Lock, Play } from 'lucide-react';
import { ApiError, apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import {
  InteractiveVideoPlayer,
  type VideoLessonInteraction,
} from '../components/InteractiveVideoPlayer';

interface LessonPlayerPageProps {
  lessonId: string;
  onNavigate: (path: string) => void;
}

interface LessonBundle {
  lesson: { id: string; title: string; summary: string; durationSeconds: number };
  chapter: { id: string; title: string };
  course: { id: string; slug: string; title: string };
  siblingLessons: Array<{ id: string; title: string; durationSeconds: number }>;
  video: { videoUrl: string; thumbnailUrl: string; durationSeconds: number } | null;
  interactions: VideoLessonInteraction[];
  progress: {
    lastPositionSeconds: number;
    completedInteractionIds: string[];
    completionPercent: number;
    isCompleted: boolean;
  } | null;
}

export const LessonPlayerPage: React.FC<LessonPlayerPageProps> = ({
  lessonId,
  onNavigate,
}) => {
  const { user } = useAuth();
  const [bundle, setBundle] = useState<LessonBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lockedClassNumber, setLockedClassNumber] = useState<number | null>(null);
  const [requiresSub, setRequiresSub] = useState(false);
  const [liveXp, setLiveXp] = useState<number | null>(null);

  const fromParam = new URLSearchParams(window.location.search).get('from');
  const safeReturnPath =
    fromParam && fromParam.startsWith('/dashboard') ? fromParam : null;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setLockedClassNumber(null);
    setRequiresSub(false);
    apiFetch<LessonBundle>(`/api/lessons/${lessonId}`)
      .then((res) => {
        if (active) setBundle(res);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError) {
          setError(err.message);
          setRequiresSub(Boolean(err.payload.requiresSubscription) || err.status === 403 || err.status === 401);
          const cn = err.payload.classNumber;
          if (typeof cn === 'number') setLockedClassNumber(cn);
        } else {
          setError(err instanceof Error ? err.message : 'Unable to open lesson.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [lessonId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <div className="mx-auto max-w-7xl px-4 py-8">
          <div className="h-[480px] animate-pulse rounded-xl border border-slate-200 bg-white" />
        </div>
      </div>
    );
  }

  if (error || !bundle) {
    return (
      <div className="min-h-screen bg-[#F1F0FF] flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-lg text-center rounded-2xl border border-slate-200 bg-white p-8 space-y-4 shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="font-display text-xl font-bold text-[#0B1538]">
            {lockedClassNumber
              ? `Class ${lockedClassNumber} Subscription Required`
              : requiresSub
              ? 'Class Subscription Required'
              : 'Lesson Unavailable'}
          </h1>
          <p className="text-sm text-slate-600">
            {error || 'Lesson could not be loaded.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            {requiresSub && (
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    lockedClassNumber
                      ? `/subscriptions?class=${lockedClassNumber}`
                      : '/subscriptions'
                  )
                }
                className="rounded-lg bg-[#5269F5] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#4157E3]"
              >
                {lockedClassNumber ? `Subscribe to Class ${lockedClassNumber}` : 'View Class Plans'}
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate(user ? safeReturnPath || '/dashboard' : '/courses')}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#0B1538] hover:bg-slate-50"
            >
              Back
            </button>
            {!user && (
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="rounded-lg bg-[#0B1538] px-4 py-2.5 text-sm font-semibold text-white"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() =>
                onNavigate(user ? safeReturnPath || '/dashboard' : `/courses/${bundle.course.slug}`)
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>
            <div>
              <p className="text-xs text-slate-500">
                {bundle.course.title} · {bundle.chapter.title}
              </p>
              <h1 className="font-display text-base sm:text-lg font-bold text-[#0B1538]">
                {bundle.lesson.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs">
            {liveXp !== null && (
              <span className="font-mono font-bold text-[#2563EB] tabular-nums">
                Total XP: {liveXp}
              </span>
            )}
            <span className="font-mono text-slate-600 tabular-nums">
              Progress: {bundle.progress?.completionPercent ?? 0}%
            </span>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          <div className="lg:col-span-9">
            {bundle.video ? (
              <InteractiveVideoPlayer
                lessonId={bundle.lesson.id}
                lessonTitle={bundle.lesson.title}
                videoUrl={bundle.video.videoUrl}
                thumbnailUrl={bundle.video.thumbnailUrl}
                durationSeconds={bundle.video.durationSeconds}
                interactions={bundle.interactions}
                initialPositionSeconds={bundle.progress?.lastPositionSeconds ?? 0}
                initialCompletedIds={bundle.progress?.completedInteractionIds ?? []}
                isAuthenticated={Boolean(user)}
                onProgressUpdated={(info) => {
                  if (info.xpTotal !== undefined) setLiveXp(info.xpTotal);
                  setBundle((prev) =>
                    prev
                      ? {
                          ...prev,
                          progress: {
                            lastPositionSeconds: prev.progress?.lastPositionSeconds ?? 0,
                            completedInteractionIds: info.completedIds,
                            completionPercent: bundle.interactions.length
                              ? Math.round((info.completedIds.length / bundle.interactions.length) * 100)
                              : 100,
                            isCompleted: info.lessonCompleted,
                          },
                        }
                      : null
                  );
                }}
              />
            ) : (
              <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
                No video attached to this lesson yet.
              </div>
            )}
          </div>

          {/* Chapter Lesson List Sidebar */}
          <aside className="lg:col-span-3 rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <BookOpen className="h-4 w-4 text-[#2563EB]" />
              <h2 className="font-display text-sm font-bold text-[#0B1538]">Chapter Lessons</h2>
            </div>
            <div className="space-y-2">
              {bundle.siblingLessons.map((lsn) => {
                const active = lsn.id === bundle.lesson.id;
                return (
                  <button
                    key={lsn.id}
                    type="button"
                    onClick={() => onNavigate(`/lesson/${lsn.id}`)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-xs transition-colors ${
                      active
                        ? 'border-[#2563EB] bg-blue-50 font-semibold text-[#0B1538]'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="line-clamp-2">{lsn.title}</span>
                    {active && bundle.progress?.isCompleted ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <Play className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    )}
                  </button>
                );
              })}
            </div>
            <p className="pt-2 text-xs text-slate-500 leading-relaxed">{bundle.lesson.summary}</p>
          </aside>
        </div>
      </div>
    </div>
  );
};
