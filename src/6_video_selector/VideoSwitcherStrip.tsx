import { Film, Plus, Youtube } from 'lucide-react';
import type { VideoProjectRecord, WatchedYouTubeVideoRecord } from '../types/vidipulse';

interface VideoSwitcherStripProps {
  studioProjects: VideoProjectRecord[];
  watchedYouTubeVideos: WatchedYouTubeVideoRecord[];
  activeProjectId: string | null;
  activeYouTubeId: string | null;
  commentMode: 'studio' | 'youtube';
  onSelectStudioProject: (project: VideoProjectRecord) => void;
  onSelectYouTubeVideo: (ytVideoId: string) => void;
  onCreateNewVideo: () => void;
}

export function VideoSwitcherStrip({
  studioProjects,
  watchedYouTubeVideos,
  activeProjectId,
  activeYouTubeId,
  commentMode,
  onSelectStudioProject,
  onSelectYouTubeVideo,
  onCreateNewVideo,
}: VideoSwitcherStripProps) {
  // Exclude watched YouTube videos that are already linked to a Studio project so each video appears once
  const linkedYtIds = new Set(
    studioProjects.map((p) => p.youtubeVideoId).filter((id): id is string => Boolean(id))
  );
  const externalYouTubeVideos = watchedYouTubeVideos.filter((yt) => !linkedYtIds.has(yt.id));

  if (studioProjects.length === 0 && externalYouTubeVideos.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Your videos quick switcher"
      className="rounded-xl border border-slate-200 bg-white p-3.5"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-slate-900">Your Videos</span>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span className="text-slate-500">
            Select any video to refresh its player, live dashboard, comments &amp; replies
          </span>
        </div>

        <button
          type="button"
          onClick={onCreateNewVideo}
          className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New Video</span>
        </button>
      </div>

      <div className="flex gap-2.5 overflow-x-auto pb-1">
        {studioProjects.map((proj) => {
          const isSelected =
            proj.id === activeProjectId &&
            (commentMode === 'studio' || !activeYouTubeId || activeYouTubeId === proj.youtubeVideoId);

          return (
            <button
              key={proj.id}
              type="button"
              onClick={() => onSelectStudioProject(proj)}
              className={`group flex w-60 shrink-0 items-center gap-2.5 rounded-lg border p-2 text-left transition-colors ${
                isSelected
                  ? 'border-rose-600 bg-rose-50/60'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <div className="relative flex h-12 w-20 shrink-0 items-center justify-center overflow-hidden rounded bg-slate-900">
                {proj.thumbnailUrl ? (
                  <img
                    src={proj.thumbnailUrl}
                    alt={proj.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Film className="h-4 w-4 text-slate-400" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold text-slate-900">
                  {proj.title}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-slate-500 tabular-nums">
                  {proj.youtubeVideoId ? (
                    <span className="inline-flex items-center gap-1 font-medium text-rose-600">
                      <Youtube className="h-3 w-3 shrink-0" />
                      <span>YouTube Live</span>
                    </span>
                  ) : (
                    <span>Studio clip</span>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>{proj.duration}</span>
                </div>
              </div>
            </button>
          );
        })}

        {externalYouTubeVideos.map((yt) => {
          const isSelected = commentMode === 'youtube' && activeYouTubeId === yt.id;
          return (
            <button
              key={yt.id}
              type="button"
              onClick={() => onSelectYouTubeVideo(yt.id)}
              className={`group flex w-60 shrink-0 items-center gap-2.5 rounded-lg border p-2 text-left transition-colors ${
                isSelected
                  ? 'border-rose-600 bg-rose-50/60'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <div className="relative flex h-12 w-20 shrink-0 items-center justify-center overflow-hidden rounded bg-slate-200">
                {yt.thumbnailUrl ? (
                  <img
                    src={yt.thumbnailUrl}
                    alt={yt.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Youtube className="h-4 w-4 text-red-600" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold text-slate-900">
                  {yt.title}
                </div>
                <div className="mt-0.5 truncate text-[11px] text-slate-500 tabular-nums">
                  {yt.channelTitle} · {yt.commentCount.toLocaleString()} comments
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
