import { useEffect, useRef, useState } from 'react';
import {
  Download,
  ExternalLink,
  Film,
  GitBranch,
  Music,
  Pause,
  Play,
  RefreshCw,
  Trash2,
  UploadCloud,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { MODEL_CONFIG } from '../config/modelConfig';
import type {
  VideoAspectRatio,
  VideoDuration,
  VideoProjectRecord,
  VideoResolution,
} from '../types/vidipulse';
import { SOUNDTRACK_PRESETS } from './soundtrackPresets';

interface VideoCinemaStageProps {
  activeProject: VideoProjectRecord | null;
  allProjects: VideoProjectRecord[];
  currentUserId: string | null;
  onSelectProject: (project: VideoProjectRecord) => void;
  onOpenPublishModal: (project: VideoProjectRecord) => void;
  onDeleteRequest: (project: VideoProjectRecord) => void;
  onRegenerateVideo: (
    project: VideoProjectRecord,
    overrides: {
      title: string;
      prompt: string;
      aspectRatio: VideoAspectRatio;
      duration: VideoDuration;
      resolution: VideoResolution;
      includeSoundtrack: boolean;
      soundtrackMood: string;
      soundtrackDirection: string;
    }
  ) => Promise<void>;
  onGenerateSoundtrack: (
    project: VideoProjectRecord,
    options?: { mood?: string; customDirection?: string }
  ) => Promise<void>;
  isGeneratingSoundtrack: boolean;
  isGenerating: boolean;
  generationMessage: string;
}

const WAVEFORM_BARS = [
  32, 54, 42, 78, 65, 48, 88, 72, 40, 60, 82, 52, 36, 70, 92, 58, 44, 76, 62, 38,
  84, 68, 50, 74, 46, 86, 64, 34, 66, 79, 51, 39,
];

export function VideoCinemaStage({
  activeProject,
  allProjects,
  currentUserId,
  onSelectProject,
  onOpenPublishModal,
  onDeleteRequest,
  onRegenerateVideo,
  onGenerateSoundtrack,
  isGeneratingSoundtrack,
  isGenerating,
  generationMessage,
}: VideoCinemaStageProps) {
  const isOwner = Boolean(activeProject && currentUserId && activeProject.ownerId === currentUserId);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [audioVolume, setAudioVolume] = useState(0.75);

  const [showScoreStudio, setShowScoreStudio] = useState(false);
  const [scorePreset, setScorePreset] = useState(SOUNDTRACK_PRESETS[0].label);
  const [scoreDirection, setScoreDirection] = useState(SOUNDTRACK_PRESETS[0].direction);

  const [showRegenVideo, setShowRegenVideo] = useState(false);
  const [regenTitle, setRegenTitle] = useState('');
  const [regenPrompt, setRegenPrompt] = useState('');
  const [regenAspect, setRegenAspect] = useState<VideoAspectRatio>(
    MODEL_CONFIG.GEMINI_DEFAULT_VIDEO_ASPECT
  );
  const [regenDuration, setRegenDuration] = useState<VideoDuration>(
    MODEL_CONFIG.GEMINI_DEFAULT_VIDEO_DURATION
  );
  const [regenResolution, setRegenResolution] = useState<VideoResolution>(
    MODEL_CONFIG.GEMINI_DEFAULT_VIDEO_RESOLUTION
  );
  const [regenIncludeSoundtrack, setRegenIncludeSoundtrack] = useState(true);

  useEffect(() => {
    setIsAudioPlaying(false);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.volume = audioVolume;
      audioRef.current.muted = isAudioMuted;
    }
  }, [activeProject?.id, activeProject?.soundtrackUrl]);

  useEffect(() => {
    if (activeProject) {
      setRegenTitle(activeProject.title);
      setRegenPrompt(activeProject.prompt);
      setRegenAspect(activeProject.aspectRatio);
      setRegenDuration(activeProject.duration);
      setRegenResolution(activeProject.resolution);
      setShowRegenVideo(false);
    }
  }, [activeProject?.id]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = audioVolume;
      audioRef.current.muted = isAudioMuted;
    }
  }, [audioVolume, isAudioMuted]);

  const syncAudioWithVideo = (shouldPlay: boolean) => {
    const vid = videoRef.current;
    const aud = audioRef.current;
    if (!vid || !aud) return;
    if (Number.isFinite(aud.duration) && aud.duration > 0) {
      aud.currentTime = vid.currentTime % aud.duration;
    }
    if (shouldPlay) {
      void aud.play().then(() => setIsAudioPlaying(true)).catch(() => {});
    } else {
      aud.pause();
      setIsAudioPlaying(false);
    }
  };

  const toggleStandaloneAudio = () => {
    const aud = audioRef.current;
    if (!aud) return;
    if (aud.paused) {
      void aud.play().then(() => setIsAudioPlaying(true)).catch(() => {});
    } else {
      aud.pause();
      setIsAudioPlaying(false);
    }
  };

  const relatedBranches = activeProject
    ? allProjects.filter(
        (p) =>
          p.id === activeProject.id ||
          p.parentVideoId === activeProject.id ||
          (activeProject.parentVideoId &&
            (p.id === activeProject.parentVideoId ||
              p.parentVideoId === activeProject.parentVideoId))
      )
    : [];

  return (
    <section className="space-y-4">
      <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
        {activeProject ? (
          <div className="relative flex aspect-video w-full items-center justify-center bg-slate-950">
            <video
              ref={videoRef}
              key={activeProject.videoUrl}
              src={activeProject.videoUrl}
              poster={activeProject.thumbnailUrl}
              controls
              playsInline
              onPlay={() => syncAudioWithVideo(true)}
              onPause={() => syncAudioWithVideo(false)}
              onSeeked={() => syncAudioWithVideo(!videoRef.current?.paused)}
              onEnded={() => {
                if (audioRef.current) {
                  audioRef.current.pause();
                  audioRef.current.currentTime = 0;
                  setIsAudioPlaying(false);
                }
              }}
              className={
                activeProject.aspectRatio === '9:16'
                  ? 'h-full max-h-[540px] w-auto object-contain'
                  : 'h-full w-full object-contain'
              }
            />
          </div>
        ) : (
          <div className="relative aspect-video w-full overflow-hidden bg-slate-900">
            <img
              src="/src/assets/images/studio_cinema_canvas_1796440061425.jpg"
              alt="Calibrated cinema studio monitor preview"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover opacity-80"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/15" />
            <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8">
              <div className="max-w-xl">
                <p className="text-xs font-medium text-rose-300">
                  Stage 1 · AI Video &amp; Soundtrack Canvas
                </p>
                <h2 className="mt-1.5 text-xl font-semibold tracking-tight text-white sm:text-2xl">
                  Generate an AI video with synced soundtrack, publish to YouTube, and track live viewer reactions
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  Create a 16:9 or 9:16 scene below, upload directly to YouTube, or select any public video in PulseUI to inspect live reaction intelligence.
                </p>
              </div>
            </div>
          </div>
        )}

        {isGenerating ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 px-6 text-center backdrop-blur-xs">
            <div className="h-10 w-10 animate-spin rounded-full border-2 border-slate-700 border-t-rose-500" />
            <p className="mt-4 text-base font-semibold text-white">
              {generationMessage || 'Rendering AI video and soundtrack...'}
            </p>
            <p className="mt-1 max-w-md text-xs text-slate-300">
              Video synthesis typically completes in 20–60 seconds. Your clip will save automatically to Cloud Firestore.
            </p>
          </div>
        ) : null}
      </div>

      {/* Synced A1 Soundtrack Track Strip (inspired by studio A1 Pulse bar) */}
      {activeProject ? (
        <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-950 px-4 py-3 text-slate-100 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md bg-rose-600/20 px-2.5 text-xs font-semibold text-rose-400">
              <Music className="h-3.5 w-3.5" />
              <span>
                {activeProject.soundtrackTitle?.startsWith('AI Doc Narrator')
                  ? 'A1 · Narrator'
                  : 'A1 · Soundtrack'}
              </span>
            </span>

            {activeProject.soundtrackUrl ? (
              <>
                <audio
                  ref={audioRef}
                  src={activeProject.soundtrackUrl}
                  loop
                  onPlay={() => setIsAudioPlaying(true)}
                  onPause={() => setIsAudioPlaying(false)}
                />
                <button
                  type="button"
                  onClick={toggleStandaloneAudio}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white/10 text-white transition-colors hover:bg-white/20"
                  aria-label={isAudioPlaying ? 'Pause soundtrack' : 'Play soundtrack'}
                >
                  {isAudioPlaying ? (
                    <Pause className="h-3.5 w-3.5" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-medium text-white">
                    {activeProject.soundtrackTitle || 'Synced AI Score'}
                  </div>
                  <div className="mt-1 flex h-3 items-end gap-0.5" aria-hidden="true">
                    {WAVEFORM_BARS.map((height, idx) => (
                      <span
                        key={idx}
                        style={{ height: `${height}%` }}
                        className={`w-1 rounded-xs transition-colors ${
                          isAudioPlaying ? 'bg-rose-500' : 'bg-slate-600'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <span className="truncate text-xs text-slate-400">
                No AI soundtrack attached to this clip yet
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {activeProject.soundtrackUrl ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsAudioMuted((m) => !m)}
                  className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white"
                  aria-label={isAudioMuted ? 'Unmute soundtrack' : 'Mute soundtrack'}
                >
                  {isAudioMuted ? (
                    <VolumeX className="h-4 w-4 text-rose-400" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isAudioMuted ? 0 : audioVolume}
                  onChange={(e) => {
                    const nextVol = Number(e.target.value);
                    setAudioVolume(nextVol);
                    if (nextVol > 0 && isAudioMuted) setIsAudioMuted(false);
                  }}
                  aria-label="Soundtrack volume"
                  className="h-1.5 w-20 cursor-pointer accent-rose-500"
                />
              </div>
            ) : null}

            {isOwner ? (
              <button
                type="button"
                disabled={isGeneratingSoundtrack}
                onClick={() => setShowScoreStudio((open) => !open)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-100 transition-colors hover:bg-slate-800 disabled:opacity-50"
              >
                <Music className="h-3.5 w-3.5 text-rose-400" />
                <span>
                  {isGeneratingSoundtrack
                    ? 'Synthesizing Score...'
                    : activeProject.soundtrackUrl
                      ? 'Regenerate Score'
                      : 'Add AI Soundtrack'}
                </span>
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {activeProject && isOwner && showScoreStudio ? (
        <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/95 p-4 text-xs text-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-semibold text-white">Customize &amp; Regenerate AI Soundtrack (Lyria)</div>
              <div className="text-[11px] text-slate-400">
                Choose a preset or describe custom drops, instruments, and ending pitch crescendos.
              </div>
            </div>
            <select
              aria-label="Regenerate soundtrack preset"
              value={scorePreset}
              onChange={(e) => {
                const next = e.target.value;
                setScorePreset(next);
                const found = SOUNDTRACK_PRESETS.find((p) => p.label === next);
                if (found) setScoreDirection(found.direction);
              }}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-100 focus:border-rose-500 focus:outline-none"
            >
              {SOUNDTRACK_PRESETS.map((preset) => (
                <option key={preset.label} value={preset.label}>
                  {preset.label}
                </option>
              ))}
            </select>
          </div>

          <textarea
            rows={2}
            value={scoreDirection}
            onChange={(e) => setScoreDirection(e.target.value)}
            maxLength={400}
            placeholder="Describe mind-blowing sounds, bass drops, and high-pitch climax towards the end..."
            className="w-full resize-none rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs leading-relaxed text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
          />

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowScoreStudio(false)}
              disabled={isGeneratingSoundtrack}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isGeneratingSoundtrack}
              onClick={() => {
                void onGenerateSoundtrack(activeProject, {
                  mood: scorePreset,
                  customDirection: scoreDirection.trim(),
                }).then(() => setShowScoreStudio(false));
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isGeneratingSoundtrack ? 'animate-spin' : ''}`} />
              <span>{isGeneratingSoundtrack ? 'Synthesizing...' : 'Synthesize New Score'}</span>
            </button>
          </div>
        </div>
      ) : null}

      {activeProject ? (
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums">
              <span>{activeProject.aspectRatio}</span>
              <span aria-hidden="true">·</span>
              <span>{activeProject.duration}</span>
              <span aria-hidden="true">·</span>
              <span>{activeProject.resolution}</span>
              <span aria-hidden="true">·</span>
              <span>
                {activeProject.branchMode === 'extend'
                  ? 'Extended from comment'
                  : activeProject.branchMode === 'edit'
                    ? 'Remixed from comment'
                    : activeProject.branchMode === 'reply_clip'
                      ? 'Video reply clip'
                      : 'Original AI generation'}
              </span>
              {activeProject.youtubeVideoId ? (
                <>
                  <span aria-hidden="true">·</span>
                  <a
                    href={
                      activeProject.youtubeUrl ||
                      `${MODEL_CONFIG.YOUTUBE_WATCH_BASE_URL}?v=${activeProject.youtubeVideoId}`
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-rose-600 hover:underline"
                  >
                    <span>YouTube ({activeProject.youtubePrivacyStatus || 'linked'})</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </>
              ) : null}
            </div>

            <h2 className="mt-1.5 text-xl font-semibold tracking-tight text-slate-900">
              {activeProject.title}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              {activeProject.prompt}
            </p>

            {activeProject.sourceCommentText ? (
              <div className="mt-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-700">
                <span className="font-semibold text-slate-900">
                  Directed by {activeProject.sourceCommentAuthor || 'Viewer'}:
                </span>{' '}
                “{activeProject.sourceCommentText}”
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap shrink-0 items-center gap-2">
            {isOwner ? (
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => setShowRegenVideo((open) => !open)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5 text-rose-600" />
                <span>Regenerate Video</span>
              </button>
            ) : null}

            {isOwner && !activeProject.youtubeVideoId ? (
              <button
                type="button"
                onClick={() => onOpenPublishModal(activeProject)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800"
              >
                <UploadCloud className="h-3.5 w-3.5" />
                <span>Publish to YouTube</span>
              </button>
            ) : null}

            <a
              href={activeProject.videoUrl}
              download={`${activeProject.id}.mp4`}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download MP4</span>
            </a>

            {isOwner ? (
              <button
                type="button"
                onClick={() => onDeleteRequest(activeProject)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                aria-label="Delete active video"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {activeProject && isOwner && showRegenVideo ? (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-xs shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-sm font-semibold text-slate-900">Regenerate / Refine Video Take</h4>
              <p className="text-[11px] text-slate-500">
                Edit the prompt or render a brand-new take linked in Scene Lineage so you can compare versions.
              </p>
            </div>
          </div>

          <div>
            <label htmlFor="regen-video-title" className="block font-medium text-slate-700">
              Take Title
            </label>
            <input
              id="regen-video-title"
              type="text"
              value={regenTitle}
              onChange={(e) => setRegenTitle(e.target.value)}
              maxLength={140}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:border-rose-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="regen-video-prompt" className="block font-medium text-slate-700">
              Scene Prompt
            </label>
            <textarea
              id="regen-video-prompt"
              rows={3}
              value={regenPrompt}
              onChange={(e) => setRegenPrompt(e.target.value)}
              maxLength={2000}
              className="mt-1 w-full resize-none rounded-lg border border-slate-200 px-3 py-2 text-xs leading-relaxed text-slate-900 focus:border-rose-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Regenerate aspect ratio"
                value={regenAspect}
                onChange={(e) => setRegenAspect(e.target.value as VideoAspectRatio)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
              >
                <option value="16:9">16:9 YouTube</option>
                <option value="9:16">9:16 Shorts</option>
              </select>
              <select
                aria-label="Regenerate duration"
                value={regenDuration}
                onChange={(e) => setRegenDuration(e.target.value as VideoDuration)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
              >
                <option value="5s">5 seconds</option>
                <option value="8s">8 seconds</option>
                <option value="10s">10 seconds</option>
                <option value="15s">15 seconds</option>
              </select>
              <select
                aria-label="Regenerate resolution"
                value={regenResolution}
                onChange={(e) => setRegenResolution(e.target.value as VideoResolution)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
              >
                <option value="360p">360p Fast</option>
                <option value="720p">720p HD</option>
                <option value="1080p">1080p Full HD</option>
              </select>
              <label className="inline-flex cursor-pointer items-center gap-1.5 pl-1 text-slate-700">
                <input
                  type="checkbox"
                  checked={regenIncludeSoundtrack}
                  onChange={(e) => setRegenIncludeSoundtrack(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-rose-600"
                />
                <span>New AI soundtrack</span>
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowRegenVideo(false)}
                disabled={isGenerating}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isGenerating || regenPrompt.trim().length < 3}
                onClick={() => {
                  void onRegenerateVideo(activeProject, {
                    title: regenTitle.trim() || activeProject.title,
                    prompt: regenPrompt.trim(),
                    aspectRatio: regenAspect,
                    duration: regenDuration,
                    resolution: regenResolution,
                    includeSoundtrack: regenIncludeSoundtrack,
                    soundtrackMood: scorePreset,
                    soundtrackDirection: scoreDirection.trim(),
                  }).then(() => setShowRegenVideo(false));
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
                <span>{isGenerating ? 'Regenerating...' : 'Generate New Take'}</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {relatedBranches.length > 1 ? (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
            <GitBranch className="h-3.5 w-3.5 text-slate-500" />
            <span>Scene Lineage ({relatedBranches.length} clips)</span>
          </div>
          <div className="flex gap-2.5 overflow-x-auto pb-1">
            {relatedBranches.map((branch) => {
              const selected = branch.id === activeProject?.id;
              return (
                <button
                  key={branch.id}
                  type="button"
                  onClick={() => onSelectProject(branch)}
                  className={`flex max-w-[240px] shrink-0 items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors ${
                    selected
                      ? 'border-rose-600 bg-rose-50/70 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Film className={`h-4 w-4 shrink-0 ${selected ? 'text-rose-600' : 'text-slate-400'}`} />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold">{branch.title}</div>
                    <div className="truncate text-[11px] text-slate-500 tabular-nums">
                      {branch.branchMode === 'original' ? 'Root scene' : branch.branchMode} · {branch.duration}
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
