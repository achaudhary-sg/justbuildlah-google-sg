import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, Camera, CheckCircle2, Film, Loader2, Sparkles, ThumbsUp } from 'lucide-react';
import type { SimulatedReactionItem, YouTubePostStatus } from '../types/vidipulse';

interface SimulatedCrowdFeedProps {
  items: SimulatedReactionItem[];
  isRunning: boolean;
  isGeneratingVideo: boolean;
  onGenerateVideoFromItem: (item: SimulatedReactionItem) => void;
}

const CATEGORY_BADGE: Record<
  SimulatedReactionItem['category'],
  { label: string; className: string }
> = {
  positive: {
    label: 'Positive',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  creative: {
    label: 'Idea',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  curious: {
    label: 'Curious',
    className: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  critical: {
    label: 'Hot Take',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
};

function YouTubeStatusBadge({
  status,
  error,
}: {
  status?: YouTubePostStatus;
  error?: string;
}) {
  if (status === 'posted') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
        <CheckCircle2 className="h-2.5 w-2.5" />
        <span>Live on YouTube</span>
      </span>
    );
  }
  if (status === 'posting') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
        <Loader2 className="h-2.5 w-2.5 animate-spin" />
        <span>Posting to YouTube...</span>
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span
        title={error || 'YouTube post failed'}
        className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700"
      >
        <AlertCircle className="h-2.5 w-2.5" />
        <span>YT Post Failed</span>
      </span>
    );
  }
  return null;
}

export function SimulatedCrowdFeed({
  items,
  isRunning,
  isGeneratingVideo,
  onGenerateVideoFromItem,
}: SimulatedCrowdFeedProps) {
  if (items.length === 0) return null;

  return (
    <div className="space-y-2.5 rounded-xl border border-rose-200/80 bg-rose-50/30 p-3.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 font-semibold text-slate-900">
          <Sparkles className="h-3.5 w-3.5 text-rose-600" />
          <span>Autonomous Crowd Stream ({items.length})</span>
        </div>
        <span className="text-[11px] font-medium text-slate-500">
          {isRunning ? 'Streaming live comments, replies & photos' : 'Paused — real YouTube thread below'}
        </span>
      </div>

      <ul className="max-h-[460px] space-y-2.5 overflow-y-auto pr-1">
        <AnimatePresence initial={false}>
          {items.map((item) => {
            const badge = CATEGORY_BADGE[item.category];
            return (
              <motion.li
                key={item.id}
                layout
                initial={{ opacity: 0, y: -12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.25, ease: 'easeOut' }}
                className="rounded-lg border border-slate-200 bg-white p-3 shadow-2xs"
              >
                <div className="flex items-start gap-2.5">
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm text-white shadow-2xs ${item.avatarBg}`}
                    aria-hidden="true"
                  >
                    {item.avatarEmoji}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 tabular-nums">
                      <span className="font-semibold text-slate-900">{item.authorName}</span>
                      <span className="text-slate-400">{item.authorHandle}</span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${badge.className}`}
                      >
                        {badge.label} · {item.positivityScore}%
                      </span>
                      <YouTubeStatusBadge status={item.youtubeStatus} error={item.youtubeError} />
                      <span className="ml-auto inline-flex items-center gap-1 text-slate-500">
                        <ThumbsUp className="h-3 w-3" />
                        {item.likes}
                      </span>
                    </div>

                    <p className="mt-1 text-sm leading-relaxed text-slate-800">{item.text}</p>

                    {item.photoUrl ? (
                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.3 }}
                        className="mt-2.5 overflow-hidden rounded-lg border border-slate-200 bg-slate-50"
                      >
                        <img
                          src={item.photoUrl}
                          alt={item.photoCaption || `AI crowd reaction photo by ${item.authorName}`}
                          className="max-h-48 w-full object-cover"
                        />
                        {item.photoCaption ? (
                          <div className="flex items-center gap-1.5 border-t border-slate-200/80 px-2.5 py-1.5 text-[11px] text-slate-600">
                            <Camera className="h-3 w-3 shrink-0 text-rose-500" />
                            <span className="truncate">{item.photoCaption}</span>
                          </div>
                        ) : null}
                      </motion.div>
                    ) : null}

                    <div className="mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isGeneratingVideo}
                        onClick={() => onGenerateVideoFromItem(item)}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
                      >
                        <Film className="h-3 w-3" />
                        <span>Make AI Video Scene</span>
                      </button>
                    </div>

                    {item.replies.length > 0 ? (
                      <div className="mt-2.5 space-y-1.5 border-l-2 border-rose-200 pl-3">
                        {item.replies.map((reply) => (
                          <motion.div
                            key={reply.id}
                            initial={{ opacity: 0, x: -6 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ duration: 0.22 }}
                            className="rounded-md bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700"
                          >
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className="font-semibold text-slate-900">
                                {reply.authorName}
                              </span>
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                  reply.isCreator
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-slate-200 text-slate-700'
                                }`}
                              >
                                {reply.authorBadge}
                              </span>
                              <YouTubeStatusBadge
                                status={reply.youtubeStatus}
                                error={reply.youtubeError}
                              />
                            </div>
                            <p className="mt-0.5 leading-relaxed text-slate-700">{reply.text}</p>
                          </motion.div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
    </div>
  );
}
