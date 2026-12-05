import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, RefreshCw, Tv, UploadCloud, X } from 'lucide-react';
import type {
  VideoProjectRecord,
  YouTubeChannelInfo,
  YouTubePrivacyStatus,
} from '../types/vidipulse';

interface PublishToYouTubeModalProps {
  open: boolean;
  project: VideoProjectRecord | null;
  hasYouTubeToken: boolean;
  targetChannel: YouTubeChannelInfo | null;
  isLoadingChannel: boolean;
  isBusy: boolean;
  errorMessage: string | null;
  onSignIn: () => void;
  onReauthorize: () => void;
  onPublish: (params: {
    title: string;
    description: string;
    privacyStatus: YouTubePrivacyStatus;
  }) => Promise<void>;
  onClose: () => void;
}

export function PublishToYouTubeModal({
  open,
  project,
  hasYouTubeToken,
  targetChannel,
  isLoadingChannel,
  isBusy,
  errorMessage,
  onSignIn,
  onReauthorize,
  onPublish,
  onClose,
}: PublishToYouTubeModalProps) {
  const [title, setTitle] = useState(project?.title || '');
  const [description, setDescription] = useState(project?.prompt || '');
  const [privacyStatus, setPrivacyStatus] = useState<YouTubePrivacyStatus>('private');

  useEffect(() => {
    if (open && project) {
      setTitle(project.title || '');
      setDescription(project.prompt || '');
      setPrivacyStatus(project.youtubePrivacyStatus || 'private');
    }
  }, [open, project]);

  if (!open || !project) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || isBusy) return;
    await onPublish({
      title: title.trim(),
      description: description.trim(),
      privacyStatus,
    });
  };

  const looksLikeAuthError = Boolean(
    errorMessage &&
      (errorMessage.toLowerCase().includes('oauth session expired') ||
        errorMessage.toLowerCase().includes('upload permission missing') ||
        errorMessage.toLowerCase().includes('insufficient') ||
        errorMessage.toLowerCase().includes('re-sign in') ||
        errorMessage.includes('401'))
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="publish-yt-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 id="publish-yt-title" className="text-lg font-semibold text-slate-900">
              Publish AI Video to YouTube
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Uploads your generated MP4 directly to your YouTube channel and links its live video ID back to PulseUI.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close publish dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {errorMessage ? (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <div className="min-w-0 flex-1 space-y-2">
                <p className="leading-relaxed font-medium">{errorMessage}</p>
                {looksLikeAuthError ? (
                  <button
                    type="button"
                    onClick={onReauthorize}
                    disabled={isBusy}
                    className="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Re-authorize Google YouTube Access</span>
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        {!hasYouTubeToken ? (
          <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4 text-center">
            <p className="text-xs text-slate-600">
              Sign in with Google to authorize uploading this video to your YouTube channel.
            </p>
            <button
              type="button"
              onClick={onSignIn}
              className="mt-3 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              Sign in with Google
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs">
              {targetChannel?.thumbnailUrl ? (
                <img
                  src={targetChannel.thumbnailUrl}
                  alt={targetChannel.channelTitle}
                  referrerPolicy="no-referrer"
                  className="h-8 w-8 shrink-0 rounded-full object-cover bg-slate-200"
                />
              ) : (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-600">
                  <Tv className="h-4 w-4" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-medium text-slate-500">Target YouTube Channel</div>
                {isLoadingChannel ? (
                  <div className="text-slate-700">Checking signed-in YouTube channel...</div>
                ) : targetChannel ? (
                  <div className="truncate font-semibold text-slate-900">
                    {targetChannel.channelTitle}{' '}
                    {targetChannel.customUrl ? (
                      <span className="font-normal text-slate-500">({targetChannel.customUrl})</span>
                    ) : null}
                  </div>
                ) : (
                  <div className="text-slate-700">Active YouTube channel for your signed-in Google account</div>
                )}
              </div>
            </div>
            <div>
              <label htmlFor="yt-pub-title" className="block text-xs font-medium text-slate-700">
                YouTube Title
              </label>
              <input
                id="yt-pub-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={100}
                required
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="yt-pub-desc" className="block text-xs font-medium text-slate-700">
                Description
              </label>
              <textarea
                id="yt-pub-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                maxLength={4500}
                className="mt-1 w-full resize-none rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="yt-pub-privacy" className="block text-xs font-medium text-slate-700">
                YouTube Visibility
              </label>
              <select
                id="yt-pub-privacy"
                value={privacyStatus}
                onChange={(e) => setPrivacyStatus(e.target.value as YouTubePrivacyStatus)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-rose-500 focus:outline-none"
              >
                <option value="private">Private</option>
                <option value="unlisted">Unlisted</option>
                <option value="public">Public</option>
              </select>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isBusy}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy || !title.trim()}
                className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50"
              >
                <UploadCloud className="h-3.5 w-3.5" />
                <span>{isBusy ? 'Uploading to YouTube...' : 'Confirm & Upload Video'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
