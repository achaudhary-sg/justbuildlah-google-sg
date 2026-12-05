export type VideoAspectRatio = '16:9' | '9:16';
export type VideoResolution = '360p' | '720p' | '1080p';
export type VideoDuration = '5s' | '8s' | '10s' | '12s' | '15s';
export type VideoVisibility = 'private' | 'public';
export type YouTubePrivacyStatus = 'private' | 'unlisted' | 'public';
export type VideoBranchMode = 'original' | 'extend' | 'edit' | 'reply_clip';

export interface VideoProjectRecord {
  id: string;
  ownerId: string;
  title: string;
  prompt: string;
  videoUrl: string;
  thumbnailUrl?: string;
  soundtrackUrl?: string;
  soundtrackTitle?: string;
  aspectRatio: VideoAspectRatio;
  duration: VideoDuration;
  resolution: VideoResolution;
  interactionId?: string;
  parentVideoId?: string;
  sourceCommentText?: string;
  sourceCommentAuthor?: string;
  branchMode: VideoBranchMode;
  youtubeVideoId?: string;
  youtubeUrl?: string;
  youtubePrivacyStatus?: YouTubePrivacyStatus;
  visibility: VideoVisibility;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface VideoReactionRecord {
  id: string;
  videoId: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  text: string;
  source: 'studio' | 'youtube';
  youtubeCommentId?: string;
  likes: number;
  aiReply?: string;
  aiReplyTone?: string;
  linkedVideoId?: string;
  linkedVideoUrl?: string;
  linkedPrompt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WatchedYouTubeVideoRecord {
  id: string;
  addedByUid: string;
  title: string;
  channelTitle: string;
  channelId: string;
  thumbnailUrl?: string;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface YouTubeChannelInfo {
  channelId: string;
  channelTitle: string;
  customUrl?: string;
  thumbnailUrl?: string;
}

export interface YouTubeVideoInfo {
  id: string;
  title: string;
  description: string;
  channelTitle: string;
  channelId: string;
  publishedAt: string;
  thumbnailUrl: string;
  viewCount: string;
  likeCount: string;
  commentCount: string;
}

export interface YouTubeReplyItem {
  id: string;
  authorDisplayName: string;
  authorProfileImageUrl: string;
  textDisplay: string;
  publishedAt: string;
  likeCount: number;
}

export interface YouTubeCommentThread {
  id: string;
  topLevelCommentId: string;
  authorDisplayName: string;
  authorProfileImageUrl: string;
  textDisplay: string;
  publishedAt: string;
  likeCount: number;
  totalReplyCount: number;
  replies: YouTubeReplyItem[];
}

export interface CommentAnalysisResult {
  overallSummary: string;
  sentimentBreakdown: {
    positive: number;
    curious: number;
    critical: number;
    creativeRequests: number;
  };
  topThemes: Array<{
    theme: string;
    count: number;
    takeaway: string;
  }>;
  videoSceneIdeas: Array<{
    sourceCommentId: string;
    author: string;
    commentExcerpt: string;
    hookTitle: string;
    suggestedVideoPrompt: string;
  }>;
  suggestedCreatorReplies: Array<{
    commentId: string;
    replyText: string;
    tone: string;
  }>;
}

export type AutonomousVibe = 'funny_magical' | 'pure_positivity' | 'mixed_debate';
export type AutonomousPace = 'natural' | 'fast' | 'turbo';

export type YouTubePostStatus = 'local' | 'posting' | 'posted' | 'failed';

export interface SimulatedReactionReply {
  id: string;
  authorName: string;
  authorBadge: string;
  text: string;
  createdAt: string;
  isCreator?: boolean;
  youtubeStatus?: YouTubePostStatus;
  youtubeCommentId?: string;
  youtubeError?: string;
}

export interface SimulatedReactionItem {
  id: string;
  authorName: string;
  authorHandle: string;
  avatarBg: string;
  avatarEmoji: string;
  text: string;
  category: 'positive' | 'curious' | 'creative' | 'critical';
  positivityScore: number;
  likes: number;
  createdAt: string;
  photoUrl?: string;
  photoCaption?: string;
  replies: SimulatedReactionReply[];
  youtubeStatus?: YouTubePostStatus;
  youtubeCommentId?: string;
  youtubeError?: string;
}

export type DocVideoMode =
  | 'product_walkthrough'
  | 'api_reference'
  | 'developer_training';

export type AudioTrackMode = 'soundtrack' | 'voiceover' | 'none';

export interface DocAttachedFilePayload {
  id: string;
  name: string;
  relativePath?: string;
  mimeType: string;
  size: number;
  kind: 'pdf' | 'image' | 'code' | 'api_spec' | 'document';
  textContent?: string;
  base64Data?: string;
}

export interface IngestedSourceSummary {
  label: string;
  kind: 'pdf' | 'image' | 'code' | 'api_spec' | 'document' | 'github_repo' | 'api_url';
  detail: string;
  status: 'ingested' | 'partial' | 'skipped';
  url?: string;
}

export interface DocVideoBlueprint {
  docMode: DocVideoMode;
  suggestedTitle: string;
  targetAudience: string;
  summary: string;
  directorPrompt: string;
  narratorScript: string;
  keyTakeaways: string[];
  discoveredApisOrModules: string[];
  storyboardChapters: Array<{
    timecode: string;
    heading: string;
    visualAction: string;
    narrationCue: string;
  }>;
  recommendedSoundtrackMood: string;
  recommendedSoundtrackDirection: string;
  ingestedSources: IngestedSourceSummary[];
}
