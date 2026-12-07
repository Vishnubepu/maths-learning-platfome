import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  Film,
  Image as ImageIcon,
  Layers,
  ListChecks,
  Loader2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { formatSeconds } from '../../utils/videoEngine';
import type { ActivityType } from '../../utils/activityValidator';
import {
  ACTIVITY_TYPE_CATALOG,
  createDefaultActivityDraft,
  evaluatePreviewActivity,
  isValidVideoSourceUrl,
  serializeActivityForPayload,
  validateActivityDraft,
  validateLandingPreviewForSave,
  validateLessonForSave,
  type DraftSubQuestion,
  type DraftTimelineActivity,
  type LandingPreviewPayload,
  type LessonCreatorPayload,
} from '../../utils/lessonCreatorValidation';
import {
  InteractiveActivityRenderer,
  type ActivityPayload,
  type ActivitySubmissionFeedback,
} from '../InteractiveActivityRenderer';
import {
  InteractiveVideoPlayer,
  type VideoLessonInteraction,
} from '../InteractiveVideoPlayer';

export interface CreatorContentTree {
  curricula: Array<{ id: string; code: string; name: string }>;
  classes: Array<{ id: string; gradeNumber: number; name: string }>;
  subjects: Array<{ id: string; code: string; name: string }>;
  courses: Array<{
    id: string;
    slug: string;
    title: string;
    description: string;
    classId: string;
    curriculumId: string;
    subjectId: string;
    isPublished: boolean;
    isFreeDemo: boolean;
  }>;
  chapters: Array<{ id: string; courseId: string; title: string; sortOrder: number }>;
  subtopics: Array<{ id: string; chapterId: string; title: string; sortOrder: number }>;
  lessons: Array<{
    id: string;
    chapterId: string;
    subtopicId?: string | null;
    title: string;
    summary?: string;
    durationSeconds: number;
    isPublished: boolean;
  }>;
  videos: Array<{
    id: string;
    lessonId: string;
    title: string;
    provider: string;
    videoUrl: string;
    thumbnailUrl: string;
    durationSeconds: number;
  }>;
  activities: Array<{
    id: string;
    title: string;
    activityType: string;
    question: string;
    difficulty: string;
    points: number;
    status: string;
  }>;
  interactions: Array<{
    id: string;
    lessonId: string;
    videoId: string;
    activityId: string;
    timestampSeconds: number;
    isRequired: boolean;
    resumeMode: string;
    preventForwardSeek: boolean;
  }>;
}

interface SinglePageLessonCreatorProps {
  tree: CreatorContentTree;
  userRole: string;
  mode?: 'standard' | 'landing-preview';
  onNavigate?: (path: string) => void;
  onRefreshTree: () => Promise<void>;
  onNotify: (ok: boolean, message: string) => void;
}

interface VideoConfigState {
  activeProvider: string;
  bunnyConfigured: boolean;
  muxConfigured: boolean;
  maxUploadMb: number;
  studioSamples: Array<{ label: string; videoUrl: string }>;
}

const THUMBNAIL_PRESETS = [
  { label: 'Instructor Studio', url: '/src/assets/images/instructor_math_studio_1796469964825.jpg' },
  { label: 'Early Visuals', url: '/src/assets/images/class_early_visuals_1796469962984.jpg' },
  { label: 'Middle Puzzles', url: '/src/assets/images/class_middle_puzzles_1796469964022.jpg' },
  { label: 'Senior Geometry', url: '/src/assets/images/class_senior_geometry_1796469965030.jpg' },
];

