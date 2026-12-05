import { Film, Youtube } from 'lucide-react';
import type { VideoProjectRecord, WatchedYouTubeVideoRecord } from '../types/vidipulse';

interface PulseVideoSelectorProps {
  studioProjects: VideoProjectRecord[];
  activeProjectId: string | null;
  onSelectStudioProject: (project: VideoProjectRecord) => void;
  watchedYouTubeVideos: WatchedYouTubeVideoRecord[];
  activeYouTubeId: string | null;
  onSelectYouTubeVideo: (ytVideoId: string) => void;
}

export function PulseVideoSelector({
  studioProjects,
  activeProjectId,
  onSelectStudioProject,
  watchedYouTubeVideos,
  activeYouTubeId,
  onSelectYouTubeVideo,
}: PulseVideoSelectorProps) {
  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            06. PulseUI Video Selector
          </h3>
          <p className="text-xs text-slate-500">
            Switch between your generated AI clips and tracked public YouTube videos to inspect live reactions
          </p>
        </div>
        <span className="text-xs text-slate-500 tabular-nums">
          {studioProjects.length} AI clips · {watchedYouTubeVideos.length} YouTube videos
        </span>
      </div>

      {studioProjects.length > 0 ? (
        <div className="space-y-2">
          <div className="text-xs font-medium text-slate-600">AI Studio Clips (Firestore)</div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {studioProjects.map((proj) => {
              const selected = proj.id === activeProjectId;
              return (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => onSelectStudioProject(proj)}
                  className={`flex items-start gap-3 rounded-lg border p-2.5 text-left transition-colors ${
                    selected
                      ? 'border-rose-600 bg-rose-50/50'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex h-12 w-20 shrink-0 items-center justify-center overflow-hidden rounded bg-slate-900">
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
                    <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                      {proj.aspectRatio} · {proj.duration} · {proj.visibility}
                      {proj.youtubeVideoId ? ' · On YouTube' : ''}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {watchedYouTubeVideos.length > 0 ? (
        <div className="space-y-2 border-t border-slate-200 pt-4">
          <div className="text-xs font-medium text-slate-600">
            Tracked YouTube Videos (Public &amp; Published)
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {watchedYouTubeVideos.map((yt) => {
              const selected = yt.id === activeYouTubeId;
              return (
                <button
                  key={yt.id}
                  type="button"
                  onClick={() => onSelectYouTubeVideo(yt.id)}
                  className={`flex items-start gap-3 rounded-lg border p-2.5 text-left transition-colors ${
                    selected
                      ? 'border-rose-600 bg-rose-50/50'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex h-12 w-20 shrink-0 items-center justify-center overflow-hidden rounded bg-slate-200">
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
        </div>
      ) : null}
    </section>
  );
}
