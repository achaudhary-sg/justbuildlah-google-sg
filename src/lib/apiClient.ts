import { MODEL_CONFIG } from '../config/modelConfig';
import type {
  AudioTrackMode,
  AutonomousVibe,
  CommentAnalysisResult,
  DocAttachedFilePayload,
  DocVideoBlueprint,
  DocVideoMode,
  SimulatedReactionItem,
  VideoAspectRatio,
  VideoDuration,
  VideoResolution,
  YouTubeChannelInfo,
  YouTubeCommentThread,
  YouTubePrivacyStatus,
  YouTubeReplyItem,
  YouTubeVideoInfo,
} from '../types/vidipulse';

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const rawText = await res.text();
  let payload: ({ error?: string } & Partial<T>) | null = null;

  if (rawText) {
    try {
      payload = JSON.parse(rawText) as { error?: string } & Partial<T>;
    } catch {
      payload = null;
    }
  }

  if (!res.ok) {
    const message = payload?.error || `Request failed (${res.status})`;
    throw new Error(message);
  }

  if (!payload || typeof payload !== 'object') {
    throw new Error(`Unexpected non-JSON response (${res.status}) from server.`);
  }

  return payload as T;
}

// Stage 1: Product & Developer Documentation Source Analysis
export async function analyzeDocSourcesApi(params: {
  docMode: DocVideoMode;
  userIntent?: string;
  duration?: VideoDuration;
  files?: DocAttachedFilePayload[];
  referenceUrls?: string[];
}): Promise<{
  blueprint: DocVideoBlueprint;
  referenceImageBase64?: string;
  referenceMimeType?: string;
}> {
  const res = await fetch(MODEL_CONFIG.API_STAGE1_ANALYZE_DOC_SOURCES, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow(res);
}

// Stage 1: AI Video & Soundtrack / Narrator Generation
export async function generateAiVideoApi(params: {
  prompt: string;
  aspectRatio: VideoAspectRatio;
  duration: VideoDuration;
  resolution: VideoResolution;
  referenceImageBase64?: string;
  referenceMimeType?: string;
  includeSoundtrack?: boolean;
  audioTrackMode?: AudioTrackMode;
  soundtrackMood?: string;
  soundtrackDirection?: string;
  voiceoverScript?: string;
  voiceoverVoice?: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
}): Promise<{
  videoUrl: string;
  thumbnailUrl?: string;
  soundtrackUrl?: string;
  soundtrackTitle?: string;
  interactionId: string;
  aspectRatio: VideoAspectRatio;
  duration: VideoDuration;
  resolution: VideoResolution;
}> {
  const res = await fetch(MODEL_CONFIG.API_STAGE1_GENERATE_VIDEO, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...params, generateThumbnail: true }),
  });
  return parseJsonOrThrow(res);
}

export async function generateAiSoundtrackApi(params: {
  scenePrompt: string;
  mood?: string;
  customDirection?: string;
}): Promise<{
  soundtrackUrl: string;
  soundtrackTitle: string;
}> {
  const res = await fetch(MODEL_CONFIG.API_STAGE1_GENERATE_SOUNDTRACK, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await parseJsonOrThrow<{
    soundtrackUrl?: string;
    soundtrackTitle?: string;
  }>(res);
  if (!data.soundtrackUrl || !data.soundtrackTitle) {
    throw new Error('Soundtrack generation completed without returning an audio URL.');
  }
  return {
    soundtrackUrl: data.soundtrackUrl,
    soundtrackTitle: data.soundtrackTitle,
  };
}

export async function deleteMediaAssetApi(mediaUrl: string): Promise<void> {
  const prefix = `${MODEL_CONFIG.API_MEDIA_BASE_PATH}/`;
  if (!mediaUrl.startsWith(prefix)) return;
  const filename = mediaUrl.slice(prefix.length);
  await fetch(`${MODEL_CONFIG.API_MEDIA_BASE_PATH}/${encodeURIComponent(filename)}`, {
    method: 'DELETE',
  });
}

// Stage 2: YouTube Publishing & Replies (sent via X-YouTube-Access-Token so preview proxies do not intercept)
export async function fetchMyYouTubeChannelApi(
  accessToken: string
): Promise<YouTubeChannelInfo | null> {
  const res = await fetch(MODEL_CONFIG.API_STAGE2_YOUTUBE_CHANNEL, {
    headers: {
      'X-YouTube-Access-Token': accessToken,
    },
  });
  const data = await parseJsonOrThrow<{ channel: YouTubeChannelInfo | null }>(res);
  return data.channel || null;
}

export async function publishVideoToYouTubeApi(params: {
  mediaUrl: string;
  title: string;
  description: string;
  privacyStatus: YouTubePrivacyStatus;
  accessToken: string;
}): Promise<{
  youtubeVideoId: string;
  youtubeUrl: string;
  channelId?: string;
  channelTitle?: string;
}> {
  const res = await fetch(MODEL_CONFIG.API_STAGE2_YOUTUBE_UPLOAD, {
    method: 'POST',
    headers: {
      'X-YouTube-Access-Token': params.accessToken,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      mediaUrl: params.mediaUrl,
      title: params.title,
      description: params.description,
      privacyStatus: params.privacyStatus,
    }),
  });
  return parseJsonOrThrow(res);
}

