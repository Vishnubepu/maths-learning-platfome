import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Lock,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  calculateMaxAllowedSeekSeconds,
  findInteractionToTrigger,
  formatSeconds,
  sanitizeSeekTarget,
  transitionVideoEngine,
  type TimelineInteraction,
  type VideoEngineState,
} from '../utils/videoEngine';
import {
  InteractiveActivityRenderer,
  type ActivityPayload,
  type ActivitySubmissionFeedback,
} from './InteractiveActivityRenderer';

export interface VideoLessonInteraction extends TimelineInteraction {
  activity: ActivityPayload | null;
}

interface InteractiveVideoPlayerProps {
  lessonId: string;
  lessonTitle: string;
  videoUrl: string;
  thumbnailUrl: string;
  durationSeconds: number;
  interactions: VideoLessonInteraction[];
  initialPositionSeconds?: number;
  initialCompletedIds?: string[];
  isAuthenticated?: boolean;
  previewMode?: boolean;
  onPreviewSubmitAnswer?: (
    interaction: VideoLessonInteraction,
    submittedAnswer: unknown
  ) => Promise<ActivitySubmissionFeedback>;
  onProgressUpdated?: (data: {
    completedIds: string[];
    xpTotal?: number;
    lessonCompleted: boolean;
  }) => void;
}

const EMPTY_IDS: string[] = [];

