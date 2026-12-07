import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  HelpCircle,
  RotateCcw,
  Sparkles,
} from 'lucide-react';

export interface ActivityPayload {
  id: string;
  title: string;
  activityType: string;
  instructions: string;
  question: string;
  config: Record<string, unknown>;
  hint?: string | null;
  difficulty: string;
  points: number;
  maxRetries: number;
  timeLimitSeconds?: number | null;
  options?: Array<{ id: string; optionKey: string; label: string }>;
}

export interface ActivitySubmissionFeedback {
  isCorrect: boolean;
  xpAwarded: number;
  canRetry: boolean;
  attemptNumber: number;
  hint?: string | null;
  explanation?: string | null;
  totalXp?: number;
}

interface InteractiveActivityRendererProps {
  activity: ActivityPayload;
  alreadyCompleted?: boolean;
  onStartAnswering?: () => void;
  onSubmitAnswer: (submittedAnswer: unknown) => Promise<ActivitySubmissionFeedback>;
  onContinue?: () => void;
  continueLabel?: string;
}

export const InteractiveActivityRenderer: React.FC<InteractiveActivityRendererProps> = ({
  activity,
  alreadyCompleted = false,
  onStartAnswering,
  onSubmitAnswer,
  onContinue,
  continueLabel = 'Continue Lesson',
}) => {
  const [selectedChoice, setSelectedChoice] = useState<string>('');
  const [selectedChoices, setSelectedChoices] = useState<string[]>([]);
  const [textInput, setTextInput] = useState<string>('');
  const [extraAnswers, setExtraAnswers] = useState<Record<number, unknown>>({});
  const [buckets, setBuckets] = useState<Record<string, string[]>>({});
  const [selectedItemForBucket, setSelectedItemForBucket] = useState<string | null>(null);
  const [matchLeft, setMatchLeft] = useState<string | null>(null);
  const [matches, setMatches] = useState<Record<string, string>>({});
  const [orderList, setOrderList] = useState<string[]>([]);
  const [numberLineVal, setNumberLineVal] = useState<number>(0);

  const [showHint, setShowHint] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<ActivitySubmissionFeedback | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(
    activity.timeLimitSeconds ? Number(activity.timeLimitSeconds) : null
  );

  // Reset local interaction state whenever activity changes
  useEffect(() => {
    setSelectedChoice('');
    setSelectedChoices([]);
    setTextInput('');
    setExtraAnswers({});
    setShowHint(false);
    setFeedback(null);
    setErrorMsg(null);
    setMatchLeft(null);
    setMatches({});
    setSelectedItemForBucket(null);

    if (activity.activityType === 'drag_drop') {
      const cfgBuckets = (activity.config?.buckets as Array<{ id: string }>) || [];
      const init: Record<string, string[]> = {};
      cfgBuckets.forEach((b) => {
        init[b.id] = [];
      });
      setBuckets(init);
    } else {
      setBuckets({});
    }

    if (activity.activityType === 'arrange_order') {
      const initItems = (activity.config?.initialItems as string[]) || [];
      setOrderList([...initItems]);
    } else {
      setOrderList([]);
    }

    if (activity.activityType === 'number_line') {
      const min = Number(activity.config?.min ?? 0);
      setNumberLineVal(min);
    }

    setSecondsLeft(activity.timeLimitSeconds ? Number(activity.timeLimitSeconds) : null);
  }, [activity]);

  // Optional countdown timer for mini_challenge
  useEffect(() => {
    if (secondsLeft === null || secondsLeft <= 0 || feedback?.isCorrect) return;
    const timer = window.setTimeout(() => setSecondsLeft((s) => (s !== null ? s - 1 : null)), 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft, feedback?.isCorrect]);

  const notifyAnswering = () => {
    onStartAnswering?.();
  };

  const rawConfigQuestions = Array.isArray(activity.config?.questions)
    ? (activity.config.questions as Array<{
        id?: string;
        prompt: string;
        activityType?: string;
        options?: Array<{ optionKey: string; label: string }>;
        config?: Record<string, unknown>;
      }>)
    : [];

  const firstIncludesPrimary =
    rawConfigQuestions.length > 0 &&
    rawConfigQuestions[0].prompt.trim() === activity.question.trim();

  const followUpQuestions = firstIncludesPrimary
    ? rawConfigQuestions.slice(1)
    : rawConfigQuestions;

  const buildPrimaryAnswerPayload = (): { valid: boolean; value: unknown; error?: string } => {
    switch (activity.activityType) {
      case 'mcq':
      case 'true_false':
      case 'interactive_geometry':
      case 'mini_challenge':
        if (!selectedChoice) return { valid: false, value: null, error: 'Please select an answer.' };
        return { valid: true, value: selectedChoice };

      case 'multiple_select':
        if (selectedChoices.length === 0) {
          return { valid: false, value: null, error: 'Please select at least one option.' };
        }
        return { valid: true, value: selectedChoices };

      case 'fill_blanks':
      case 'short_answer':
      case 'math_puzzle':
        if (!textInput.trim()) return { valid: false, value: null, error: 'Please enter your answer.' };
        return { valid: true, value: textInput.trim() };

      case 'number_line':
        return { valid: true, value: numberLineVal };

      case 'arrange_order':
        return { valid: true, value: orderList };

      case 'drag_drop': {
        const allItems = (activity.config?.items as string[]) || [];
        const placedCount = Object.values(buckets).reduce((acc, arr) => acc + arr.length, 0);
        if (placedCount < allItems.length) {
          return {
            valid: false,
            value: null,
            error: `Place all ${allItems.length} cards into a bucket before checking.`,
          };
        }
        return { valid: true, value: buckets };
      }

      case 'matching_pairs': {
        const leftItems = (activity.config?.leftItems as string[]) || [];
        if (Object.keys(matches).length < leftItems.length) {
          return {
            valid: false,
            value: null,
            error: 'Pair every item on the left with a value on the right.',
          };
        }
        return { valid: true, value: matches };
      }

      default:
        return { valid: true, value: selectedChoice || textInput };
    }
  };

  const buildAnswerPayload = (): { valid: boolean; value: unknown; error?: string } => {
    const primary = buildPrimaryAnswerPayload();
    if (!primary.valid) return primary;
    if (followUpQuestions.length === 0) return primary;

    const extraList: unknown[] = [];
    for (let idx = 0; idx < followUpQuestions.length; idx++) {
      const fq = followUpQuestions[idx];
      const ans = extraAnswers[idx];
      const fType = fq.activityType || activity.activityType;
      if (fType === 'multiple_select') {
        if (!Array.isArray(ans) || ans.length === 0) {
          return {
            valid: false,
            value: null,
            error: `Please select at least one option for Question ${idx + 2}.`,
          };
        }
        extraList.push(ans);
      } else {
        const str = String(ans ?? '').trim();
        if (!str) {
          return {
            valid: false,
            value: null,
            error: `Please answer Question ${idx + 2} before checking.`,
          };
        }
        extraList.push(str);
      }
    }

    return { valid: true, value: [primary.value, ...extraList] };
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setErrorMsg(null);
    const payload = buildAnswerPayload();
    if (!payload.valid) {
      setErrorMsg(payload.error || 'Please complete the activity.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await onSubmitAnswer(payload.value);
      setFeedback(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to check answer.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetry = () => {
    setFeedback(null);
    setErrorMsg(null);
    onStartAnswering?.();
  };

  const assignToBucket = (item: string, targetBucketId: string) => {
    notifyAnswering();
    setBuckets((prev) => {
      const next: Record<string, string[]> = {};
      for (const k of Object.keys(prev)) {
        next[k] = prev[k].filter((x) => x !== item);
      }
      next[targetBucketId] = [...(next[targetBucketId] || []), item];
      return next;
    });
    setSelectedItemForBucket(null);
  };

  const moveOrderItem = (index: number, delta: -1 | 1) => {
    notifyAnswering();
    const target = index + delta;
    if (target < 0 || target >= orderList.length) return;
    setOrderList((prev) => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[target];
      copy[target] = temp;
      return copy;
    });
  };

  const renderVisualDiagram = () => {
    if (activity.config?.visualDiagram === 'fraction_circle') {
      const total = Number(activity.config?.denominator || 8);
      const shaded = Number(activity.config?.numerator || 3);
      const slices = Array.from({ length: total }, (_, idx) => {
        const startAngle = (idx * 2 * Math.PI) / total - Math.PI / 2;
        const endAngle = ((idx + 1) * 2 * Math.PI) / total - Math.PI / 2;
        const x1 = 60 + 50 * Math.cos(startAngle);
        const y1 = 60 + 50 * Math.sin(startAngle);
        const x2 = 60 + 50 * Math.cos(endAngle);
        const y2 = 60 + 50 * Math.sin(endAngle);
        const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
        const d = `M 60 60 L ${x1} ${y1} A 50 50 0 ${largeArc} 1 ${x2} ${y2} Z`;
        return (
          <path
            key={idx}
            d={d}
            fill={idx < shaded ? '#2563EB' : '#F1F5F9'}
            stroke="#0B1538"
            strokeWidth="1.5"
          />
        );
      });
      return (
        <div className="my-2.5 flex items-center gap-3.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
          <svg viewBox="0 0 120 120" className="h-16 w-16 shrink-0" aria-label="Fraction pizza model">
            {slices}
          </svg>
          <p className="text-xs text-slate-600">
            Visual pizza model: count the blue shaded slices out of {total} equal slices.
          </p>
        </div>
      );
    }

    if (activity.activityType === 'interactive_geometry') {
      const sides = (activity.config?.sides as Array<{ key: string; label: string }>) || [];
      return (
        <div className="my-3 grid gap-3 sm:grid-cols-2 items-center rounded-lg border border-slate-200 bg-slate-50 p-4">
          <svg
            viewBox="0 0 220 160"
            className="h-36 w-full"
            aria-label="Interactive right triangle ABC"
          >
            {/* Right angle marker at B (40, 130) */}
            <rect x="40" y="114" width="16" height="16" fill="none" stroke="#64748B" strokeWidth="1.5" />
            {/* Side AB */}
            <line
              x1="40"
              y1="25"
              x2="40"
              y2="130"
              stroke={selectedChoice === 'AB' ? '#2563EB' : '#0B1538'}
              strokeWidth={selectedChoice === 'AB' ? '5' : '3'}
              className="cursor-pointer"
              onClick={() => {
                notifyAnswering();
                setSelectedChoice('AB');
              }}
            />
            {/* Side BC */}
            <line
              x1="40"
              y1="130"
              x2="180"
              y2="130"
              stroke={selectedChoice === 'BC' ? '#2563EB' : '#0B1538'}
              strokeWidth={selectedChoice === 'BC' ? '5' : '3'}
              className="cursor-pointer"
              onClick={() => {
                notifyAnswering();
                setSelectedChoice('BC');
              }}
            />
            {/* Side AC (Hypotenuse) */}
            <line
              x1="40"
              y1="25"
              x2="180"
              y2="130"
              stroke={selectedChoice === 'AC' ? '#2563EB' : '#6D28D9'}
              strokeWidth={selectedChoice === 'AC' ? '5' : '3.5'}
              className="cursor-pointer"
              onClick={() => {
                notifyAnswering();
                setSelectedChoice('AC');
              }}
            />
            <text x="26" y="22" className="fill-slate-900 text-xs font-bold">A</text>
            <text x="24" y="142" className="fill-slate-900 text-xs font-bold">B (90°)</text>
            <text x="184" y="142" className="fill-slate-900 text-xs font-bold">C</text>
            <text x="14" y="82" className="fill-slate-700 text-[11px] font-mono">3 cm</text>
            <text x="95" y="146" className="fill-slate-700 text-[11px] font-mono">4 cm</text>
            <text x="120" y="72" className="fill-purple-700 text-[11px] font-mono font-semibold">AC = ?</text>
          </svg>
          <div className="space-y-2">
            {sides.map((side) => (
              <button
                key={side.key}
                type="button"
                onClick={() => {
                  notifyAnswering();
                  setSelectedChoice(side.key);
                }}
                disabled={Boolean(feedback?.isCorrect)}
                className={`w-full rounded-lg border px-3 py-2 text-left text-sm font-medium transition-colors ${
                  selectedChoice === side.key
                    ? 'border-[#2563EB] bg-blue-50 text-[#0B1538]'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {side.label}
              </button>
            ))}
          </div>
        </div>
      );
    }

    return null;
  };

  const renderActivityInput = () => {
    switch (activity.activityType) {
      case 'mcq': {
        const opts = activity.options || [];
        return (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {opts.map((opt) => (
              <button
                key={opt.optionKey}
                type="button"
                disabled={Boolean(feedback?.isCorrect)}
                onClick={() => {
                  notifyAnswering();
                  setSelectedChoice(opt.optionKey);
                }}
                className={`flex items-center gap-3 rounded-lg border px-4 py-3 text-left text-sm font-medium transition-colors ${
                  selectedChoice === opt.optionKey
                    ? 'border-[#2563EB] bg-blue-50 text-[#0B1538]'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-xs font-mono uppercase ${
                    selectedChoice === opt.optionKey
                      ? 'border-[#2563EB] bg-[#2563EB] text-white'
                      : 'border-slate-300 bg-slate-50 text-slate-600'
                  }`}
                >
                  {opt.optionKey}
                </span>
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        );
      }

      case 'multiple_select': {
        const opts = activity.options || [];
        return (
          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-500">Select all options that apply:</p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {opts.map((opt) => {
                const checked = selectedChoices.includes(opt.optionKey);
                return (
                  <button
                    key={opt.optionKey}
                    type="button"
                    disabled={Boolean(feedback?.isCorrect)}
                    onClick={() => {
                      notifyAnswering();
                      setSelectedChoices((prev) =>
                        prev.includes(opt.optionKey)
                          ? prev.filter((k) => k !== opt.optionKey)
                          : [...prev, opt.optionKey]
                      );
                    }}
                    className={`flex items-center gap-3 rounded-lg border px-4 py-3 text-left text-sm font-medium transition-colors ${
                      checked
                        ? 'border-[#2563EB] bg-blue-50 text-[#0B1538]'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border text-xs font-bold ${
                        checked
                          ? 'border-[#2563EB] bg-[#2563EB] text-white'
                          : 'border-slate-300 bg-slate-50 text-transparent'
                      }`}
                    >
                      ✓
                    </span>
                    <span className="font-mono text-xs uppercase text-slate-500">{opt.optionKey}.</span>
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      }

      case 'true_false': {
        return (
          <div className="grid grid-cols-2 gap-3">
            {[
              { key: 'true', label: 'True' },
              { key: 'false', label: 'False' },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                disabled={Boolean(feedback?.isCorrect)}
                onClick={() => {
                  notifyAnswering();
                  setSelectedChoice(item.key);
                }}
                className={`rounded-lg border px-4 py-3.5 text-center text-sm font-semibold transition-colors ${
                  selectedChoice === item.key
                    ? 'border-[#2563EB] bg-blue-50 text-[#0B1538]'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        );
      }

      case 'mini_challenge': {
        const choices = (activity.config?.choices as Array<{ key: string; label: string }>) || [];
        return (
          <div className="space-y-3">
            {secondsLeft !== null && (
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Clock className="h-3.5 w-3.5 text-[#6D28D9]" aria-hidden="true" />
                  Challenge timer
                </span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {secondsLeft}s
                </span>
              </div>
            )}
            <div className="grid gap-2.5 sm:grid-cols-2">
              {choices.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  disabled={Boolean(feedback?.isCorrect)}
                  onClick={() => {
                    notifyAnswering();
                    setSelectedChoice(c.key);
                  }}
                  className={`rounded-lg border px-4 py-3 text-left text-sm font-medium transition-colors ${
                    selectedChoice === c.key
                      ? 'border-[#2563EB] bg-blue-50 text-[#0B1538]'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
        );
      }

      case 'fill_blanks':
      case 'math_puzzle': {
        const prefix = (activity.config?.prefix as string) || (activity.config?.promptLabel as string) || '';
        const suffix = (activity.config?.suffix as string) || '';
        return (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-4">
            {prefix && <span className="font-mono text-base font-semibold text-slate-800">{prefix}</span>}
            <label className="sr-only" htmlFor={`blank-${activity.id}`}>
              Your answer
            </label>
            <input
              id={`blank-${activity.id}`}
              type="text"
              value={textInput}
              disabled={Boolean(feedback?.isCorrect)}
              onChange={(e) => {
                notifyAnswering();
                setTextInput(e.target.value);
              }}
              placeholder={String(activity.config?.placeholder || 'Enter value')}
              className="w-36 rounded-lg border border-slate-300 bg-white px-3 py-2 text-center font-mono text-base font-semibold text-slate-900 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
            {suffix && <span className="font-mono text-base font-semibold text-slate-800">{suffix}</span>}
          </div>
        );
      }

      case 'short_answer': {
        return (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
            <label htmlFor={`short-${activity.id}`} className="block text-xs font-semibold text-slate-700">
              Short Answer
            </label>
            <input
              id={`short-${activity.id}`}
              type="text"
              value={textInput}
              disabled={Boolean(feedback?.isCorrect)}
              onChange={(e) => {
                notifyAnswering();
                setTextInput(e.target.value);
              }}
              placeholder={String(activity.config?.placeholder || 'Type your answer here...')}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
        );
      }

      case 'drag_drop': {
        const cfgBuckets = (activity.config?.buckets as Array<{ id: string; label: string }>) || [];
        const allItems = (activity.config?.items as string[]) || [];
        const placedSet = new Set(Object.values(buckets).flat());
        const unplaced = allItems.filter((item) => !placedSet.has(item));

        return (
          <div className="space-y-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs font-medium text-slate-600 mb-2">
                {selectedItemForBucket
                  ? `Select a bucket below for "${selectedItemForBucket}"`
                  : 'Drag a card or tap a card then tap its target bucket:'}
              </p>
              <div className="flex flex-wrap gap-2">
                {unplaced.length === 0 ? (
                  <span className="text-xs text-slate-500">All cards placed. Click Check Answer when ready.</span>
                ) : (
                  unplaced.map((item) => (
                    <button
                      key={item}
                      type="button"
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('text/plain', item)}
                      onClick={() => setSelectedItemForBucket(item === selectedItemForBucket ? null : item)}
                      className={`rounded-lg border px-3 py-1.5 font-mono text-sm font-semibold transition-colors ${
                        selectedItemForBucket === item
                          ? 'border-[#2563EB] bg-[#2563EB] text-white'
                          : 'border-slate-300 bg-white text-slate-900 hover:border-[#2563EB]'
                      }`}
                    >
                      {item}
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {cfgBuckets.map((bucket) => (
                <div
                  key={bucket.id}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const item = e.dataTransfer.getData('text/plain');
                    if (item) assignToBucket(item, bucket.id);
                  }}
                  className="rounded-lg border border-dashed border-slate-300 bg-white p-3"
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedItemForBucket) assignToBucket(selectedItemForBucket, bucket.id);
                    }}
                    className="w-full text-left text-xs font-semibold text-slate-800 hover:text-[#2563EB]"
                  >
                    {bucket.label}
                  </button>
                  <div className="mt-2 flex flex-wrap gap-1.5 min-h-[34px]">
                    {(buckets[bucket.id] || []).map((placed) => (
                      <button
                        key={placed}
                        type="button"
                        onClick={() =>
                          setBuckets((prev) => ({
                            ...prev,
                            [bucket.id]: prev[bucket.id].filter((x) => x !== placed),
                          }))
                        }
                        title="Remove from bucket"
                        className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 font-mono text-xs font-semibold text-[#0B1538]"
                      >
                        {placed} ×
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      }

      case 'matching_pairs': {
        const leftItems = (activity.config?.leftItems as string[]) || [];
        const rightItems = (activity.config?.rightItems as string[]) || [];
        return (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-500">1. Pick a fraction</p>
              {leftItems.map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => {
                    notifyAnswering();
                    setMatchLeft(l);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg border px-3.5 py-2.5 text-sm font-mono font-semibold transition-colors ${
                    matchLeft === l
                      ? 'border-[#2563EB] bg-blue-50 text-[#0B1538]'
                      : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <span>{l}</span>
                  {matches[l] && (
                    <span className="text-xs text-[#2563EB]">→ {matches[l]}</span>
                  )}
                </button>
              ))}
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-500">2. Pair with its decimal</p>
              {rightItems.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    if (!matchLeft) return;
                    notifyAnswering();
                    setMatches((prev) => ({ ...prev, [matchLeft]: r }));
                    setMatchLeft(null);
                  }}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-mono font-semibold text-slate-800 hover:border-[#2563EB] hover:bg-blue-50/40 transition-colors"
                >
                  <span>{r}</span>
                </button>
              ))}
            </div>
          </div>
        );
      }

      case 'arrange_order': {
        return (
          <div className="space-y-2">
            {orderList.map((item, idx) => (
              <div
                key={item}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-2.5"
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-slate-400 tabular-nums">{idx + 1}.</span>
                  <span className="font-mono text-sm font-semibold text-slate-900">{item}</span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Move ${item} up`}
                    onClick={() => moveOrderItem(idx, -1)}
                    disabled={idx === 0 || Boolean(feedback?.isCorrect)}
                    className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${item} down`}
                    onClick={() => moveOrderItem(idx, 1)}
                    disabled={idx === orderList.length - 1 || Boolean(feedback?.isCorrect)}
                    className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        );
      }

      case 'number_line': {
        const min = Number(activity.config?.min ?? 0);
        const max = Number(activity.config?.max ?? 10);
        const step = Number(activity.config?.step ?? 0.5);
        const ticks = Array.from({ length: max - min + 1 }, (_, i) => min + i);
        return (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Selected position</span>
              <span className="font-mono text-base font-bold text-[#2563EB] tabular-nums">
                {numberLineVal}
              </span>
            </div>
            <label htmlFor={`nl-${activity.id}`} className="sr-only">
              Number line position
            </label>
            <input
              id={`nl-${activity.id}`}
              type="range"
              min={min}
              max={max}
              step={step}
              value={numberLineVal}
              disabled={Boolean(feedback?.isCorrect)}
              onChange={(e) => {
                notifyAnswering();
                setNumberLineVal(Number(e.target.value));
              }}
              className="w-full accent-[#2563EB]"
            />
            <div className="flex justify-between px-1 font-mono text-[11px] text-slate-500 tabular-nums">
              {ticks.map((t) => (
                <span key={t}>{t}</span>
              ))}
            </div>
          </div>
        );
      }

      case 'interactive_geometry':
        return null; // Handled directly inside interactive SVG visual diagram above

      default:
        return null;
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>
          {activity.activityType.replace(/_/g, ' ')} · {activity.difficulty} ·{' '}
          <span className="font-mono tabular-nums text-[#0B1538] font-medium">
            +{activity.points} XP
          </span>
        </span>
        {alreadyCompleted && (
          <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Completed
          </span>
        )}
      </div>

      <h3 className="mt-1.5 font-display text-base sm:text-lg font-bold text-[#0B1538]">{activity.title}</h3>
      <p className="mt-0.5 text-xs sm:text-sm text-slate-600">{activity.instructions}</p>

      <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
        <p className="text-sm font-medium text-slate-900">{activity.question}</p>
      </div>

      {renderVisualDiagram()}

      <form onSubmit={handleSubmit} className="mt-3 space-y-3">
        {renderActivityInput()}

        {followUpQuestions.length > 0 && (
          <div className="space-y-3 pt-2 border-t border-slate-200">
            {followUpQuestions.map((fq, idx) => {
              const fType = fq.activityType || activity.activityType;
              const currentAns = extraAnswers[idx];
              return (
                <div key={fq.id || idx} className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#5269F5]">
                    Question {idx + 2}
                  </p>
                  <p className="text-sm font-medium text-slate-900">{fq.prompt}</p>

                  {fType === 'mcq' && Array.isArray(fq.options) && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {fq.options.map((opt) => (
                        <button
                          key={opt.optionKey}
                          type="button"
                          disabled={Boolean(feedback?.isCorrect)}
                          onClick={() => {
                            notifyAnswering();
                            setExtraAnswers((prev) => ({ ...prev, [idx]: opt.optionKey }));
                          }}
                          className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                            currentAns === opt.optionKey
                              ? 'border-[#2563EB] bg-blue-50 text-[#0B1538]'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span className="font-mono uppercase font-bold">{opt.optionKey}.</span>
                          <span>{opt.label}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {fType === 'multiple_select' && Array.isArray(fq.options) && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {fq.options.map((opt) => {
                        const arr = Array.isArray(currentAns) ? (currentAns as string[]) : [];
                        const checked = arr.includes(opt.optionKey);
                        return (
                          <button
                            key={opt.optionKey}
                            type="button"
                            disabled={Boolean(feedback?.isCorrect)}
                            onClick={() => {
                              notifyAnswering();
                              const next = checked
                                ? arr.filter((k) => k !== opt.optionKey)
                                : [...arr, opt.optionKey];
                              setExtraAnswers((prev) => ({ ...prev, [idx]: next }));
                            }}
                            className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                              checked
                                ? 'border-[#2563EB] bg-blue-50 text-[#0B1538]'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span className="font-mono">{checked ? '☑' : '☐'}</span>
                            <span className="font-mono uppercase font-bold">{opt.optionKey}.</span>
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {fType === 'true_false' && (
                    <div className="grid grid-cols-2 gap-2.5">
                      {['true', 'false'].map((val) => (
                        <button
                          key={val}
                          type="button"
                          disabled={Boolean(feedback?.isCorrect)}
                          onClick={() => {
                            notifyAnswering();
                            setExtraAnswers((prev) => ({ ...prev, [idx]: val }));
                          }}
                          className={`rounded-lg border px-3 py-2 text-xs font-semibold capitalize ${
                            currentAns === val
                              ? 'border-[#2563EB] bg-blue-50 text-[#0B1538]'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {val}
                        </button>
                      ))}
                    </div>
                  )}

                  {(fType === 'fill_blanks' || fType === 'short_answer' || fType === 'math_puzzle') && (
                    <input
                      type="text"
                      value={String(currentAns ?? '')}
                      disabled={Boolean(feedback?.isCorrect)}
                      onChange={(e) => {
                        notifyAnswering();
                        setExtraAnswers((prev) => ({ ...prev, [idx]: e.target.value }));
                      }}
                      placeholder="Enter answer..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-[#2563EB] focus:outline-none"
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            {errorMsg}
          </div>
        )}

        {activity.hint && !feedback?.isCorrect && (
          <div>
            <button
              type="button"
              onClick={() => setShowHint((h) => !h)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:underline"
            >
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              {showHint ? 'Hide Hint' : 'Need a Hint?'}
            </button>
            {showHint && (
              <p className="mt-2 rounded-lg border border-blue-100 bg-blue-50/70 px-3.5 py-2.5 text-xs text-slate-700">
                {activity.hint}
              </p>
            )}
          </div>
        )}

        {feedback && (
          <div
            role="status"
            className={`rounded-lg border p-4 ${
              feedback.isCorrect
                ? 'border-emerald-200 bg-emerald-50/80 text-emerald-950'
                : 'border-rose-200 bg-rose-50/80 text-rose-950'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-sm">
                {feedback.isCorrect ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                    <span>Correct! Great thinking.</span>
                  </>
                ) : (
                  <>
                    <AlertCircle className="h-4 w-4 text-rose-700" aria-hidden="true" />
                    <span>Not quite right yet.</span>
                  </>
                )}
              </div>
              {feedback.xpAwarded > 0 && (
                <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-emerald-800 tabular-nums">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  +{feedback.xpAwarded} XP
                </span>
              )}
            </div>
            {feedback.explanation && (
              <p className="mt-2 text-xs sm:text-sm leading-relaxed text-slate-700">
                {feedback.explanation}
              </p>
            )}
            {!feedback.isCorrect && feedback.hint && !showHint && (
              <p className="mt-2 text-xs text-slate-700">Hint: {feedback.hint}</p>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
          {!feedback && (
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors"
            >
              {submitting ? 'Checking...' : 'Check Answer'}
            </button>
          )}

          {feedback && !feedback.isCorrect && feedback.canRetry && (
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Try Again
            </button>
          )}

          {feedback && (feedback.isCorrect || !feedback.canRetry) && onContinue && (
            <button
              type="button"
              onClick={onContinue}
              className="rounded-lg bg-[#0B1538] px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition-colors"
            >
              {continueLabel}
            </button>
          )}
        </div>
      </form>
    </div>
  );
};
