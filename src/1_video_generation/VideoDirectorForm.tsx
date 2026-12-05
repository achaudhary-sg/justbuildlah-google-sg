import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Clapperboard, ImagePlus, Music, X } from 'lucide-react';
import { MODEL_CONFIG } from '../config/modelConfig';
import { SOUNDTRACK_PRESETS } from './soundtrackPresets';
import type {
  VideoAspectRatio,
  VideoDuration,
  VideoResolution,
  VideoVisibility,
} from '../types/vidipulse';

interface VideoDirectorFormProps {
  onGenerate: (params: {
    title: string;
    prompt: string;
    aspectRatio: VideoAspectRatio;
    duration: VideoDuration;
    resolution: VideoResolution;
    visibility: VideoVisibility;
    referenceImageBase64?: string;
    referenceMimeType?: string;
    includeSoundtrack: boolean;
    soundtrackMood: string;
    soundtrackDirection?: string;
  }) => Promise<void>;
  isGenerating: boolean;
  isSignedIn: boolean;
  onPromptSignIn: () => void;
}

const STARTER_PROMPTS = [
  {
    title: 'Neon Tokyo Rainwalk',
    prompt:
      'Steadicam tracking shot following an umbrella-carrying courier through rain-slicked Tokyo alleyways at dusk, warm lantern reflections on wet asphalt, 35mm cinematic depth of field.',
    mood: 'Synth · Nocturne Pulse (120 BPM)',
  },
  {
    title: 'Coastal Origami Workshop',
    prompt:
      'Sunlit oceanfront wooden studio table where delicate paper cranes unfold and lift into a gentle sea breeze toward an open window overlooking crashing waves.',
    mood: 'Warm Acoustic & Ocean Piano',
  },
  {
    title: 'Orbiting Espresso Pour',
    prompt:
      'Macro slow-motion camera orbit around a ceramic cup as rich golden espresso crema swirls with steamed milk under crisp morning window light.',
    mood: 'Lo-Fi Rhodes & Crisp Percussion',
  },
];

