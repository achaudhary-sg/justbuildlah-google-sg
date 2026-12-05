import type {
  CommentAnalysisResult,
  SimulatedReactionItem,
  VideoReactionRecord,
  YouTubeCommentThread,
} from '../types/vidipulse';

export type InstantSentimentCategory = 'positive' | 'curious' | 'creative' | 'critical';

export interface TimelinePoint {
  id: string;
  author: string;
  excerpt: string;
  timestampLabel: string;
  likes: number;
  category: InstantSentimentCategory;
  positivityScore: number; // 0 to 100
  isSimulated?: boolean;
}

export interface LiveDashboardMetrics {
  total: number;
  realCount: number;
  simulatedCount: number;
  totalReplies: number;
  totalPhotos: number;
  positive: number;
  curious: number;
  creative: number;
  critical: number;
  positivityPercent: number;
  verdictLabel: string;
  sourceMode: 'gemini' | 'instant';
  timeline: TimelinePoint[];
}

const POSITIVE_TERMS = [
  'love',
  'awesome',
  'amazing',
  'cool',
  'great',
  'nice',
  'wow',
  'brilliant',
  'fire',
  'mind blowing',
  'mind-blowing',
  'sick',
  'clean',
  'perfect',
  'epic',
  'good',
  'best',
  'super',
  'fantastic',
  'beautiful',
  'helpful',
  'congrats',
  'excited',
  'builders',
  'haha',
  'lol',
  'magic',
  'magical',
  'shiok',
  'lah',
  'legend',
  'goosebumps',
  '👍',
  '❤️',
  '🔥',
  '🙌',
  '👏',
  '😍',
  '🤩',
  '😂',
  '😮',
  '🤯',
  '✨',
  '🎬',
  '🎵',
  '🎧',
  '⚡',
  '💯',
  '🙏',
  '🎉',
  '🥳',
  '🚀',
  ';)',
  ':)',
];

const CREATIVE_TERMS = [
  'extend',
  'remix',
  'make',
  'generate',
  'add ',
  'next scene',
  'sequel',
  'what if',
  'try ',
  'could you',
  'should',
  'scene',
  'soundtrack',
  'music',
  'pitch',
  'night',
  'rain',
  'drone',
  'camera',
];

const CRITICAL_TERMS = [
  'bad',
  'worst',
  'boring',
  'hate',
  'broken',
  'fail',
  'slow',
  'ugly',
  'fake',
  'weird',
  'glitch',
  'terrible',
  'poor',
  'issue',
  'not working',
  '👎',
];

export function classifyCommentText(text: string): {
  category: InstantSentimentCategory;
  positivityScore: number;
} {
  const lower = text.toLowerCase();

  const posHits = POSITIVE_TERMS.filter((t) => lower.includes(t)).length;
  const creativeHits = CREATIVE_TERMS.filter((t) => lower.includes(t)).length;
  const critHits = CRITICAL_TERMS.filter((t) => lower.includes(t)).length;
  const hasQuestion = lower.includes('?') || /^(how|what|why|when|where|which|can)\b/i.test(lower);

  if (critHits > posHits) {
    return { category: 'critical', positivityScore: 24 };
  }
  if (creativeHits > 0 && posHits === 0) {
    return { category: 'creative', positivityScore: 78 };
  }
  if (hasQuestion && posHits === 0) {
    return { category: 'curious', positivityScore: 70 };
  }
  if (posHits > 0) {
    return {
      category: 'positive',
      positivityScore: Math.min(99, 82 + posHits * 5),
    };
  }
  if (creativeHits > 0) {
    return { category: 'creative', positivityScore: 84 };
  }
  return { category: 'positive', positivityScore: 74 };
}

function formatTimeShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Now';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

interface UnifiedItem {
  id: string;
  author: string;
  text: string;
  createdAt: string;
  likes: number;
  categoryOverride?: InstantSentimentCategory;
  scoreOverride?: number;
  isSimulated?: boolean;
}