type UploadStatus = 'idle' | 'uploading' | 'processing' | 'ready' | 'error';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const SinglePageLessonCreator: React.FC<SinglePageLessonCreatorProps> = ({
  tree,
  userRole,
  mode = 'standard',
  onNavigate,
  onRefreshTree,
  onNotify,
}) => {
  const { token } = useAuth();
  const isLandingPreview = mode === 'landing-preview';
  const [customVideoUrlInput, setCustomVideoUrlInput] = useState('');
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;
  const hasLoadedLandingRef = useRef(false);

  // Provider capabilities fetched from backend (no secrets exposed)
  const [videoConfig, setVideoConfig] = useState<VideoConfigState>({
    activeProvider: 'html5_local',
    bunnyConfigured: false,
    muxConfigured: false,
    maxUploadMb: 250,
    studioSamples: [
      { label: 'Fractions Visual Studio MP4', videoUrl: '/videos/fractions-lesson.mp4' },
      { label: 'Numbers Explorer Studio MP4', videoUrl: '/videos/numbers-lesson.mp4' },
      { label: 'Quadratic Geometry Studio MP4', videoUrl: '/videos/quadratic-lesson.mp4' },
    ],
  });

  // Loaded existing lesson ID (null when creating fresh)
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [loadingLesson, setLoadingLesson] = useState(false);

  // SECTION 1: Lesson Information
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [classId, setClassId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [chapterId, setChapterId] = useState('');
  const [subtopicId, setSubtopicId] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState(THUMBNAIL_PRESETS[0].url);
  const [durationSeconds, setDurationSeconds] = useState<number>(0);
  const [lessonStatus, setLessonStatus] = useState<'draft' | 'published'>('draft');

  // Inline Subtopic Creator state
  const [showAddSubtopic, setShowAddSubtopic] = useState(false);
  const [newSubtopicTitle, setNewSubtopicTitle] = useState('');
  const [creatingSubtopic, setCreatingSubtopic] = useState(false);

  // Thumbnail upload state
  const [thumbUploading, setThumbUploading] = useState(false);
  const thumbInputRef = useRef<HTMLInputElement | null>(null);

  // SECTION 2: Video Upload & Preview state
  const [videoProvider, setVideoProvider] = useState('html5_local');
  const [providerVideoId, setProviderVideoId] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [selectedFilename, setSelectedFilename] = useState('');
  const [selectedFileSize, setSelectedFileSize] = useState(0);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatus, setUploadStatus] = useState<UploadStatus>('idle');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDraggingVideo, setIsDraggingVideo] = useState(false);
  const lastVideoFileRef = useRef<File | null>(null);
  const videoFileInputRef = useRef<HTMLInputElement | null>(null);
  const localObjectUrlRef = useRef<string | null>(null);

  // SECTION 3: Video Timeline state
  const timelineVideoRef = useRef<HTMLVideoElement | null>(null);
  const [timelinePlaying, setTimelinePlaying] = useState(false);
  const [timelineCurrentTime, setTimelineCurrentTime] = useState(0);
  const [timelinePopupTimestamp, setTimelinePopupTimestamp] = useState<number | null>(null);
  const [manualTimestamp, setManualTimestamp] = useState<number>(8);
  const [hoverTimestamp, setHoverTimestamp] = useState<number | null>(null);
  const [tooltipLeftPct, setTooltipLeftPct] = useState<number | null>(null);

  const timelineScrubberRef = useRef<HTMLDivElement | null>(null);
  const [draggingActivityId, setDraggingActivityId] = useState<string | null>(null);
  const [dragCurrentSeconds, setDragCurrentSeconds] = useState<number | null>(null);
  const [undoToast, setUndoToast] = useState<{ localId: string; prevSeconds: number; title: string } | null>(null);

  useEffect(() => {
    if (!draggingActivityId) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!timelineScrubberRef.current) return;
      const rect = timelineScrubberRef.current.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const newSec = Math.max(0, Math.min(durationSeconds || 45, Math.round(ratio * (durationSeconds || 45))));
      setDragCurrentSeconds(newSec);
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!timelineScrubberRef.current || !e.touches[0]) return;
      const rect = timelineScrubberRef.current.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.touches[0].clientX - rect.left) / rect.width));
      const newSec = Math.max(0, Math.min(durationSeconds || 45, Math.round(ratio * (durationSeconds || 45))));
      setDragCurrentSeconds(newSec);
    };

    const handleMouseUp = () => {
      if (draggingActivityId && dragCurrentSeconds !== null) {
        setActivitiesList((prev) =>
          prev.map((a) => {
            if (a.localId === draggingActivityId) {
              const prevSeconds = a.timestampSeconds;
              if (prevSeconds !== dragCurrentSeconds) {
                setUndoToast({
                  localId: draggingActivityId,
                  prevSeconds,
                  title: a.title || 'Activity',
                });
                window.setTimeout(() => setUndoToast(null), 6000);
              }
              return { ...a, timestampSeconds: dragCurrentSeconds };
            }
            return a;
          })
        );
        setEditingActivity((prev) =>
          prev.localId === draggingActivityId && dragCurrentSeconds !== null
            ? { ...prev, timestampSeconds: dragCurrentSeconds }
            : prev
        );
      }
      setDraggingActivityId(null);
      setDragCurrentSeconds(null);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('touchmove', handleTouchMove);
    window.addEventListener('touchend', handleMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleMouseUp);
    };
  }, [draggingActivityId, dragCurrentSeconds, durationSeconds]);

  const handleUndoMove = () => {
    if (!undoToast) return;
    setActivitiesList((prev) =>
      prev.map((a) =>
        a.localId === undoToast.localId ? { ...a, timestampSeconds: undoToast.prevSeconds } : a
      )
    );
    setEditingActivity((prev) =>
      prev.localId === undoToast.localId ? { ...prev, timestampSeconds: undoToast.prevSeconds } : prev
    );
    setUndoToast(null);
    onNotify(true, 'Restored previous timestamp.');
  };

  // SECTION 4: Interactive Activities state
  const [activitiesList, setActivitiesList] = useState<DraftTimelineActivity[]>([]);
  const [editingActivity, setEditingActivity] = useState<DraftTimelineActivity>(() =>
    createDefaultActivityDraft('mcq', 8)
  );
  const [isEditingExistingActivity, setIsEditingExistingActivity] = useState(false);
  const [activityEditorErrors, setActivityEditorErrors] = useState<string[]>([]);
  const [previewModalActivity, setPreviewModalActivity] = useState<DraftTimelineActivity | null>(null);
  const activityEditorRef = useRef<HTMLDivElement | null>(null);

  // SECTION 5: Lesson Preview state
  const [previewKey, setPreviewKey] = useState(1);
  const previewAttemptsRef = useRef<Record<string, number>>({});

  // SECTION 6: Save / Publish / Delete state
  const [savingMode, setSavingMode] = useState<'draft' | 'published' | null>(null);
  const [saveErrors, setSaveErrors] = useState<string[]>([]);
  const [confirmDeleteLesson, setConfirmDeleteLesson] = useState(false);
  const [deletingLesson, setDeletingLesson] = useState(false);

  // Fetch video provider config once
  useEffect(() => {
    let active = true;
    apiFetch<VideoConfigState>('/api/admin/video-config')
      .then((cfg) => {
        if (!active) return;
        setVideoConfig({
          activeProvider: cfg?.activeProvider || 'html5_local',
          bunnyConfigured: Boolean(cfg?.bunnyConfigured),
          muxConfigured: Boolean(cfg?.muxConfigured),
          maxUploadMb: Number(cfg?.maxUploadMb) || 250,
          studioSamples: Array.isArray(cfg?.studioSamples) && cfg.studioSamples.length > 0 ? cfg.studioSamples : [
            { label: 'Fractions Visual Studio MP4', videoUrl: '/videos/fractions-lesson.mp4' },
            { label: 'Numbers Explorer Studio MP4', videoUrl: '/videos/numbers-lesson.mp4' },
            { label: 'Quadratic Geometry Studio MP4', videoUrl: '/videos/quadratic-lesson.mp4' },
          ],
        });
        setVideoProvider(cfg?.activeProvider || 'html5_local');
      })
      .catch(() => {
        // Keep defaults
      });
    return () => {
      active = false;
    };
  }, []);

  // Cleanup local object URL on unmount
  useEffect(() => {
    return () => {
      if (localObjectUrlRef.current) {
        URL.revokeObjectURL(localObjectUrlRef.current);
      }
    };
  }, []);

  const sortedClasses = useMemo(
    () => [...tree.classes].sort((a, b) => a.gradeNumber - b.gradeNumber),
    [tree.classes]
  );

  // Initialize cascading defaults once when tree arrives (or load landing preview bundle in landing-preview mode)
  useEffect(() => {
    if (isLandingPreview || classId || sortedClasses.length === 0) return;
    const defaultClass = sortedClasses.find((c) => c.gradeNumber === 6) || sortedClasses[0];
    if (!defaultClass) return;
    const classCourses = tree.courses.filter((c) => c.classId === defaultClass.id);
    const validSubIds = new Set(classCourses.map((c) => c.subjectId));
    const defaultSubj =
      tree.subjects.find((s) => validSubIds.has(s.id)) || tree.subjects[0];
    const matchingCourseIds = new Set(
      classCourses
        .filter((c) => !defaultSubj || c.subjectId === defaultSubj.id)
        .map((c) => c.id)
    );
    const defaultChap = tree.chapters.find((ch) => matchingCourseIds.has(ch.courseId));
    const defaultSt = defaultChap
      ? tree.subtopics.find((st) => st.chapterId === defaultChap.id)
      : undefined;

    setClassId(defaultClass.id);
    setSubjectId(defaultSubj?.id || '');
    setChapterId(defaultChap?.id || '');
    setSubtopicId(defaultSt?.id || '');
  }, [isLandingPreview, classId, sortedClasses, tree.chapters, tree.courses, tree.subjects, tree.subtopics]);

  // Dependent Dropdown Options
  const availableSubjects = useMemo(() => {
    if (!classId) return tree.subjects;
    const classCourses = tree.courses.filter((c) => c.classId === classId);
    const ids = new Set(classCourses.map((c) => c.subjectId));
    const filtered = tree.subjects.filter((s) => ids.has(s.id));
    return filtered.length > 0 ? filtered : tree.subjects;
  }, [classId, tree.courses, tree.subjects]);

  const availableChapters = useMemo(() => {
    if (!classId) return [];
    const matchingCourseIds = new Set(
      tree.courses
        .filter((c) => c.classId === classId && (!subjectId || c.subjectId === subjectId))
        .map((c) => c.id)
    );
    return tree.chapters
      .filter((ch) => matchingCourseIds.has(ch.courseId))
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [classId, subjectId, tree.chapters, tree.courses]);

  const availableSubtopics = useMemo(() => {
    if (!chapterId) return [];
    return tree.subtopics
      .filter((st) => st.chapterId === chapterId)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [chapterId, tree.subtopics]);

  const handleClassChange = (nextClassId: string) => {
    setClassId(nextClassId);
    const classCourses = tree.courses.filter((c) => c.classId === nextClassId);
    const validSubIds = new Set(classCourses.map((c) => c.subjectId));
    const nextSubjects = tree.subjects.filter((s) => validSubIds.has(s.id));
    const nextSubjectId =
      nextSubjects.find((s) => s.id === subjectId)?.id ||
      nextSubjects[0]?.id ||
      tree.subjects[0]?.id ||
      '';
    setSubjectId(nextSubjectId);

    const courseIds = new Set(
      classCourses.filter((c) => !nextSubjectId || c.subjectId === nextSubjectId).map((c) => c.id)
    );
    const nextChapters = tree.chapters.filter((ch) => courseIds.has(ch.courseId));
    const nextChapterId = nextChapters[0]?.id || '';
    setChapterId(nextChapterId);

    const nextSubtopics = tree.subtopics.filter((st) => st.chapterId === nextChapterId);
    setSubtopicId(nextSubtopics[0]?.id || '');
    setShowAddSubtopic(false);
  };

  const handleSubjectChange = (nextSubjectId: string) => {
    setSubjectId(nextSubjectId);
    const courseIds = new Set(
      tree.courses
        .filter((c) => c.classId === classId && (!nextSubjectId || c.subjectId === nextSubjectId))
        .map((c) => c.id)
    );
    const nextChapters = tree.chapters.filter((ch) => courseIds.has(ch.courseId));
    const nextChapterId = nextChapters[0]?.id || '';
    setChapterId(nextChapterId);

    const nextSubtopics = tree.subtopics.filter((st) => st.chapterId === nextChapterId);
    setSubtopicId(nextSubtopics[0]?.id || '');
    setShowAddSubtopic(false);
  };

  const handleChapterChange = (nextChapterId: string) => {
    setChapterId(nextChapterId);
    const nextSubtopics = tree.subtopics.filter((st) => st.chapterId === nextChapterId);
    setSubtopicId(nextSubtopics[0]?.id || '');
    setShowAddSubtopic(false);
  };

  const handleCreateInlineSubtopic = async () => {
    if (!chapterId || !newSubtopicTitle.trim()) return;
    setCreatingSubtopic(true);
    try {
      const res = await apiFetch<{ subtopic: { id: string; title: string } }>(
        '/api/admin/subtopics',
        {
          method: 'POST',
          body: JSON.stringify({ chapterId, title: newSubtopicTitle.trim() }),
        }
      );
      await onRefreshTree();
      setSubtopicId(res.subtopic.id);
      setNewSubtopicTitle('');
      setShowAddSubtopic(false);
      onNotify(true, `Subtopic "${res.subtopic.title}" added.`);
    } catch (err) {
      onNotify(false, err instanceof Error ? err.message : 'Unable to create subtopic.');
    } finally {
      setCreatingSubtopic(false);
    }
  };

  const handleResetToBlank = () => {
    setEditingLessonId(null);
    setTitle('');
    setDescription('');
    setThumbnailUrl(THUMBNAIL_PRESETS[0].url);
    setDurationSeconds(0);
    setLessonStatus('draft');
    setVideoUrl('');
    setPreviewUrl('');
    setProviderVideoId('');
    setSelectedFilename('');
    setSelectedFileSize(0);
    setUploadProgress(0);
    setUploadStatus('idle');
    setUploadError(null);
    setTimelineCurrentTime(0);
    setTimelinePlaying(false);
    setActivitiesList([]);
    setEditingActivity(createDefaultActivityDraft('mcq', 8));
    setIsEditingExistingActivity(false);
    setActivityEditorErrors([]);
    setSaveErrors([]);
    setConfirmDeleteLesson(false);
    setPreviewKey((k) => k + 1);
  };

  const handleLoadLandingPreview = useCallback(async () => {
    setLoadingLesson(true);
    try {
      const data = await apiFetch<{
        lesson: {
          id: string;
          title: string;
          summary: string;
          durationSeconds: number;
          isPublished: boolean;
        };
        classId: string;
        subjectId: string;
        chapterId: string;
        subtopicId: string;
        video: {
          provider: string;
          videoUrl: string;
          thumbnailUrl: string;
          durationSeconds: number;
        } | null;
        previewUrl: string | null;
        activities: DraftTimelineActivity[];
      }>('/api/admin/landing-preview');

      setEditingLessonId(data.lesson.id);
      setTitle(data.lesson.title);
      setDescription(data.lesson.summary || '');
      setClassId(data.classId);
      setSubjectId(data.subjectId);
      setChapterId(data.chapterId);
      setSubtopicId(data.subtopicId || '');
      setThumbnailUrl(data.video?.thumbnailUrl || THUMBNAIL_PRESETS[0].url);
      setDurationSeconds(data.lesson.durationSeconds || data.video?.durationSeconds || 45);
      setLessonStatus(data.lesson.isPublished ? 'published' : 'draft');

      setVideoProvider(data.video?.provider || 'html5_local');
      setVideoUrl(data.video?.videoUrl || '');
      setCustomVideoUrlInput(data.video?.videoUrl || '');
      setPreviewUrl(data.previewUrl || '');
      setSelectedFilename(data.video?.videoUrl ? data.video.videoUrl.split('/').pop() || 'landing-preview.mp4' : '');
      setSelectedFileSize(0);
      setUploadProgress(data.video?.videoUrl ? 100 : 0);
      setUploadStatus(data.video?.videoUrl ? 'ready' : 'idle');
      setUploadError(null);

      setActivitiesList(data.activities || []);
      setEditingActivity(createDefaultActivityDraft('mcq', 8));
      setIsEditingExistingActivity(false);
      setActivityEditorErrors([]);
      setSaveErrors([]);
      setConfirmDeleteLesson(false);
      setPreviewKey((k) => k + 1);
    } catch (err) {
      onNotifyRef.current(
        false,
        err instanceof Error ? err.message : 'Unable to load landing preview video.'
      );
    } finally {
      setLoadingLesson(false);
    }
  }, []);

  useEffect(() => {
    if (isLandingPreview && !hasLoadedLandingRef.current) {
      hasLoadedLandingRef.current = true;
      void handleLoadLandingPreview();
    }
    if (!isLandingPreview) {
      hasLoadedLandingRef.current = false;
    }
  }, [isLandingPreview, handleLoadLandingPreview]);

  const handleLoadExistingLesson = async (lessonIdToLoad: string) => {
    if (!lessonIdToLoad) {
      handleResetToBlank();
      return;
    }
    setLoadingLesson(true);
    try {
      const data = await apiFetch<{
        lesson: {
          id: string;
          title: string;
          summary: string;
          durationSeconds: number;
          isPublished: boolean;
        };
        classId: string;
        subjectId: string;
        chapterId: string;
        subtopicId: string;
        video: {
          provider: string;
          videoUrl: string;
          thumbnailUrl: string;
          durationSeconds: number;
        } | null;
        previewUrl: string | null;
        activities: DraftTimelineActivity[];
      }>(`/api/admin/video-lessons/${lessonIdToLoad}`);

      setEditingLessonId(data.lesson.id);
      setTitle(data.lesson.title);
      setDescription(data.lesson.summary || '');
      setClassId(data.classId);
      setSubjectId(data.subjectId);
      setChapterId(data.chapterId);
      setSubtopicId(data.subtopicId || '');
      setThumbnailUrl(data.video?.thumbnailUrl || THUMBNAIL_PRESETS[0].url);
      setDurationSeconds(data.lesson.durationSeconds || data.video?.durationSeconds || 45);
      setLessonStatus(data.lesson.isPublished ? 'published' : 'draft');

      setVideoProvider(data.video?.provider || videoConfig.activeProvider || 'html5_local');
      setVideoUrl(data.video?.videoUrl || '');
      setCustomVideoUrlInput(data.video?.videoUrl || '');
      setPreviewUrl(data.previewUrl || '');
      setSelectedFilename(data.video?.videoUrl ? data.video.videoUrl.split('/').pop() || 'lesson.mp4' : '');
      setSelectedFileSize(0);
      setUploadProgress(data.video?.videoUrl ? 100 : 0);
      setUploadStatus(data.video?.videoUrl ? 'ready' : 'idle');
      setUploadError(null);

      setActivitiesList(data.activities || []);
      setEditingActivity(createDefaultActivityDraft('mcq', 8));
      setIsEditingExistingActivity(false);
      setActivityEditorErrors([]);
      setSaveErrors([]);
      setConfirmDeleteLesson(false);
      setPreviewKey((k) => k + 1);
      onNotify(true, `Loaded "${data.lesson.title}" into the studio.`);
    } catch (err) {
      onNotify(false, err instanceof Error ? err.message : 'Unable to load lesson.');
    } finally {
      setLoadingLesson(false);
    }
  };

  // Upload Thumbnail
  const handleThumbnailUpload = async (file: File) => {
    setThumbUploading(true);
    try {
      const res = await fetch('/api/admin/thumbnails/upload', {
        method: 'POST',
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'Content-Type': file.type || 'image/png',
          'X-File-Name': encodeURIComponent(file.name),
        },
        body: file,
      });
      const data = (await res.json()) as { thumbnailUrl?: string; error?: string };
      if (!res.ok || !data.thumbnailUrl) {
        throw new Error(data.error || 'Thumbnail upload failed.');
      }
      setThumbnailUrl(data.thumbnailUrl);
      onNotify(true, 'Lesson thumbnail uploaded.');
    } catch (err) {
      onNotify(false, err instanceof Error ? err.message : 'Thumbnail upload failed.');
    } finally {
      setThumbUploading(false);
    }
  };

  // Client-side metadata duration probe for uploaded video file
  const probeLocalVideoDuration = (file: File) => {
    if (localObjectUrlRef.current) {
      URL.revokeObjectURL(localObjectUrlRef.current);
      localObjectUrlRef.current = null;
    }
    const objUrl = URL.createObjectURL(file);
    localObjectUrlRef.current = objUrl;
    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.src = objUrl;
    probe.onloadedmetadata = () => {
      if (Number.isFinite(probe.duration) && probe.duration > 0) {
        setDurationSeconds(Math.round(probe.duration));
      }
    };
  };

  // Video Upload with real XHR progress + error handling + retry support
  const startVideoUpload = useCallback(
    (file: File) => {
      lastVideoFileRef.current = file;
      setSelectedFilename(file.name);
      setSelectedFileSize(file.size);
      setUploadProgress(0);
      setUploadStatus('uploading');
      setUploadError(null);
      probeLocalVideoDuration(file);

      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/admin/videos/upload', true);
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }
      xhr.setRequestHeader('Content-Type', file.type || 'video/mp4');
      xhr.setRequestHeader('X-File-Name', file.name.replace(/[^\w.\-() ]+/g, '_'));

      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && evt.total > 0) {
          const pct = Math.min(98, Math.round((evt.loaded / evt.total) * 100));
          setUploadProgress(pct);
          if (pct >= 98) {
            setUploadStatus('processing');
          }
        }
      };

      xhr.onload = () => {
        try {
          const parsed = JSON.parse(xhr.responseText || '{}') as {
            provider?: string;
            providerVideoId?: string;
            videoUrl?: string;
            previewUrl?: string;
            error?: string;
          };
          if (xhr.status >= 200 && xhr.status < 300 && parsed.videoUrl && parsed.previewUrl) {
            setVideoProvider(parsed.provider || 'html5_local');
            setProviderVideoId(parsed.providerVideoId || '');
            setVideoUrl(parsed.videoUrl);
            setPreviewUrl(parsed.previewUrl);
            setUploadProgress(100);
            setUploadStatus('ready');
            setUploadError(null);
            setPreviewKey((k) => k + 1);
            onNotify(true, `Video "${file.name}" uploaded and ready.`);
          } else {
            setUploadStatus('error');
            setUploadError(parsed.error || `Upload failed with status ${xhr.status}.`);
          }
        } catch {
          setUploadStatus('error');
          setUploadError('Invalid server response during video upload.');
        }
      };

      xhr.onerror = () => {
        setUploadStatus('error');
        setUploadError('Network interruption during upload. Click Retry Upload to try again.');
      };

      xhr.send(file);
    },
    [onNotify, token]
  );

  const handleUseStudioVideoSample = async (sampleUrl: string) => {
    const trimmed = sampleUrl.trim();
    if (!trimmed) return;
    if (!isValidVideoSourceUrl(trimmed)) {
      setUploadStatus('error');
      setUploadError('Enter a valid Studio MP4 path (/videos/...) or https:// direct video URL.');
      return;
    }
    setUploadStatus('processing');
    setUploadError(null);
    setSelectedFilename(trimmed.split('/').pop() || 'studio-video.mp4');
    setSelectedFileSize(0);
    setUploadProgress(50);
    try {
      const res = await apiFetch<{ previewUrl: string }>(
        `/api/admin/videos/preview-token?videoUrl=${encodeURIComponent(trimmed)}`
      );
      setVideoUrl(trimmed);
      setCustomVideoUrlInput(trimmed);
      setPreviewUrl(res.previewUrl);
      setVideoProvider(/^https?:\/\//i.test(trimmed) ? 'external_url' : videoConfig.activeProvider || 'html5_local');
      setProviderVideoId(trimmed.split('/').pop() || '');
      setUploadProgress(100);
      setUploadStatus('ready');
      setPreviewKey((k) => k + 1);
    } catch (err) {
      setUploadStatus('error');
      setUploadError(err instanceof Error ? err.message : 'Could not load video URL.');
    }
  };

  // Timeline Controls (Section 3)
  const toggleTimelinePlay = async () => {
    const vid = timelineVideoRef.current;
    if (!vid) return;
    if (vid.paused) {
      try {
        await vid.play();
        setTimelinePlaying(true);
      } catch {
        setTimelinePlaying(false);
      }
    } else {
      vid.pause();
      setTimelinePlaying(false);
    }
  };

  const seekTimelineTo = (sec: number) => {
    const clamped = Math.max(0, Math.min(durationSeconds || 300, sec));
    if (timelineVideoRef.current) {
      timelineVideoRef.current.currentTime = clamped;
    }
    setTimelineCurrentTime(clamped);
    setManualTimestamp(Math.max(1, Math.floor(clamped)));
  };

  const handleCaptureCurrentTime = () => {
    const vid = timelineVideoRef.current;
    if (vid && !vid.paused) {
      vid.pause();
      setTimelinePlaying(false);
    }
    const captured = Math.max(1, Math.floor(vid ? vid.currentTime : timelineCurrentTime));
    setManualTimestamp(captured);
    const fresh = createDefaultActivityDraft(editingActivity.activityType, captured);
    setEditingActivity(fresh);
    setIsEditingExistingActivity(false);
    setActivityEditorErrors([]);
    activityEditorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Sorted activities for timeline display
  const sortedActivities = useMemo(
    () => [...activitiesList].sort((a, b) => a.timestampSeconds - b.timestampSeconds),
    [activitiesList]
  );

  // Activity Editor Actions (Section 4)
  const handleChangeActivityType = (nextType: ActivityType) => {
    const fresh = createDefaultActivityDraft(nextType, editingActivity.timestampSeconds);
    setEditingActivity({
      ...fresh,
      localId: editingActivity.localId,
      activityId: editingActivity.activityId,
      interactionId: editingActivity.interactionId,
      title: editingActivity.title,
      question: editingActivity.question,
      explanation: editingActivity.explanation,
      hint: editingActivity.hint,
      points: editingActivity.points,
      isRequired: editingActivity.isRequired,
      resumeMode: editingActivity.resumeMode,
      preventForwardSeek: editingActivity.preventForwardSeek,
    });
    setActivityEditorErrors([]);
  };

  const handleSaveActivityToTimeline = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateActivityDraft(editingActivity, durationSeconds || undefined);
    if (!check.valid) {
      setActivityEditorErrors(check.errors);
      return;
    }
    // Check 2-second timestamp collision with other activities
    const collision = activitiesList.find(
      (a) =>
        a.localId !== editingActivity.localId &&
        Math.abs(a.timestampSeconds - editingActivity.timestampSeconds) < 2
    );
    if (collision) {
      setActivityEditorErrors([
        `Timestamp collides with "${collision.title}" at ${collision.timestampSeconds}s. Space activities at least 2 seconds apart.`,
      ]);
      return;
    }

    setActivityEditorErrors([]);
    setActivitiesList((prev) => {
      const idx = prev.findIndex((a) => a.localId === editingActivity.localId);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = editingActivity;
        return next;
      }
      return [...prev, editingActivity];
    });
    setPreviewKey((k) => k + 1);
    onNotify(
      true,
      isEditingExistingActivity
        ? `Updated "${editingActivity.title}" at ${formatSeconds(editingActivity.timestampSeconds)}.`
        : `Added "${editingActivity.title}" at ${formatSeconds(editingActivity.timestampSeconds)}.`
    );
    const nextTs = Math.min(
      Math.max(1, durationSeconds || 60),
      editingActivity.timestampSeconds + 6
    );
    setEditingActivity(createDefaultActivityDraft('mcq', nextTs));
    setIsEditingExistingActivity(false);
  };

  const handleEditActivity = (act: DraftTimelineActivity) => {
    setEditingActivity({
      ...act,
      options: act.options.map((o) => ({ ...o })),
      extraQuestions: (act.extraQuestions || []).map((sq) => ({ ...sq })),
    });
    setIsEditingExistingActivity(true);
    setActivityEditorErrors([]);
    activityEditorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleDuplicateActivity = (act: DraftTimelineActivity) => {
    const existingSet = new Set(activitiesList.map((a) => a.timestampSeconds));
    let nextTs = act.timestampSeconds + 3;
    while (existingSet.has(nextTs) || existingSet.has(nextTs - 1) || existingSet.has(nextTs + 1)) {
      nextTs += 3;
    }
    if (durationSeconds > 0 && nextTs > durationSeconds) {
      nextTs = Math.max(1, durationSeconds - 1);
    }
    const copy: DraftTimelineActivity = {
      ...JSON.parse(JSON.stringify(act)),
      localId: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      activityId: undefined,
      interactionId: undefined,
      title: `${act.title} (Copy)`,
      timestampSeconds: nextTs,
    };
    setActivitiesList((prev) => [...prev, copy]);
    setPreviewKey((k) => k + 1);
    onNotify(true, `Duplicated "${act.title}" at ${formatSeconds(nextTs)}.`);
  };

  const handleDeleteActivity = (localId: string) => {
    setActivitiesList((prev) => prev.filter((a) => a.localId !== localId));
    if (editingActivity.localId === localId) {
      setEditingActivity(createDefaultActivityDraft('mcq', Math.max(1, Math.floor(timelineCurrentTime) || 8)));
      setIsEditingExistingActivity(false);
    }
    setPreviewKey((k) => k + 1);
  };

  // Convert draft activity to ActivityPayload for Preview Modal & Section 5 Player
  const draftToActivityPayload = useCallback(
    (act: DraftTimelineActivity): ActivityPayload => {
      const serialized = serializeActivityForPayload(act);
      return {
        id: act.activityId || act.localId,
        title: serialized.title || 'Preview Activity',
        activityType: serialized.activityType,
        instructions: serialized.instructions,
        question: serialized.question || 'Untitled question',
        config: serialized.config,
        hint: serialized.hint,
        difficulty: 'medium',
        points: serialized.points,
        maxRetries: serialized.maxRetries,
        options: serialized.options.map((o, idx) => ({
          id: `${act.localId}-opt-${idx}`,
          optionKey: o.optionKey,
          label: o.label,
        })),
      };
    },
    []
  );

  // Section 5 Lesson Preview props
  const previewInteractions: VideoLessonInteraction[] = useMemo(() => {
    return sortedActivities.map((act) => ({
      id: act.interactionId || act.localId,
      activityId: act.activityId || act.localId,
      timestampSeconds: act.timestampSeconds,
      isRequired: act.isRequired,
      resumeMode: act.resumeMode,
      preventForwardSeek: act.preventForwardSeek,
      activity: draftToActivityPayload(act),
    }));
  }, [draftToActivityPayload, sortedActivities]);

  const handlePreviewSubmit = useCallback(
    async (
      interaction: VideoLessonInteraction,
      submittedAnswer: unknown
    ): Promise<ActivitySubmissionFeedback> => {
      const source = sortedActivities.find(
        (a) => (a.interactionId || a.localId) === interaction.id
      );
      if (!source) {
        throw new Error('Activity not found in preview.');
      }
      const nextAttempt = (previewAttemptsRef.current[interaction.id] || 0) + 1;
      previewAttemptsRef.current[interaction.id] = nextAttempt;
      const serialized = serializeActivityForPayload(source);
      const outcome = evaluatePreviewActivity(
        {
          id: interaction.activity?.id || source.localId,
          activityType: serialized.activityType,
          correctAnswer: serialized.correctAnswer,
          points: serialized.points,
          maxRetries: serialized.maxRetries,
          config: serialized.config,
          hint: serialized.hint,
          explanation: serialized.explanation,
        },
        submittedAnswer,
        nextAttempt
      );
      return {
        isCorrect: outcome.isCorrect,
        xpAwarded: outcome.xpAwarded,
        canRetry: outcome.canRetry,
        attemptNumber: outcome.attemptNumber,
        hint: outcome.hint,
        explanation: outcome.explanation,
      };
    },
    [sortedActivities]
  );

  // Readiness Checklist (Section 6)
  const buildLessonPayload = (targetStatus: 'draft' | 'published'): LessonCreatorPayload => ({
    lessonId: editingLessonId,
    title,
    description,
    classId,
    subjectId,
    chapterId,
    subtopicId,
    thumbnailUrl,
    durationSeconds,
    status: targetStatus,
    videoProvider,
    videoUrl,
    videoUploadComplete: uploadStatus === 'ready' && Boolean(videoUrl),
    activities: sortedActivities,
  });

  const buildLandingPayload = (targetStatus: 'draft' | 'published'): LandingPreviewPayload => ({
    title,
    description,
    thumbnailUrl,
    durationSeconds,
    status: targetStatus,
    videoProvider,
    videoUrl,
    videoUploadComplete: uploadStatus === 'ready' && Boolean(videoUrl),
    activities: sortedActivities,
  });

  const publishValidation = useMemo(
    () =>
      isLandingPreview
        ? validateLandingPreviewForSave(buildLandingPayload('published'), 'published')
        : validateLessonForSave(buildLessonPayload('published'), 'published'),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      isLandingPreview,
      editingLessonId,
      title,
      description,
      classId,
      subjectId,
      chapterId,
      subtopicId,
      thumbnailUrl,
      durationSeconds,
      videoProvider,
      videoUrl,
      uploadStatus,
      sortedActivities,
    ]
  );

  const handleSaveLesson = async (targetStatus: 'draft' | 'published') => {
    const payload = isLandingPreview
      ? buildLandingPayload(targetStatus)
      : buildLessonPayload(targetStatus);
    const check = isLandingPreview
      ? validateLandingPreviewForSave(payload as LandingPreviewPayload, targetStatus)
      : validateLessonForSave(payload as LessonCreatorPayload, targetStatus);
    if (!check.valid) {
      setSaveErrors(check.errors);
      onNotify(false, check.errors[0]);
      return;
    }

    setSaveErrors([]);
    setSavingMode(targetStatus);
    try {
      const endpoint = isLandingPreview
        ? '/api/admin/landing-preview'
        : editingLessonId
        ? `/api/admin/video-lessons/${editingLessonId}`
        : '/api/admin/video-lessons';
      const method = isLandingPreview ? 'PUT' : editingLessonId ? 'PUT' : 'POST';

      const res = await apiFetch<{
        lesson: { id: string; isPublished: boolean };
        interactions?: Array<{ id: string; activityId: string; timestampSeconds: number }>;
        activitiesCount?: number;
      }>(endpoint, {
        method,
        body: JSON.stringify(payload),
      });

      setEditingLessonId(res.lesson.id);
      setLessonStatus(res.lesson.isPublished ? 'published' : 'draft');
      if (Array.isArray(res.interactions) && res.interactions.length > 0) {
        const byTs = new Map(res.interactions.map((i) => [i.timestampSeconds, i]));
        setActivitiesList((prev) =>
          prev.map((act) => {
            const match = byTs.get(act.timestampSeconds);
            return match
              ? { ...act, activityId: match.activityId, interactionId: match.id }
              : act;
          })
        );
      }
      await onRefreshTree();
      const count = res.activitiesCount ?? res.interactions?.length ?? sortedActivities.length;
      if (isLandingPreview) {
        onNotify(
          true,
          targetStatus === 'published'
            ? `Landing Page Preview published with ${count} interactive checkpoint(s)!`
            : 'Landing Page Preview saved as hidden draft.'
        );
      } else {
        onNotify(
          true,
          targetStatus === 'published'
            ? `Published "${title}" with ${count} interactive checkpoint(s)!`
            : `Saved "${title}" as Draft.`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save video lesson.';
      setSaveErrors([msg]);
      onNotify(false, msg);
    } finally {
      setSavingMode(null);
    }
  };

  const handleDeleteLesson = async () => {
    if (!editingLessonId) return;
    setDeletingLesson(true);
    try {
      await apiFetch(`/api/admin/video-lessons/${editingLessonId}`, {
        method: 'DELETE',
      });
      await onRefreshTree();
      handleResetToBlank();
      onNotify(true, 'Lesson permanently deleted.');
    } catch (err) {
      onNotify(false, err instanceof Error ? err.message : 'Failed to delete lesson.');
    } finally {
      setDeletingLesson(false);
      setConfirmDeleteLesson(false);
    }
  };

  // Helper styles for Vees Square Light-Lavender Card Design System
  const cardCls =
    'rounded-[28px] bg-white border border-slate-200/80 p-6 sm:p-8 shadow-sm shadow-indigo-950/5';
  const labelCls = 'block text-xs font-semibold text-[#171827] mb-1.5';
  const inputCls =
    'w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-[#171827] placeholder:text-slate-400 focus:border-[#5269F5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5269F5]/20 transition-colors';
  const selectCls =
    'w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-[#171827] focus:border-[#5269F5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5269F5]/20 transition-colors';
  const primaryBtnCls =
    'inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#5269F5] to-[#6D28D9] px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-[#5269F5]/25 hover:from-[#4358E6] hover:to-[#5B21B6] disabled:opacity-50 transition-all cursor-pointer';
  const secondaryBtnCls =
    'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-[#171827] hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer';

  const currentTypeInfo = ACTIVITY_TYPE_CATALOG.find(
    (t) => t.value === editingActivity.activityType
  );

  // Specialized type-specific editor controls
  const renderActivityTypeFields = () => {
    const t = editingActivity.activityType;

    if (t === 'mcq' || t === 'multiple_select') {
      const isMulti = t === 'multiple_select';
      const selectedArr = Array.isArray(editingActivity.correctAnswer)
        ? editingActivity.correctAnswer.map((k) => String(k).toLowerCase())
        : [];
      const selectedSingle = String(editingActivity.correctAnswer || '').toLowerCase();

      return (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-[#F8F7FF] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#171827]">
              Answer Options ({isMulti ? 'check all correct answers' : 'select one correct option'})
            </span>
            {editingActivity.options.length < 6 && (
              <button
                type="button"
                onClick={() => {
                  const nextKey = String.fromCharCode(97 + editingActivity.options.length);
                  setEditingActivity((prev) => ({
                    ...prev,
                    options: [
                      ...prev.options,
                      { optionKey: nextKey, label: '', isCorrect: false },
                    ],
                  }));
                }}
                className="text-xs font-bold text-[#5269F5] hover:underline cursor-pointer"
              >
                + Add Option
              </button>
            )}
          </div>
          <div className="space-y-2.5">
            {editingActivity.options.map((opt, idx) => {
              const keyLow = opt.optionKey.toLowerCase();
              const isChecked = isMulti
                ? selectedArr.includes(keyLow)
                : selectedSingle === keyLow;

              return (
                <div key={opt.optionKey} className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (isMulti) {
                        const next = selectedArr.includes(keyLow)
                          ? selectedArr.filter((k) => k !== keyLow)
                          : [...selectedArr, keyLow];
                        setEditingActivity((prev) => ({
                          ...prev,
                          correctAnswer: next,
                          options: prev.options.map((o) => ({
                            ...o,
                            isCorrect: next.includes(o.optionKey.toLowerCase()),
                          })),
                        }));
                      } else {
                        setEditingActivity((prev) => ({
                          ...prev,
                          correctAnswer: keyLow,
                          options: prev.options.map((o) => ({
                            ...o,
                            isCorrect: o.optionKey.toLowerCase() === keyLow,
                          })),
                        }));
                      }
                    }}
                    aria-label={`Mark option ${opt.optionKey} as correct`}
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border font-mono text-xs font-bold uppercase transition-colors cursor-pointer ${
                      isChecked
                        ? 'border-emerald-500 bg-emerald-500 text-white shadow-sm'
                        : 'border-slate-300 bg-white text-slate-600 hover:border-[#5269F5]'
                    }`}
                  >
                    {opt.optionKey}
                  </button>
                  <input
                    type="text"
                    value={opt.label}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditingActivity((prev) => ({
                        ...prev,
                        options: prev.options.map((o, i) =>
                          i === idx ? { ...o, label: val } : o
                        ),
                      }));
                    }}
                    placeholder={`Option ${opt.optionKey.toUpperCase()}`}
                    className={inputCls}
                  />
                  {editingActivity.options.length > 2 && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingActivity((prev) => ({
                          ...prev,
                          options: prev.options.filter((_, i) => i !== idx),
                        }));
                      }}
                      aria-label={`Remove option ${opt.optionKey}`}
                      className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    if (t === 'true_false') {
      const val = String(editingActivity.correctAnswer || 'true').toLowerCase();
      return (
        <div className="rounded-2xl border border-slate-200 bg-[#F8F7FF] p-4 space-y-2">
          <span className="block text-xs font-bold text-[#171827]">Correct Answer</span>
          <div className="grid grid-cols-2 gap-3">
            {(['true', 'false'] as const).map((choice) => (
              <button
                key={choice}
                type="button"
                onClick={() =>
                  setEditingActivity((prev) => ({ ...prev, correctAnswer: choice }))
                }
                className={`rounded-xl border py-2.5 text-sm font-bold capitalize transition-colors cursor-pointer ${
                  val === choice
                    ? 'border-[#5269F5] bg-[#5269F5] text-white shadow-sm'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {choice}
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (t === 'fill_blanks' || t === 'math_puzzle') {
      return (
        <div className="rounded-2xl border border-slate-200 bg-[#F8F7FF] p-4 grid gap-3 sm:grid-cols-3">
          <div>
            <label className={labelCls}>Prefix / Equation Left</label>
            <input
              type="text"
              value={String(editingActivity.config?.prefix ?? '')}
              onChange={(e) =>
                setEditingActivity((prev) => ({
                  ...prev,
                  config: { ...prev.config, prefix: e.target.value },
                }))
              }
              placeholder="e.g. 3/4 + 1/4 ="
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Correct Answer</label>
            <input
              type="text"
              value={String(editingActivity.correctAnswer ?? '')}
              onChange={(e) =>
                setEditingActivity((prev) => ({ ...prev, correctAnswer: e.target.value }))
              }
              placeholder="e.g. 1 or 3/4"
              className={`${inputCls} font-mono font-bold`}
            />
          </div>
          <div>
            <label className={labelCls}>Suffix / Unit (Optional)</label>
            <input
              type="text"
              value={String(editingActivity.config?.suffix ?? '')}
              onChange={(e) =>
                setEditingActivity((prev) => ({
                  ...prev,
                  config: { ...prev.config, suffix: e.target.value },
                }))
              }
              placeholder="e.g. cm²"
              className={inputCls}
            />
          </div>
        </div>
      );
    }

    if (t === 'short_answer') {
      const accepted = Array.isArray(editingActivity.config?.acceptedAnswers)
        ? (editingActivity.config.acceptedAnswers as string[]).join(', ')
        : '';
      return (
        <div className="rounded-2xl border border-slate-200 bg-[#F8F7FF] p-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls}>Primary Correct Answer</label>
            <input
              type="text"
              value={String(editingActivity.correctAnswer ?? '')}
              onChange={(e) =>
                setEditingActivity((prev) => ({ ...prev, correctAnswer: e.target.value }))
              }
              placeholder="e.g. Pythagoras Theorem or 5"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Accepted Variations (comma-separated, optional)</label>
            <input
              type="text"
              value={accepted}
              onChange={(e) => {
                const list = e.target.value
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean);
                setEditingActivity((prev) => ({
                  ...prev,
                  config: {
                    ...prev.config,
                    acceptedAnswers: list.length > 0 ? list : undefined,
                  },
                }));
              }}
              placeholder="e.g. 5, five, 5.0"
              className={inputCls}
            />
          </div>
        </div>
      );
    }

    if (t === 'number_line') {
      const min = Number(editingActivity.config?.min ?? 0);
      const max = Number(editingActivity.config?.max ?? 10);
      const step = Number(editingActivity.config?.step ?? 0.5);
      const tolerance = Number(editingActivity.config?.tolerance ?? 0.25);
      return (
        <div className="rounded-2xl border border-slate-200 bg-[#F8F7FF] p-4 grid gap-3 sm:grid-cols-5">
          <div>
            <label className={labelCls}>Min</label>
            <input
              type="number"
              value={min}
              onChange={(e) =>
                setEditingActivity((prev) => ({
                  ...prev,
                  config: { ...prev.config, min: Number(e.target.value) },
                }))
              }
              className={`${inputCls} font-mono`}
            />
          </div>
          <div>
            <label className={labelCls}>Max</label>
            <input
              type="number"
              value={max}
              onChange={(e) =>
                setEditingActivity((prev) => ({
                  ...prev,
                  config: { ...prev.config, max: Number(e.target.value) },
                }))
              }
              className={`${inputCls} font-mono`}
            />
          </div>
          <div>
            <label className={labelCls}>Step</label>
            <input
              type="number"
              step="0.1"
              min="0.1"
              value={step}
              onChange={(e) =>
                setEditingActivity((prev) => ({
                  ...prev,
                  config: { ...prev.config, step: Number(e.target.value) },
                }))
              }
              className={`${inputCls} font-mono`}
            />
          </div>
          <div>
            <label className={labelCls}>Tolerance</label>
            <input
              type="number"
              step="0.05"
              min="0"
              value={tolerance}
              onChange={(e) =>
                setEditingActivity((prev) => ({
                  ...prev,
                  config: { ...prev.config, tolerance: Number(e.target.value) },
                }))
              }
              className={`${inputCls} font-mono`}
            />
          </div>
          <div>
            <label className={labelCls}>Correct Value</label>
            <input
              type="number"
              step={step || 0.5}
              value={Number(editingActivity.correctAnswer ?? 0)}
              onChange={(e) =>
                setEditingActivity((prev) => ({
                  ...prev,
                  correctAnswer: Number(e.target.value),
                }))
              }
              className={`${inputCls} font-mono font-bold`}
            />
          </div>
        </div>
      );
    }

    if (t === 'matching_pairs') {
      const leftItems = (editingActivity.config?.leftItems as string[]) || [];
      const ansMap =
        (editingActivity.correctAnswer as Record<string, string>) || {};
      const pairs = leftItems.map((l) => ({ left: l, right: ansMap[l] || '' }));

      const syncPairs = (nextPairs: Array<{ left: string; right: string }>) => {
        const nextLeft = nextPairs.map((p) => p.left);
        const nextRight = [...nextPairs.map((p) => p.right)].reverse();
        const nextAns: Record<string, string> = {};
        nextPairs.forEach((p) => {
          if (p.left.trim()) nextAns[p.left] = p.right;
        });
        setEditingActivity((prev) => ({
          ...prev,
          config: { ...prev.config, leftItems: nextLeft, rightItems: nextRight },
          correctAnswer: nextAns,
        }));
      };

      return (
        <div className="rounded-2xl border border-slate-200 bg-[#F8F7FF] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#171827]">
              Match Pairs (Left Prompt ↔ Correct Right Value)
            </span>
            <button
              type="button"
              onClick={() => syncPairs([...pairs, { left: `Item ${pairs.length + 1}`, right: `Match ${pairs.length + 1}` }])}
              className="text-xs font-bold text-[#5269F5] hover:underline cursor-pointer"
            >
              + Add Pair
            </button>
          </div>
          <div className="space-y-2">
            {pairs.map((pair, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={pair.left}
                  onChange={(e) => {
                    const copy = [...pairs];
                    copy[idx] = { ...copy[idx], left: e.target.value };
                    syncPairs(copy);
                  }}
                  placeholder="Left value"
                  className={inputCls}
                />
                <span className="text-slate-400 font-bold">↔</span>
                <input
                  type="text"
                  value={pair.right}
                  onChange={(e) => {
                    const copy = [...pairs];
                    copy[idx] = { ...copy[idx], right: e.target.value };
                    syncPairs(copy);
                  }}
                  placeholder="Right match"
                  className={inputCls}
                />
                {pairs.length > 2 && (
                  <button
                    type="button"
                    onClick={() => syncPairs(pairs.filter((_, i) => i !== idx))}
                    className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (t === 'drag_drop') {
      const buckets = (editingActivity.config?.buckets as Array<{ id: string; label: string }>) || [];
      const items = (editingActivity.config?.items as string[]) || [];
      const ansMap = (editingActivity.correctAnswer as Record<string, string[]>) || {};

      const findBucketForItem = (item: string) =>
        buckets.find((b) => (ansMap[b.id] || []).includes(item))?.id || buckets[0]?.id || 'bucket_1';

      const updateDragDrop = (
        nextBuckets: Array<{ id: string; label: string }>,
        nextItems: string[],
        itemBucketAssignment: Record<string, string>
      ) => {
        const nextAns: Record<string, string[]> = {};
        nextBuckets.forEach((b) => {
          nextAns[b.id] = [];
        });
        nextItems.forEach((it) => {
          const target = itemBucketAssignment[it] || nextBuckets[0]?.id;
          if (target && nextAns[target]) nextAns[target].push(it);
        });
        setEditingActivity((prev) => ({
          ...prev,
          config: { ...prev.config, buckets: nextBuckets, items: nextItems },
          correctAnswer: nextAns,
        }));
      };

      const currentAssignments: Record<string, string> = {};
      items.forEach((it) => {
        currentAssignments[it] = findBucketForItem(it);
      });

      return (
        <div className="rounded-2xl border border-slate-200 bg-[#F8F7FF] p-4 space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#171827]">Target Buckets</span>
              <button
                type="button"
                onClick={() => {
                  const nextId = `bucket_${buckets.length + 1}`;
                  updateDragDrop(
                    [...buckets, { id: nextId, label: `Group ${buckets.length + 1}` }],
                    items,
                    currentAssignments
                  );
                }}
                className="text-xs font-bold text-[#5269F5] hover:underline cursor-pointer"
              >
                + Add Bucket
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {buckets.map((b, idx) => (
                <input
                  key={b.id}
                  type="text"
                  value={b.label}
                  onChange={(e) => {
                    const nextBuckets = buckets.map((bk, i) =>
                      i === idx ? { ...bk, label: e.target.value } : bk
                    );
                    updateDragDrop(nextBuckets, items, currentAssignments);
                  }}
                  placeholder={`Bucket ${idx + 1} label`}
                  className={inputCls}
                />
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#171827]">Cards &amp; Correct Bucket</span>
              <button
                type="button"
                onClick={() => {
                  const nextItem = `Card ${items.length + 1}`;
                  updateDragDrop(buckets, [...items, nextItem], {
                    ...currentAssignments,
                    [nextItem]: buckets[0]?.id || 'bucket_1',
                  });
                }}
                className="text-xs font-bold text-[#5269F5] hover:underline cursor-pointer"
              >
                + Add Card
              </button>
            </div>
            <div className="space-y-2">
              {items.map((item, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={item}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      const nextItems = items.map((x, i) => (i === idx ? nextVal : x));
                      const nextAssign = { ...currentAssignments };
                      const assigned = nextAssign[item] || buckets[0]?.id;
                      delete nextAssign[item];
                      nextAssign[nextVal] = assigned;
                      updateDragDrop(buckets, nextItems, nextAssign);
                    }}
                    className={inputCls}
                  />
                  <select
                    value={currentAssignments[item] || buckets[0]?.id}
                    onChange={(e) =>
                      updateDragDrop(buckets, items, {
                        ...currentAssignments,
                        [item]: e.target.value,
                      })
                    }
                    className={`${selectCls} max-w-[180px]`}
                  >
                    {buckets.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                  {items.length > 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        updateDragDrop(
                          buckets,
                          items.filter((_, i) => i !== idx),
                          currentAssignments
                        )
                      }
                      className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    }

    if (t === 'arrange_order') {
      const correctOrder = Array.isArray(editingActivity.correctAnswer)
        ? (editingActivity.correctAnswer as string[])
        : [];
      const syncOrder = (nextOrder: string[]) => {
        const shuffled =
          nextOrder.length > 1
            ? [nextOrder[nextOrder.length - 1], ...nextOrder.slice(0, nextOrder.length - 1)]
            : [...nextOrder];
        setEditingActivity((prev) => ({
          ...prev,
          correctAnswer: nextOrder,
          config: { ...prev.config, initialItems: shuffled },
        }));
      };

      return (
        <div className="rounded-2xl border border-slate-200 bg-[#F8F7FF] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#171827]">
              Correct Sequence (Top to Bottom — Student sees shuffled order)
            </span>
            <button
              type="button"
              onClick={() => syncOrder([...correctOrder, `Step ${correctOrder.length + 1}`])}
              className="text-xs font-bold text-[#5269F5] hover:underline cursor-pointer"
            >
              + Add Item
            </button>
          </div>
          <div className="space-y-2">
            {correctOrder.map((val, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span className="w-6 text-center font-mono text-xs font-bold text-slate-500">
                  {idx + 1}.
                </span>
                <input
                  type="text"
                  value={val}
                  onChange={(e) => {
                    const copy = [...correctOrder];
                    copy[idx] = e.target.value;
                    syncOrder(copy);
                  }}
                  className={inputCls}
                />
                {correctOrder.length > 2 && (
                  <button
                    type="button"
                    onClick={() => syncOrder(correctOrder.filter((_, i) => i !== idx))}
                    className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      );
    }

    return null;
  };

  const addFollowUpQuestion = () => {
    const newSub: DraftSubQuestion = {
      id: `sq-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      prompt: '',
      activityType:
        editingActivity.activityType === 'mcq' ||
        editingActivity.activityType === 'multiple_select' ||
        editingActivity.activityType === 'true_false' ||
        editingActivity.activityType === 'fill_blanks' ||
        editingActivity.activityType === 'short_answer' ||
        editingActivity.activityType === 'math_puzzle'
          ? editingActivity.activityType
          : 'short_answer',
      options:
        editingActivity.activityType === 'mcq' || editingActivity.activityType === 'multiple_select'
          ? [
              { optionKey: 'a', label: '' },
              { optionKey: 'b', label: '' },
              { optionKey: 'c', label: '' },
              { optionKey: 'd', label: '' },
            ]
          : [],
      correctAnswer:
        editingActivity.activityType === 'mcq'
          ? 'a'
          : editingActivity.activityType === 'multiple_select'
          ? ['a']
          : editingActivity.activityType === 'true_false'
          ? 'true'
          : '',
    };
    setEditingActivity((prev) => ({
      ...prev,
      extraQuestions: [...(prev.extraQuestions || []), newSub],
    }));
  };

  return (
    <div className="space-y-6 pb-10 text-[#171827]">
      {/* Page Header + Existing Lesson Loader + Quick Section Jump Bar */}
      <header className="rounded-[28px] bg-white border border-slate-200/80 p-6 sm:p-8 shadow-sm shadow-indigo-950/5 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-lg bg-[#F1F0FF] px-3 py-1 text-xs font-bold text-[#5269F5]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                {isLandingPreview
                  ? 'Homepage Showcase Video & Checkpoints'
                  : 'Single-Page Interactive Lesson Studio'}
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-black tracking-tight text-[#171827]">
              {isLandingPreview ? 'Landing Page Video & Activities' : 'Create Video Lesson'}
            </h1>
            <p className="text-sm text-slate-600 max-w-2xl">
              {isLandingPreview
                ? 'Manage the interactive preview video shown on the homepage ("Try a Live Checkpoint Lesson"), upload or replace the video, and add or edit timestamped checkpoint activities.'
                : 'Configure lesson details, upload video, pin timestamped interactive activities, preview the student playback flow, and publish — all on one single page.'}
            </p>
          </div>

          {isLandingPreview ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleLoadLandingPreview()}
                disabled={loadingLesson}
                className={secondaryBtnCls}
              >
                <RefreshCw className={`h-4 w-4 ${loadingLesson ? 'animate-spin' : ''}`} />
                Reload Saved
              </button>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('/')}
                  className={primaryBtnCls}
                >
                  <Eye className="h-4 w-4" />
                  View Live on Landing Page
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="min-w-[230px]">
                <label htmlFor="load-existing-lesson" className="sr-only">
                  Load Existing Lesson
                </label>
                <select
                  id="load-existing-lesson"
                  value={editingLessonId || ''}
                  disabled={loadingLesson}
                  onChange={(e) => void handleLoadExistingLesson(e.target.value)}
                  className={selectCls}
                >
                  <option value="">+ Create New Video Lesson</option>
                  {tree.lessons.map((l) => (
                    <option key={l.id} value={l.id}>
                      Edit: {l.title} ({l.isPublished ? 'Published' : 'Draft'})
                    </option>
                  ))}
                </select>
              </div>
              {editingLessonId && (
                <button
                  type="button"
                  onClick={handleResetToBlank}
                  className={secondaryBtnCls}
                >
                  <Plus className="h-4 w-4" />
                  New Lesson
                </button>
              )}
            </div>
          )}
        </div>

        {/* Single-Page Section Navigation Pills */}
        <nav
          aria-label="Lesson Creator Sections"
          className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 text-xs font-semibold"
        >
          {[
            { href: '#section-lesson-info', label: '1. Lesson Info' },
            { href: '#section-video-upload', label: '2. Video Upload' },
            { href: '#section-video-timeline', label: '3. Video Timeline' },
            { href: '#section-activities-editor', label: `4. Activities (${sortedActivities.length})` },
            { href: '#section-lesson-preview', label: '5. Lesson Preview' },
            { href: '#section-save-publish', label: '6. Save & Publish' },
          ].map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-xl border border-slate-200 bg-[#F8F7FF] px-3 py-1.5 text-slate-700 hover:border-[#5269F5] hover:text-[#5269F5] transition-colors"
            >
              {link.label}
            </a>
          ))}
        </nav>
      </header>

      {/* ===================================================================== */}
      {/* SECTION 1 – LESSON INFORMATION                                        */}
      {/* ===================================================================== */}
      <section id="section-lesson-info" className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-slate-100">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#5269F5]">
              Section 1
            </span>
            <h2 className="font-display text-xl font-black text-[#171827]">
              Lesson Information
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500">
              {isLandingPreview ? 'Homepage Visibility:' : 'Lesson Status:'}
            </span>
            {(['draft', 'published'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setLessonStatus(st)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold capitalize transition-colors cursor-pointer ${
                  lessonStatus === st
                    ? st === 'published'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-amber-500 text-white shadow-sm'
                    : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {isLandingPreview
                  ? st === 'published'
                    ? 'Live on Landing'
                    : 'Hidden Draft'
                  : st}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor="creator-lesson-title" className={labelCls}>
                  Lesson Title *
                </label>
                <input
                  id="creator-lesson-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Equivalent Fractions & Simplification"
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="creator-lesson-duration" className={labelCls}>
                  Lesson Duration (auto-detected)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="creator-lesson-duration"
                    type="number"
                    min={0}
                    value={durationSeconds}
                    onChange={(e) => setDurationSeconds(Math.max(0, Number(e.target.value)))}
                    className={`${inputCls} font-mono tabular-nums`}
                  />
                  <span className="shrink-0 font-mono text-xs font-bold text-slate-500 tabular-nums">
                    {formatSeconds(durationSeconds)}
                  </span>
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="creator-lesson-desc" className={labelCls}>
                Lesson Description
              </label>
              <textarea
                id="creator-lesson-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Explain what students will learn and practice during this interactive video lesson."
                className={inputCls}
              />
            </div>

            {/* Cascading Dependent Dropdowns (standard lessons only) or Landing Showcase Note */}
            {isLandingPreview ? (
              <div className="rounded-2xl border border-[#5269F5]/20 bg-[#F8F7FF] p-4 flex items-start gap-3">
                <Sparkles className="h-4 w-4 shrink-0 text-[#5269F5] mt-0.5" />
                <div className="text-xs text-slate-600 space-y-1">
                  <p className="font-bold text-[#171827]">
                    Homepage Live Preview Placement
                  </p>
                  <p>
                    This video and all checkpoint activities added below are displayed publicly in the{' '}
                    <strong>Try a Live Checkpoint Lesson</strong> section on the landing page (<code>/</code>).
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 pt-1">
                  <div>
                    <div className="h-6 mb-1.5 flex items-center">
                      <label htmlFor="creator-class" className="text-xs font-semibold text-[#171827]">
                        Class (1–10) *
                      </label>
                    </div>
                    <select
                      id="creator-class"
                      value={classId}
                      onChange={(e) => handleClassChange(e.target.value)}
                      className={selectCls}
                    >
                      <option value="">Select Class</option>
                      {sortedClasses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="h-6 mb-1.5 flex items-center">
                      <label htmlFor="creator-subject" className="text-xs font-semibold text-[#171827]">
                        Subject *
                      </label>
                    </div>
                    <select
                      id="creator-subject"
                      value={subjectId}
                      onChange={(e) => handleSubjectChange(e.target.value)}
                      disabled={!classId}
                      className={selectCls}
                    >
                      <option value="">Select Subject</option>
                      {availableSubjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="h-6 mb-1.5 flex items-center">
                      <label htmlFor="creator-chapter" className="text-xs font-semibold text-[#171827]">
                        Chapter *
                      </label>
                    </div>
                    <select
                      id="creator-chapter"
                      value={chapterId}
                      onChange={(e) => handleChapterChange(e.target.value)}
                      disabled={availableChapters.length === 0}
                      className={selectCls}
                    >
                      {availableChapters.length === 0 ? (
                        <option value="">No chapters for class/subject</option>
                      ) : (
                        availableChapters.map((ch) => (
                          <option key={ch.id} value={ch.id}>
                            {ch.title}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div>
                    <div className="h-6 mb-1.5 flex items-center justify-between">
                      <label htmlFor="creator-subtopic" className="text-xs font-semibold text-[#171827]">
                        Subtopic *
                      </label>
                      {chapterId && (
                        <button
                          type="button"
                          onClick={() => setShowAddSubtopic((s) => !s)}
                          className="text-[11px] font-bold text-[#5269F5] hover:underline cursor-pointer"
                        >
                          {showAddSubtopic ? 'Cancel' : '+ Add Subtopic'}
                        </button>
                      )}
                    </div>
                    <select
                      id="creator-subtopic"
                      value={subtopicId}
                      onChange={(e) => setSubtopicId(e.target.value)}
                      disabled={!chapterId || availableSubtopics.length === 0}
                      className={selectCls}
                    >
                      {availableSubtopics.length === 0 ? (
                        <option value="">No subtopics yet</option>
                      ) : (
                        availableSubtopics.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.title}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                </div>

                {showAddSubtopic && chapterId && (
                  <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#5269F5]/25 bg-[#F1F0FF] p-3">
                    <input
                      type="text"
                      value={newSubtopicTitle}
                      onChange={(e) => setNewSubtopicTitle(e.target.value)}
                      placeholder="Enter new subtopic title for this chapter..."
                      className={`${inputCls} flex-1 min-w-[200px] bg-white`}
                    />
                    <button
                      type="button"
                      disabled={creatingSubtopic || !newSubtopicTitle.trim()}
                      onClick={() => void handleCreateInlineSubtopic()}
                      className={primaryBtnCls}
                    >
                      {creatingSubtopic ? 'Saving...' : 'Save Subtopic'}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Lesson Thumbnail Picker + Upload */}
          <div className="lg:col-span-4 space-y-3 rounded-2xl border border-slate-200 bg-[#F8F7FF] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#171827] flex items-center gap-1.5">
                <ImageIcon className="h-3.5 w-3.5 text-[#5269F5]" />
                Lesson Thumbnail
              </span>
              <button
                type="button"
                disabled={thumbUploading}
                onClick={() => thumbInputRef.current?.click()}
                className="text-xs font-bold text-[#5269F5] hover:underline cursor-pointer"
              >
                {thumbUploading ? 'Uploading...' : 'Upload Image'}
              </button>
              <input
                ref={thumbInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleThumbnailUpload(file);
                }}
              />
            </div>

            <div className="aspect-video w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
              <img
                src={thumbnailUrl}
                alt="Lesson thumbnail preview"
                className="h-full w-full object-cover"
              />
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {THUMBNAIL_PRESETS.map((preset) => (
                <button
                  key={preset.url}
                  type="button"
                  onClick={() => setThumbnailUrl(preset.url)}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold truncate transition-colors cursor-pointer ${
                    thumbnailUrl === preset.url
                      ? 'border-[#5269F5] bg-[#5269F5]/10 text-[#5269F5]'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* SECTION 2 – VIDEO UPLOAD & PREVIEW                                    */}
      {/* ===================================================================== */}
      <section id="section-video-upload" className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-slate-100">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#5269F5]">
              Section 2
            </span>
            <h2 className="font-display text-xl font-black text-[#171827]">
              Video Upload &amp; Preview
            </h2>
          </div>

          <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-[#F8F7FF] px-3.5 py-1.5 text-xs font-semibold text-slate-700">
            <Film className="h-3.5 w-3.5 text-[#5269F5]" />
            <span>
              Hosting Provider:{' '}
              <strong className="text-[#171827]">
                {videoConfig.bunnyConfigured ? 'Bunny Stream CDN' : 'Studio Secure Stream'}
              </strong>
            </span>
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-12 items-start">
          {/* Left: Drag & Drop + File Browse + Progress */}
          <div className="lg:col-span-6 space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingVideo(true);
              }}
              onDragLeave={() => setIsDraggingVideo(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingVideo(false);
                const file = e.dataTransfer.files?.[0];
                if (file) startVideoUpload(file);
              }}
              className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
                isDraggingVideo
                  ? 'border-[#5269F5] bg-[#5269F5]/5'
                  : 'border-slate-300 bg-[#F8F7FF] hover:border-[#5269F5]/60'
              }`}
            >
              <UploadCloud className="mx-auto h-10 w-10 text-[#5269F5]" />
              <p className="mt-3 font-display text-sm font-bold text-[#171827]">
                Drag and drop your lesson video here
              </p>
              <p className="mt-1 text-xs text-slate-500">
                MP4, WebM, or MOV up to {videoConfig.maxUploadMb} MB. Uploaded directly via authenticated server stream.
              </p>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => videoFileInputRef.current?.click()}
                  className={primaryBtnCls}
                >
                  Browse Video Files
                </button>
                <input
                  ref={videoFileInputRef}
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) startVideoUpload(file);
                    e.target.value = '';
                  }}
                />
              </div>
            </div>

            {/* Studio Sample Selector + Direct Video URL for quick workflow */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div>
                <label htmlFor="studio-sample-select" className="block text-xs font-bold text-slate-700 mb-1.5">
                  Or attach an existing Studio Master Video
                </label>
                <div className="flex flex-wrap gap-2">
                  <select
                    id="studio-sample-select"
                    value={
                      (videoConfig?.studioSamples || []).some((s) => s.videoUrl === videoUrl)
                        ? videoUrl
                        : ''
                    }
                    onChange={(e) => void handleUseStudioVideoSample(e.target.value)}
                    className={`${selectCls} flex-1 bg-white`}
                  >
                    <option value="">Choose a studio sample MP4...</option>
                    {(videoConfig?.studioSamples || []).map((sample) => (
                      <option key={sample.videoUrl} value={sample.videoUrl}>
                        {sample.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200/80">
                <label htmlFor="custom-video-url-input" className="block text-xs font-bold text-slate-700 mb-1.5">
                  Or enter a Direct Video URL (HTTPS MP4 / WebM or /videos/...)
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    id="custom-video-url-input"
                    type="text"
                    value={customVideoUrlInput}
                    onChange={(e) => setCustomVideoUrlInput(e.target.value)}
                    placeholder="https://cdn.example.com/lesson.mp4 or /videos/fractions-lesson.mp4"
                    className={`${inputCls} flex-1 min-w-[200px] bg-white`}
                  />
                  <button
                    type="button"
                    onClick={() => void handleUseStudioVideoSample(customVideoUrlInput)}
                    disabled={!customVideoUrlInput.trim()}
                    className={secondaryBtnCls}
                  >
                    Apply URL
                  </button>
                </div>
              </div>
            </div>

            {/* Upload Progress & Status Box */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-[#171827] truncate">
                    {selectedFilename || 'No video file selected yet'}
                  </p>
                  {selectedFileSize > 0 && (
                    <p className="font-mono text-slate-500 tabular-nums">
                      {formatBytes(selectedFileSize)}
                    </p>
                  )}
                </div>
                <span
                  className={`shrink-0 rounded-lg px-2.5 py-1 font-bold uppercase text-[11px] ${
                    uploadStatus === 'ready'
                      ? 'bg-emerald-50 text-emerald-700'
                      : uploadStatus === 'error'
                      ? 'bg-rose-50 text-rose-700'
                      : uploadStatus === 'uploading' || uploadStatus === 'processing'
                      ? 'bg-[#F1F0FF] text-[#5269F5]'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {uploadStatus === 'uploading' && 'Uploading'}
                  {uploadStatus === 'processing' && 'Processing'}
                  {uploadStatus === 'ready' && 'Ready'}
                  {uploadStatus === 'error' && 'Failed'}
                  {uploadStatus === 'idle' && 'Idle'}
                </span>
              </div>

              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all duration-200 ${
                    uploadStatus === 'error'
                      ? 'bg-rose-500'
                      : uploadStatus === 'ready'
                      ? 'bg-emerald-500'
                      : 'bg-gradient-to-r from-[#5269F5] to-[#6D28D9]'
                  }`}
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
                <span>Progress: {uploadProgress}%</span>
                <span>Duration: {durationSeconds > 0 ? formatSeconds(durationSeconds) : 'Detecting...'}</span>
              </div>

              {uploadError && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                  <span className="flex items-center gap-2 font-medium">
                    <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                    {uploadError}
                  </span>
                  {lastVideoFileRef.current && (
                    <button
                      type="button"
                      onClick={() => {
                        if (lastVideoFileRef.current) startVideoUpload(lastVideoFileRef.current);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1 font-bold text-white hover:bg-rose-700 cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Retry Upload
                    </button>
                  )}
                </div>
              )}

              {providerVideoId && (
                <p className="text-[11px] font-mono text-slate-400 truncate">
                  Provider Asset ID: {providerVideoId}
                </p>
              )}
            </div>
          </div>

          {/* Right: Video Upload Preview Player */}
          <div className="lg:col-span-6 space-y-3">
            <p className="text-xs font-bold text-slate-700">Uploaded Video Preview</p>
            {previewUrl ? (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 shadow-sm">
                <video
                  src={previewUrl}
                  poster={thumbnailUrl}
                  controls
                  onLoadedMetadata={(e) => {
                    const d = e.currentTarget.duration;
                    if (Number.isFinite(d) && d > 0) {
                      setDurationSeconds(Math.round(d));
                    }
                  }}
                  className="aspect-video w-full"
                />
              </div>
            ) : (
              <div className="aspect-video w-full rounded-2xl border border-slate-200 bg-[#171827] flex flex-col items-center justify-center p-6 text-center text-slate-400">
                <Film className="h-10 w-10 mb-2 text-slate-500" />
                <p className="text-sm font-semibold text-white">No video loaded yet</p>
                <p className="text-xs text-slate-400 mt-1">
                  Upload a lesson video or choose a studio master MP4 to unlock automatic duration detection and timeline authoring.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* SECTION 3 – VIDEO TIMELINE                                            */}
      {/* ===================================================================== */}
      <section id="section-video-timeline" className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-slate-100">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#5269F5]">
              Section 3
            </span>
            <h2 className="font-display text-xl font-black text-[#171827]">
              Video Timeline &amp; Checkpoint Capture
            </h2>
          </div>

          <button
            type="button"
            disabled={!previewUrl}
            onClick={handleCaptureCurrentTime}
            className={primaryBtnCls}
          >
            <Plus className="h-4 w-4" />
            Add Activity at Current Time ({formatSeconds(timelineCurrentTime)})
          </button>
        </div>

        {previewUrl ? (
          <div className="mt-6 space-y-5">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950">
              <video
                ref={timelineVideoRef}
                src={previewUrl}
                poster={thumbnailUrl}
                playsInline
                onLoadedMetadata={(e) => {
                  const d = e.currentTarget.duration;
                  if (Number.isFinite(d) && d > 0 && durationSeconds === 0) {
                    setDurationSeconds(Math.round(d));
                  }
                }}
                onTimeUpdate={(e) => {
                  const t = e.currentTarget.currentTime;
                  setTimelineCurrentTime(t);
                }}
                onPlay={() => setTimelinePlaying(true)}
                onPause={() => setTimelinePlaying(false)}
                onEnded={() => setTimelinePlaying(false)}
                className="aspect-video w-full max-h-[420px] object-contain mx-auto"
              />

              {/* Custom Timeline Bar with Activity Markers */}
              <div className="bg-[#121420] px-5 py-4 text-white space-y-3">
                <div className="relative py-2">
                  <div
                    ref={timelineScrubberRef}
                    role="slider"
                    aria-label="Timeline scrubber"
                    aria-valuemin={0}
                    aria-valuemax={Math.max(1, durationSeconds)}
                    aria-valuenow={Math.round(timelineCurrentTime)}
                    tabIndex={0}
                    onMouseMove={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                      const secs = Math.max(0, Math.min(durationSeconds || 45, Math.round(ratio * (durationSeconds || 45))));
                      setHoverTimestamp(secs);
                      setTooltipLeftPct(ratio * 100);
                    }}
                    onMouseLeave={() => setHoverTimestamp(null)}
                    onTouchMove={(e) => {
                      if (!e.touches[0]) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const ratio = Math.max(0, Math.min(1, (e.touches[0].clientX - rect.left) / rect.width));
                      const secs = Math.max(0, Math.min(durationSeconds || 45, Math.round(ratio * (durationSeconds || 45))));
                      setHoverTimestamp(secs);
                      setTooltipLeftPct(ratio * 100);
                    }}
                    onTouchEnd={() => setHoverTimestamp(null)}
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest('button')) {
                        return;
                      }
                      const rect = e.currentTarget.getBoundingClientRect();
                      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                      const clickedSec = Math.max(0, Math.min(durationSeconds || 45, Math.round(ratio * (durationSeconds || 45))));
                      seekTimelineTo(clickedSec);
                      setTimelinePopupTimestamp(clickedSec);
                    }}
                    className="relative h-3 w-full cursor-pointer rounded-full bg-white/15"
                  >
                    {/* Floating Timestamp Tooltip on Hover */}
                    {hoverTimestamp !== null && tooltipLeftPct !== null && !draggingActivityId && (
                      <div
                        className="absolute -top-9 -translate-x-1/2 pointer-events-none rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-[11px] font-mono font-bold text-white shadow-xl whitespace-nowrap z-40"
                        style={{ left: `${tooltipLeftPct}%` }}
                      >
                        {formatSeconds(hoverTimestamp)}
                      </div>
                    )}
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#5269F5] to-[#6D28D9]"
                      style={{
                        width: `${Math.min(
                          100,
                          (timelineCurrentTime / Math.max(1, durationSeconds || 45)) * 100
                        )}%`,
                      }}
                    />
                    {sortedActivities.map((act) => {
                      const isDragging = draggingActivityId === act.localId;
                      const currentSec = isDragging && dragCurrentSeconds !== null ? dragCurrentSeconds : act.timestampSeconds;
                      const pct = Math.min(
                        98,
                        Math.max(2, (currentSec / Math.max(1, durationSeconds || 45)) * 100)
                      );
                      const isSelected = editingActivity.localId === act.localId;
                      return (
                        <div
                          key={act.localId}
                          className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-20"
                          style={{ left: `${pct}%` }}
                        >
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.stopPropagation();
                              e.preventDefault();
                              setDraggingActivityId(act.localId);
                              setDragCurrentSeconds(act.timestampSeconds);
                            }}
                            onTouchStart={(e) => {
                              e.stopPropagation();
                              e.preventDefault();
                              setDraggingActivityId(act.localId);
                              setDragCurrentSeconds(act.timestampSeconds);
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              seekTimelineTo(act.timestampSeconds);
                              handleEditActivity(act);
                            }}
                            title={`${formatSeconds(currentSec)} · ${act.title}`}
                            className={`h-4 w-4 rounded-full border-2 border-white transition-transform hover:scale-125 cursor-grab active:cursor-grabbing ${
                              isSelected || isDragging ? 'bg-amber-400 scale-125 ring-4 ring-amber-400/30' : 'bg-[#5269F5]'
                            }`}
                          />
                          {isDragging && (
                            <div className="absolute -top-8 left-1/2 -translate-x-1/2 rounded-lg bg-slate-900 border border-slate-700 px-2 py-0.5 text-[10px] font-mono font-bold text-white shadow-2xl whitespace-nowrap z-30">
                              {formatSeconds(currentSec)}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void toggleTimelinePlay()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#5269F5] px-4 py-2 text-xs font-bold text-white hover:bg-[#4358E6] cursor-pointer"
                    >
                      {timelinePlaying ? (
                        <>
                          <Pause className="h-3.5 w-3.5" />
                          Pause
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5 fill-current" />
                          Play
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => seekTimelineTo(timelineCurrentTime - 5)}
                      className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
                    >
                      -5s
                    </button>
                    <button
                      type="button"
                      onClick={() => seekTimelineTo(timelineCurrentTime + 5)}
                      className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
                    >
                      +5s
                    </button>
                    <span className="ml-2 font-mono text-xs text-slate-200 tabular-nums">
                      {formatSeconds(timelineCurrentTime)} / {formatSeconds(durationSeconds)}
                    </span>
                  </div>

                  {/* Manual Timestamp Jump / Capture */}
                  <div className="flex items-center gap-2">
                    <label htmlFor="manual-ts-input" className="text-xs text-slate-300">
                      Timestamp (sec):
                    </label>
                    <input
                      id="manual-ts-input"
                      type="number"
                      min={1}
                      max={Math.max(1, durationSeconds || 3600)}
                      value={manualTimestamp}
                      onChange={(e) => {
                        const val = Math.max(1, Number(e.target.value));
                        setManualTimestamp(val);
                      }}
                      className="w-20 rounded-xl border border-white/20 bg-white/10 px-2.5 py-1.5 text-center font-mono text-xs font-bold text-white focus:border-[#5269F5] focus:outline-none tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        seekTimelineTo(manualTimestamp);
                        setEditingActivity((prev) => ({ ...prev, timestampSeconds: manualTimestamp }));
                      }}
                      className="rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
                    >
                      Set to Editor
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-[#F8F7FF] p-8 text-center">
            <p className="text-sm font-semibold text-slate-700">
              Upload or select a video in Section 2 to scrub the timeline and place markers.
            </p>
            <p className="text-xs text-slate-500 mt-1">
              You can also configure activities manually below using custom second timestamps.
            </p>
          </div>
        )}
      </section>

      {/* ===================================================================== */}
      {/* SECTION 4 – INTERACTIVE ACTIVITIES EDITOR                             */}
      {/* ===================================================================== */}
      <section id="section-activities-editor" ref={activityEditorRef} className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-slate-100">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#5269F5]">
              Section 4
            </span>
            <h2 className="font-display text-xl font-black text-[#171827]">
              Interactive Activities Editor
            </h2>
          </div>

          <button
            type="button"
            onClick={() => {
              const nextTs = Math.max(1, Math.floor(timelineCurrentTime) || manualTimestamp || 8);
              setEditingActivity(createDefaultActivityDraft('mcq', nextTs));
              setIsEditingExistingActivity(false);
              setActivityEditorErrors([]);
            }}
            className={secondaryBtnCls}
          >
            <Plus className="h-4 w-4 text-[#5269F5]" />
            New Blank Activity
          </button>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-12 items-start">
          {/* Left Column: Timeline-ordered Activities List */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-[#171827]">
                Timeline Activity List ({sortedActivities.length})
              </h3>
              <span className="text-[11px] font-medium text-slate-500">Ordered by timestamp</span>
            </div>

            {sortedActivities.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-[#F8F7FF] p-6 text-center space-y-2">
                <Layers className="mx-auto h-7 w-7 text-[#5269F5]" />
                <p className="text-xs font-semibold text-slate-700">
                  No activities added yet
                </p>
                <p className="text-[11px] text-slate-500">
                  Fill out the activity editor on the right or click &ldquo;Add Activity at Current Time&rdquo; in Section 3.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {sortedActivities.map((act, index) => {
                  const isActive = editingActivity.localId === act.localId;
                  const typeLabel =
                    ACTIVITY_TYPE_CATALOG.find((t) => t.value === act.activityType)?.shortLabel ||
                    act.activityType;
                  return (
                    <div
                      key={act.localId}
                      className={`rounded-2xl border p-4 transition-all ${
                        isActive
                          ? 'border-[#5269F5] bg-[#F1F0FF] shadow-sm'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="rounded-md bg-[#5269F5] px-2 py-0.5 font-mono font-bold text-white tabular-nums">
                              {formatSeconds(act.timestampSeconds)}
                            </span>
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                              {typeLabel}
                            </span>
                            <span className="font-mono font-semibold text-[#6D28D9] tabular-nums">
                              {act.points} pts
                            </span>
                            <span className="text-slate-500">
                              · {act.isRequired ? 'Required' : 'Optional'}
                            </span>
                          </div>
                          <p className="mt-1.5 font-display text-sm font-bold text-[#171827] truncate">
                            {index + 1}. {act.title || 'Untitled Activity'}
                          </p>
                          <p className="text-xs text-slate-600 line-clamp-1 mt-0.5">
                            {act.question}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-slate-200/70 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleEditActivity(act)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#5269F5] hover:text-[#5269F5] cursor-pointer"
                        >
                          <Edit3 className="h-3 w-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewModalActivity(act)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#5269F5] hover:text-[#5269F5] cursor-pointer"
                        >
                          <Eye className="h-3 w-3" />
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateActivity(act)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#5269F5] hover:text-[#5269F5] cursor-pointer"
                        >
                          <Copy className="h-3 w-3" />
                          Duplicate
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteActivity(act.localId)}
                          className="ml-auto inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column: Activity Form */}
          <form
            onSubmit={handleSaveActivityToTimeline}
            className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <h3 className="font-display text-base font-bold text-[#171827]">
                {isEditingExistingActivity ? 'Edit Activity' : 'Add New Activity'}
              </h3>
              <button
                type="button"
                onClick={() => setPreviewModalActivity(editingActivity)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#5269F5]/30 bg-[#F1F0FF] px-3 py-1.5 text-xs font-bold text-[#5269F5] hover:bg-[#5269F5]/15 cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" />
                Preview Activity
              </button>
            </div>

            {activityEditorErrors.length > 0 && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800 space-y-1"
              >
                {activityEditorErrors.map((err, i) => (
                  <p key={i} className="font-medium">
                    • {err}
                  </p>
                ))}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor="ed-act-title" className={labelCls}>
                  Activity Title *
                </label>
                <input
                  id="ed-act-title"
                  type="text"
                  value={editingActivity.title}
                  onChange={(e) =>
                    setEditingActivity((prev) => ({ ...prev, title: e.target.value }))
                  }
                  placeholder="e.g. Simplify Fraction Checkpoint"
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="ed-act-ts" className={labelCls}>
                  Video Timestamp (sec) *
                </label>
                <input
                  id="ed-act-ts"
                  type="number"
                  min={1}
                  max={Math.max(1, durationSeconds || 3600)}
                  value={editingActivity.timestampSeconds}
                  onChange={(e) =>
                    setEditingActivity((prev) => ({
                      ...prev,
                      timestampSeconds: Math.max(1, Number(e.target.value)),
                    }))
                  }
                  className={`${inputCls} font-mono font-bold tabular-nums`}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor="ed-act-type" className={labelCls}>
                  Activity Type *
                </label>
                <select
                  id="ed-act-type"
                  value={editingActivity.activityType}
                  onChange={(e) => handleChangeActivityType(e.target.value as ActivityType)}
                  className={selectCls}
                >
                  {ACTIVITY_TYPE_CATALOG.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="ed-act-points" className={labelCls}>
                  Marks / Points
                </label>
                <input
                  id="ed-act-points"
                  type="number"
                  min={5}
                  max={200}
                  step={5}
                  value={editingActivity.points}
                  onChange={(e) =>
                    setEditingActivity((prev) => ({
                      ...prev,
                      points: Math.max(5, Number(e.target.value)),
                    }))
                  }
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="ed-act-inst" className={labelCls}>
                  Instruction
                </label>
                <input
                  id="ed-act-inst"
                  type="text"
                  value={editingActivity.instructions}
                  onChange={(e) =>
                    setEditingActivity((prev) => ({ ...prev, instructions: e.target.value }))
                  }
                  placeholder="Instructions for the student"
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="ed-act-hint" className={labelCls}>
                  Hint (Optional)
                </label>
                <input
                  id="ed-act-hint"
                  type="text"
                  value={editingActivity.hint}
                  onChange={(e) =>
                    setEditingActivity((prev) => ({ ...prev, hint: e.target.value }))
                  }
                  placeholder="Helpful clue shown if needed"
                  className={inputCls}
                />
              </div>
            </div>

            <div>
              <label htmlFor="ed-act-question" className={labelCls}>
                Question / Prompt *
              </label>
              <textarea
                id="ed-act-question"
                rows={2}
                value={editingActivity.question}
                onChange={(e) =>
                  setEditingActivity((prev) => ({ ...prev, question: e.target.value }))
                }
                placeholder="Write the question the student will answer when the video pauses..."
                className={inputCls}
              />
            </div>

            {/* Type-Specific Options & Correct Answer Configuration */}
            {renderActivityTypeFields()}

            {/* Multi-Question Support */}
            {currentTypeInfo?.supportsMultipleQuestions && (
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#171827]">
                    Additional Questions at this Checkpoint ({editingActivity.extraQuestions.length})
                  </span>
                  <button
                    type="button"
                    onClick={addFollowUpQuestion}
                    className="text-xs font-bold text-[#5269F5] hover:underline cursor-pointer"
                  >
                    + Add Question to Activity
                  </button>
                </div>

                {editingActivity.extraQuestions.map((sq, sqIdx) => (
                  <div
                    key={sq.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#5269F5]">
                        Question #{sqIdx + 2}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingActivity((prev) => ({
                            ...prev,
                            extraQuestions: prev.extraQuestions.filter((_, i) => i !== sqIdx),
                          }))
                        }
                        className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                    <input
                      type="text"
                      value={sq.prompt}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditingActivity((prev) => ({
                          ...prev,
                          extraQuestions: prev.extraQuestions.map((q, i) =>
                            i === sqIdx ? { ...q, prompt: val } : q
                          ),
                        }));
                      }}
                      placeholder={`Enter prompt for Question #${sqIdx + 2}`}
                      className={inputCls}
                    />
                    {(sq.activityType === 'mcq' || sq.activityType === 'multiple_select') && (
                      <div className="grid gap-2 sm:grid-cols-2">
                        {sq.options.map((opt, optIdx) => (
                          <input
                            key={opt.optionKey}
                            type="text"
                            value={opt.label}
                            onChange={(e) => {
                              const val = e.target.value;
                              setEditingActivity((prev) => ({
                                ...prev,
                                extraQuestions: prev.extraQuestions.map((q, i) =>
                                  i === sqIdx
                                    ? {
                                        ...q,
                                        options: q.options.map((o, oi) =>
                                          oi === optIdx ? { ...o, label: val } : o
                                        ),
                                      }
                                    : q
                                ),
                              }));
                            }}
                            placeholder={`Option ${opt.optionKey.toUpperCase()}`}
                            className={inputCls}
                          />
                        ))}
                      </div>
                    )}
                    <input
                      type="text"
                      value={
                        Array.isArray(sq.correctAnswer)
                          ? sq.correctAnswer.join(',')
                          : String(sq.correctAnswer ?? '')
                      }
                      onChange={(e) => {
                        const raw = e.target.value;
                        const nextVal =
                          sq.activityType === 'multiple_select'
                            ? raw
                                .split(',')
                                .map((s) => s.trim().toLowerCase())
                                .filter(Boolean)
                            : raw;
                        setEditingActivity((prev) => ({
                          ...prev,
                          extraQuestions: prev.extraQuestions.map((q, i) =>
                            i === sqIdx ? { ...q, correctAnswer: nextVal } : q
                          ),
                        }));
                      }}
                      placeholder={
                        sq.activityType === 'mcq'
                          ? 'Correct option key (a, b, c, or d)'
                          : sq.activityType === 'multiple_select'
                          ? 'Correct keys comma-separated (e.g. a,b)'
                          : sq.activityType === 'true_false'
                          ? 'true or false'
                          : 'Correct answer'
                      }
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                ))}
              </div>
            )}

            <div>
              <label htmlFor="ed-act-explanation" className={labelCls}>
                Explanation / Feedback
              </label>
              <textarea
                id="ed-act-explanation"
                rows={2}
                value={editingActivity.explanation}
                onChange={(e) =>
                  setEditingActivity((prev) => ({ ...prev, explanation: e.target.value }))
                }
                placeholder="Shown to the student after answering so they understand the reasoning."
                className={inputCls}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2 pt-1">
              <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={editingActivity.isRequired}
                  onChange={(e) =>
                    setEditingActivity((prev) => ({ ...prev, isRequired: e.target.checked }))
                  }
                  className="accent-[#5269F5] shrink-0"
                />
                Required Activity
              </label>

              <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={editingActivity.preventForwardSeek}
                  onChange={(e) =>
                    setEditingActivity((prev) => ({
                      ...prev,
                      preventForwardSeek: e.target.checked,
                    }))
                  }
                  className="accent-[#5269F5] shrink-0"
                />
                Prevent Forward Seek
              </label>

              <div className="sm:col-span-2">
                <label htmlFor="ed-act-resume-mode" className={labelCls}>
                  Playback Resume Behaviour
                </label>
                <select
                  id="ed-act-resume-mode"
                  aria-label="Resume Playback Mode"
                  value={editingActivity.resumeMode}
                  onChange={(e) =>
                    setEditingActivity((prev) => ({
                      ...prev,
                      resumeMode: e.target.value as 'explicit_continue' | 'auto',
                    }))
                  }
                  className={selectCls}
                >
                  <option value="explicit_continue">Click Continue to Resume</option>
                  <option value="auto">Auto-Resume After Feedback</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              {isEditingExistingActivity && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingActivity(createDefaultActivityDraft('mcq', 8));
                    setIsEditingExistingActivity(false);
                    setActivityEditorErrors([]);
                  }}
                  className={secondaryBtnCls}
                >
                  Cancel Edit
                </button>
              )}
              <button type="submit" className={primaryBtnCls}>
                <CheckCircle2 className="h-4 w-4" />
                {isEditingExistingActivity ? 'Update Activity on Timeline' : 'Add Activity to Timeline'}
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* SECTION 5 – LESSON PREVIEW (SIMULATED STUDENT PLAYBACK FLOW)          */}
      {/* ===================================================================== */}
      <section id="section-lesson-preview" className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-slate-100">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#5269F5]">
              Section 5
            </span>
            <h2 className="font-display text-xl font-black text-[#171827]">
              Interactive Lesson Preview
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Test the student playback experience: video auto-pauses at each timestamp, shows your activity, validates answers, displays feedback, and resumes playback.
            </p>
          </div>
          {previewUrl && (
            <button
              type="button"
              onClick={() => {
                previewAttemptsRef.current = {};
                setPreviewKey((k) => k + 1);
              }}
              className={secondaryBtnCls}
            >
              <RotateCcw className="h-4 w-4" />
              Restart Preview
            </button>
          )}
        </div>

        <div className="mt-6">
          {previewUrl ? (
            <InteractiveVideoPlayer
              key={`preview-${previewKey}-${editingLessonId || 'draft'}`}
              lessonId={editingLessonId || 'studio-preview'}
              lessonTitle={title || 'Untitled Video Lesson Preview'}
              videoUrl={previewUrl}
              thumbnailUrl={thumbnailUrl}
              durationSeconds={durationSeconds || 45}
              interactions={previewInteractions}
              previewMode
              onPreviewSubmitAnswer={handlePreviewSubmit}
            />
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-[#F8F7FF] p-8 text-center text-sm text-slate-600">
              Upload or select a video in Section 2 to launch the live interactive student preview.
            </div>
          )}
        </div>
      </section>

      {/* ===================================================================== */}
      {/* SECTION 6 – SAVE DRAFT / PUBLISH LESSON                               */}
      {/* ===================================================================== */}
      <section id="section-save-publish" className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-slate-100">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#5269F5]">
              Section 6
            </span>
            <h2 className="font-display text-xl font-black text-[#171827]">
              {isLandingPreview
                ? 'Save & Publish Landing Page Preview'
                : 'Save Draft & Publish Lesson'}
            </h2>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold ${
              publishValidation.valid
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-amber-50 text-amber-800'
            }`}
          >
            <ListChecks className="h-4 w-4" />
            {publishValidation.valid ? 'Ready to Publish' : 'Checklist Incomplete for Publish'}
          </span>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-12 items-start">
          {/* Publish Readiness Checklist */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-[#F8F7FF] p-5 space-y-3">
            <h3 className="font-display text-sm font-bold text-[#171827]">
              Publishing Readiness Checklist
            </h3>
            <ul className="space-y-2 text-xs">
              {[
                isLandingPreview
                  ? {
                      ok: Boolean(title.trim()),
                      label: 'Landing video title entered',
                    }
                  : {
                      ok: Boolean(title.trim() && classId && subjectId && chapterId && subtopicId),
                      label: 'Lesson title, Class (1–10), Subject, Chapter, and Subtopic selected',
                    },
                {
                  ok: uploadStatus === 'ready' && Boolean(videoUrl) && durationSeconds > 0,
                  label: `Video ready & duration detected (${durationSeconds > 0 ? formatSeconds(durationSeconds) : 'pending'})`,
                },
                {
                  ok: publishValidation.errors.every((e) => !e.includes('timestamp') && !e.includes('Activity')),
                  label: `${sortedActivities.length} timeline interactive activity checkpoint(s) configured cleanly`,
                },
              ].map((item, i) => (
                <li key={i} className="flex items-center gap-2.5 font-medium text-slate-700">
                  {item.ok ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0 text-amber-500" />
                  )}
                  <span>{item.label}</span>
                </li>
              ))}
            </ul>

            {saveErrors.length > 0 && (
              <div
                role="alert"
                className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800 space-y-1"
              >
                {saveErrors.map((err, i) => (
                  <p key={i} className="font-semibold">
                    • {err}
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* Primary Actions */}
          <div className="lg:col-span-5 flex flex-col gap-3">
            <button
              type="button"
              disabled={savingMode !== null}
              onClick={() => void handleSaveLesson('draft')}
              className={`${secondaryBtnCls} w-full py-3.5`}
            >
              {savingMode === 'draft' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4 text-[#5269F5]" />
              )}
              {isLandingPreview
                ? 'Save as Hidden Draft'
                : editingLessonId
                ? 'Update Draft'
                : 'Save as Draft'}
            </button>

            <button
              type="button"
              disabled={savingMode !== null}
              onClick={() => void handleSaveLesson('published')}
              className={`${primaryBtnCls} w-full py-3.5`}
            >
              {savingMode === 'published' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              {isLandingPreview
                ? 'Save & Publish to Landing Page'
                : editingLessonId && lessonStatus === 'published'
                ? 'Update Published Lesson'
                : 'Publish Lesson'}
            </button>

            {!isLandingPreview && editingLessonId && userRole === 'super_admin' && (
              <div className="pt-2 border-t border-slate-100">
                {!confirmDeleteLesson ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteLesson(true)}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Lesson
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={deletingLesson}
                      onClick={() => void handleDeleteLesson()}
                      className="flex-1 rounded-xl bg-rose-600 px-3 py-2 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer"
                    >
                      {deletingLesson ? 'Deleting...' : 'Confirm Delete'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteLesson(false)}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Single Activity Preview Modal (triggered from Section 4 "Preview") */}
      {previewModalActivity && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Activity Preview"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-2xl rounded-[28px] bg-white p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <p className="text-xs font-bold text-[#5269F5] font-mono tabular-nums">
                  Checkpoint Preview · {formatSeconds(previewModalActivity.timestampSeconds)}
                </p>
                <h3 className="font-display text-lg font-bold text-[#171827]">
                  {previewModalActivity.title || 'Activity Preview'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewModalActivity(null)}
                aria-label="Close activity preview"
                className="rounded-xl p-2 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <InteractiveActivityRenderer
              activity={draftToActivityPayload(previewModalActivity)}
              onSubmitAnswer={async (submitted) => {
                const serialized = serializeActivityForPayload(previewModalActivity);
                return evaluatePreviewActivity(
                  {
                    id: previewModalActivity.localId,
                    activityType: serialized.activityType,
                    correctAnswer: serialized.correctAnswer,
                    points: serialized.points,
                    maxRetries: serialized.maxRetries,
                    config: serialized.config,
                    hint: serialized.hint,
                    explanation: serialized.explanation,
                  },
                  submitted,
                  1
                );
              }}
              onContinue={() => setPreviewModalActivity(null)}
              continueLabel="Close Preview"
            />
          </div>
        </div>
      )}

      {/* Timeline Click "Add Activity" Popup Modal */}
      {timelinePopupTimestamp !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add Activity"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-[28px] bg-white p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-lg font-bold text-[#171827]">
                Add Activity
              </h3>
              <button
                type="button"
                onClick={() => setTimelinePopupTimestamp(null)}
                aria-label="Close add activity popup"
                className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="rounded-2xl bg-[#F8F7FF] border border-[#5269F5]/20 p-4 text-center space-y-1">
                <p className="text-xs font-bold text-slate-600">Add Activity at</p>
                <p className="font-mono font-black text-2xl text-[#5269F5] tabular-nums">
                  {formatSeconds(timelinePopupTimestamp)}
                </p>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed text-center">
                Click &ldquo;+ Add Activity&rdquo; to configure an interactive checkpoint at this timestamp.
              </p>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setTimelinePopupTimestamp(null)}
                className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const ts = timelinePopupTimestamp;
                  setTimelinePopupTimestamp(null);
                  setEditingActivity(createDefaultActivityDraft('mcq', ts));
                  setIsEditingExistingActivity(false);
                  setActivityEditorErrors([]);
                  activityEditorRef.current?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="flex-1 rounded-xl bg-[#5269F5] px-4 py-3 text-xs font-bold text-white hover:bg-[#4358E6] shadow-md shadow-[#5269F5]/25 cursor-pointer"
              >
                + Add Activity
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Undo Toast Notification */}
      {undoToast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 rounded-2xl bg-slate-900 border border-slate-700 px-4 py-3 text-xs text-white shadow-2xl animate-in slide-in-from-bottom-4 duration-300">
          <div>
            <p className="font-bold text-pink-400">Marker moved successfully</p>
            <p className="text-slate-300 text-[11px]">{undoToast.title} timestamp updated.</p>
          </div>
          <button
            type="button"
            onClick={handleUndoMove}
            className="rounded-xl bg-white/10 hover:bg-white/20 px-3 py-1.5 font-bold text-white transition-colors cursor-pointer"
          >
            Undo
          </button>
        </div>
      )}
    </div>
  );
};
