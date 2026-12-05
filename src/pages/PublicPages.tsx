import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Clock,
  Lock,
  Play,
  Search,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { ClassPlanItem, PlanSelection } from '../components/CheckoutModal';

interface CatalogCourse {
  id: string;
  slug: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  isFreeDemo: boolean;
  classInfo: { id: string; gradeNumber: number; name: string; ageBand: string } | null;
  curriculumInfo: { id: string; code: string; name: string } | null;
  chapterCount: number;
  lessonCount: number;
}

interface CatalogData {
  curricula: Array<{ id: string; code: string; name: string; description: string }>;
  classes: Array<{ id: string; gradeNumber: number; name: string; ageBand: string; description: string }>;
  courses: CatalogCourse[];
  plans: ClassPlanItem[];
}

function useCatalog() {
  const [data, setData] = useState<CatalogData | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    apiFetch<CatalogData>('/api/public/catalog')
      .then((res) => {
        if (active) setData(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  return { data, loading };
}

export const AboutPage: React.FC<{ onNavigate: (p: string) => void }> = ({ onNavigate }) => (
  <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8 space-y-10">
    <div className="rounded-xl border border-slate-200 bg-white p-8">
      <p className="text-xs font-semibold text-[#2563EB]">About Vees Square</p>
      <h1 className="mt-2 font-display text-3xl font-extrabold text-[#0B1538]">
        Making Mathematics Interactive, Visual and Enjoyable.
      </h1>
      <p className="mt-4 text-base leading-relaxed text-slate-600">
        Vees Square was created to solve a single problem in online school learning: passive recorded videos rarely build mathematical thinking. Instead of letting students skim through lectures, Vees Square turns every recorded lesson into an active, timestamp-guided studio session.
      </p>
      <div className="mt-6 grid gap-6 sm:grid-cols-3 border-t border-slate-200 pt-6">
        <div>
          <h2 className="font-display text-base font-bold text-[#0B1538]">Learn</h2>
          <p className="mt-1 text-sm text-slate-600">Structured studio lessons aligned to CBSE, Kerala State Syllabus, and ICSE.</p>
        </div>
        <div>
          <h2 className="font-display text-base font-bold text-[#0B1538]">Interact</h2>
          <p className="mt-1 text-sm text-slate-600">Automatic video pauses trigger hands-on puzzles, number lines, and geometry tasks.</p>
        </div>
        <div>
          <h2 className="font-display text-base font-bold text-[#0B1538]">Master</h2>
          <p className="mt-1 text-sm text-slate-600">Instant hints, step-by-step explanations, and server-verified mastery progress.</p>
        </div>
      </div>
      <div className="mt-8">
        <button
          type="button"
          onClick={() => onNavigate('/courses')}
          className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Explore Mathematics Courses
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  </div>
);

export const ClassesPage: React.FC<{ onNavigate: (p: string) => void }> = ({ onNavigate }) => {
  const { data, loading } = useCatalog();
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="font-display text-3xl font-extrabold text-[#0B1538]">
        Mathematics Classes 1 to 10
      </h1>
      <p className="mt-2 max-w-2xl text-sm sm:text-base text-slate-600">
        Select a class below to view its visual learning stage and interactive Mathematics curriculum.
      </p>

      {loading ? (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="h-36 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {data?.classes.map((cls) => {
            const matchingCourse = data.courses.find((c) => c.classInfo?.id === cls.id);
            return (
              <div key={cls.id} className="flex flex-col rounded-xl border border-slate-200 bg-white p-5">
                <p className="text-xs font-medium text-slate-500">
                  {cls.ageBand === 'early'
                    ? 'Visual Stage'
                    : cls.ageBand === 'middle'
                    ? 'Puzzle Stage'
                    : 'Analytical Stage'}
                </p>
                <h2 className="mt-1 font-display text-xl font-bold text-[#0B1538]">{cls.name}</h2>
                <p className="mt-2 flex-1 text-xs leading-relaxed text-slate-600">{cls.description}</p>
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(matchingCourse ? `/courses/${matchingCourse.slug}` : `/courses?grade=${cls.gradeNumber}`)
                  }
                  className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
                >
                  Open {cls.name} Maths
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const CoursesPage: React.FC<{
  initialGrade?: number | null;
  onNavigate: (p: string) => void;
}> = ({ initialGrade = null, onNavigate }) => {
  const { data, loading } = useCatalog();
  const [gradeFilter, setGradeFilter] = useState<number | 'all'>(initialGrade || 'all');
  const [currFilter, setCurrFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const filtered = (data?.courses || []).filter((c) => {
    if (gradeFilter !== 'all' && c.classInfo?.gradeNumber !== gradeFilter) return false;
    if (currFilter !== 'all' && c.curriculumInfo?.code !== currFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        c.title.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-[#0B1538]">
            Mathematics Courses
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-600">
            Interactive recorded courses across CBSE, Kerala State Syllabus, and ICSE.
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <label htmlFor="course-search" className="sr-only">
            Search courses
          </label>
          <input
            id="course-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search fractions, geometry..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
          />
        </div>
      </div>

      {/* Filters */}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setCurrFilter('all')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              currFilter === 'all' ? 'bg-[#0B1538] text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Syllabi
          </button>
          {data?.curricula.map((cur) => (
            <button
              key={cur.id}
              type="button"
              onClick={() => setCurrFilter(cur.code)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                currFilter === cur.code
                  ? 'bg-[#0B1538] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cur.code}
            </button>
          ))}
        </div>

        <label htmlFor="grade-filter" className="sr-only">
          Filter by class
        </label>
        <select
          id="grade-filter"
          value={gradeFilter}
          onChange={(e) => setGradeFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
        >
          <option value="all">All Classes (1–10)</option>
          {Array.from({ length: 10 }, (_, i) => i + 1).map((g) => (
            <option key={g} value={g}>
              Class {g}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-10 rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-700">No courses match your current filters.</p>
          <button
            type="button"
            onClick={() => {
              setGradeFilter('all');
              setCurrFilter('all');
              setSearch('');
            }}
            className="mt-3 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((course) => (
            <div key={course.id} className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="aspect-[16/9] w-full overflow-hidden bg-slate-100">
                <img
                  src={course.thumbnailUrl}
                  alt={course.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex flex-1 flex-col p-5">
                <p className="text-xs font-medium text-slate-500">
                  {course.classInfo?.name} · {course.curriculumInfo?.code} · {course.lessonCount}{' '}
                  {course.lessonCount === 1 ? 'Lesson' : 'Lessons'}
                </p>
                <h2 className="mt-1.5 font-display text-lg font-bold text-[#0B1538]">
                  {course.title}
                </h2>
                <p className="mt-2 flex-1 text-sm text-slate-600 line-clamp-2">{course.description}</p>
                <button
                  type="button"
                  onClick={() => onNavigate(`/courses/${course.slug}`)}
                  className="mt-5 inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B1538] px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
                >
                  Open Course Syllabus
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

interface CourseDetailData {
  course: CatalogCourse;
  chapters: Array<{
    id: string;
    title: string;
    description: string;
    lessons: Array<{
      id: string;
      title: string;
      summary: string;
      durationSeconds: number;
      isFreePreview: boolean;
      interactionCount: number;
    }>;
  }>;
}

export const CourseDetailPage: React.FC<{
  slug: string;
  onNavigate: (p: string) => void;
}> = ({ slug, onNavigate }) => {
  const [detail, setDetail] = useState<CourseDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch<CourseDetailData>(`/api/public/courses/${slug}`)
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Course not found.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12">
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <p className="text-base font-semibold text-slate-800">{error || 'Course not found.'}</p>
        <button
          type="button"
          onClick={() => onNavigate('/courses')}
          className="mt-4 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white"
        >
          Back to Courses
        </button>
      </div>
    );
  }

  const firstLesson = detail.chapters[0]?.lessons[0];

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8 space-y-8">
      <div className="grid gap-8 rounded-xl border border-slate-200 bg-white p-6 sm:p-8 lg:grid-cols-12 items-center">
        <div className="lg:col-span-7 space-y-3">
          <p className="text-xs font-medium text-[#2563EB]">
            {detail.course.classInfo?.name} · {detail.course.curriculumInfo?.name}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0B1538]">
            {detail.course.title}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            {detail.course.description}
          </p>
          <div className="pt-2 flex flex-wrap gap-3">
            {detail.course.classInfo && (
              <button
                type="button"
                onClick={() => onNavigate(`/subscriptions?class=${detail.course.classInfo!.gradeNumber}`)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#5269F5] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#4157E3]"
              >
                <ShieldCheck className="h-4 w-4" />
                Unlock {detail.course.classInfo.name} Plan
              </button>
            )}
            {firstLesson && (
              <button
                type="button"
                onClick={() => onNavigate(`/lesson/${firstLesson.id}`)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-[#0B1538] hover:bg-slate-50"
              >
                <Play className="h-4 w-4" />
                Open Lesson
              </button>
            )}
          </div>
        </div>
        <div className="lg:col-span-5 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 aspect-[4/3]">
          <img
            src={detail.course.thumbnailUrl}
            alt={detail.course.title}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        </div>
      </div>

      <div className="space-y-4">
        <h2 className="font-display text-xl font-bold text-[#0B1538]">Chapters & Interactive Lessons</h2>
        {detail.chapters.map((ch) => (
          <div key={ch.id} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 bg-slate-50 px-5 py-4">
              <h3 className="font-display text-base font-bold text-[#0B1538]">{ch.title}</h3>
              <p className="mt-1 text-xs text-slate-600">{ch.description}</p>
            </div>
            <div className="divide-y divide-slate-100">
              {ch.lessons.map((lsn) => (
                <div
                  key={lsn.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <BookOpen className="h-4 w-4 text-[#2563EB]" />
                      <span className="font-semibold text-sm text-[#0B1538]">{lsn.title}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{lsn.summary}</p>
                    <p className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
                      {Math.round(lsn.durationSeconds)}s video · {lsn.interactionCount} checkpoints
                      {lsn.isFreePreview ? ' · Free Preview' : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(`/lesson/${lsn.id}`)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0B1538] hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    {lsn.isFreePreview ? (
                      <>
                        <Play className="h-3.5 w-3.5 text-[#2563EB]" />
                        Start Lesson
                      </>
                    ) : (
                      <>
                        <Lock className="h-3.5 w-3.5 text-slate-500" />
                        Open Lesson
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const HowItWorksPage: React.FC<{ onNavigate: (p: string) => void }> = ({ onNavigate }) => (
  <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8 space-y-8">
    <div className="rounded-xl border border-slate-200 bg-white p-8">
      <h1 className="font-display text-3xl font-extrabold text-[#0B1538]">
        Inside the Interactive Video Learning Engine
      </h1>
      <p className="mt-3 text-base text-slate-600 leading-relaxed">
        Every Vees Square lesson uses a deterministic timestamp state machine so students never passively zone out or skip past key concepts.
      </p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {[
          { step: '01. Video Plays', desc: 'HTML5 player tracks playback seconds accurately.' },
          { step: '02. Automatic Pause', desc: 'At configured timestamps (e.g. 02:00), playback pauses cleanly.' },
          { step: '03. Activity Overlay', desc: 'Students solve MCQ, drag-and-drop, number line, or geometry tasks.' },
          { step: '04. Server Verification & Resume', desc: 'Server validates answers, gives hints/explanations, awards XP, and resumes.' },
        ].map((item) => (
          <div key={item.step} className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <h2 className="font-display text-sm font-bold text-[#0B1538]">{item.step}</h2>
            <p className="mt-1 text-xs text-slate-600">{item.desc}</p>
          </div>
        ))}
      </div>
      <div className="mt-6">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Try Live Demo on Home Page
        </button>
      </div>
    </div>
  </div>
);

export const PricingPage: React.FC<{ onSelectPlan: (selection: PlanSelection) => void }> = ({ onSelectPlan }) => {
  const { data, loading } = useCatalog();
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-2xl">
        <h1 className="font-display text-3xl font-extrabold text-[#0B1538]">
          Class-Wise Subscription Plans
        </h1>
        <p className="mt-2 text-base text-slate-600">
          Each class has its own independent subscription with server-verified Razorpay checkout.
        </p>
      </div>

      {loading ? (
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : (
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {data?.plans.map((plan) => (
            <div key={plan.id} className="flex flex-col rounded-xl border border-slate-200 bg-white p-6">
              <p className="text-xs font-medium text-slate-500">{plan.classInfo?.name || 'Class Plan'}</p>
              <h2 className="mt-1 font-display text-xl font-bold text-[#0B1538]">{plan.name}</h2>
              <div className="mt-4 flex items-baseline gap-1">
                <span className="font-mono text-3xl font-bold text-[#0B1538] tabular-nums">
                  ₹{plan.monthlyPriceInr ?? plan.priceInr}
                </span>
                <span className="text-xs text-slate-500">/ {plan.durationDays} days</span>
              </div>
              <p className="mt-2 text-sm text-slate-600">{plan.description}</p>
              <ul className="mt-5 flex-1 space-y-2 text-sm text-slate-700">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => onSelectPlan({ plan, billingInterval: 'monthly' })}
                className="mt-6 w-full rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Subscribe Monthly
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const ContactPage: React.FC = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [classInterest, setClassInterest] = useState('Class 6');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/public/contact', {
        method: 'POST',
        body: JSON.stringify({ name, email, classInterest, message }),
      });
      setStatus({ ok: true, text: res.message });
      setName('');
      setEmail('');
      setMessage('');
    } catch (err) {
      setStatus({ ok: false, text: err instanceof Error ? err.message : 'Unable to send message.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0B1538]">
          Contact Vees Square
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Questions about CBSE, Kerala State Syllabus, school partnerships, or student subscriptions? Send us a message.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="contact-name" className="block text-xs font-semibold text-slate-700">
                Full Name
              </label>
              <input
                id="contact-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="contact-email" className="block text-xs font-semibold text-slate-700">
                Email Address
              </label>
              <input
                id="contact-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="contact-class" className="block text-xs font-semibold text-slate-700">
              Student Class / Curriculum Interest
            </label>
            <select
              id="contact-class"
              value={classInterest}
              onChange={(e) => setClassInterest(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {Array.from({ length: 10 }, (_, i) => `Class ${i + 1}`).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
              <option value="School / Institution">School / Institution</option>
            </select>
          </div>

          <div>
            <label htmlFor="contact-msg" className="block text-xs font-semibold text-slate-700">
              Message
            </label>
            <textarea
              id="contact-msg"
              required
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          {status && (
            <div
              role="status"
              className={`rounded-lg border px-4 py-3 text-xs font-medium ${
                status.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
            >
              {status.text}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            {submitting ? 'Sending...' : 'Send Inquiry'}
          </button>
        </form>
      </div>
    </div>
  );
};

export const FaqPage: React.FC = () => {
  const [open, setOpen] = useState<number | null>(0);
  const items = [
    {
      q: 'What happens when a video reaches an interactive checkpoint?',
      a: 'The HTML5 video pauses automatically and displays the configured math activity overlay. Required activities lock forward-seeking until solved or completed, while backward seeking for review remains available.',
    },
    {
      q: 'How are XP points and levels calculated?',
      a: 'XP points are validated and awarded exclusively by the backend server after checking each submitted answer. First-try solutions earn full XP and retries earn partial mastery XP.',
    },
    {
      q: 'How do you protect student privacy for minors (Classes 1–10)?',
      a: 'We collect only essential academic details, require parent/guardian consent at registration, never expose student progress publicly, and enforce strict ownership checks on every API route.',
    },
    {
      q: 'Can Vees Square be installed on mobile or tablet?',
      a: 'Yes. Vees Square is a Progressive Web App (PWA) with a Web App Manifest and service worker. Tap Install App / Get App in the footer or browser bar.',
    },
  ];

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="font-display text-3xl font-extrabold text-[#0B1538]">
        Frequently Asked Questions
      </h1>
      <div className="mt-6 space-y-3">
        {items.map((item, idx) => (
          <div key={item.q} className="rounded-xl border border-slate-200 bg-white">
            <button
              type="button"
              onClick={() => setOpen(open === idx ? null : idx)}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm sm:text-base font-semibold text-[#0B1538]"
            >
              <span>{item.q}</span>
              <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${open === idx ? 'rotate-180' : ''}`} />
            </button>
            {open === idx && (
              <p className="border-t border-slate-100 px-5 py-4 text-sm text-slate-600 leading-relaxed">
                {item.a}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export const PrivacyPage: React.FC = () => (
  <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
    <div className="rounded-xl border border-slate-200 bg-white p-8 space-y-4">
      <div className="flex items-center gap-2 text-[#2563EB] text-xs font-semibold">
        <ShieldCheck className="h-4 w-4" />
        Privacy & Child Data Protection Policy
      </div>
      <h1 className="font-display text-2xl font-extrabold text-[#0B1538]">Privacy Policy</h1>
      <p className="text-sm leading-relaxed text-slate-600">
        Vees Square minimizes data collection for learners in Classes 1 to 10. Student accounts require verifiable parent or guardian consent during onboarding and store only name, email, selected class, curriculum preference, and lesson activity records.
      </p>
      <p className="text-sm leading-relaxed text-slate-600">
        We never sell student information, never display punitive public leaderboards, and isolate every student’s answers, XP, and progress behind authenticated server-side ownership checks aligned with Indian data protection principles.
      </p>
    </div>
  </div>
);

export const TermsPage: React.FC = () => (
  <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
    <div className="rounded-xl border border-slate-200 bg-white p-8 space-y-4">
      <div className="flex items-center gap-2 text-[#2563EB] text-xs font-semibold">
        <Clock className="h-4 w-4" />
        Platform Terms
      </div>
      <h1 className="font-display text-2xl font-extrabold text-[#0B1538]">Terms and Conditions</h1>
      <p className="text-sm leading-relaxed text-slate-600">
        Subscriptions grant personal, non-transferable educational access to Vees Square interactive lessons and activities for the active plan duration. Paid subscriptions are activated only after server-side Razorpay signature verification.
      </p>
    </div>
  </div>
);