export function buildLiveDashboardMetrics(params: {
  mode: 'studio' | 'youtube';
  studioReactions: VideoReactionRecord[];
  youtubeComments: YouTubeCommentThread[];
  geminiAnalysis: CommentAnalysisResult | null;
  simulatedReactions?: SimulatedReactionItem[];
}): LiveDashboardMetrics {
  const simulated = params.simulatedReactions ?? [];

  const postedSimYtIds = new Set<string>();
  for (const item of simulated) {
    if (item.youtubeCommentId) postedSimYtIds.add(item.youtubeCommentId);
    for (const r of item.replies) {
      if (r.youtubeCommentId) postedSimYtIds.add(r.youtubeCommentId);
    }
  }

  const realItems: UnifiedItem[] =
    params.mode === 'studio'
      ? params.studioReactions.flatMap((r) => {
          const items: UnifiedItem[] = [
            {
              id: r.id,
              author: r.authorName,
              text: r.text,
              createdAt: r.createdAt,
              likes: r.likes,
            },
          ];
          if (r.aiReply) {
            items.push({
              id: `${r.id}-reply`,
              author: 'Creator Reply',
              text: r.aiReply,
              createdAt: r.updatedAt || r.createdAt,
              likes: 1,
            });
          }
          return items;
        })
      : params.youtubeComments.flatMap((thread) => {
          const items: UnifiedItem[] = [];
          const topId = thread.topLevelCommentId || thread.id;
          if (!postedSimYtIds.has(topId)) {
            items.push({
              id: topId,
              author: thread.authorDisplayName,
              text: thread.textDisplay,
              createdAt: thread.publishedAt,
              likes: thread.likeCount,
            });
          }
          for (const reply of thread.replies) {
            if (!postedSimYtIds.has(reply.id)) {
              items.push({
                id: reply.id,
                author: reply.authorDisplayName,
                text: reply.textDisplay,
                createdAt: reply.publishedAt,
                likes: reply.likeCount,
              });
            }
          }
          return items;
        });

  const realReplyCount =
    params.mode === 'studio'
      ? params.studioReactions.filter((r) => Boolean(r.aiReply)).length
      : params.youtubeComments.reduce(
          (sum, t) => sum + t.replies.filter((r) => !postedSimYtIds.has(r.id)).length,
          0
        );

  const simulatedItems: UnifiedItem[] = simulated.flatMap((item) => [
    {
      id: item.id,
      author: item.authorName,
      text: item.text,
      createdAt: item.createdAt,
      likes: item.likes,
      categoryOverride: item.category,
      scoreOverride: item.positivityScore,
      isSimulated: true,
    },
    ...item.replies.map((reply) => ({
      id: reply.id,
      author: reply.authorName,
      text: reply.text,
      createdAt: reply.createdAt,
      likes: 2,
      isSimulated: true,
    })),
  ]);

  const simulatedReplyCount = simulated.reduce((sum, item) => sum + item.replies.length, 0);
  const totalPhotos = simulated.filter((item) => Boolean(item.photoUrl)).length;

  const allItems = [...realItems, ...simulatedItems];
  const sortedChronological = [...allItems].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt)
  );

  let positive = 0;
  let curious = 0;
  let creative = 0;
  let critical = 0;

  const scoredAll = sortedChronological.map((item) => {
    const classified =
      item.categoryOverride && typeof item.scoreOverride === 'number'
        ? { category: item.categoryOverride, positivityScore: item.scoreOverride }
        : classifyCommentText(item.text);

    if (classified.category === 'positive') positive += 1;
    else if (classified.category === 'curious') curious += 1;
    else if (classified.category === 'creative') creative += 1;
    else critical += 1;

    return {
      item,
      classified,
    };
  });

  const timeline: TimelinePoint[] = scoredAll.slice(-20).map(({ item, classified }) => ({
    id: item.id,
    author: item.author,
    excerpt: item.text.slice(0, 72),
    timestampLabel: formatTimeShort(item.createdAt),
    likes: item.likes,
    category: classified.category,
    positivityScore: classified.positivityScore,
    isSimulated: item.isSimulated,
  }));

  let sourceMode: 'gemini' | 'instant' = 'instant';
  if (params.geminiAnalysis && simulated.length === 0) {
    sourceMode = 'gemini';
    positive = params.geminiAnalysis.sentimentBreakdown.positive;
    curious = params.geminiAnalysis.sentimentBreakdown.curious;
    creative = params.geminiAnalysis.sentimentBreakdown.creativeRequests;
    critical = params.geminiAnalysis.sentimentBreakdown.critical;
  }

  const totalBreakdown = positive + curious + creative + critical;
  const upbeatCount = positive + creative + curious * 0.65;
  const positivityPercent =
    totalBreakdown > 0 ? Math.round((upbeatCount / totalBreakdown) * 100) : 0;

  let verdictLabel = 'Waiting for reactions';
  if (totalBreakdown > 0) {
    if (positivityPercent >= 82) verdictLabel = 'Electric & Overwhelmingly Positive';
    else if (positivityPercent >= 65) verdictLabel = 'Warm & Highly Engaged';
    else if (positivityPercent >= 45) verdictLabel = 'Curious & Lively Debate';
    else verdictLabel = 'Needs Attention';
  }

  return {
    total: allItems.length,
    realCount: realItems.length,
    simulatedCount: simulatedItems.length,
    totalReplies: realReplyCount + simulatedReplyCount,
    totalPhotos,
    positive,
    curious,
    creative,
    critical,
    positivityPercent,
    verdictLabel,
    sourceMode,
    timeline,
  };
}
