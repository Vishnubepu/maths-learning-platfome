import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  ChevronRight,
  Copy,
  Edit2,
  ExternalLink,
  Film,
  Folder,
  FolderPlus,
  Globe,
  GraduationCap,
  Layers,
  Lock,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatSeconds } from '../../utils/videoEngine';
import {
  canSafeDelete,
  countChapterStats,
  countCourseStats,
  countCurriculumStats,
  countSubtopicStats,
  reorderItemsLocally,
  resolveHierarchyVisibility,
} from '../../utils/hierarchicalCourseRules';

export interface HierarchicalCourseManagerProps {
  tree: {
    curricula: Array<{ id: string; code: string; name: string; description?: string; isActive?: boolean }>;
    classes: Array<{ id: string; gradeNumber: number; name: string; ageBand?: string; description?: string; isActive?: boolean }>;
    subjects: Array<{ id: string; code: string; name: string }>;
    courses: Array<{
      id: string;
      slug: string;
      title: string;
      description?: string;
      classId: string;
      curriculumId: string;
      subjectId?: string;
      thumbnailUrl?: string;
      isPublished: boolean;
      isFreeDemo?: boolean;
      sortOrder?: number;
    }>;
    chapters: Array<{
      id: string;
      courseId: string;
      title: string;
      description?: string;
      thumbnailUrl?: string;
      isPublished?: boolean;
      sortOrder?: number;
    }>;
    subtopics: Array<{
      id: string;
      chapterId: string;
      title: string;
      description?: string;
      isPublished?: boolean;
      sortOrder?: number;
    }>;
    lessons: Array<{
      id: string;
      chapterId: string;
      subtopicId?: string | null;
      title: string;
      summary?: string;
      durationSeconds?: number;
      isFreePreview?: boolean;
      isPublished?: boolean;
      sortOrder?: number;
    }>;
    videos: Array<{
      id: string;
      lessonId: string;
      title: string;
      description?: string;
      provider?: string;
      videoUrl: string;
      thumbnailUrl?: string;
      durationSeconds?: number;
      isFreeDemo?: boolean;
      sortOrder?: number;
      isPublished?: boolean;
    }>;
    activities?: Array<{ id: string; title: string }>;
    interactions?: Array<{ id: string; lessonId: string; videoId?: string; activityId: string }>;
  };
  onRefreshTree: () => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
  onOpenSinglePageCreator?: (subtopicId?: string, chapterId?: string, classId?: string) => void;
}

const SAMPLE_THUMBNAILS = [
  { label: 'Instructor Studio', url: '/src/assets/images/instructor_math_studio_1796469964825.jpg' },
  { label: 'Early Visuals', url: '/src/assets/images/class_early_visuals_1796469962984.jpg' },
  { label: 'Middle Puzzles', url: '/src/assets/images/class_middle_puzzles_1796469964022.jpg' },
  { label: 'Senior Geometry', url: '/src/assets/images/class_senior_geometry_1796469965030.jpg' },
];

const SAMPLE_VIDEOS = [
  { label: 'Fractions Studio MP4', url: '/videos/fractions-lesson.mp4' },
  { label: 'Numbers Visual MP4', url: '/videos/numbers-lesson.mp4' },
  { label: 'Quadratic Geometry MP4', url: '/videos/quadratic-lesson.mp4' },
];