export const InteractiveVideoPlayer: React.FC<InteractiveVideoPlayerProps> = ({
  lessonId,
  lessonTitle,
  videoUrl,
  thumbnailUrl,
  durationSeconds,
  interactions,
  initialPositionSeconds = 0,
  initialCompletedIds = EMPTY_IDS,
  isAuthenticated = false,
  previewMode = false,
  onPreviewSubmitAnswer,
  onProgressUpdated,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [engineState, setEngineState] = useState<VideoEngineState>('NOT_STARTED');
  const [currentTime, setCurrentTime] = useState<number>(initialPositionSeconds);
  const [duration, setDuration] = useState<number>(durationSeconds || 45);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [completedIds, setCompletedIds] = useState<string[]>(initialCompletedIds);
  const [sessionTriggeredIds, setSessionTriggeredIds] = useState<string[]>([]);
  const [activeInteraction, setActiveInteraction] = useState<VideoLessonInteraction | null>(null);
  const [seekNotice, setSeekNotice] = useState<string | null>(null);
  const [lessonCompletedBanner, setLessonCompletedBanner] = useState(false);

  // Sync props when switching lessons or updating preview duration
  useEffect(() => {
    setEngineState('NOT_STARTED');
    setCurrentTime(initialPositionSeconds);
    setDuration(durationSeconds || 45);
    setCompletedIds(initialCompletedIds.length ? initialCompletedIds : EMPTY_IDS);
    setSessionTriggeredIds([]);
    setActiveInteraction(null);
    setSeekNotice(null);
    setLessonCompletedBanner(false);
    if (videoRef.current) {
      videoRef.current.currentTime = initialPositionSeconds;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId, videoUrl]);

  useEffect(() => {
    if (durationSeconds > 0) {
      setDuration(durationSeconds);
    }
  }, [durationSeconds]);

  const sortedInteractions = useMemo(
    () => [...interactions].sort((a, b) => a.timestampSeconds - b.timestampSeconds),
    [interactions]
  );

  const maxAllowedSeek = useMemo(
    () => calculateMaxAllowedSeekSeconds(sortedInteractions, completedIds, duration),
    [sortedInteractions, completedIds, duration]
  );

  const persistProgress = useCallback(
    async (pos: number, completed = false) => {
      if (previewMode || !isAuthenticated) return;
      try {
        await apiFetch(`/api/lessons/${lessonId}/progress`, {
          method: 'POST',
          body: JSON.stringify({ positionSeconds: Math.floor(pos), completed }),
        });
      } catch {
        // Non-blocking background sync
      }
    },
    [isAuthenticated, lessonId, previewMode]
  );

  const handlePlayToggle = async () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (activeInteraction) return;

    if (vid.paused) {
      try {
        await vid.play();
        setEngineState((s) => transitionVideoEngine(s, { type: 'PLAY' }));
      } catch {
        // Autoplay restriction fallback
      }
    } else {
      vid.pause();
      setEngineState((s) => transitionVideoEngine(s, { type: 'PAUSE' }));
      void persistProgress(vid.currentTime, false);
    }
  };

  const handleTimeUpdate = () => {
    const vid = videoRef.current;
    if (!vid) return;
    const t = vid.currentTime;
    setCurrentTime(t);

    if (activeInteraction) return;

    const trigger = findInteractionToTrigger(
      t,
      sortedInteractions,
      completedIds,
      sessionTriggeredIds
    );
    if (trigger) {
      vid.pause();
      vid.currentTime = trigger.timestampSeconds;
      setCurrentTime(trigger.timestampSeconds);
      setSessionTriggeredIds((prev) => (prev.includes(trigger.id) ? prev : [...prev, trigger.id]));
      const fullInter = sortedInteractions.find((i) => i.id === trigger.id) || null;
      setActiveInteraction(fullInter);
      setEngineState((s) => transitionVideoEngine(s, { type: 'TRIGGER_INTERACTION' }));
    }
  };

  const handleSeekTo = (requestedSeconds: number) => {
    const vid = videoRef.current;
    if (!vid || activeInteraction) return;

    const { allowedTime, blockedByInteraction } = sanitizeSeekTarget(
      requestedSeconds,
      vid.currentTime,
      sortedInteractions,
      completedIds,
      duration
    );

    if (blockedByInteraction) {
      setSeekNotice(
        `Complete the required checkpoint at ${formatSeconds(
          blockedByInteraction.timestampSeconds
        )} before skipping ahead.`
      );
      window.setTimeout(() => setSeekNotice(null), 4000);
    }

    vid.currentTime = allowedTime;
    setCurrentTime(allowedTime);
  };

  const handleJumpToCheckpoint = (inter: VideoLessonInteraction) => {
    const vid = videoRef.current;
    if (!vid) return;
    const isCompleted = completedIds.includes(inter.id);
    if (!isCompleted && inter.timestampSeconds > maxAllowedSeek) {
      setSeekNotice(
        `Complete the earlier checkpoint at ${formatSeconds(maxAllowedSeek)} first.`
      );
      window.setTimeout(() => setSeekNotice(null), 3500);
      return;
    }
    vid.pause();
    vid.currentTime = inter.timestampSeconds;
    setCurrentTime(inter.timestampSeconds);
    setActiveInteraction(inter);
    setSessionTriggeredIds((prev) => (prev.includes(inter.id) ? prev : [...prev, inter.id]));
    setEngineState('INTERACTION_PENDING');
    containerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleSubmitInteraction = async (
    submittedAnswer: unknown
  ): Promise<ActivitySubmissionFeedback> => {
    if (!activeInteraction) {
      throw new Error('No active interaction selected.');
    }
    setEngineState((s) => transitionVideoEngine(s, { type: 'SUBMIT_ANSWER' }));

    const res =
      previewMode && onPreviewSubmitAnswer
        ? await onPreviewSubmitAnswer(activeInteraction, submittedAnswer)
        : await apiFetch<ActivitySubmissionFeedback>(
            `/api/lessons/${lessonId}/interactions/${activeInteraction.id}/submit`,
            {
              method: 'POST',
              body: JSON.stringify({ submittedAnswer }),
            }
          );

    if (res.isCorrect || !res.canRetry) {
      const nextCompleted = completedIds.includes(activeInteraction.id)
        ? completedIds
        : [...completedIds, activeInteraction.id];
      setCompletedIds(nextCompleted);
      setEngineState((s) => transitionVideoEngine(s, { type: 'MARK_COMPLETED' }));

      const allReqDone = sortedInteractions
        .filter((i) => i.isRequired)
        .every((i) => nextCompleted.includes(i.id));

      onProgressUpdated?.({
        completedIds: nextCompleted,
        xpTotal: res.totalXp,
        lessonCompleted: allReqDone && currentTime >= duration - 2,
      });

      if (activeInteraction.resumeMode === 'auto' && res.isCorrect) {
        window.setTimeout(() => {
          handleResumeAfterActivity();
        }, 1200);
      }
    }

    return res;
  };

  const handleResumeAfterActivity = () => {
    setActiveInteraction(null);
    setEngineState((s) => transitionVideoEngine(s, { type: 'RESUME_VIDEO' }));
    const vid = videoRef.current;
    if (vid) {
      vid.currentTime = Math.min(duration, vid.currentTime + 0.3);
      void vid.play().catch(() => {});
      setEngineState('VIDEO_PLAYING');
    }
  };

  const handleVideoEnded = () => {
    setEngineState('COMPLETED');
    const allReqDone = sortedInteractions
      .filter((i) => i.isRequired)
      .every((i) => completedIds.includes(i.id));
    if (allReqDone) {
      setLessonCompletedBanner(true);
      void persistProgress(duration, true);
      onProgressUpdated?.({ completedIds, lessonCompleted: true });
    }
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      void el.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  };

  return (
    <div ref={containerRef} className="space-y-4" data-testid="interactive-video-engine">
      {/* Main Video Stage + Activity Overlay */}
      <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-[#0B1538] shadow-sm">
        <div className="relative aspect-video w-full bg-slate-950">
          <video
            ref={videoRef}
            src={videoUrl}
            poster={thumbnailUrl}
            playsInline
            muted={isMuted}
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              if (Number.isFinite(d) && d > 0) setDuration(Math.round(d));
              if (initialPositionSeconds > 0 && initialPositionSeconds < d) {
                e.currentTarget.currentTime = initialPositionSeconds;
              }
            }}
            onTimeUpdate={handleTimeUpdate}
            onEnded={handleVideoEnded}
            className="h-full w-full object-cover"
          />

          {/* Subtle top-left state bar inside player */}
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-slate-950/80 to-transparent px-4 py-3 text-xs text-white">
            <span className="font-medium truncate">{lessonTitle}</span>
            <span className="font-mono tabular-nums text-slate-200">
              {completedIds.length}/{sortedInteractions.length} Checkpoints
            </span>
          </div>

          {/* Center Play Button when paused and no active interaction */}
          {engineState === 'NOT_STARTED' && !activeInteraction && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-950/35">
              <button
                type="button"
                onClick={handlePlayToggle}
                aria-label="Play interactive lesson video"
                className="inline-flex items-center gap-2.5 rounded-xl bg-[#2563EB] px-6 py-3.5 text-sm font-semibold text-white shadow-lg hover:bg-blue-700 transition-colors"
              >
                <Play className="h-5 w-5 fill-current" aria-hidden="true" />
                {currentTime > 1 ? 'Resume Lesson' : 'Start Interactive Lesson'}
              </button>
            </div>
          )}

          {/* Interactive Activity Overlay when paused at timestamp */}
          {activeInteraction && activeInteraction.activity && (
            <div
              className="absolute inset-0 z-20 flex flex-col items-center overflow-y-auto bg-slate-950/80 p-3 sm:p-5 backdrop-blur-sm"
              data-testid="video-activity-overlay"
            >
              <div className="my-auto w-full max-w-2xl">
                <div className="mb-2 flex items-center justify-between text-xs text-slate-200">
                  <span className="font-mono tabular-nums">
                    Checkpoint at {formatSeconds(activeInteraction.timestampSeconds)}
                  </span>
                  {!activeInteraction.isRequired && (
                    <button
                      type="button"
                      onClick={handleResumeAfterActivity}
                      className="underline hover:text-white"
                    >
                      Skip optional activity
                    </button>
                  )}
                </div>
                <InteractiveActivityRenderer
                  activity={activeInteraction.activity}
                  alreadyCompleted={completedIds.includes(activeInteraction.id)}
                  onStartAnswering={() =>
                    setEngineState((s) => transitionVideoEngine(s, { type: 'START_ANSWERING' }))
                  }
                  onSubmitAnswer={handleSubmitInteraction}
                  onContinue={handleResumeAfterActivity}
                  continueLabel="Resume Video"
                />
              </div>
            </div>
          )}
        </div>

        {/* Custom Interactive Timeline + Transport Controls */}
        <div className="border-t border-slate-800 bg-[#0B1538] px-4 py-3 text-white">
          {/* Interactive Timeline Bar with Checkpoint Pins */}
          <div className="relative py-2">
            <div
              role="slider"
              aria-label="Video lesson timeline"
              aria-valuemin={0}
              aria-valuemax={duration}
              aria-valuenow={Math.round(currentTime)}
              tabIndex={0}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                handleSeekTo(ratio * duration);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') handleSeekTo(currentTime + 5);
                if (e.key === 'ArrowLeft') handleSeekTo(currentTime - 5);
              }}
              className="relative h-2.5 w-full cursor-pointer rounded-full bg-slate-800"
            >
              <div
                className="h-full rounded-full bg-[#2563EB] transition-[width] duration-150"
                style={{ width: `${Math.min(100, (currentTime / Math.max(1, duration)) * 100)}%` }}
              />
              {sortedInteractions.map((inter) => {
                const pct = Math.min(98, Math.max(2, (inter.timestampSeconds / Math.max(1, duration)) * 100));
                const done = completedIds.includes(inter.id);
                return (
                  <button
                    key={inter.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleJumpToCheckpoint(inter);
                    }}
                    title={`Checkpoint at ${formatSeconds(inter.timestampSeconds)}: ${inter.activity?.title || 'Activity'}`}
                    aria-label={`Checkpoint at ${formatSeconds(inter.timestampSeconds)}`}
                    style={{ left: `${pct}%` }}
                    className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-4 w-4 rounded-full border-2 border-[#0B1538] transition-transform hover:scale-125 ${
                      done ? 'bg-emerald-400' : 'bg-[#FACC15]'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePlayToggle}
                disabled={Boolean(activeInteraction)}
                aria-label={engineState === 'VIDEO_PLAYING' ? 'Pause video' : 'Play video'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-slate-800 text-white hover:bg-slate-700 disabled:opacity-50"
              >
                {engineState === 'VIDEO_PLAYING' ? (
                  <Pause className="h-4 w-4" />
                ) : (
                  <Play className="h-4 w-4 fill-current" />
                )}
              </button>
              <button
                type="button"
                onClick={() => handleSeekTo(currentTime - 10)}
                disabled={Boolean(activeInteraction)}
                aria-label="Rewind 10 seconds"
                className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                10s
              </button>
              <span className="ml-1 font-mono text-xs text-slate-300 tabular-nums">
                {formatSeconds(currentTime)} / {formatSeconds(duration)}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const next = playbackRate === 1 ? 1.25 : playbackRate === 1.25 ? 1.5 : 1;
                  setPlaybackRate(next);
                  if (videoRef.current) videoRef.current.playbackRate = next;
                }}
                className="rounded-lg px-2.5 py-1.5 font-mono text-xs text-slate-200 hover:bg-slate-800 tabular-nums"
              >
                {playbackRate}x
              </button>
              <button
                type="button"
                onClick={() => setIsMuted((m) => !m)}
                aria-label={isMuted ? 'Unmute video' : 'Mute video'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-200 hover:bg-slate-800"
              >
                {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              {previewMode && (
                <button
                  type="button"
                  onClick={() => {
                    if (videoRef.current) {
                      videoRef.current.pause();
                      videoRef.current.currentTime = 0;
                    }
                    setCurrentTime(0);
                    setCompletedIds([]);
                    setSessionTriggeredIds([]);
                    setActiveInteraction(null);
                    setLessonCompletedBanner(false);
                    setEngineState('NOT_STARTED');
                  }}
                  className="rounded-lg border border-white/20 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800"
                >
                  Reset Preview
                </button>
              )}
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label="Toggle fullscreen"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-200 hover:bg-slate-800"
              >
                <Maximize2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {seekNotice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900"
        >
          <Lock className="h-4 w-4 text-amber-700 shrink-0" aria-hidden="true" />
          {seekNotice}
        </div>
      )}

      {lessonCompletedBanner && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-950"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            Lesson Completed — all interactive checkpoints mastered.
          </span>
        </div>
      )}

      {/* Checkpoint Map Below Video */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h4 className="font-display text-sm font-bold text-[#0B1538]">
            Lesson Activity Checkpoints
          </h4>
          <span className="text-xs text-slate-500">
            Video pauses automatically at each marker
          </span>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {sortedInteractions.map((inter, index) => {
            const done = completedIds.includes(inter.id);
            const locked = !done && inter.timestampSeconds > maxAllowedSeek;
            return (
              <button
                key={inter.id}
                type="button"
                onClick={() => handleJumpToCheckpoint(inter)}
                className={`flex flex-col items-start gap-1 rounded-lg border p-3 text-left transition-colors ${
                  done
                    ? 'border-emerald-200 bg-emerald-50/60 hover:bg-emerald-50'
                    : locked
                    ? 'border-slate-200 bg-slate-50 text-slate-400 hover:bg-slate-100'
                    : 'border-blue-200 bg-blue-50/50 hover:bg-blue-50'
                }`}
              >
                <div className="flex w-full items-center justify-between text-xs font-mono tabular-nums">
                  <span className="font-semibold text-[#0B1538]">
                    {formatSeconds(inter.timestampSeconds)}
                  </span>
                  {done ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  ) : locked ? (
                    <Lock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  ) : (
                    <span className="text-[11px] font-sans font-medium text-[#2563EB]">
                      Step {index + 1}
                    </span>
                  )}
                </div>
                <span className="line-clamp-1 text-xs font-medium text-slate-800">
                  {inter.activity?.title || 'Activity'}
                </span>
                <span className="text-[11px] text-slate-500">
                  {inter.activity?.activityType.replace(/_/g, ' ')}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
