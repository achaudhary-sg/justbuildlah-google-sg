import fs from 'fs';
import crypto from 'crypto';
import { resolveSafeMediaPathFromUrl } from '../1_video_generation/mediaStorage.ts';
import { toSafeProxyStatus } from '../config/clients.ts';
import { MODEL_CONFIG } from '../config/modelConfig.ts';
import type {
  YouTubeChannelInfo,
  YouTubeCommentThread,
  YouTubePrivacyStatus,
  YouTubeReplyItem,
} from '../../src/types/vidipulse.ts';

function stripHtmlTags(raw: string): string {
  return raw.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

export class YouTubeApiError extends Error {
  statusCode: number;
  reason?: string;

  constructor(message: string, statusCode = 500, reason?: string) {
    super(message);
    this.statusCode = toSafeProxyStatus(statusCode);
    this.reason = reason;
  }
}

async function parseYouTubeError(res: Response, fallbackMessage: string): Promise<YouTubeApiError> {
  const rawText = await res.text().catch(() => '');
  let parsed: {
    error?: {
      message?: string;
      errors?: Array<{ reason?: string; message?: string }>;
    };
  } = {};

  try {
    parsed = rawText ? (JSON.parse(rawText) as typeof parsed) : {};
  } catch {
    // Non-JSON response
  }

  const reason = parsed.error?.errors?.[0]?.reason;
  const rawApiMessage = parsed.error?.message || parsed.error?.errors?.[0]?.message || rawText.slice(0, 300);
  const apiMessage = stripHtmlTags(rawApiMessage);

  if (reason === 'youtubeSignupRequired') {
    return new YouTubeApiError(
      'This Google account does not have a YouTube channel yet. Create a YouTube channel on youtube.com first, then retry uploading.',
      422,
      reason
    );
  }
  if (reason === 'insufficientPermissions' || res.status === 401) {
    return new YouTubeApiError(
      `YouTube upload permission missing or expired (${apiMessage || res.status}). Re-sign in with Google and grant YouTube permissions.`,
      401,
      reason
    );
  }
  if (reason === 'accessNotConfigured' || (apiMessage && apiMessage.includes('has not been used in project'))) {
    return new YouTubeApiError(
      `YouTube Data API v3 is not enabled for this Google Cloud project (${apiMessage}). Enable YouTube Data API v3 in Google Cloud Console and retry.`,
      422,
      reason
    );
  }
  if (reason === 'uploadLimitExceeded' || reason === 'quotaExceeded') {
    return new YouTubeApiError(
      `YouTube upload quota or daily channel limit reached (${apiMessage}).`,
      429,
      reason
    );
  }

  const reasonPrefix = reason ? `[${reason}] ` : '';
  return new YouTubeApiError(
    apiMessage ? `${fallbackMessage}: ${reasonPrefix}${apiMessage}` : `${fallbackMessage} (${res.status}).`,
    toSafeProxyStatus(res.status >= 400 ? res.status : 500),
    reason
  );
}

export async function fetchMyYouTubeChannel(
  accessToken: string
): Promise<YouTubeChannelInfo | null> {
  const res = await fetch(
    `${MODEL_CONFIG.YOUTUBE_DATA_API_BASE_URL}/channels?part=snippet&mine=true`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  if (!res.ok) {
    throw await parseYouTubeError(res, 'Failed to read your YouTube channel info');
  }
  const json = (await res.json().catch(() => ({}))) as {
    items?: Array<{
      id?: string;
      snippet?: {
        title?: string;
        customUrl?: string;
        thumbnails?: { default?: { url?: string } };
      };
    }>;
  };
  const ch = json.items?.[0];
  if (!ch?.id) return null;
  return {
    channelId: ch.id,
    channelTitle: ch.snippet?.title || 'Your YouTube Channel',
    customUrl: ch.snippet?.customUrl,
    thumbnailUrl: ch.snippet?.thumbnails?.default?.url,
  };
}

export async function publishVideoToYouTube(params: {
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
  const localPath = resolveSafeMediaPathFromUrl(params.mediaUrl);
  if (!localPath || !fs.existsSync(localPath)) {
    throw new YouTubeApiError(
      'Generated video file was not found on the server disk. Please re-generate the video before uploading.',
      404
    );
  }

  const videoBuffer = fs.readFileSync(localPath);

  const initRes = await fetch(
    `${MODEL_CONFIG.YOUTUBE_UPLOAD_API_BASE_URL}/videos?uploadType=resumable&part=snippet,status`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Length': String(videoBuffer.byteLength),
        'X-Upload-Content-Type': 'video/mp4',
      },
      body: JSON.stringify({
        snippet: {
          title: params.title.slice(0, 100),
          description: params.description.slice(0, 4500),
          categoryId: '22',
        },
        status: {
          privacyStatus: params.privacyStatus,
          selfDeclaredMadeForKids: false,
        },
      }),
    }
  );

  if (!initRes.ok) {
    throw await parseYouTubeError(initRes, 'YouTube upload initialization failed');
  }

  const uploadUrl = initRes.headers.get('location');
  if (!uploadUrl) {
    throw new YouTubeApiError('YouTube did not return a resumable upload session URL.', 500);
  }

  const uploadRes = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Length': String(videoBuffer.byteLength),
      'Content-Type': 'video/mp4',
    },
    body: videoBuffer,
  });

  if (!uploadRes.ok) {
    throw await parseYouTubeError(uploadRes, 'YouTube video upload failed');
  }

  const uploadJson = (await uploadRes.json().catch(() => ({}))) as {
    id?: string;
    snippet?: {
      channelId?: string;
      channelTitle?: string;
    };
  };

  if (!uploadJson.id) {
    throw new YouTubeApiError('YouTube upload completed without returning a video ID.', 500);
  }

  return {
    youtubeVideoId: uploadJson.id,
    youtubeUrl: `${MODEL_CONFIG.YOUTUBE_WATCH_BASE_URL}?v=${uploadJson.id}`,
    channelId: uploadJson.snippet?.channelId,
    channelTitle: uploadJson.snippet?.channelTitle,
  };
}