export const HierarchicalCourseManager: React.FC<HierarchicalCourseManagerProps> = ({
  tree,
  onRefreshTree,
  onNotify,
  onOpenSinglePageCreator,
}) => {
  // Navigation State across the 5 levels
  const [selectedCurriculumId, setSelectedCurriculumId] = useState<string | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(null);
  const [selectedSubtopicId, setSelectedSubtopicId] = useState<string | null>(null);

  // Search & Filtering
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [isBusy, setIsBusy] = useState(false);

  // Active entities
  const activeCurriculum = useMemo(
    () => tree.curricula.find((c) => c.id === selectedCurriculumId) || null,
    [tree.curricula, selectedCurriculumId]
  );

  const activeCourse = useMemo(
    () => tree.courses.find((c) => c.id === selectedCourseId) || null,
    [tree.courses, selectedCourseId]
  );

  const activeChapter = useMemo(
    () => tree.chapters.find((ch) => ch.id === selectedChapterId) || null,
    [tree.chapters, selectedChapterId]
  );

  const activeSubtopic = useMemo(
    () => tree.subtopics.find((s) => s.id === selectedSubtopicId) || null,
    [tree.subtopics, selectedSubtopicId]
  );

  // Modals state
  const [modalType, setModalType] = useState<
    | null
    | 'add_curriculum'
    | 'edit_curriculum'
    | 'add_course'
    | 'edit_course'
    | 'add_chapter'
    | 'edit_chapter'
    | 'add_subtopic'
    | 'edit_subtopic'
    | 'add_video'
    | 'edit_video'
    | 'delete_confirm'
  >(null);

  // Modal payload buffer
  const [modalPayload, setModalPayload] = useState<any>({});
  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'curriculum' | 'course' | 'chapter' | 'subtopic' | 'video';
    id: string;
    title: string;
    childCount: number;
    warningMessage?: string;
  } | null>(null);

  // Reset lower levels when jumping up
  const jumpToCurricula = () => {
    setSelectedCurriculumId(null);
    setSelectedCourseId(null);
    setSelectedChapterId(null);
    setSelectedSubtopicId(null);
    setSearchQuery('');
  };

  const jumpToClasses = () => {
    setSelectedCourseId(null);
    setSelectedChapterId(null);
    setSelectedSubtopicId(null);
    setSearchQuery('');
  };

  const jumpToChapters = () => {
    setSelectedChapterId(null);
    setSelectedSubtopicId(null);
    setSearchQuery('');
  };

  const jumpToSubtopics = () => {
    setSelectedSubtopicId(null);
    setSearchQuery('');
  };

  // Reordering helpers
  const handleReorder = async (
    entityType: 'chapters' | 'subtopics' | 'videos',
    items: Array<{ id: string; sortOrder?: number }>,
    currentIndex: number,
    direction: 'up' | 'down'
  ) => {
    const reordered = reorderItemsLocally(items, currentIndex, direction);
    const payloadItems = reordered.map((item) => ({ id: item.id, sortOrder: item.sortOrder || 1 }));

    try {
      setIsBusy(true);
      await apiFetch('/api/admin/reorder', {
        method: 'PATCH',
        body: JSON.stringify({ entityType, items: payloadItems }),
      });
      await onRefreshTree();
      onNotify('success', 'Order updated successfully.');
    } catch (err: any) {
      onNotify('error', err?.message || 'Failed to update order.');
    } finally {
      setIsBusy(false);
    }
  };

  // Trigger safe delete dialog
  const promptSafeDelete = (
    type: 'curriculum' | 'course' | 'chapter' | 'subtopic' | 'video',
    id: string,
    title: string
  ) => {
    const check = canSafeDelete(type, id, {
      courses: tree.courses,
      chapters: tree.chapters,
      subtopics: tree.subtopics,
      lessons: tree.lessons,
    });

    setDeleteTarget({
      type,
      id,
      title,
      childCount: check.childCount,
      warningMessage: check.message,
    });
    setModalType('delete_confirm');
  };

  // Execute deletion
  const handleExecuteDelete = async () => {
    if (!deleteTarget) return;
    try {
      setIsBusy(true);
      let endpoint = '';
      if (deleteTarget.type === 'curriculum') endpoint = `/api/admin/curricula/${deleteTarget.id}`;
      else if (deleteTarget.type === 'course') endpoint = `/api/admin/courses/${deleteTarget.id}`;
      else if (deleteTarget.type === 'chapter') endpoint = `/api/admin/chapters/${deleteTarget.id}`;
      else if (deleteTarget.type === 'subtopic') endpoint = `/api/admin/subtopics/${deleteTarget.id}`;
      else if (deleteTarget.type === 'video') endpoint = `/api/admin/videos/${deleteTarget.id}`;

      await apiFetch(endpoint, { method: 'DELETE' });
      await onRefreshTree();
      onNotify('success', `Deleted ${deleteTarget.title} successfully.`);
      setModalType(null);
      setDeleteTarget(null);

      // If we just deleted the current parent, navigate up
      if (deleteTarget.type === 'curriculum' && selectedCurriculumId === deleteTarget.id) jumpToCurricula();
      if (deleteTarget.type === 'course' && selectedCourseId === deleteTarget.id) jumpToClasses();
      if (deleteTarget.type === 'chapter' && selectedChapterId === deleteTarget.id) jumpToChapters();
      if (deleteTarget.type === 'subtopic' && selectedSubtopicId === deleteTarget.id) jumpToSubtopics();
    } catch (err: any) {
      onNotify('error', err?.message || 'Failed to delete item.');
    } finally {
      setIsBusy(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Visibility Quick-Toggle & Plan-Sync Messaging Helpers
  // ---------------------------------------------------------------------------
  const formatSyncedPlansNotice = (
    syncedPlans?: Array<{ id: string; name: string; isActive: boolean }>
  ) => {
    if (!syncedPlans || syncedPlans.length === 0) return '';
    if (syncedPlans.length === 1) {
      const p = syncedPlans[0];
      return ` ${p.name} automatically set to ${p.isActive ? 'Public (Active)' : 'Private (Inactive)'}.`;
    }
    const activeCount = syncedPlans.filter((p) => p.isActive).length;
    const inactiveCount = syncedPlans.length - activeCount;
    return ` Synced ${syncedPlans.length} class plan(s): ${activeCount} Public, ${inactiveCount} Private.`;
  };

  const handleToggleCurriculumVisibility = async (curr: {
    id: string;
    name: string;
    isActive?: boolean;
  }) => {
    const nextPublic = curr.isActive === false;
    try {
      setIsBusy(true);
      const res = await apiFetch<{
        curriculum: unknown;
        syncedPlans?: Array<{ id: string; name: string; isActive: boolean }>;
      }>(`/api/admin/curricula/${curr.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: nextPublic }),
      });
      await onRefreshTree();
      onNotify(
        'success',
        `${curr.name} set to ${nextPublic ? 'Public' : 'Private'}.${formatSyncedPlansNotice(res?.syncedPlans)}`
      );
    } catch (err: any) {
      onNotify('error', err?.message || 'Failed to update curriculum visibility.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleToggleCourseVisibility = async (
    course: { id: string; title: string; isPublished: boolean },
    label: string
  ) => {
    const nextPublic = !course.isPublished;
    try {
      setIsBusy(true);
      const res = await apiFetch<{
        course: unknown;
        syncedPlans?: Array<{ id: string; name: string; isActive: boolean }>;
      }>(`/api/admin/courses/${course.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublished: nextPublic }),
      });
      await onRefreshTree();
      onNotify(
        'success',
        `${label} set to ${nextPublic ? 'Public' : 'Private'}.${formatSyncedPlansNotice(res?.syncedPlans)}`
      );
    } catch (err: any) {
      onNotify('error', err?.message || 'Failed to update class course visibility.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleToggleChapterVisibility = async (chapter: {
    id: string;
    title: string;
    isPublished?: boolean;
  }) => {
    const nextPublic = chapter.isPublished === false;
    try {
      setIsBusy(true);
      await apiFetch(`/api/admin/chapters/${chapter.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublished: nextPublic }),
      });
      await onRefreshTree();
      onNotify('success', `${chapter.title} set to ${nextPublic ? 'Public' : 'Private'}.`);
    } catch (err: any) {
      onNotify('error', err?.message || 'Failed to update chapter visibility.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleToggleSubtopicVisibility = async (subtopic: {
    id: string;
    title: string;
    isPublished?: boolean;
  }) => {
    const nextPublic = subtopic.isPublished === false;
    try {
      setIsBusy(true);
      await apiFetch(`/api/admin/subtopics/${subtopic.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublished: nextPublic }),
      });
      await onRefreshTree();
      onNotify('success', `${subtopic.title} set to ${nextPublic ? 'Public' : 'Private'}.`);
    } catch (err: any) {
      onNotify('error', err?.message || 'Failed to update subtopic visibility.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleToggleVideoVisibility = async (video: {
    id: string;
    title: string;
    isPublished?: boolean;
  }) => {
    const nextPublic = video.isPublished === false;
    try {
      setIsBusy(true);
      await apiFetch(`/api/admin/videos/${video.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublished: nextPublic }),
      });
      await onRefreshTree();
      onNotify('success', `${video.title} set to ${nextPublic ? 'Public' : 'Private'}.`);
    } catch (err: any) {
      onNotify('error', err?.message || 'Failed to update video visibility.');
    } finally {
      setIsBusy(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Modals Save Handlers
  // ---------------------------------------------------------------------------
  const handleSaveCurriculum = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsBusy(true);
      if (modalType === 'add_curriculum') {
        await apiFetch('/api/admin/curricula', {
          method: 'POST',
          body: JSON.stringify(modalPayload),
        });
        onNotify('success', 'Curriculum added successfully.');
      } else {
        const res = await apiFetch<{
          curriculum: unknown;
          syncedPlans?: Array<{ id: string; name: string; isActive: boolean }>;
        }>(`/api/admin/curricula/${modalPayload.id}`, {
          method: 'PATCH',
          body: JSON.stringify(modalPayload),
        });
        onNotify('success', `Curriculum updated successfully.${formatSyncedPlansNotice(res?.syncedPlans)}`);
      }
      await onRefreshTree();
      setModalType(null);
    } catch (err: any) {
      onNotify('error', err?.message || 'Failed to save curriculum.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsBusy(true);
      if (modalType === 'add_course') {
        const res = await apiFetch<{
          course: unknown;
          syncedPlans?: Array<{ id: string; name: string; isActive: boolean }>;
        }>('/api/admin/courses', {
          method: 'POST',
          body: JSON.stringify(modalPayload),
        });
        onNotify('success', `Class course configured successfully.${formatSyncedPlansNotice(res?.syncedPlans)}`);
      } else {
        const res = await apiFetch<{
          course: unknown;
          syncedPlans?: Array<{ id: string; name: string; isActive: boolean }>;
        }>(`/api/admin/courses/${modalPayload.id}`, {
          method: 'PATCH',
          body: JSON.stringify(modalPayload),
        });
        onNotify('success', `Class course updated successfully.${formatSyncedPlansNotice(res?.syncedPlans)}`);
      }
      await onRefreshTree();
      setModalType(null);
    } catch (err: any) {
      onNotify('error', err?.message || 'Failed to save class course.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsBusy(true);
      if (modalType === 'add_chapter') {
        await apiFetch('/api/admin/chapters', {
          method: 'POST',
          body: JSON.stringify({ ...modalPayload, courseId: selectedCourseId }),
        });
        onNotify('success', 'Chapter created successfully.');
      } else {
        await apiFetch(`/api/admin/chapters/${modalPayload.id}`, {
          method: 'PATCH',
          body: JSON.stringify(modalPayload),
        });
        onNotify('success', 'Chapter updated successfully.');
      }
      await onRefreshTree();
      setModalType(null);
    } catch (err: any) {
      onNotify('error', err?.message || 'Failed to save chapter.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveSubtopic = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsBusy(true);
      if (modalType === 'add_subtopic') {
        await apiFetch('/api/admin/subtopics', {
          method: 'POST',
          body: JSON.stringify({ ...modalPayload, chapterId: selectedChapterId }),
        });
        onNotify('success', 'Subtopic created successfully.');
      } else {
        await apiFetch(`/api/admin/subtopics/${modalPayload.id}`, {
          method: 'PATCH',
          body: JSON.stringify(modalPayload),
        });
        onNotify('success', 'Subtopic updated successfully.');
      }
      await onRefreshTree();
      setModalType(null);
    } catch (err: any) {
      onNotify('error', err?.message || 'Failed to save subtopic.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsBusy(true);
      if (modalType === 'add_video') {
        await apiFetch('/api/admin/videos', {
          method: 'POST',
          body: JSON.stringify({
            ...modalPayload,
            chapterId: selectedChapterId,
            subtopicId: selectedSubtopicId,
          }),
        });
        onNotify('success', 'Video lesson added successfully.');
      } else {
        await apiFetch(`/api/admin/videos/${modalPayload.id}`, {
          method: 'PATCH',
          body: JSON.stringify(modalPayload),
        });
        onNotify('success', 'Video lesson updated successfully.');
      }
      await onRefreshTree();
      setModalType(null);
    } catch (err: any) {
      onNotify('error', err?.message || 'Failed to save video lesson.');
    } finally {
      setIsBusy(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Card styles and shared UI tokens
  // ---------------------------------------------------------------------------
  const cardBorderCls =
    'rounded-2xl border border-white/10 bg-[#121420]/80 p-5 backdrop-blur-md transition-all duration-200 hover:border-pink-500/40 hover:shadow-lg hover:shadow-pink-500/5';
  const inputCls =
    'w-full rounded-xl border border-white/10 bg-[#0B0D14] px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:border-pink-500 focus:outline-none';

  return (
    <div className="space-y-6">
      {/* ----------------------------------------------------------------------- */}
      {/* Top Banner & Breadcrumb Navigation Bar                                   */}
      {/* ----------------------------------------------------------------------- */}
      <div className="rounded-[28px] border border-pink-500/25 bg-gradient-to-br from-[#1C1628] via-[#141724] to-[#111320] p-6 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-pink-500/10 px-3 py-1 text-[11px] font-bold tracking-wide text-pink-400 border border-pink-500/20">
                <Sparkles className="h-3 w-3" />
                Vees Square Course Architecture
              </span>
              <span className="text-xs text-slate-400">· 5-Level Hierarchy</span>
            </div>
            <h1 className="font-display text-2xl font-black text-white mt-2">
              Hierarchical Course Management
            </h1>
            <p className="text-xs text-slate-300 mt-1 max-w-2xl">
              Manage complete educational offerings systematically: Curricula → Classes 1–10 → Chapters → Subtopics → Learning Videos.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void onRefreshTree()}
              disabled={isBusy}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:bg-white/10 transition-colors cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} />
              Refresh Tree
            </button>
            {onOpenSinglePageCreator && (
              <button
                type="button"
                onClick={() => onOpenSinglePageCreator(selectedSubtopicId || undefined, selectedChapterId || undefined, activeCourse?.classId)}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-pink-500/20 hover:from-pink-600 hover:to-rose-700 transition-all cursor-pointer"
              >
                <Video className="h-4 w-4" />
                Open Interactive Studio
              </button>
            )}
          </div>
        </div>

        {/* Dynamic Breadcrumbs Bar */}
        <nav aria-label="Course hierarchy breadcrumb" className="mt-5 pt-4 border-t border-white/10 flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={jumpToCurricula}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
              !selectedCurriculumId
                ? 'bg-pink-500/20 text-pink-300 border border-pink-500/30'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <GraduationCap className="h-3.5 w-3.5" />
            Curricula
          </button>

          {activeCurriculum && (
            <>
              <ChevronRight className="h-3.5 w-3.5 text-slate-500" />
              <button
                type="button"
                onClick={jumpToClasses}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                  selectedCurriculumId && !selectedCourseId
                    ? 'bg-pink-500/20 text-pink-300 border border-pink-500/30'
                    : 'text-slate-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                {activeCurriculum.code} ({activeCurriculum.name})
              </button>
            </>
          )}

          {activeCourse && (
            <>
              <ChevronRight className="h-3.5 w-3.5 text-slate-500" />
              <button
                type="button"
                onClick={jumpToChapters}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                  selectedCourseId && !selectedChapterId
                    ? 'bg-pink-500/20 text-pink-300 border border-pink-500/30'
                    : 'text-slate-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                {activeCourse.title}
              </button>
            </>
          )}

          {activeChapter && (
            <>
              <ChevronRight className="h-3.5 w-3.5 text-slate-500" />
              <button
                type="button"
                onClick={jumpToSubtopics}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                  selectedChapterId && !selectedSubtopicId
                    ? 'bg-pink-500/20 text-pink-300 border border-pink-500/30'
                    : 'text-slate-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <Folder className="h-3.5 w-3.5" />
                {activeChapter.title}
              </button>
            </>
          )}

          {activeSubtopic && (
            <>
              <ChevronRight className="h-3.5 w-3.5 text-slate-500" />
              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-semibold bg-pink-500/20 text-pink-300 border border-pink-500/30">
                <Film className="h-3.5 w-3.5" />
                {activeSubtopic.title}
              </span>
            </>
          )}
        </nav>
      </div>

      {/* ----------------------------------------------------------------------- */}
      {/* Search & Status Filter Bar                                              */}
      {/* ----------------------------------------------------------------------- */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#121420]/60 p-3.5">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${
              !selectedCurriculumId
                ? 'curricula (CBSE, Kerala, ICSE)...'
                : !selectedCourseId
                ? 'classes (Class 1 to 10)...'
                : !selectedChapterId
                ? 'chapters...'
                : !selectedSubtopicId
                ? 'subtopics...'
                : 'video lessons...'
            }`}
            className="w-full rounded-xl border border-white/10 bg-[#0B0D14] pl-9 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:border-pink-500 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-2.5 text-slate-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-xl border border-white/10 bg-[#0B0D14] p-1 text-[11px] font-semibold text-slate-300">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                statusFilter === 'all' ? 'bg-pink-500 text-white font-bold' : 'hover:text-white'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('published')}
              className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                statusFilter === 'published' ? 'bg-pink-500 text-white font-bold' : 'hover:text-white'
              }`}
            >
              Public
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('draft')}
              className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                statusFilter === 'draft' ? 'bg-pink-500 text-white font-bold' : 'hover:text-white'
              }`}
            >
              Private
            </button>
          </div>
        </div>
      </div>

      {/* ----------------------------------------------------------------------- */}
      {/* LEVEL 1: CURRICULA VIEW                                                 */}
      {/* ----------------------------------------------------------------------- */}
      {!selectedCurriculumId && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <GraduationCap className="h-5 w-5 text-pink-400" />
                Level 1: Curriculum Management
              </h2>
              <p className="text-xs text-slate-400">
                Select a curriculum to view its classes (1 to 10), or add and manage curricula.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setModalPayload({ code: '', name: '', description: '', isActive: true });
                setModalType('add_curriculum');
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-pink-500 px-4 py-2 text-xs font-bold text-white hover:bg-pink-600 transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add Curriculum
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tree.curricula
              .filter((c) => {
                const q = searchQuery.toLowerCase();
                const matchSearch = c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q);
                const matchStatus =
                  statusFilter === 'all'
                    ? true
                    : statusFilter === 'published'
                    ? c.isActive !== false
                    : c.isActive === false;
                return matchSearch && matchStatus;
              })
              .map((curr) => {
                const stats = countCurriculumStats(curr.id, tree.courses, tree.chapters, tree.lessons);
                const isCurrPublic = curr.isActive !== false;
                return (
                  <div
                    key={curr.id}
                    className={`${cardBorderCls} group relative flex flex-col justify-between ${
                      !isCurrPublic ? 'border-amber-500/30 bg-[#14141F]/90' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-lg bg-pink-500/15 border border-pink-500/30 px-2.5 py-1 text-xs font-black tracking-wider text-pink-400">
                            {curr.code}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                              isCurrPublic
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            }`}
                          >
                            {isCurrPublic ? <Globe className="h-2.5 w-2.5" /> : <Lock className="h-2.5 w-2.5" />}
                            {isCurrPublic ? 'Public' : 'Private'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            aria-label={`Set ${curr.name} to ${isCurrPublic ? 'Private' : 'Public'}`}
                            title={isCurrPublic ? 'Make Private (also hides linked class plans)' : 'Make Public'}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleToggleCurriculumVisibility(curr);
                            }}
                            className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                              isCurrPublic
                                ? 'border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                            }`}
                          >
                            {isCurrPublic ? 'Make Private' : 'Make Public'}
                          </button>
                          <button
                            type="button"
                            title="Edit Curriculum"
                            aria-label={`Edit ${curr.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setModalPayload({
                                id: curr.id,
                                code: curr.code,
                                name: curr.name,
                                description: curr.description || '',
                                isActive: curr.isActive !== false,
                              });
                              setModalType('edit_curriculum');
                            }}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Delete Curriculum"
                            aria-label={`Delete ${curr.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              promptSafeDelete('curriculum', curr.id, curr.name);
                            }}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-400 transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <h3 className="font-display text-base font-bold text-white mt-3 group-hover:text-pink-300 transition-colors">
                        {curr.name}
                      </h3>
                      <p className="text-xs text-slate-400 mt-1 line-clamp-2">
                        {curr.description || 'Standard academic curriculum with interactive lessons.'}
                      </p>
                    </div>

                    <div className="mt-5 pt-3.5 border-t border-white/10 flex items-center justify-between">
                      <div className="flex items-center gap-3 text-[11px] text-slate-400">
                        <span>
                          <strong className="text-white font-bold">{stats.classCount}</strong> Classes
                        </span>
                        <span>·</span>
                        <span>
                          <strong className="text-white font-bold">{stats.chapterCount}</strong> Chapters
                        </span>
                        <span>·</span>
                        <span>
                          <strong className="text-white font-bold">{stats.lessonCount}</strong> Videos
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCurriculumId(curr.id);
                          setSearchQuery('');
                        }}
                        className="inline-flex items-center gap-1 text-xs font-bold text-pink-400 hover:text-pink-300 transition-colors cursor-pointer"
                      >
                        View Classes
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* ----------------------------------------------------------------------- */}
      {/* LEVEL 2: CLASS MANAGEMENT                                               */}
      {/* ----------------------------------------------------------------------- */}
      {selectedCurriculumId && !selectedCourseId && activeCurriculum && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Layers className="h-5 w-5 text-pink-400" />
                Level 2: Class Management ({activeCurriculum.code})
              </h2>
              <p className="text-xs text-slate-400">
                Classes 1 to 10 for {activeCurriculum.name}. Click a class to manage its chapters.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const defaultSubject = tree.subjects[0]?.id || '';
                const defaultClass = tree.classes[0]?.id || '';
                setModalPayload({
                  curriculumId: activeCurriculum.id,
                  classId: defaultClass,
                  subjectId: defaultSubject,
                  title: `${activeCurriculum.code} · Class 6 Mathematics`,
                  description: 'Interactive concept explorer and problem solving video lessons.',
                  thumbnailUrl: SAMPLE_THUMBNAILS[0].url,
                  isPublished: true,
                  isFreeDemo: false,
                });
                setModalType('add_course');
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-pink-500 px-4 py-2 text-xs font-bold text-white hover:bg-pink-600 transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Configure Class Course
            </button>
          </div>

          {activeCurriculum.isActive === false && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex items-center gap-2.5">
              <Lock className="h-4 w-4 shrink-0 text-amber-300" />
              <span>
                <strong>{activeCurriculum.name}</strong> is currently set to <strong>Private</strong>. All classes and linked subscription plans under it stay hidden from students until the curriculum is made Public.
              </span>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tree.classes
              .slice()
              .sort((a, b) => a.gradeNumber - b.gradeNumber)
              .filter((cls) => {
                const q = searchQuery.toLowerCase();
                const course = tree.courses.find(
                  (c) => c.curriculumId === activeCurriculum.id && c.classId === cls.id
                );
                const matchSearch =
                  cls.name.toLowerCase().includes(q) ||
                  (course && course.title.toLowerCase().includes(q));
                const matchStatus =
                  statusFilter === 'all'
                    ? true
                    : statusFilter === 'published'
                    ? course && course.isPublished
                    : !course || !course.isPublished;
                return matchSearch && matchStatus;
              })
              .map((cls) => {
                const course = tree.courses.find(
                  (c) => c.curriculumId === activeCurriculum.id && c.classId === cls.id
                );
                const stats = course
                  ? countCourseStats(course.id, tree.chapters, tree.subtopics, tree.lessons)
                  : { chapterCount: 0, subtopicCount: 0, lessonCount: 0 };
                const vis = course
                  ? resolveHierarchyVisibility({ curriculum: activeCurriculum, course })
                  : null;

                return (
                  <div
                    key={cls.id}
                    className={`${cardBorderCls} flex flex-col justify-between ${
                      !course
                        ? 'border-dashed opacity-75'
                        : !course.isPublished
                        ? 'border-amber-500/30 bg-[#14141F]/90'
                        : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="rounded-lg bg-pink-500/20 px-2.5 py-1 text-xs font-black text-pink-300 border border-pink-500/30">
                            {cls.name}
                          </span>
                          <span className="rounded-md bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-slate-300 capitalize">
                            {cls.ageBand || 'standard'}
                          </span>
                        </div>

                        {course && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              aria-label={`Set ${cls.name} (${course.title}) to ${course.isPublished ? 'Private' : 'Public'}`}
                              title={
                                course.isPublished
                                  ? 'Make Class Private (syncs Class Plan to Private)'
                                  : 'Make Class Public (syncs Class Plan to Public)'
                              }
                              onClick={() => void handleToggleCourseVisibility(course, cls.name)}
                              className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                                course.isPublished
                                  ? 'border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                                  : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                              }`}
                            >
                              {course.isPublished ? 'Make Private' : 'Make Public'}
                            </button>
                            <button
                              type="button"
                              title="Edit Class Course"
                              aria-label={`Edit ${course.title}`}
                              onClick={() => {
                                setModalPayload({
                                  id: course.id,
                                  title: course.title,
                                  description: course.description || '',
                                  thumbnailUrl: course.thumbnailUrl || SAMPLE_THUMBNAILS[0].url,
                                  isPublished: course.isPublished,
                                  isFreeDemo: Boolean(course.isFreeDemo),
                                });
                                setModalType('edit_course');
                              }}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Delete Class Course"
                              aria-label={`Delete ${course.title}`}
                              onClick={() => promptSafeDelete('course', course.id, course.title)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-400 transition-colors cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {course ? (
                        <>
                          <h3 className="font-display text-base font-bold text-white mt-3">
                            {course.title}
                          </h3>
                          <p className="text-xs text-slate-400 mt-1 line-clamp-2">
                            {course.description || 'Full class syllabus with chapters and interactive video lessons.'}
                          </p>
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                                vis?.effectivelyPublic
                                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                                  : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                              }`}
                            >
                              {vis?.effectivelyPublic ? (
                                <Globe className="h-2.5 w-2.5" />
                              ) : (
                                <Lock className="h-2.5 w-2.5" />
                              )}
                              {vis?.effectivelyPublic
                                ? 'Public · Plan Active'
                                : course.isPublished
                                ? 'Private (Curriculum Private)'
                                : 'Private · Plan Private'}
                            </span>
                            {course.isFreeDemo && (
                              <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-[10px] font-bold text-cyan-300 border border-cyan-500/30">
                                Free Demo
                              </span>
                            )}
                          </div>
                        </>
                      ) : (
                        <div className="mt-4 py-3 text-center">
                          <p className="text-xs text-slate-400 italic">No course configured for {cls.name} yet.</p>
                          <button
                            type="button"
                            onClick={() => {
                              const defaultSubject = tree.subjects[0]?.id || '';
                              setModalPayload({
                                curriculumId: activeCurriculum.id,
                                classId: cls.id,
                                subjectId: defaultSubject,
                                title: `${activeCurriculum.code} · ${cls.name} Mathematics`,
                                description: `Interactive mathematics curriculum for ${cls.name}.`,
                                thumbnailUrl: SAMPLE_THUMBNAILS[0].url,
                                isPublished: true,
                                isFreeDemo: false,
                              });
                              setModalType('add_course');
                            }}
                            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-pink-500/30 bg-pink-500/10 px-3 py-1.5 text-xs font-bold text-pink-300 hover:bg-pink-500/20 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Set Up {cls.name} Course
                          </button>
                        </div>
                      )}
                    </div>

                    {course && (
                      <div className="mt-5 pt-3.5 border-t border-white/10 flex items-center justify-between">
                        <div className="flex items-center gap-3 text-[11px] text-slate-400">
                          <span>
                            <strong className="text-white font-bold">{stats.chapterCount}</strong> Chapters
                          </span>
                          <span>·</span>
                          <span>
                            <strong className="text-white font-bold">{stats.lessonCount}</strong> Videos
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCourseId(course.id);
                            setSearchQuery('');
                          }}
                          className="inline-flex items-center gap-1 text-xs font-bold text-pink-400 hover:text-pink-300 transition-colors cursor-pointer"
                        >
                          Open Chapters
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* ----------------------------------------------------------------------- */}
      {/* LEVEL 3: CHAPTER MANAGEMENT                                             */}
      {/* ----------------------------------------------------------------------- */}
      {selectedCourseId && !selectedChapterId && activeCourse && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-pink-400" />
                Level 3: Chapter Management ({activeCourse.title})
              </h2>
              <p className="text-xs text-slate-400">
                Organize chapters, syllabus modules, and topic ordering. Click a chapter to manage subtopics.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const existing = tree.chapters.filter((ch) => ch.courseId === activeCourse.id);
                setModalPayload({
                  title: `Chapter ${existing.length + 1}: `,
                  description: 'Comprehensive concepts and visual demonstrations.',
                  thumbnailUrl: SAMPLE_THUMBNAILS[0].url,
                  sortOrder: existing.length + 1,
                  isPublished: true,
                });
                setModalType('add_chapter');
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-pink-500 px-4 py-2 text-xs font-bold text-white hover:bg-pink-600 transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add Chapter
            </button>
          </div>

          {(activeCurriculum?.isActive === false || !activeCourse.isPublished) && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex items-center gap-2.5">
              <Lock className="h-4 w-4 shrink-0 text-amber-300" />
              <span>
                {activeCurriculum?.isActive === false
                  ? `Parent curriculum "${activeCurriculum.name}" is Private.`
                  : `Class course "${activeCourse.title}" is Private.`}{' '}
                Chapters inside remain hidden from students until parent levels are Public.
              </span>
            </div>
          )}

          {(() => {
            const courseChapters = tree.chapters
              .filter((ch) => ch.courseId === activeCourse.id)
              .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
              .filter((ch) => {
                const q = searchQuery.toLowerCase();
                const matchSearch = ch.title.toLowerCase().includes(q) || (ch.description && ch.description.toLowerCase().includes(q));
                const matchStatus =
                  statusFilter === 'all'
                    ? true
                    : statusFilter === 'published'
                    ? ch.isPublished !== false
                    : ch.isPublished === false;
                return matchSearch && matchStatus;
              });

            if (courseChapters.length === 0) {
              return (
                <div className="rounded-2xl border border-dashed border-white/15 p-12 text-center">
                  <BookOpen className="mx-auto h-10 w-10 text-slate-500" />
                  <h3 className="font-display text-base font-bold text-white mt-3">No Chapters Found</h3>
                  <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                    There are no chapters created for this class course yet. Add the first chapter to structure your curriculum!
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setModalPayload({
                        title: 'Chapter 1: Foundations',
                        description: 'Core concepts and interactive practice.',
                        thumbnailUrl: SAMPLE_THUMBNAILS[0].url,
                        sortOrder: 1,
                        isPublished: true,
                      });
                      setModalType('add_chapter');
                    }}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-pink-500 px-4 py-2 text-xs font-bold text-white hover:bg-pink-600 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    Add First Chapter
                  </button>
                </div>
              );
            }

            return (
              <div className="space-y-3">
                {courseChapters.map((ch, index) => {
                  const stats = countChapterStats(ch.id, tree.subtopics, tree.lessons);
                  const isChPublic = ch.isPublished !== false;
                  const vis = resolveHierarchyVisibility({
                    curriculum: activeCurriculum,
                    course: activeCourse,
                    chapter: ch,
                  });
                  return (
                    <div
                      key={ch.id}
                      className={`rounded-2xl border bg-[#121420]/80 p-4 backdrop-blur-md transition-all hover:border-pink-500/40 flex flex-wrap items-center justify-between gap-4 ${
                        isChPublic ? 'border-white/10' : 'border-amber-500/30'
                      }`}
                    >
                      <div className="flex items-center gap-4 min-w-[280px] flex-1">
                        {/* Chapter Thumbnail */}
                        <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-xl bg-slate-900 border border-white/10">
                          <img
                            src={ch.thumbnailUrl || SAMPLE_THUMBNAILS[0].url}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-black text-pink-300">
                            #{ch.sortOrder || index + 1}
                          </span>
                        </div>

                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-sm font-bold text-white">{ch.title}</h3>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                                vis.effectivelyPublic
                                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                                  : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                              }`}
                            >
                              {vis.effectivelyPublic ? (
                                <Globe className="h-2.5 w-2.5" />
                              ) : (
                                <Lock className="h-2.5 w-2.5" />
                              )}
                              {vis.effectivelyPublic
                                ? 'Public'
                                : isChPublic
                                ? `Private (${vis.blockedBy} Private)`
                                : 'Private'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 mt-0.5 line-clamp-1">
                            {ch.description || 'Concepts and practice.'}
                          </p>
                          <div className="flex items-center gap-3 text-[11px] text-slate-400 mt-1.5">
                            <span>
                              <strong className="text-white font-bold">{stats.subtopicCount}</strong> Subtopics
                            </span>
                            <span>·</span>
                            <span>
                              <strong className="text-white font-bold">{stats.lessonCount}</strong> Video Lessons
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          aria-label={`Set ${ch.title} to ${isChPublic ? 'Private' : 'Public'}`}
                          onClick={() => void handleToggleChapterVisibility(ch)}
                          className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                            isChPublic
                              ? 'border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                          }`}
                        >
                          {isChPublic ? 'Make Private' : 'Make Public'}
                        </button>

                        {/* Reordering Controls */}
                        <div className="flex items-center rounded-lg border border-white/10 bg-[#0B0D14] p-0.5">
                          <button
                            type="button"
                            title="Move Up"
                            disabled={index === 0 || isBusy}
                            onClick={() => handleReorder('chapters', courseChapters, index, 'up')}
                            className="rounded p-1 text-slate-400 hover:text-white disabled:opacity-25 transition-colors cursor-pointer"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Move Down"
                            disabled={index === courseChapters.length - 1 || isBusy}
                            onClick={() => handleReorder('chapters', courseChapters, index, 'down')}
                            className="rounded p-1 text-slate-400 hover:text-white disabled:opacity-25 transition-colors cursor-pointer"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {/* Edit Button */}
                        <button
                          type="button"
                          title="Edit Chapter"
                          aria-label={`Edit ${ch.title}`}
                          onClick={() => {
                            setModalPayload({
                              id: ch.id,
                              title: ch.title,
                              description: ch.description || '',
                              thumbnailUrl: ch.thumbnailUrl || SAMPLE_THUMBNAILS[0].url,
                              isPublished: ch.isPublished !== false,
                              sortOrder: ch.sortOrder || index + 1,
                            });
                            setModalType('edit_chapter');
                          }}
                          className="rounded-lg border border-white/10 bg-white/5 p-2 text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>

                        {/* Delete Button */}
                        <button
                          type="button"
                          title="Delete Chapter"
                          aria-label={`Delete ${ch.title}`}
                          onClick={() => promptSafeDelete('chapter', ch.id, ch.title)}
                          className="rounded-lg border border-white/10 bg-white/5 p-2 text-slate-300 hover:bg-rose-500/20 hover:text-rose-400 transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>

                        {/* Open Subtopics */}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedChapterId(ch.id);
                            setSearchQuery('');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-pink-500/15 border border-pink-500/30 px-3.5 py-2 text-xs font-bold text-pink-300 hover:bg-pink-500/25 transition-all cursor-pointer"
                        >
                          Manage Subtopics
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      )}

      {/* ----------------------------------------------------------------------- */}
      {/* LEVEL 4: SUBTOPIC MANAGEMENT                                            */}
      {/* ----------------------------------------------------------------------- */}
      {selectedChapterId && !selectedSubtopicId && activeChapter && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Folder className="h-5 w-5 text-pink-400" />
                Level 4: Subtopic Management ({activeChapter.title})
              </h2>
              <p className="text-xs text-slate-400">
                Break down chapter into bite-sized subtopics. Click a subtopic to manage videos and lessons.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const existing = tree.subtopics.filter((s) => s.chapterId === activeChapter.id);
                setModalPayload({
                  title: `Subtopic ${existing.length + 1}: `,
                  description: 'Focused learning breakdown and conceptual foundation.',
                  sortOrder: existing.length + 1,
                  isPublished: true,
                });
                setModalType('add_subtopic');
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-pink-500 px-4 py-2 text-xs font-bold text-white hover:bg-pink-600 transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add Subtopic
            </button>
          </div>

          {(() => {
            const parentVis = resolveHierarchyVisibility({
              curriculum: activeCurriculum,
              course: activeCourse,
              chapter: activeChapter,
            });
            return !parentVis.effectivelyPublic ? (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex items-center gap-2.5">
                <Lock className="h-4 w-4 shrink-0 text-amber-300" />
                <span>
                  A parent level ({parentVis.blockedBy}) is currently <strong>Private</strong>. Subtopics under this chapter stay hidden from students until parent levels are Public.
                </span>
              </div>
            ) : null;
          })()}

          {(() => {
            const chapterSubtopics = tree.subtopics
              .filter((s) => s.chapterId === activeChapter.id)
              .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
              .filter((s) => {
                const q = searchQuery.toLowerCase();
                const matchSearch = s.title.toLowerCase().includes(q) || (s.description && s.description.toLowerCase().includes(q));
                const matchStatus =
                  statusFilter === 'all'
                    ? true
                    : statusFilter === 'published'
                    ? s.isPublished !== false
                    : s.isPublished === false;
                return matchSearch && matchStatus;
              });

            if (chapterSubtopics.length === 0) {
              return (
                <div className="rounded-2xl border border-dashed border-white/15 p-12 text-center">
                  <FolderPlus className="mx-auto h-10 w-10 text-slate-500" />
                  <h3 className="font-display text-base font-bold text-white mt-3">No Subtopics Found</h3>
                  <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                    Add subtopics under &ldquo;{activeChapter.title}&rdquo; to attach structured video lessons.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setModalPayload({
                        title: 'Subtopic 1: Core Fundamentals',
                        description: 'Foundational concepts and principles.',
                        sortOrder: 1,
                        isPublished: true,
                      });
                      setModalType('add_subtopic');
                    }}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-pink-500 px-4 py-2 text-xs font-bold text-white hover:bg-pink-600 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    Add First Subtopic
                  </button>
                </div>
              );
            }

            return (
              <div className="grid gap-3 sm:grid-cols-2">
                {chapterSubtopics.map((sub, index) => {
                  const stats = countSubtopicStats(sub.id, tree.lessons, tree.videos);
                  const isSubPublic = sub.isPublished !== false;
                  const vis = resolveHierarchyVisibility({
                    curriculum: activeCurriculum,
                    course: activeCourse,
                    chapter: activeChapter,
                    subtopic: sub,
                  });
                  return (
                    <div
                      key={sub.id}
                      className={`${cardBorderCls} flex flex-col justify-between ${
                        !isSubPublic ? 'border-amber-500/30 bg-[#14141F]/90' : ''
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-lg bg-pink-500/20 px-2 py-0.5 text-xs font-black text-pink-300 border border-pink-500/30">
                              #{sub.sortOrder || index + 1}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                                vis.effectivelyPublic
                                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                                  : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                              }`}
                            >
                              {vis.effectivelyPublic ? (
                                <Globe className="h-2.5 w-2.5" />
                              ) : (
                                <Lock className="h-2.5 w-2.5" />
                              )}
                              {vis.effectivelyPublic
                                ? 'Public'
                                : isSubPublic
                                ? `Private (${vis.blockedBy} Private)`
                                : 'Private'}
                            </span>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              aria-label={`Set ${sub.title} to ${isSubPublic ? 'Private' : 'Public'}`}
                              onClick={() => void handleToggleSubtopicVisibility(sub)}
                              className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                                isSubPublic
                                  ? 'border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                                  : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                              }`}
                            >
                              {isSubPublic ? 'Make Private' : 'Make Public'}
                            </button>

                            {/* Reordering */}
                            <div className="flex items-center rounded-lg border border-white/10 bg-[#0B0D14] p-0.5">
                              <button
                                type="button"
                                title="Move Up"
                                disabled={index === 0 || isBusy}
                                onClick={() => handleReorder('subtopics', chapterSubtopics, index, 'up')}
                                className="rounded p-1 text-slate-400 hover:text-white disabled:opacity-25 cursor-pointer"
                              >
                                <ArrowUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                title="Move Down"
                                disabled={index === chapterSubtopics.length - 1 || isBusy}
                                onClick={() => handleReorder('subtopics', chapterSubtopics, index, 'down')}
                                className="rounded p-1 text-slate-400 hover:text-white disabled:opacity-25 cursor-pointer"
                              >
                                <ArrowDown className="h-3 w-3" />
                              </button>
                            </div>

                            <button
                              type="button"
                              title="Edit Subtopic"
                              aria-label={`Edit ${sub.title}`}
                              onClick={() => {
                                setModalPayload({
                                  id: sub.id,
                                  title: sub.title,
                                  description: sub.description || '',
                                  sortOrder: sub.sortOrder || index + 1,
                                  isPublished: sub.isPublished !== false,
                                });
                                setModalType('edit_subtopic');
                              }}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Delete Subtopic"
                              aria-label={`Delete ${sub.title}`}
                              onClick={() => promptSafeDelete('subtopic', sub.id, sub.title)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <h3 className="font-display text-sm font-bold text-white mt-2.5">
                          {sub.title}
                        </h3>
                        <p className="text-xs text-slate-400 mt-1 line-clamp-2">
                          {sub.description || 'Concepts, practice exercises, and videos.'}
                        </p>
                      </div>

                      <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between">
                        <span className="text-xs text-slate-400">
                          <strong className="text-white font-bold">{stats.videoCount}</strong> Videos
                        </span>

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSubtopicId(sub.id);
                            setSearchQuery('');
                          }}
                          className="inline-flex items-center gap-1 text-xs font-bold text-pink-400 hover:text-pink-300 cursor-pointer"
                        >
                          Manage Videos
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      )}

      {/* ----------------------------------------------------------------------- */}
      {/* LEVEL 5: VIDEO MANAGEMENT                                               */}
      {/* ----------------------------------------------------------------------- */}
      {selectedSubtopicId && activeSubtopic && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Film className="h-5 w-5 text-pink-400" />
                Level 5: Video Management ({activeSubtopic.title})
              </h2>
              <p className="text-xs text-slate-400">
                Manage learning videos, hosting providers, previews, thumbnails, and interactive checkpoints.
              </p>
            </div>

            <div className="flex items-center gap-2">
              {onOpenSinglePageCreator && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenSinglePageCreator(activeSubtopic.id, selectedChapterId || undefined, activeCourse?.classId)
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-pink-500/30 bg-pink-500/10 px-3.5 py-2 text-xs font-bold text-pink-300 hover:bg-pink-500/20 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Studio Creator
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const subtopicLessons = tree.lessons.filter((l) => l.subtopicId === activeSubtopic.id);
                  setModalPayload({
                    title: `Lesson ${subtopicLessons.length + 1}: `,
                    description: 'Interactive concept lesson with visual explanations.',
                    videoUrl: SAMPLE_VIDEOS[0].url,
                    provider: 'html5_local',
                    thumbnailUrl: SAMPLE_THUMBNAILS[0].url,
                    durationSeconds: 45,
                    isFreePreview: false,
                    isPublished: true,
                    sortOrder: subtopicLessons.length + 1,
                  });
                  setModalType('add_video');
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-pink-500 px-4 py-2 text-xs font-bold text-white hover:bg-pink-600 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Add Video
              </button>
            </div>
          </div>

          {(() => {
            const parentVis = resolveHierarchyVisibility({
              curriculum: activeCurriculum,
              course: activeCourse,
              chapter: activeChapter,
              subtopic: activeSubtopic,
            });
            return !parentVis.effectivelyPublic ? (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex items-center gap-2.5">
                <Lock className="h-4 w-4 shrink-0 text-amber-300" />
                <span>
                  A parent level ({parentVis.blockedBy}) is currently <strong>Private</strong>. Videos in this subtopic stay hidden from students until parent levels are Public.
                </span>
              </div>
            ) : null;
          })()}

          {(() => {
            const subtopicLessons = tree.lessons.filter((l) => l.subtopicId === activeSubtopic.id);
            const lessonIds = new Set(subtopicLessons.map((l) => l.id));
            const subtopicVideos = tree.videos
              .filter((v) => lessonIds.has(v.lessonId))
              .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
              .filter((v) => {
                const q = searchQuery.toLowerCase();
                const matchSearch =
                  v.title.toLowerCase().includes(q) ||
                  (v.description && v.description.toLowerCase().includes(q)) ||
                  v.videoUrl.toLowerCase().includes(q);
                const matchStatus =
                  statusFilter === 'all'
                    ? true
                    : statusFilter === 'published'
                    ? v.isPublished !== false
                    : v.isPublished === false;
                return matchSearch && matchStatus;
              });

            if (subtopicVideos.length === 0) {
              return (
                <div className="rounded-2xl border border-dashed border-white/15 p-12 text-center">
                  <Film className="mx-auto h-10 w-10 text-slate-500" />
                  <h3 className="font-display text-base font-bold text-white mt-3">No Videos in this Subtopic</h3>
                  <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                    Add learning materials and video lectures to &ldquo;{activeSubtopic.title}&rdquo;.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setModalPayload({
                        title: 'Lesson 1: Introduction to Concepts',
                        description: 'Foundational video walkthrough.',
                        videoUrl: SAMPLE_VIDEOS[0].url,
                        provider: 'html5_local',
                        thumbnailUrl: SAMPLE_THUMBNAILS[0].url,
                        durationSeconds: 45,
                        isFreePreview: true,
                        isPublished: true,
                        sortOrder: 1,
                      });
                      setModalType('add_video');
                    }}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-pink-500 px-4 py-2 text-xs font-bold text-white hover:bg-pink-600 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    Add First Video
                  </button>
                </div>
              );
            }

            return (
              <div className="space-y-3">
                {subtopicVideos.map((vid, index) => {
                  const parentLesson = tree.lessons.find((l) => l.id === vid.lessonId);
                  const linkedInteractions = (tree.interactions || []).filter((i) => i.lessonId === vid.lessonId);
                  const isVidPublic = vid.isPublished !== false;
                  const vis = resolveHierarchyVisibility({
                    curriculum: activeCurriculum,
                    course: activeCourse,
                    chapter: activeChapter,
                    subtopic: activeSubtopic,
                    lesson: parentLesson,
                    video: vid,
                  });

                  return (
                    <div
                      key={vid.id}
                      className={`rounded-2xl border bg-[#121420]/80 p-4 backdrop-blur-md transition-all hover:border-pink-500/40 flex flex-wrap items-center justify-between gap-4 ${
                        isVidPublic ? 'border-white/10' : 'border-amber-500/30'
                      }`}
                    >
                      <div className="flex items-center gap-4 min-w-[300px] flex-1">
                        {/* Video Thumbnail */}
                        <div className="relative h-20 w-32 shrink-0 overflow-hidden rounded-xl bg-slate-900 border border-white/10">
                          <img
                            src={vid.thumbnailUrl || SAMPLE_THUMBNAILS[0].url}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-mono font-bold text-white">
                            {formatSeconds(vid.durationSeconds || 45)}
                          </span>
                          <span className="absolute top-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-black text-pink-300">
                            #{vid.sortOrder || index + 1}
                          </span>
                        </div>

                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-sm font-bold text-white">{vid.title}</h3>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                                vis.effectivelyPublic
                                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                                  : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                              }`}
                            >
                              {vis.effectivelyPublic ? (
                                <Globe className="h-2.5 w-2.5" />
                              ) : (
                                <Lock className="h-2.5 w-2.5" />
                              )}
                              {vis.effectivelyPublic
                                ? 'Public'
                                : isVidPublic
                                ? `Private (${vis.blockedBy} Private)`
                                : 'Private'}
                            </span>
                            {vid.isFreeDemo && (
                              <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-[10px] font-bold text-cyan-300 border border-cyan-500/30">
                                Free Preview
                              </span>
                            )}
                            <span className="rounded-md bg-white/5 px-2 py-0.5 text-[10px] font-mono text-slate-300 uppercase">
                              {vid.provider || 'html5'}
                            </span>
                          </div>

                          <p className="text-xs text-slate-400 line-clamp-1">{vid.description || 'Lesson description.'}</p>

                          <div className="flex items-center gap-3 text-[11px] text-slate-400">
                            <span className="font-mono text-slate-400 truncate max-w-xs">{vid.videoUrl}</span>
                            {linkedInteractions.length > 0 && (
                              <span className="rounded bg-pink-500/20 px-2 py-0.5 text-[10px] font-bold text-pink-300">
                                {linkedInteractions.length} Quiz Checkpoints
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          aria-label={`Set ${vid.title} to ${isVidPublic ? 'Private' : 'Public'}`}
                          onClick={() => void handleToggleVideoVisibility(vid)}
                          className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                            isVidPublic
                              ? 'border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                          }`}
                        >
                          {isVidPublic ? 'Make Private' : 'Make Public'}
                        </button>

                        {/* Reordering */}
                        <div className="flex items-center rounded-lg border border-white/10 bg-[#0B0D14] p-0.5">
                          <button
                            type="button"
                            title="Move Up"
                            disabled={index === 0 || isBusy}
                            onClick={() => handleReorder('videos', subtopicVideos, index, 'up')}
                            className="rounded p-1 text-slate-400 hover:text-white disabled:opacity-25 cursor-pointer"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Move Down"
                            disabled={index === subtopicVideos.length - 1 || isBusy}
                            onClick={() => handleReorder('videos', subtopicVideos, index, 'down')}
                            className="rounded p-1 text-slate-400 hover:text-white disabled:opacity-25 cursor-pointer"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {/* Edit Button */}
                        <button
                          type="button"
                          title="Edit Video"
                          aria-label={`Edit ${vid.title}`}
                          onClick={() => {
                            setModalPayload({
                              id: vid.id,
                              title: vid.title,
                              description: vid.description || '',
                              videoUrl: vid.videoUrl,
                              provider: vid.provider || 'html5_local',
                              thumbnailUrl: vid.thumbnailUrl || SAMPLE_THUMBNAILS[0].url,
                              durationSeconds: vid.durationSeconds || 45,
                              isFreePreview: Boolean(vid.isFreeDemo || parentLesson?.isFreePreview),
                              isPublished: vid.isPublished !== false,
                              sortOrder: vid.sortOrder || index + 1,
                            });
                            setModalType('edit_video');
                          }}
                          className="rounded-lg border border-white/10 bg-white/5 p-2 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>

                        {/* Delete Button */}
                        <button
                          type="button"
                          title="Delete Video"
                          aria-label={`Delete ${vid.title}`}
                          onClick={() => promptSafeDelete('video', vid.id, vid.title)}
                          className="rounded-lg border border-white/10 bg-white/5 p-2 text-slate-300 hover:bg-rose-500/20 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>

                        {onOpenSinglePageCreator && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenSinglePageCreator(
                                activeSubtopic.id,
                                selectedChapterId || undefined,
                                activeCourse?.classId
                              )
                            }
                            title="Open interactive checkpoint creator"
                            className="inline-flex items-center gap-1 rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs font-bold text-white hover:bg-white/15 cursor-pointer"
                          >
                            <Play className="h-3.5 w-3.5 text-pink-400" />
                            Edit Interactivity
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      )}

      {/* ----------------------------------------------------------------------- */}
      {/* MODALS: CURRICULUM                                                      */}
      {/* ----------------------------------------------------------------------- */}
      {(modalType === 'add_curriculum' || modalType === 'edit_curriculum') && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveCurriculum}
            className="w-full max-w-md space-y-4 rounded-2xl border border-white/15 bg-[#121420] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">
                {modalType === 'add_curriculum' ? 'Add New Curriculum' : 'Edit Curriculum'}
              </h3>
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Curriculum Code (e.g. CBSE, KERALA, ICSE, CAMBRIDGE)
              </label>
              <input
                required
                disabled={modalType === 'edit_curriculum'}
                value={modalPayload.code || ''}
                onChange={(e) => setModalPayload({ ...modalPayload, code: e.target.value.toUpperCase() })}
                placeholder="CBSE"
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Curriculum Name</label>
              <input
                required
                value={modalPayload.name || ''}
                onChange={(e) => setModalPayload({ ...modalPayload, name: e.target.value })}
                placeholder="CBSE Mathematics Curriculum"
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Description</label>
              <textarea
                rows={2}
                value={modalPayload.description || ''}
                onChange={(e) => setModalPayload({ ...modalPayload, description: e.target.value })}
                placeholder="Official board curriculum with multimedia lessons."
                className={inputCls}
              />
            </div>

            <label className="flex items-start gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={modalPayload.isActive !== false}
                onChange={(e) => setModalPayload({ ...modalPayload, isActive: e.target.checked })}
                className="accent-pink-500 mt-0.5"
              />
              <span>
                <strong className="text-white">Public Curriculum</strong> (Uncheck to make Private — hides its classes and syncs linked class plans to Private)
              </span>
            </label>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="rounded-xl bg-pink-500 px-4 py-2 text-xs font-bold text-white hover:bg-pink-600 cursor-pointer"
              >
                {modalType === 'add_curriculum' ? 'Create Curriculum' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ----------------------------------------------------------------------- */}
      {/* MODALS: CLASS COURSE                                                    */}
      {/* ----------------------------------------------------------------------- */}
      {(modalType === 'add_course' || modalType === 'edit_course') && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveCourse}
            className="w-full max-w-lg space-y-4 rounded-2xl border border-white/15 bg-[#121420] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">
                {modalType === 'add_course' ? 'Configure Class Course' : 'Edit Class Course'}
              </h3>
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modalType === 'add_course' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Class Grade</label>
                  <select
                    value={modalPayload.classId}
                    onChange={(e) => setModalPayload({ ...modalPayload, classId: e.target.value })}
                    className="w-full rounded-xl border border-white/10 bg-[#0B0D14] px-3.5 py-2 text-xs text-white"
                  >
                    {tree.classes.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {cls.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Subject</label>
                  <select
                    value={modalPayload.subjectId}
                    onChange={(e) => setModalPayload({ ...modalPayload, subjectId: e.target.value })}
                    className="w-full rounded-xl border border-white/10 bg-[#0B0D14] px-3.5 py-2 text-xs text-white"
                  >
                    {tree.subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Course Title</label>
              <input
                required
                value={modalPayload.title || ''}
                onChange={(e) => setModalPayload({ ...modalPayload, title: e.target.value })}
                placeholder="Class 6 · Decimals Explorer"
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Description</label>
              <textarea
                rows={2}
                value={modalPayload.description || ''}
                onChange={(e) => setModalPayload({ ...modalPayload, description: e.target.value })}
                placeholder="Master concepts through interactive visual lessons."
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Thumbnail Preset / URL</label>
              <div className="grid grid-cols-2 gap-2 mb-2">
                {SAMPLE_THUMBNAILS.map((th) => (
                  <button
                    key={th.label}
                    type="button"
                    onClick={() => setModalPayload({ ...modalPayload, thumbnailUrl: th.url })}
                    className={`rounded-lg border px-2.5 py-1.5 text-left text-[11px] truncate cursor-pointer ${
                      modalPayload.thumbnailUrl === th.url
                        ? 'border-pink-500 bg-pink-500/20 text-white font-bold'
                        : 'border-white/10 bg-[#0B0D14] text-slate-400 hover:text-white'
                    }`}
                  >
                    {th.label}
                  </button>
                ))}
              </div>
              <input
                value={modalPayload.thumbnailUrl || ''}
                onChange={(e) => setModalPayload({ ...modalPayload, thumbnailUrl: e.target.value })}
                className={inputCls}
              />
            </div>

            <div className="flex flex-wrap items-start gap-6 pt-2">
              <label className="flex items-start gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={modalPayload.isPublished !== false}
                  onChange={(e) => setModalPayload({ ...modalPayload, isPublished: e.target.checked })}
                  className="accent-pink-500 mt-0.5"
                />
                <span>
                  <strong className="text-white">Public Class Course</strong> (Uncheck for Private — also sets linked Class Plan to Private)
                </span>
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(modalPayload.isFreeDemo)}
                  onChange={(e) => setModalPayload({ ...modalPayload, isFreeDemo: e.target.checked })}
                  className="accent-pink-500"
                />
                Allow Free Demo
              </label>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="rounded-xl bg-pink-500 px-4 py-2 text-xs font-bold text-white hover:bg-pink-600 cursor-pointer"
              >
                {modalType === 'add_course' ? 'Save & Publish Course' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ----------------------------------------------------------------------- */}
      {/* MODALS: CHAPTER                                                         */}
      {/* ----------------------------------------------------------------------- */}
      {(modalType === 'add_chapter' || modalType === 'edit_chapter') && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveChapter}
            className="w-full max-w-md space-y-4 rounded-2xl border border-white/15 bg-[#121420] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">
                {modalType === 'add_chapter' ? 'Add Chapter' : 'Edit Chapter'}
              </h3>
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Chapter Title</label>
              <input
                required
                value={modalPayload.title || ''}
                onChange={(e) => setModalPayload({ ...modalPayload, title: e.target.value })}
                placeholder="Chapter 1: Fractions & Decimals"
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Description</label>
              <textarea
                rows={2}
                value={modalPayload.description || ''}
                onChange={(e) => setModalPayload({ ...modalPayload, description: e.target.value })}
                placeholder="Understanding fractional parts and decimals."
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Thumbnail URL</label>
              <input
                value={modalPayload.thumbnailUrl || ''}
                onChange={(e) => setModalPayload({ ...modalPayload, thumbnailUrl: e.target.value })}
                className={inputCls}
              />
            </div>

            <div className="flex items-center gap-6">
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={modalPayload.isPublished !== false}
                  onChange={(e) => setModalPayload({ ...modalPayload, isPublished: e.target.checked })}
                  className="accent-pink-500"
                />
                Public Chapter (Uncheck for Private)
              </label>

              <div className="flex items-center gap-2 text-xs text-slate-300">
                <span>Order:</span>
                <input
                  type="number"
                  min="1"
                  value={modalPayload.sortOrder || 1}
                  onChange={(e) => setModalPayload({ ...modalPayload, sortOrder: parseInt(e.target.value) || 1 })}
                  className="w-16 rounded-lg border border-white/10 bg-[#0B0D14] px-2 py-1 text-white text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="rounded-xl bg-pink-500 px-4 py-2 text-xs font-bold text-white hover:bg-pink-600 cursor-pointer"
              >
                {modalType === 'add_chapter' ? 'Create Chapter' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ----------------------------------------------------------------------- */}
      {/* MODALS: SUBTOPIC                                                        */}
      {/* ----------------------------------------------------------------------- */}
      {(modalType === 'add_subtopic' || modalType === 'edit_subtopic') && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveSubtopic}
            className="w-full max-w-md space-y-4 rounded-2xl border border-white/15 bg-[#121420] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">
                {modalType === 'add_subtopic' ? 'Add Subtopic' : 'Edit Subtopic'}
              </h3>
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Subtopic Title</label>
              <input
                required
                value={modalPayload.title || ''}
                onChange={(e) => setModalPayload({ ...modalPayload, title: e.target.value })}
                placeholder="Subtopic 1: Multiplying Fractions"
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Description</label>
              <textarea
                rows={2}
                value={modalPayload.description || ''}
                onChange={(e) => setModalPayload({ ...modalPayload, description: e.target.value })}
                placeholder="Step-by-step arithmetic rules and visual bar models."
                className={inputCls}
              />
            </div>

            <div className="flex items-center gap-6">
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={modalPayload.isPublished !== false}
                  onChange={(e) => setModalPayload({ ...modalPayload, isPublished: e.target.checked })}
                  className="accent-pink-500"
                />
                Public Subtopic (Uncheck for Private)
              </label>

              <div className="flex items-center gap-2 text-xs text-slate-300">
                <span>Order:</span>
                <input
                  type="number"
                  min="1"
                  value={modalPayload.sortOrder || 1}
                  onChange={(e) => setModalPayload({ ...modalPayload, sortOrder: parseInt(e.target.value) || 1 })}
                  className="w-16 rounded-lg border border-white/10 bg-[#0B0D14] px-2 py-1 text-white text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="rounded-xl bg-pink-500 px-4 py-2 text-xs font-bold text-white hover:bg-pink-600 cursor-pointer"
              >
                {modalType === 'add_subtopic' ? 'Create Subtopic' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ----------------------------------------------------------------------- */}
      {/* MODALS: VIDEO LEARNING MATERIAL                                         */}
      {/* ----------------------------------------------------------------------- */}
      {(modalType === 'add_video' || modalType === 'edit_video') && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveVideo}
            className="w-full max-w-lg space-y-4 rounded-2xl border border-white/15 bg-[#121420] p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">
                {modalType === 'add_video' ? 'Add Video Lesson' : 'Edit Video Lesson'}
              </h3>
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Video Title</label>
              <input
                required
                value={modalPayload.title || ''}
                onChange={(e) => setModalPayload({ ...modalPayload, title: e.target.value })}
                placeholder="Lesson 1: Visualizing Equivalent Fractions"
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Description</label>
              <textarea
                rows={2}
                value={modalPayload.description || ''}
                onChange={(e) => setModalPayload({ ...modalPayload, description: e.target.value })}
                placeholder="Animated explanation with real-world examples."
                className={inputCls}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Hosting Provider</label>
                <select
                  value={modalPayload.provider || 'html5_local'}
                  onChange={(e) => setModalPayload({ ...modalPayload, provider: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-[#0B0D14] px-3.5 py-2 text-xs text-white"
                >
                  <option value="html5_local">Studio HTML5 Local</option>
                  <option value="bunny_stream">Bunny Stream</option>
                  <option value="mux">Mux Video</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Duration (Seconds)</label>
                <input
                  type="number"
                  min="5"
                  value={modalPayload.durationSeconds || 45}
                  onChange={(e) =>
                    setModalPayload({ ...modalPayload, durationSeconds: parseInt(e.target.value) || 45 })
                  }
                  className={inputCls}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Video URL / Source</label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {SAMPLE_VIDEOS.map((sv) => (
                  <button
                    key={sv.label}
                    type="button"
                    onClick={() => setModalPayload({ ...modalPayload, videoUrl: sv.url })}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] truncate cursor-pointer ${
                      modalPayload.videoUrl === sv.url
                        ? 'border-pink-500 bg-pink-500/20 text-white font-bold'
                        : 'border-white/10 bg-[#0B0D14] text-slate-400 hover:text-white'
                    }`}
                  >
                    {sv.label}
                  </button>
                ))}
              </div>
              <input
                required
                value={modalPayload.videoUrl || ''}
                onChange={(e) => setModalPayload({ ...modalPayload, videoUrl: e.target.value })}
                placeholder="/videos/fractions-lesson.mp4"
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Thumbnail URL</label>
              <div className="grid grid-cols-2 gap-1.5 mb-2">
                {SAMPLE_THUMBNAILS.map((th) => (
                  <button
                    key={th.label}
                    type="button"
                    onClick={() => setModalPayload({ ...modalPayload, thumbnailUrl: th.url })}
                    className={`rounded-lg border px-2 py-1 text-[11px] truncate cursor-pointer ${
                      modalPayload.thumbnailUrl === th.url
                        ? 'border-pink-500 bg-pink-500/20 text-white font-bold'
                        : 'border-white/10 bg-[#0B0D14] text-slate-400 hover:text-white'
                    }`}
                  >
                    {th.label}
                  </button>
                ))}
              </div>
              <input
                value={modalPayload.thumbnailUrl || ''}
                onChange={(e) => setModalPayload({ ...modalPayload, thumbnailUrl: e.target.value })}
                className={inputCls}
              />
            </div>

            <div className="flex items-center gap-6 pt-2">
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={modalPayload.isPublished !== false}
                  onChange={(e) => setModalPayload({ ...modalPayload, isPublished: e.target.checked })}
                  className="accent-pink-500"
                />
                Public Video (Uncheck for Private)
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(modalPayload.isFreePreview)}
                  onChange={(e) => setModalPayload({ ...modalPayload, isFreePreview: e.target.checked })}
                  className="accent-pink-500"
                />
                Free Preview Option
              </label>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="rounded-xl bg-pink-500 px-4 py-2 text-xs font-bold text-white hover:bg-pink-600 cursor-pointer"
              >
                {modalType === 'add_video' ? 'Attach Video' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ----------------------------------------------------------------------- */}
      {/* MODAL: SAFE DELETION CONFIRMATION WITH DEPENDENCY CHECK                  */}
      {/* ----------------------------------------------------------------------- */}
      {modalType === 'delete_confirm' && deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-rose-500/30 bg-[#141724] p-6 shadow-2xl">
            <div className="flex items-center gap-3 text-rose-400">
              <div className="rounded-xl bg-rose-500/20 p-2.5 border border-rose-500/30">
                <AlertTriangle className="h-6 w-6 text-rose-400" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-white">Confirm Safe Deletion</h3>
                <span className="text-xs text-rose-300 font-semibold uppercase tracking-wider">
                  {deleteTarget.type}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-300">
              Are you sure you want to delete <strong className="text-white">&ldquo;{deleteTarget.title}&rdquo;</strong>?
            </p>

            {deleteTarget.childCount > 0 ? (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200 space-y-1">
                <strong className="block font-bold">Cannot Silently Cascade Delete:</strong>
                <p>{deleteTarget.warningMessage}</p>
                <p className="text-[11px] text-amber-300/80 pt-1">
                  To protect student learning records, remove or reassign the {deleteTarget.childCount} child record(s) first.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-white/10 bg-[#0B0D14] p-3 text-xs text-slate-400">
                This record has no active child dependencies and will be safely removed from the database.
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  setModalType(null);
                  setDeleteTarget(null);
                }}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteTarget.childCount > 0 || isBusy}
                onClick={handleExecuteDelete}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {deleteTarget.childCount > 0 ? 'Deletion Blocked' : 'Confirm Safe Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