export function VideoDirectorForm({
  onGenerate,
  isGenerating,
  isSignedIn,
  onPromptSignIn,
}: VideoDirectorFormProps) {
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>(
    MODEL_CONFIG.GEMINI_DEFAULT_VIDEO_ASPECT
  );
  const [duration, setDuration] = useState<VideoDuration>(
    MODEL_CONFIG.GEMINI_DEFAULT_VIDEO_DURATION
  );
  const [resolution, setResolution] = useState<VideoResolution>(
    MODEL_CONFIG.GEMINI_DEFAULT_VIDEO_RESOLUTION
  );
  const [visibility, setVisibility] = useState<VideoVisibility>('public');
  const [includeSoundtrack, setIncludeSoundtrack] = useState(true);
  const [soundtrackMood, setSoundtrackMood] = useState(SOUNDTRACK_PRESETS[0].label);
  const [soundtrackDirection, setSoundtrackDirection] = useState(SOUNDTRACK_PRESETS[0].direction);
  const [refImagePreview, setRefImagePreview] = useState<string | null>(null);
  const [refImageBase64, setRefImageBase64] = useState<string | undefined>(undefined);
  const [refMimeType, setRefMimeType] = useState<string | undefined>(undefined);

  const handleImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx !== -1) {
        setRefImagePreview(result);
        setRefImageBase64(result.slice(commaIdx + 1));
        setRefMimeType(file.type);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || isGenerating) return;
    await onGenerate({
      title: title.trim() || prompt.trim().slice(0, 48),
      prompt: prompt.trim(),
      aspectRatio,
      duration,
      resolution,
      visibility,
      referenceImageBase64: refImageBase64,
      referenceMimeType: refMimeType,
      includeSoundtrack,
      soundtrackMood,
      soundtrackDirection: includeSoundtrack ? soundtrackDirection.trim() : undefined,
    });
    setTitle('');
    setPrompt('');
    setRefImagePreview(null);
    setRefImageBase64(undefined);
    setRefMimeType(undefined);
  };

  return (
    <form
      id="create-video"
      onSubmit={handleSubmit}
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            01. AI Video Director
          </h3>
          <p className="text-xs text-slate-500">
            Synthesize video + synced AI soundtrack and persist to Cloud Firestore
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {STARTER_PROMPTS.map((preset) => (
            <button
              key={preset.title}
              type="button"
              onClick={() => {
                setTitle(preset.title);
                setPrompt(preset.prompt);
                setSoundtrackMood(preset.mood);
                const found = SOUNDTRACK_PRESETS.find((p) => p.label === preset.mood);
                if (found) setSoundtrackDirection(found.direction);
              }}
              className="whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
            >
              {preset.title}
            </button>
          ))}
        </div>
      </div>

      {!isSignedIn ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
          <span>Sign in with Google to save generated AI videos and reactions to your Firebase workspace.</span>
          <button
            type="button"
            onClick={onPromptSignIn}
            className="whitespace-nowrap shrink-0 font-semibold text-rose-600 hover:underline"
          >
            Sign in now
          </button>
        </div>
      ) : null}

      <div className="mt-4 grid gap-4">
        <div>
          <label htmlFor="video-title" className="block text-xs font-medium text-slate-700">
            Video Title
          </label>
          <input
            id="video-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Rainy Alleyway Short Film"
            maxLength={140}
            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="video-prompt" className="block text-xs font-medium text-slate-700">
            Scene Prompt
          </label>
          <textarea
            id="video-prompt"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={3}
            placeholder="Describe subject, camera movement, lighting, and atmosphere..."
            maxLength={2000}
            required
            className="mt-1.5 w-full resize-none rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none"
          />
        </div>

        <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/80 px-3.5 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-800">
              <input
                type="checkbox"
                checked={includeSoundtrack}
                onChange={(e) => setIncludeSoundtrack(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
              />
              <Music className="h-3.5 w-3.5 text-rose-600" />
              <span>Include Synced AI Soundtrack (A1 · Lyria)</span>
            </label>

            {includeSoundtrack ? (
              <select
                aria-label="Soundtrack Mood"
                value={soundtrackMood}
                onChange={(e) => {
                  const next = e.target.value;
                  setSoundtrackMood(next);
                  const found = SOUNDTRACK_PRESETS.find((p) => p.label === next);
                  if (found) setSoundtrackDirection(found.direction);
                }}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-rose-500 focus:outline-none"
              >
                {SOUNDTRACK_PRESETS.map((preset) => (
                  <option key={preset.label} value={preset.label}>
                    {preset.label}
                  </option>
                ))}
              </select>
            ) : null}
          </div>

          {includeSoundtrack ? (
            <input
              type="text"
              aria-label="Custom soundtrack sound direction"
              value={soundtrackDirection}
              onChange={(e) => setSoundtrackDirection(e.target.value)}
              maxLength={400}
              placeholder="Describe sound style (e.g., mind-blowing synth drops and high-pitch crescendo towards the end)"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none"
            />
          ) : null}
        </div>

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <label htmlFor="video-aspect" className="block text-xs font-medium text-slate-600">
                Aspect
              </label>
              <select
                id="video-aspect"
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as VideoAspectRatio)}
                className="mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-rose-500 focus:outline-none"
              >
                <option value="16:9">16:9 YouTube</option>
                <option value="9:16">9:16 Shorts</option>
              </select>
            </div>

            <div>
              <label htmlFor="video-duration" className="block text-xs font-medium text-slate-600">
                Duration
              </label>
              <select
                id="video-duration"
                value={duration}
                onChange={(e) => setDuration(e.target.value as VideoDuration)}
                className="mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 tabular-nums focus:border-rose-500 focus:outline-none"
              >
                <option value="5s">5 seconds</option>
                <option value="8s">8 seconds</option>
                <option value="10s">10 seconds</option>
                <option value="15s">15 seconds</option>
              </select>
            </div>

            <div>
              <label htmlFor="video-resolution" className="block text-xs font-medium text-slate-600">
                Resolution
              </label>
              <select
                id="video-resolution"
                value={resolution}
                onChange={(e) => setResolution(e.target.value as VideoResolution)}
                className="mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 tabular-nums focus:border-rose-500 focus:outline-none"
              >
                <option value="360p">360p Fast</option>
                <option value="720p">720p HD</option>
                <option value="1080p">1080p Full HD</option>
              </select>
            </div>

            <div>
              <label htmlFor="video-visibility" className="block text-xs font-medium text-slate-600">
                PulseUI Feed
              </label>
              <select
                id="video-visibility"
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as VideoVisibility)}
                className="mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-rose-500 focus:outline-none"
              >
                <option value="public">Public Showcase</option>
                <option value="private">Private Only</option>
              </select>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-600">
                Starting Frame
              </span>
              {refImagePreview ? (
                <div className="mt-1 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                  <img
                    src={refImagePreview}
                    alt="Uploaded starting frame"
                    className="h-6 w-10 rounded object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setRefImagePreview(null);
                      setRefImageBase64(undefined);
                      setRefMimeType(undefined);
                    }}
                    className="rounded p-0.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                    aria-label="Remove starting frame"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <label className="mt-1 inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50">
                  <ImagePlus className="h-3.5 w-3.5 text-slate-500" />
                  <span>Add Frame</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="sr-only"
                  />
                </label>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={isGenerating || !prompt.trim()}
            className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Clapperboard className="h-4 w-4" />
            <span>{isGenerating ? 'Generating...' : 'Generate AI Video'}</span>
          </button>
        </div>
      </div>
    </form>
  );
}