export async function postReplyToYouTube(params: {
  parentId: string;
  textOriginal: string;
  accessToken: string;
}): Promise<YouTubeReplyItem> {
  const ytRes = await fetch(`${MODEL_CONFIG.YOUTUBE_DATA_API_BASE_URL}/comments?part=snippet`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      snippet: {
        parentId: params.parentId,
        textOriginal: params.textOriginal.trim().slice(0, 2000),
      },
    }),
  });

  if (!ytRes.ok) {
    throw await parseYouTubeError(ytRes, 'Failed to post YouTube reply');
  }

  const ytJson = (await ytRes.json()) as {
    id?: string;
    snippet?: {
      authorDisplayName?: string;
      authorProfileImageUrl?: string;
      textDisplay?: string;
      publishedAt?: string;
      likeCount?: number;
    };
  };

  return {
    id: ytJson.id || crypto.randomBytes(6).toString('hex'),
    authorDisplayName: ytJson.snippet?.authorDisplayName || 'You',
    authorProfileImageUrl: ytJson.snippet?.authorProfileImageUrl || '',
    textDisplay: ytJson.snippet?.textDisplay || params.textOriginal.trim(),
    publishedAt: ytJson.snippet?.publishedAt || new Date().toISOString(),
    likeCount: ytJson.snippet?.likeCount || 0,
  };
}

export async function postTopCommentToYouTube(params: {
  videoId: string;
  channelId?: string;
  textOriginal: string;
  accessToken: string;
}): Promise<YouTubeCommentThread> {
  const ytRes = await fetch(`${MODEL_CONFIG.YOUTUBE_DATA_API_BASE_URL}/commentThreads?part=snippet`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      snippet: {
        ...(params.channelId ? { channelId: params.channelId } : {}),
        videoId: params.videoId,
        topLevelComment: {
          snippet: {
            textOriginal: params.textOriginal.trim().slice(0, 2000),
          },
        },
      },
    }),
  });

  if (!ytRes.ok) {
    throw await parseYouTubeError(ytRes, 'Failed to post YouTube comment');
  }

  const ytJson = (await ytRes.json()) as {
    id?: string;
    snippet?: {
      topLevelComment?: {
        id: string;
        snippet: {
          authorDisplayName: string;
          authorProfileImageUrl: string;
          textDisplay: string;
          publishedAt: string;
          likeCount: number;
        };
      };
    };
  };

  const top = ytJson.snippet?.topLevelComment;
  return {
    id: ytJson.id || crypto.randomBytes(6).toString('hex'),
    topLevelCommentId: top?.id || '',
    authorDisplayName: top?.snippet.authorDisplayName || 'You',
    authorProfileImageUrl: top?.snippet.authorProfileImageUrl || '',
    textDisplay: top?.snippet.textDisplay || params.textOriginal.trim(),
    publishedAt: top?.snippet.publishedAt || new Date().toISOString(),
    likeCount: top?.snippet.likeCount || 0,
    totalReplyCount: 0,
    replies: [],
  };
}
