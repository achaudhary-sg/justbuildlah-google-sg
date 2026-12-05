import { Camera, CheckCircle2, Loader2, Play, Radio, Sparkles, Square, Trash2 } from 'lucide-react';
import type { AutonomousPace, AutonomousVibe } from '../types/vidipulse';

interface AutonomousCrowdPanelProps {
  isRunning: boolean;
  vibe: AutonomousVibe;
  pace: AutonomousPace;
  includePhotos: boolean;
  postToYouTube: boolean;
  hasYouTubeToken: boolean;
  hasYouTubeVideo: boolean;
  isFetchingBatch: boolean;
  isPostingToYouTube: boolean;
  postedCommentsCount: number;
  postedRepliesCount: number;
  error: string | null;
  simulatedCommentCount: number;
  simulatedReplyCount: number;
  simulatedPhotoCount: number;
  onToggle: () => void;
  onVibeChange: (vibe: AutonomousVibe) => void;
  onPaceChange: (pace: AutonomousPace) => void;
  onIncludePhotosChange: (enabled: boolean) => void;
  onPostToYouTubeChange: (enabled: boolean) => void;
  onSignInGoogle: () => void;
  onClear: () => void;
}

export function AutonomousCrowdPanel({
  isRunning,
  vibe,
  pace,
  includePhotos,
  postToYouTube,
  hasYouTubeToken,
  hasYouTubeVideo,
  isFetchingBatch,
  isPostingToYouTube,
  postedCommentsCount,
  postedRepliesCount,
  error,
  simulatedCommentCount,
  simulatedReplyCount,
  simulatedPhotoCount,
  onToggle,
  onVibeChange,
  onPaceChange,
  onIncludePhotosChange,
  onPostToYouTubeChange,
  onSignInGoogle,
  onClear,
}: AutonomousCrowdPanelProps) {
  return (
    <div
      className={`space-y-3 rounded-xl border p-3.5 transition-colors ${
        isRunning
          ? 'border-rose-300 bg-gradient-to-r from-rose-50/90 via-white to-amber-50/70'
          : 'border-slate-200 bg-slate-50/80'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${
              isRunning
                ? 'bg-rose-600 text-white'
                : 'bg-slate-900 text-amber-300'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-semibold text-slate-900">
                Autonomous Crowd Simulator
              </h4>
              {isRunning ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-rose-600">
                  <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-ping" />
                  {postToYouTube ? 'Posting Live to YouTube' : 'Live Stream'}
                </span>
              ) : null}
            </div>
            <p className="text-[11px] text-slate-500">
              {postToYouTube
                ? 'Auto-generates funny, magical comments & replies and posts them live onto your YouTube video.'
                : 'Auto-generate funny, magical comments, replies & AI reaction photos in dashboard preview mode.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {simulatedCommentCount > 0 ? (
            <button
              type="button"
              onClick={onClear}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
              title="Clear simulated feed list"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={onToggle}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition-colors ${
              isRunning
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-emerald-600 hover:bg-emerald-700'
            }`}
          >
            {isRunning ? (
              <>
                <Square className="h-3 w-3 fill-current" />
                <span>Stop Auto-Crowd</span>
              </>
            ) : (
              <>
                <Play className="h-3 w-3 fill-current" />
                <span>Start Auto-Crowd</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Controls Row */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <select
          aria-label="Autonomous crowd vibe"
          value={vibe}
          onChange={(e) => onVibeChange(e.target.value as AutonomousVibe)}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-rose-500 focus:outline-none"
        >
          <option value="funny_magical">✨ Funny &amp; Magical</option>
          <option value="pure_positivity">🔥 Pure Positivity</option>
          <option value="mixed_debate">🎭 Mixed &amp; Debate</option>
        </select>

        <select
          aria-label="Autonomous stream speed"
          value={pace}
          onChange={(e) => onPaceChange(e.target.value as AutonomousPace)}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-rose-500 focus:outline-none"
        >
          <option value="natural">Pace: Natural (2.6s)</option>
          <option value="fast">Pace: Fast (1.4s)</option>
          <option value="turbo">Pace: Turbo (0.75s)</option>
        </select>

        <label
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold select-none transition-colors ${
            postToYouTube
              ? 'border-rose-300 bg-rose-50 text-rose-800'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <input
            type="checkbox"
            checked={postToYouTube}
            onChange={(e) => onPostToYouTubeChange(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
          />
          <Radio className={`h-3.5 w-3.5 ${postToYouTube ? 'text-rose-600' : 'text-slate-400'}`} />
          <span>Post Live to YouTube</span>
        </label>

        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 select-none hover:bg-slate-50">
          <input
            type="checkbox"
            checked={includePhotos}
            onChange={(e) => onIncludePhotosChange(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
          />
          <Camera className="h-3.5 w-3.5 text-rose-500" />
          <span>AI Photos</span>
        </label>
      </div>

      {/* Live Status & Auth Guidance Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 tabular-nums">
        {postToYouTube && !hasYouTubeToken ? (
          <div className="flex flex-wrap items-center gap-2 text-amber-800">
            <span>Sign in with Google to publish autonomous comments live to YouTube.</span>
            <button
              type="button"
              onClick={onSignInGoogle}
              className="rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700"
            >
              Sign in with Google
            </button>
          </div>
        ) : postToYouTube && !hasYouTubeVideo ? (
          <span className="text-amber-800">
            Load your video under YouTube Live first so comments know which YouTube video to post to.
          </span>
        ) : (
          <span className="text-slate-500">
            {postToYouTube
              ? 'Text comments & replies post live to YouTube (YouTube comments are text-only; AI photos display here).'
              : 'Preview-only mode (uncheck to keep off YouTube, or check "Post Live to YouTube" to publish live).'}
          </span>
        )}

        <div className="ml-auto flex items-center gap-2">
          {isFetchingBatch || isPostingToYouTube ? (
            <span className="inline-flex items-center gap-1 font-medium text-rose-600">
              <Loader2 className="h-3 w-3 animate-spin" />
              <span>
                {isPostingToYouTube ? 'Posting to YouTube...' : 'Generating Gemini wave...'}
              </span>
            </span>
          ) : null}

          {postedCommentsCount > 0 || postedRepliesCount > 0 ? (
            <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-emerald-700">
              <CheckCircle2 className="h-3 w-3" />
              <span>
                {postedCommentsCount} YT comments · {postedRepliesCount} YT replies
              </span>
            </span>
          ) : simulatedCommentCount > 0 ? (
            <span className="font-mono text-[11px] text-slate-600">
              {simulatedCommentCount} comments · {simulatedReplyCount} replies · {simulatedPhotoCount} photos
            </span>
          ) : null}
        </div>
      </div>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-700">
          {error}
        </div>
      ) : null}
    </div>
  );
}
