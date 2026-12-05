import { getPublicYouTubeApiKey } from '../config/clients.ts';
import { MODEL_CONFIG } from '../config/modelConfig.ts';
import type {
  YouTubeCommentThread,
  YouTubeReplyItem,
  YouTubeVideoInfo,
} from '../../src/types/vidipulse.ts';

export const YOUTUBE_VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

function stripHtmlTags(raw: string): string {
  return raw.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

async function fetchRepliesForParent(params: {
  parentId: string;
  headers: Record<string, string>;
  keyQuery: string;
}): Promise<YouTubeReplyItem[] | null> {
  try {
    const res = await fetch(
      `${MODEL_CONFIG.YOUTUBE_DATA_API_BASE_URL}/comments?part=snippet&parentId=${encodeURIComponent(params.parentId)}&maxResults=50&textFormat=plainText${params.keyQuery}`,
      { headers: params.headers, cache: 'no-store' }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      items?: Array<{
        id: string;
        snippet: {
          authorDisplayName: string;
          authorProfileImageUrl: string;
          textDisplay: string;
          publishedAt: string;
          likeCount: number;
        };
      }>;
    };
    return (json.items || [])
      .map((r) => ({
        id: r.id,
        authorDisplayName: r.snippet.authorDisplayName,
        authorProfileImageUrl: r.snippet.authorProfileImageUrl,
        textDisplay: r.snippet.textDisplay,
        publishedAt: r.snippet.publishedAt,
        likeCount: r.snippet.likeCount || 0,
      }))
      .sort((a, b) => a.publishedAt.localeCompare(b.publishedAt));
  } catch {
    return null;
  }
}

export async function fetchYouTubeVideoReactions(params: {
  videoId: string;
  bearerToken?: string | null;
}): Promise<{
  video: YouTubeVideoInfo;
  comments: YouTubeCommentThread[];
  authMode: 'oauth' | 'public_key';
  syncedAt: string;
  commentsNotice?: string;
}> {
  const publicKey = getPublicYouTubeApiKey();
  const headers: Record<string, string> = {};
  let keyQuery = '';
  let authMode: 'oauth' | 'public_key';

  if (params.bearerToken) {
    headers.Authorization = `Bearer ${params.bearerToken}`;
    authMode = 'oauth';
  } else if (publicKey) {
    keyQuery = `&key=${encodeURIComponent(publicKey)}`;
    authMode = 'public_key';
  } else {
    throw new Error(
      'Sign in with Google or configure YOUTUBE_API_KEY in Settings > Secrets to fetch public YouTube video reactions.'
    );
  }

  const videoRes = await fetch(
    `${MODEL_CONFIG.YOUTUBE_DATA_API_BASE_URL}/videos?part=snippet,statistics&id=${encodeURIComponent(params.videoId)}${keyQuery}`,
    { headers, cache: 'no-store' }
  );
  const videoJson = (await videoRes.json()) as {
    error?: { message?: string };
    items?: Array<{
      id: string;
      snippet: {
        title: string;
        description: string;
        channelTitle: string;
        channelId: string;
        publishedAt: string;
        thumbnails?: { maxres?: { url: string }; high?: { url: string }; default?: { url: string } };
      };
      statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
    }>;
  };

  if (!videoRes.ok) {
    throw new Error(
      stripHtmlTags(videoJson.error?.message || '') || 'Failed to fetch YouTube video details.'
    );
  }

  const item = videoJson.items?.[0];
  if (!item) {
    throw new Error('YouTube video not found or unavailable.');
  }

  const video: YouTubeVideoInfo = {
    id: item.id,
    title: item.snippet.title,
    description: item.snippet.description,
    channelTitle: item.snippet.channelTitle,
    channelId: item.snippet.channelId,
    publishedAt: item.snippet.publishedAt,
    thumbnailUrl:
      item.snippet.thumbnails?.maxres?.url ||
      item.snippet.thumbnails?.high?.url ||
      item.snippet.thumbnails?.default?.url ||
      '',
    viewCount: item.statistics?.viewCount || '0',
    likeCount: item.statistics?.likeCount || '0',
    commentCount: item.statistics?.commentCount || '0',
  };

  // Use order=time & maxResults=100 so brand-new comments appear immediately without relevance caching lag
  const threadsRes = await fetch(
    `${MODEL_CONFIG.YOUTUBE_DATA_API_BASE_URL}/commentThreads?part=snippet,replies&videoId=${encodeURIComponent(params.videoId)}&maxResults=100&order=time&textFormat=plainText${keyQuery}`,
    { headers, cache: 'no-store' }
  );
  const threadsJson = (await threadsRes.json()) as {
    error?: {
      message?: string;
      errors?: Array<{ reason?: string; message?: string }>;
    };
    items?: Array<{
      id: string;
      snippet: {
        totalReplyCount: number;
        topLevelComment: {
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
      replies?: {
        comments?: Array<{
          id: string;
          snippet: {
            authorDisplayName: string;
            authorProfileImageUrl: string;
            textDisplay: string;
            publishedAt: string;
            likeCount: number;
          };
        }>;
      };
    }>;
  };

  const syncedAt = new Date().toISOString();

  if (!threadsRes.ok) {
    const reason = threadsJson.error?.errors?.[0]?.reason;
    const cleaned = stripHtmlTags(threadsJson.error?.message || '');
    const isCommentsUnavailable =
      reason === 'commentsDisabled' ||
      reason === 'videoNotFound' ||
      cleaned.toLowerCase().includes('disabled comments') ||
      threadsRes.status === 403 ||
      threadsRes.status === 404;

    if (isCommentsUnavailable) {
      return {
        video,
        comments: [],
        authMode,
        syncedAt,
        commentsNotice:
          'YouTube comments are disabled or still indexing for this video (new or Private/unprocessed uploads may take a moment). Check YouTube Studio settings or refresh shortly.',
      };
    }

    throw new Error(cleaned || 'Failed to load comments for this video.');
  }

  const rawThreads = threadsJson.items || [];

  const comments: YouTubeCommentThread[] = await Promise.all(
    rawThreads.map(async (thread) => {
      const top = thread.snippet.topLevelComment;
      const inlineReplies: YouTubeReplyItem[] = (thread.replies?.comments || [])
        .map((r) => ({
          id: r.id,
          authorDisplayName: r.snippet.authorDisplayName,
          authorProfileImageUrl: r.snippet.authorProfileImageUrl,
          textDisplay: r.snippet.textDisplay,
          publishedAt: r.snippet.publishedAt,
          likeCount: r.snippet.likeCount || 0,
        }))
        .sort((a, b) => a.publishedAt.localeCompare(b.publishedAt));

      let fullReplies = inlineReplies;
      const totalReplyCount = thread.snippet.totalReplyCount || 0;
      if (totalReplyCount > inlineReplies.length) {
        const hydrated = await fetchRepliesForParent({
          parentId: top.id,
          headers,
          keyQuery,
        });
        if (hydrated && hydrated.length > 0) {
          fullReplies = hydrated;
        }
      }

      return {
        id: thread.id,
        topLevelCommentId: top.id,
        authorDisplayName: top.snippet.authorDisplayName,
        authorProfileImageUrl: top.snippet.authorProfileImageUrl,
        textDisplay: top.snippet.textDisplay,
        publishedAt: top.snippet.publishedAt,
        likeCount: top.snippet.likeCount || 0,
        totalReplyCount: Math.max(totalReplyCount, fullReplies.length),
        replies: fullReplies,
      };
    })
  );

  comments.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

  return { video, comments, authMode, syncedAt };
}
