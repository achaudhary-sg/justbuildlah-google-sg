import type { FormEvent } from 'react';
import { RefreshCw, Search } from 'lucide-react';

interface PublicVideoLookupBarProps {
  youtubeUrlInput: string;
  onChangeInput: (value: string) => void;
  onSubmitLookup: () => void;
  onSyncNow: () => void;
  isLoading: boolean;
  publicLookupEnabled: boolean;
  hasYouTubeToken: boolean;
  authMode: 'oauth' | 'public_key' | null;
  autoRefresh: boolean;
  onToggleAutoRefresh: () => void;
  hasLoadedVideo: boolean;
  lastSyncedAt: string | null;
}

export function PublicVideoLookupBar({
  youtubeUrlInput,
  onChangeInput,
  onSubmitLookup,
  onSyncNow,
  isLoading,
  publicLookupEnabled,
  hasYouTubeToken,
  authMode,
  autoRefresh,
  onToggleAutoRefresh,
  hasLoadedVideo,
  lastSyncedAt,
}: PublicVideoLookupBarProps) {
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!youtubeUrlInput.trim() || isLoading) return;
    onSubmitLookup();
  };

  const formattedSyncTime = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : null;

  return (
    <div className="space-y-2.5">
      <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={youtubeUrlInput}
            onChange={(e) => onChangeInput(e.target.value)}
            placeholder="Paste public YouTube URL or 11-char ID..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={isLoading || !youtubeUrlInput.trim()}
          className="whitespace-nowrap shrink-0 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
        >
          {isLoading ? 'Syncing...' : 'Load Reactions'}
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span>
          {authMode === 'public_key'
            ? 'Public YouTube lookup active (newest-first live comments)'
            : authMode === 'oauth'
              ? 'Connected via Google YouTube (newest-first + reply enabled)'
              : publicLookupEnabled || hasYouTubeToken
                ? 'Ready to inspect live YouTube video reactions'
                : 'Sign in with Google or set YOUTUBE_API_KEY on server for public reads'}
          {formattedSyncTime ? ` · Synced ${formattedSyncTime}` : ''}
        </span>

        {hasLoadedVideo ? (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={isLoading}
              onClick={onSyncNow}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Sync Now</span>
            </button>
            <button
              type="button"
              onClick={onToggleAutoRefresh}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                autoRefresh
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  autoRefresh ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                }`}
              />
              <span>{autoRefresh ? 'Live Sync On (10s)' : 'Auto-Sync Off'}</span>
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