export async function postYouTubeReplyApi(
  parentId: string,
  textOriginal: string,
  accessToken: string
): Promise<YouTubeReplyItem> {
  const res = await fetch(MODEL_CONFIG.API_STAGE2_YOUTUBE_REPLY, {
    method: 'POST',
    headers: {
      'X-YouTube-Access-Token': accessToken,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ parentId, textOriginal }),
  });
  const data = await parseJsonOrThrow<{ reply: YouTubeReplyItem }>(res);
  return data.reply;
}

export async function postYouTubeTopCommentApi(
  videoId: string,
  channelId: string,
  textOriginal: string,
  accessToken: string
): Promise<YouTubeCommentThread> {
  const res = await fetch(MODEL_CONFIG.API_STAGE2_YOUTUBE_COMMENT, {
    method: 'POST',
    headers: {
      'X-YouTube-Access-Token': accessToken,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ videoId, channelId, textOriginal }),
  });
  const data = await parseJsonOrThrow<{ commentThread: YouTubeCommentThread }>(res);
  return data.commentThread;
}

// Stage 3: Reaction Capture (Public Key or OAuth)
export async function fetchReactionCapabilitiesApi(): Promise<{
  publicYouTubeLookupEnabled: boolean;
}> {
  const res = await fetch(MODEL_CONFIG.API_STAGE3_CAPABILITIES);
  return parseJsonOrThrow(res);
}

export async function fetchYouTubeReactionsApi(
  videoId: string,
  accessToken?: string | null
): Promise<{
  video: YouTubeVideoInfo;
  comments: YouTubeCommentThread[];
  authMode: 'oauth' | 'public_key';
  syncedAt: string;
  commentsNotice?: string;
}> {
  const headers: Record<string, string> = {};
  if (accessToken) {
    headers['X-YouTube-Access-Token'] = accessToken;
  }
  const res = await fetch(
    `${MODEL_CONFIG.API_STAGE3_YOUTUBE_REACTIONS}?videoId=${encodeURIComponent(videoId)}&_t=${Date.now()}`,
    { headers, cache: 'no-store' }
  );
  return parseJsonOrThrow(res);
}

// Stage 5: Live Intelligence, Video Remix, & TTS
export async function analyzeCommentsApi(params: {
  videoTitle: string;
  videoDescription: string;
  comments: Array<{ id: string; author: string; text: string; likeCount: number }>;
}): Promise<CommentAnalysisResult> {
  const res = await fetch(MODEL_CONFIG.API_STAGE5_ANALYZE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await parseJsonOrThrow<{ analysis: CommentAnalysisResult }>(res);
  return data.analysis;
}

export async function draftReplyApi(params: {
  videoTitle: string;
  commentAuthor: string;
  commentText: string;
  tone: 'friendly' | 'witty' | 'technical' | 'video_tease';
}): Promise<{ replyText: string; videoPromptSuggestion: string }> {
  const res = await fetch(MODEL_CONFIG.API_STAGE5_DRAFT_REPLY, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow(res);
}

export async function generateVideoFromCommentApi(params: {
  parentInteractionId?: string;
  parentPrompt?: string;
  videoTitle: string;
  commentAuthor: string;
  commentText: string;
  mode: 'extend' | 'edit' | 'reply_clip';
  aspectRatio: VideoAspectRatio;
  duration: VideoDuration;
}): Promise<{
  videoUrl: string;
  thumbnailUrl?: string;
  soundtrackUrl?: string;
  soundtrackTitle?: string;
  interactionId: string;
  directorPrompt: string;
  aspectRatio: VideoAspectRatio;
  duration: VideoDuration;
  mode: 'extend' | 'edit' | 'reply_clip';
}> {
  const res = await fetch(MODEL_CONFIG.API_STAGE5_VIDEO_FROM_COMMENT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow(res);
}

export async function speakCommentAudioApi(params: {
  text: string;
  voiceName?: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
  style?: string;
}): Promise<string> {
  const res = await fetch(MODEL_CONFIG.API_STAGE5_SPEAK, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await parseJsonOrThrow<{ audioDataUrl: string }>(res);
  return data.audioDataUrl;
}

export async function simulateReactionBatchApi(params: {
  videoTitle: string;
  videoContext: string;
  vibe: AutonomousVibe;
  count?: number;
  includePhotos?: boolean;
  batchIndex?: number;
}): Promise<SimulatedReactionItem[]> {
  const res = await fetch(MODEL_CONFIG.API_STAGE5_SIMULATE_BATCH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await parseJsonOrThrow<{ items: SimulatedReactionItem[] }>(res);
  return Array.isArray(data.items) ? data.items : [];
}
