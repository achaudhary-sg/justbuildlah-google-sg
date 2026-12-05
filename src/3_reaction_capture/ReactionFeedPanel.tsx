import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  BarChart3,
  Film,
  MessageSquarePlus,
  Play,
  Send,
  ThumbsUp,
  Volume2,
  Wand2,
} from 'lucide-react';
import type {
  AutonomousPace,
  AutonomousVibe,
  CommentAnalysisResult,
  SimulatedReactionItem,
  VideoProjectRecord,
  VideoReactionRecord,
  YouTubeCommentThread,
  YouTubeVideoInfo,
} from '../types/vidipulse';
import { GoogleSignInButton } from '../2_youtube_publishing/GoogleSignInButton';
import { extractYouTubeVideoId } from '../2_youtube_publishing/GoogleYouTubeAuth';
import { AutonomousCrowdPanel } from '../5_live_dashboard/AutonomousCrowdPanel';
import { IntelligenceInsightsCard } from '../5_live_dashboard/IntelligenceInsightsCard';
import {
  extractEmojisFromText,
  type LiveBanterExchange,
} from '../5_live_dashboard/LiveEmojiOverlay';
import { LivePositivityDashboard } from '../5_live_dashboard/LivePositivityDashboard';
import { buildLiveDashboardMetrics } from '../5_live_dashboard/sentimentCalculator';
import { SimulatedCrowdFeed } from '../5_live_dashboard/SimulatedCrowdFeed';
import { EmojiPickerButton } from '../components/EmojiPickerButton';
import { PublicVideoLookupBar } from './PublicVideoLookupBar';

function appendEmoji(current: string, emoji: string): string {
  if (!current) return emoji;
  return /\s$/.test(current) ? `${current}${emoji}` : `${current} ${emoji}`;
}

interface ReactionFeedPanelProps {
  activeContextKey: string;
  mode: 'studio' | 'youtube';
  onModeChange: (mode: 'studio' | 'youtube') => void;
  activeProject: VideoProjectRecord | null;
  studioReactions: VideoReactionRecord[];
  onAddStudioReaction: (text: string) => Promise<void>;
  onLikeStudioReaction: (reactionId: string) => Promise<void>;
  onSaveStudioReply: (reactionId: string, replyText: string) => Promise<void>;
  onGenerateVideoFromComment: (params: {
    parentProjectId?: string;
    parentInteractionId?: string;
    parentPrompt?: string;
    videoTitle: string;
    reactionId?: string;
    commentAuthor: string;
    commentText: string;
    mode: 'extend' | 'edit' | 'reply_clip';
  }) => Promise<void>;
  onDraftReply: (params: {
    videoId?: string;
    reactionId?: string;
    videoTitle: string;
    commentAuthor: string;
    commentText: string;
    tone: 'friendly' | 'witty' | 'technical' | 'video_tease';
  }) => Promise<{ replyText: string; videoPromptSuggestion: string }>;
  onSpeakText: (text: string, key: string) => Promise<void>;
  speakingKey: string | null;
  audioUrlByKey: Record<string, string>;
  onAnalyzeComments: (params: {
    videoId?: string;
    videoTitle: string;
    videoDescription: string;
    comments: Array<{ id: string; author: string; text: string; likeCount: number }>;
  }) => Promise<CommentAnalysisResult>;
  isGeneratingVideo: boolean;
  onSelectProjectById: (id: string) => void;
  // YouTube Live & Public Lookup props
  googleUser: User | null;
  hasYouTubeToken: boolean;
  isSigningIn: boolean;
  onSignInGoogle: () => void;
  publicLookupEnabled: boolean;
  youtubeUrlInput: string;
  onYoutubeUrlInputChange: (val: string) => void;
  onLoadYouTubeVideo: () => void;
  onSyncYouTubeNow: () => void;
  isLoadingYouTube: boolean;
  youtubeAuthMode: 'oauth' | 'public_key' | null;
  autoRefresh: boolean;
  onToggleAutoRefresh: () => void;
  youtubeLastSyncedAt: string | null;
  youtubeVideo: YouTubeVideoInfo | null;
  youtubeComments: YouTubeCommentThread[];
  youtubeCommentsNotice: string | null;
  onOpenLinkedYouTube: (videoIdOrUrl: string) => void;
  onRequestYouTubeReply: (thread: YouTubeCommentThread, replyText: string) => void;
  onRequestYouTubeTopComment: (text: string) => void;
  // Autonomous crowd test simulator props
  isAutonomousRunning: boolean;
  autonomousVibe: AutonomousVibe;
  autonomousPace: AutonomousPace;
  autonomousIncludePhotos: boolean;
  autonomousPostToYouTube: boolean;
  isFetchingAutonomous: boolean;
  isPostingAutonomousToYouTube: boolean;
  autonomousPostedCommentsCount: number;
  autonomousPostedRepliesCount: number;
  autonomousError: string | null;
  simulatedReactions: SimulatedReactionItem[];
  onToggleAutonomous: () => void;
  onAutonomousVibeChange: (vibe: AutonomousVibe) => void;
  onAutonomousPaceChange: (pace: AutonomousPace) => void;
  onAutonomousIncludePhotosChange: (enabled: boolean) => void;
  onAutonomousPostToYouTubeChange: (enabled: boolean) => void;
  onClearAutonomous: () => void;
}

export function ReactionFeedPanel({
  activeContextKey,
  mode,
  onModeChange,
  activeProject,
  studioReactions,
  onAddStudioReaction,
  onLikeStudioReaction,
  onSaveStudioReply,
  onGenerateVideoFromComment,
  onDraftReply,
  onSpeakText,
  speakingKey,
  audioUrlByKey,
  onAnalyzeComments,
  isGeneratingVideo,
  onSelectProjectById,
  googleUser,
  hasYouTubeToken,
  isSigningIn,
  onSignInGoogle,
  publicLookupEnabled,
  youtubeUrlInput,
  onYoutubeUrlInputChange,
  onLoadYouTubeVideo,
  onSyncYouTubeNow,
  isLoadingYouTube,
  youtubeAuthMode,
  autoRefresh,
  onToggleAutoRefresh,
  youtubeLastSyncedAt,
  youtubeVideo,
  youtubeComments,
  youtubeCommentsNotice,
  onOpenLinkedYouTube,
  onRequestYouTubeReply,
  onRequestYouTubeTopComment,
  isAutonomousRunning,
  autonomousVibe,
  autonomousPace,
  autonomousIncludePhotos,
  autonomousPostToYouTube,
  isFetchingAutonomous,
  isPostingAutonomousToYouTube,
  autonomousPostedCommentsCount,
  autonomousPostedRepliesCount,
  autonomousError,
  simulatedReactions,
  onToggleAutonomous,
  onAutonomousVibeChange,
  onAutonomousPaceChange,
  onAutonomousIncludePhotosChange,
  onAutonomousPostToYouTubeChange,
  onClearAutonomous,
}: ReactionFeedPanelProps) {
  const [studioCommentText, setStudioCommentText] = useState('');
  const [submittingStudioComment, setSubmittingStudioComment] = useState(false);
  const [studioReplyDrafts, setStudioReplyDrafts] = useState<Record<string, string>>({});
  const [savingStudioReplyId, setSavingStudioReplyId] = useState<string | null>(null);

  const [replyTone, setReplyTone] = useState<'friendly' | 'witty' | 'technical' | 'video_tease'>(
    'friendly'
  );
  const [draftingCommentId, setDraftingCommentId] = useState<string | null>(null);
  const [ytReplyDrafts, setYtReplyDrafts] = useState<Record<string, string>>({});
  const [ytTopCommentInput, setYtTopCommentInput] = useState('');

  const [analysis, setAnalysis] = useState<CommentAnalysisResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);

  // Reset per-video state cleanly whenever user switches videos
  useEffect(() => {
    setAnalysis(null);
    setPanelError(null);
    setYtReplyDrafts({});
    setStudioReplyDrafts({});
    setYtTopCommentInput('');
    setStudioCommentText('');
  }, [activeContextKey]);

  const liveMetrics = useMemo(
    () =>
      buildLiveDashboardMetrics({
        mode,
        studioReactions,
        youtubeComments,
        geminiAnalysis: analysis,
        simulatedReactions,
      }),
    [mode, studioReactions, youtubeComments, analysis, simulatedReactions]
  );

  const liveBanter = useMemo<LiveBanterExchange[]>(() => {
    const exchanges: LiveBanterExchange[] = [];
    const seenYtIds = new Set<string>();

    for (const sim of simulatedReactions) {
      if (sim.youtubeCommentId) seenYtIds.add(sim.youtubeCommentId);
      const emojis = extractEmojisFromText(`${sim.avatarEmoji} ${sim.text}`);
      exchanges.push({
        id: `sim-${sim.id}`,
        side: 'comment',
        author: sim.authorName,
        text: sim.text,
        emojis,
        timestamp: sim.createdAt,
        isYouTube: sim.youtubeStatus === 'posted',
      });
      for (const reply of sim.replies) {
        if (reply.youtubeCommentId) seenYtIds.add(reply.youtubeCommentId);
        exchanges.push({
          id: `sim-r-${reply.id}`,
          side: 'reply',
          author: reply.authorName,
          text: reply.text,
          emojis: extractEmojisFromText(reply.text),
          timestamp: reply.createdAt,
          isYouTube: reply.youtubeStatus === 'posted',
        });
      }
    }

    if (mode === 'youtube') {
      for (const thread of youtubeComments) {
        const topId = thread.topLevelCommentId || thread.id;
        if (!seenYtIds.has(topId)) {
          exchanges.push({
            id: `yt-${topId}`,
            side: 'comment',
            author: thread.authorDisplayName,
            text: thread.textDisplay,
            emojis: extractEmojisFromText(thread.textDisplay),
            timestamp: thread.publishedAt,
            isYouTube: true,
          });
        }
        for (const reply of thread.replies) {
          if (!seenYtIds.has(reply.id)) {
            exchanges.push({
              id: `yt-r-${reply.id}`,
              side: 'reply',
              author: reply.authorDisplayName,
              text: reply.textDisplay,
              emojis: extractEmojisFromText(reply.textDisplay),
              timestamp: reply.publishedAt,
              isYouTube: true,
            });
          }
        }
      }
    } else {
      for (const r of studioReactions) {
        exchanges.push({
          id: `st-${r.id}`,
          side: 'comment',
          author: r.authorName,
          text: r.text,
          emojis: extractEmojisFromText(r.text),
          timestamp: r.createdAt,
        });
        if (r.aiReply) {
          exchanges.push({
            id: `st-r-${r.id}`,
            side: 'reply',
            author: 'Creator',
            text: r.aiReply,
            emojis: extractEmojisFromText(r.aiReply),
            timestamp: r.updatedAt || r.createdAt,
          });
        }
      }
    }

    return exchanges.sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, 24);
  }, [mode, studioReactions, youtubeComments, simulatedReactions]);

  const activeVideoTitle =
    mode === 'youtube' ? youtubeVideo?.title || activeProject?.title : activeProject?.title;

  const recentSimulatedPhotos = useMemo(
    () =>
      simulatedReactions
        .filter((item) => Boolean(item.photoUrl))
        .map((item) => ({
          id: item.id,
          url: item.photoUrl!,
          caption: item.photoCaption,
          author: item.authorName,
        })),
    [simulatedReactions]
  );

  const simulatedReplyCount = useMemo(
    () => simulatedReactions.reduce((sum, item) => sum + item.replies.length, 0),
    [simulatedReactions]
  );

  const handleStudioSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = studioCommentText.trim();
    if (!trimmed || !activeProject) return;

    if (/^https?:\/\//i.test(trimmed)) {
      const ytId = extractYouTubeVideoId(trimmed);
      if (ytId) {
        setStudioCommentText('');
        onOpenLinkedYouTube(ytId);
        return;
      }
    }

    if (!googleUser) {
      onSignInGoogle();
      return;
    }
    setSubmittingStudioComment(true);
    setPanelError(null);
    try {
      await onAddStudioReaction(trimmed);
      setStudioCommentText('');
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Failed to post reaction.');
    } finally {
      setSubmittingStudioComment(false);
    }
  };

  const handleRunAnalysis = async () => {
    setPanelError(null);
    setIsAnalyzing(true);
    try {
      const simFormatted = simulatedReactions.slice(0, 25).map((s) => ({
        id: s.id,
        author: s.authorName,
        text: s.text,
        likeCount: s.likes,
      }));

      if (mode === 'studio' && activeProject) {
        const combined = [
          ...studioReactions.map((r) => ({
            id: r.id,
            author: r.authorName,
            text: r.text,
            likeCount: r.likes,
          })),
          ...simFormatted,
        ];
        if (combined.length === 0) {
          throw new Error('Add a reaction or start Auto-Crowd before running analysis.');
        }
        const res = await onAnalyzeComments({
          videoId: activeProject.id,
          videoTitle: activeProject.title,
          videoDescription: activeProject.prompt,
          comments: combined,
        });
        setAnalysis(res);
      } else if (mode === 'youtube' && youtubeVideo) {
        const combined = [
          ...youtubeComments.map((c) => ({
            id: c.topLevelCommentId,
            author: c.authorDisplayName,
            text: c.textDisplay,
            likeCount: c.likeCount,
          })),
          ...simFormatted,
        ];
        if (combined.length === 0) {
          throw new Error('Load YouTube reactions or start Auto-Crowd before running analysis.');
        }
        const res = await onAnalyzeComments({
          videoTitle: youtubeVideo.title,
          videoDescription: youtubeVideo.description,
          comments: combined,
        });
        setAnalysis(res);
      }
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Analysis failed.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleDraftStudioReply = async (reaction: VideoReactionRecord) => {
    if (!activeProject) return;
    setDraftingCommentId(reaction.id);
    setPanelError(null);
    try {
      await onDraftReply({
        videoId: activeProject.id,
        reactionId: reaction.id,
        videoTitle: activeProject.title,
        commentAuthor: reaction.authorName,
        commentText: reaction.text,
        tone: replyTone,
      });
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Could not draft reply.');
    } finally {
      setDraftingCommentId(null);
    }
  };

  const handleDraftYouTubeReply = async (thread: YouTubeCommentThread) => {
    if (!youtubeVideo) return;
    setDraftingCommentId(thread.topLevelCommentId);
    setPanelError(null);
    try {
      const res = await onDraftReply({
        videoTitle: youtubeVideo.title,
        commentAuthor: thread.authorDisplayName,
        commentText: thread.textDisplay,
        tone: replyTone,
      });
      setYtReplyDrafts((prev) => ({
        ...prev,
        [thread.topLevelCommentId]: res.replyText,
      }));
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Could not draft YouTube reply.');
    } finally {
      setDraftingCommentId(null);
    }
  };

  return (
    <section className="flex flex-col rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              onModeChange('studio');
              setAnalysis(null);
              setPanelError(null);
            }}
            className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              mode === 'studio'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Studio Reactions
          </button>
          <button
            type="button"
            onClick={() => {
              onModeChange('youtube');
              setAnalysis(null);
              setPanelError(null);
              if (activeProject?.youtubeVideoId && youtubeVideo?.id !== activeProject.youtubeVideoId) {
                onOpenLinkedYouTube(activeProject.youtubeVideoId);
              }
            }}
            className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              mode === 'youtube'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            YouTube Live
          </button>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Creator reply tone"
            value={replyTone}
            onChange={(e) =>
              setReplyTone(e.target.value as 'friendly' | 'witty' | 'technical' | 'video_tease')
            }
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-rose-500 focus:outline-none"
          >
            <option value="friendly">Tone: Friendly</option>
            <option value="witty">Tone: Witty</option>
            <option value="technical">Tone: Behind-the-scenes</option>
            <option value="video_tease">Tone: Next-scene tease</option>
          </select>

          <button
            type="button"
            onClick={handleRunAnalysis}
            disabled={
              isAnalyzing ||
              (mode === 'studio'
                ? studioReactions.length === 0 && simulatedReactions.length === 0
                : youtubeComments.length === 0 && simulatedReactions.length === 0)
            }
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <BarChart3 className="h-3.5 w-3.5 text-rose-600" />
            <span>{isAnalyzing ? 'Analyzing...' : 'Analyze Thread'}</span>
          </button>
        </div>
      </div>

      {panelError ? (
        <div className="mx-5 mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
          {panelError}
        </div>
      ) : null}

      <div className="space-y-4 p-5">
        <LivePositivityDashboard
          metrics={liveMetrics}
          analysis={analysis}
          mode={mode}
          activeVideoTitle={activeVideoTitle}
          isLiveSyncing={mode === 'studio' ? Boolean(activeProject) : autoRefresh}
          isAutonomousRunning={isAutonomousRunning}
          viewCount={mode === 'youtube' ? youtubeVideo?.viewCount : undefined}
          likeCount={mode === 'youtube' ? youtubeVideo?.likeCount : undefined}
          recentPhotos={recentSimulatedPhotos}
          liveBanter={liveBanter}
        />

        <AutonomousCrowdPanel
          isRunning={isAutonomousRunning}
          vibe={autonomousVibe}
          pace={autonomousPace}
          includePhotos={autonomousIncludePhotos}
          postToYouTube={autonomousPostToYouTube}
          hasYouTubeToken={hasYouTubeToken}
          hasYouTubeVideo={Boolean(youtubeVideo)}
          isFetchingBatch={isFetchingAutonomous}
          isPostingToYouTube={isPostingAutonomousToYouTube}
          postedCommentsCount={autonomousPostedCommentsCount}
          postedRepliesCount={autonomousPostedRepliesCount}
          error={autonomousError}
          simulatedCommentCount={simulatedReactions.length}
          simulatedReplyCount={simulatedReplyCount}
          simulatedPhotoCount={recentSimulatedPhotos.length}
          onToggle={onToggleAutonomous}
          onVibeChange={onAutonomousVibeChange}
          onPaceChange={onAutonomousPaceChange}
          onIncludePhotosChange={onAutonomousIncludePhotosChange}
          onPostToYouTubeChange={onAutonomousPostToYouTubeChange}
          onSignInGoogle={onSignInGoogle}
          onClear={onClearAutonomous}
        />

        <SimulatedCrowdFeed
          items={simulatedReactions}
          isRunning={isAutonomousRunning}
          isGeneratingVideo={isGeneratingVideo}
          onGenerateVideoFromItem={(item) =>
            onGenerateVideoFromComment({
              parentProjectId: mode === 'studio' ? activeProject?.id : undefined,
              parentInteractionId: mode === 'studio' ? activeProject?.interactionId : undefined,
              parentPrompt: mode === 'studio' ? activeProject?.prompt : undefined,
              videoTitle:
                mode === 'studio'
                  ? activeProject?.title || 'AI Video'
                  : youtubeVideo?.title || 'YouTube Video',
              commentAuthor: item.authorName,
              commentText: item.text,
              mode: mode === 'studio' ? 'extend' : 'reply_clip',
            })
          }
        />

        <IntelligenceInsightsCard
          analysis={analysis}
          isGeneratingVideo={isGeneratingVideo}
          onDismiss={() => setAnalysis(null)}
          onGenerateSceneFromIdea={(idea) =>
            onGenerateVideoFromComment({
              parentProjectId: mode === 'studio' ? activeProject?.id : undefined,
              parentInteractionId: mode === 'studio' ? activeProject?.interactionId : undefined,
              parentPrompt: mode === 'studio' ? activeProject?.prompt : undefined,
              videoTitle:
                mode === 'studio'
                  ? activeProject?.title || 'AI Video'
                  : youtubeVideo?.title || 'YouTube Video',
              reactionId: mode === 'studio' ? idea.sourceCommentId : undefined,
              commentAuthor: idea.author,
              commentText: idea.suggestedVideoPrompt,
              mode: mode === 'studio' ? 'extend' : 'reply_clip',
            })
          }
        />

        {mode === 'studio' ? (
          !activeProject ? (
            <div className="py-8 text-center">
              <p className="text-sm font-medium text-slate-900">
                Select or generate an AI video
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Your Firestore-backed studio clips and interactive reaction threads appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="space-y-2 border-b border-slate-200 pb-4">
                <form onSubmit={handleStudioSubmit} className="flex items-stretch gap-2">
                  <input
                    type="text"
                    value={studioCommentText}
                    onChange={(e) => setStudioCommentText(e.target.value)}
                    placeholder={
                      googleUser
                        ? `React in VidiPulse Studio as ${googleUser.displayName || 'Creator'}...`
                        : 'Sign in with Google to post a reaction stored in Firestore...'
                    }
                    maxLength={1200}
                    required
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none"
                  />
                  <EmojiPickerButton
                    label="Add emoji to Studio comment"
                    disabled={submittingStudioComment}
                    onSelectEmoji={(emoji) =>
                      setStudioCommentText((prev) => appendEmoji(prev, emoji))
                    }
                  />
                  <button
                    type="submit"
                    disabled={submittingStudioComment || !studioCommentText.trim()}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
                  >
                    <MessageSquarePlus className="h-3.5 w-3.5" />
                    <span>{submittingStudioComment ? 'Saving...' : 'Post Reaction'}</span>
                  </button>
                </form>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>
                    Saved in VidiPulse Firestore (not posted to YouTube.com). Use{' '}
                    <strong className="font-medium text-slate-700">YouTube Live</strong> to view or post public YouTube comments.
                  </span>
                  {activeProject.youtubeVideoId ? (
                    <button
                      type="button"
                      onClick={() => onOpenLinkedYouTube(activeProject.youtubeVideoId!)}
                      className="whitespace-nowrap shrink-0 font-semibold text-rose-600 hover:underline"
                    >
                      Open YouTube Live ({activeProject.youtubeVideoId})
                    </button>
                  ) : null}
                </div>
              </div>

              {studioReactions.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  No reactions on this clip yet. Post a suggestion above and convert it into the next AI video scene.
                </div>
              ) : (
                <ul className="divide-y divide-slate-200">
                  {studioReactions.map((reaction) => {
                    const speechKey = `studio-${reaction.id}`;
                    const audioUrl = audioUrlByKey[speechKey];
                    const isOwner = Boolean(googleUser && activeProject.ownerId === googleUser.uid);

                    return (
                      <li key={reaction.id} className="py-4 first:pt-0 last:pb-0">
                        <div className="flex items-start gap-3">
                          {reaction.authorAvatar ? (
                            <img
                              src={reaction.authorAvatar}
                              alt={reaction.authorName}
                              referrerPolicy="no-referrer"
                              className="h-8 w-8 shrink-0 rounded-full object-cover bg-slate-200"
                            />
                          ) : (
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold text-slate-700">
                              {reaction.authorName.slice(0, 1).toUpperCase()}
                            </div>
                          )}

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                              <span className="font-semibold text-slate-900">
                                {reaction.authorName}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {new Date(reaction.createdAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                            <p className="mt-1 text-sm leading-relaxed text-slate-800">
                              {reaction.text}
                            </p>

                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onLikeStudioReaction(reaction.id)}
                                className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 tabular-nums transition-colors hover:bg-slate-50 hover:text-slate-900"
                              >
                                <ThumbsUp className="h-3 w-3" />
                                <span>{reaction.likes}</span>
                              </button>

                              <button
                                type="button"
                                disabled={isGeneratingVideo}
                                onClick={() =>
                                  onGenerateVideoFromComment({
                                    parentProjectId: activeProject.id,
                                    parentInteractionId: activeProject.interactionId,
                                    parentPrompt: activeProject.prompt,
                                    videoTitle: activeProject.title,
                                    reactionId: reaction.id,
                                    commentAuthor: reaction.authorName,
                                    commentText: reaction.text,
                                    mode: 'extend',
                                  })
                                }
                                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-rose-600 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-rose-700 disabled:opacity-50"
                              >
                                <Film className="h-3 w-3" />
                                <span>Extend Video</span>
                              </button>

                              <button
                                type="button"
                                disabled={isGeneratingVideo}
                                onClick={() =>
                                  onGenerateVideoFromComment({
                                    parentProjectId: activeProject.id,
                                    parentInteractionId: activeProject.interactionId,
                                    parentPrompt: activeProject.prompt,
                                    videoTitle: activeProject.title,
                                    reactionId: reaction.id,
                                    commentAuthor: reaction.authorName,
                                    commentText: reaction.text,
                                    mode: 'edit',
                                  })
                                }
                                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
                              >
                                <Wand2 className="h-3 w-3" />
                                <span>Remix Scene</span>
                              </button>

                              {isOwner ? (
                                <button
                                  type="button"
                                  disabled={draftingCommentId === reaction.id}
                                  onClick={() => handleDraftStudioReply(reaction)}
                                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
                                >
                                  <span>
                                    {draftingCommentId === reaction.id ? 'Drafting...' : 'AI Reply'}
                                  </span>
                                </button>
                              ) : null}

                              <button
                                type="button"
                                disabled={speakingKey === speechKey}
                                onClick={() =>
                                  onSpeakText(
                                    reaction.aiReply
                                      ? `${reaction.authorName} asked: ${reaction.text}. Creator reply: ${reaction.aiReply}`
                                      : `${reaction.authorName} commented: ${reaction.text}`,
                                    speechKey
                                  )
                                }
                                className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
                              >
                                <Volume2 className="h-3 w-3" />
                                <span>{speakingKey === speechKey ? 'Synthesizing...' : 'Listen'}</span>
                              </button>
                            </div>

                            {audioUrl ? (
                              <audio controls src={audioUrl} className="mt-2.5 h-8 w-full max-w-sm" />
                            ) : null}

                            {reaction.aiReply ? (
                              <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                                <div className="font-semibold text-slate-900">
                                  Creator Reply · {reaction.aiReplyTone || 'friendly'}
                                </div>
                                <p className="mt-1 leading-relaxed">{reaction.aiReply}</p>
                              </div>
                            ) : null}

                            {isOwner ? (
                              <div className="mt-3 flex items-stretch gap-2">
                                <input
                                  type="text"
                                  value={studioReplyDrafts[reaction.id] || ''}
                                  onChange={(e) =>
                                    setStudioReplyDrafts((prev) => ({
                                      ...prev,
                                      [reaction.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Write a reply with emojis..."
                                  maxLength={1200}
                                  className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none"
                                />
                                <EmojiPickerButton
                                  label="Add emoji to Studio reply"
                                  disabled={savingStudioReplyId === reaction.id}
                                  onSelectEmoji={(emoji) =>
                                    setStudioReplyDrafts((prev) => ({
                                      ...prev,
                                      [reaction.id]: appendEmoji(prev[reaction.id] || '', emoji),
                                    }))
                                  }
                                />
                                <button
                                  type="button"
                                  disabled={
                                    savingStudioReplyId === reaction.id ||
                                    !(studioReplyDrafts[reaction.id] || '').trim()
                                  }
                                  onClick={() => {
                                    const text = (studioReplyDrafts[reaction.id] || '').trim();
                                    if (!text) return;
                                    setSavingStudioReplyId(reaction.id);
                                    void onSaveStudioReply(reaction.id, text)
                                      .then(() =>
                                        setStudioReplyDrafts((prev) => ({
                                          ...prev,
                                          [reaction.id]: '',
                                        }))
                                      )
                                      .finally(() => setSavingStudioReplyId(null));
                                  }}
                                  className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                                >
                                  <Send className="h-3 w-3" />
                                  <span>{savingStudioReplyId === reaction.id ? 'Saving...' : 'Reply'}</span>
                                </button>
                              </div>
                            ) : null}

                            {reaction.linkedVideoId ? (
                              <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50/60 px-3 py-2">
                                <div className="min-w-0 text-xs text-slate-700">
                                  <span className="font-semibold text-rose-700">
                                    AI Video Branch Ready
                                  </span>{' '}
                                  {reaction.linkedPrompt ? `— ${reaction.linkedPrompt}` : ''}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onSelectProjectById(reaction.linkedVideoId!)}
                                  className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-rose-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                                >
                                  <Play className="h-3 w-3" />
                                  <span>Watch Clip</span>
                                </button>
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )
        ) : (
          <div className="space-y-5">
            <PublicVideoLookupBar
              youtubeUrlInput={youtubeUrlInput}
              onChangeInput={onYoutubeUrlInputChange}
              onSubmitLookup={onLoadYouTubeVideo}
              onSyncNow={onSyncYouTubeNow}
              isLoading={isLoadingYouTube}
              publicLookupEnabled={publicLookupEnabled}
              hasYouTubeToken={hasYouTubeToken}
              authMode={youtubeAuthMode}
              autoRefresh={autoRefresh}
              onToggleAutoRefresh={onToggleAutoRefresh}
              hasLoadedVideo={Boolean(youtubeVideo)}
              lastSyncedAt={youtubeLastSyncedAt}
            />

            {!hasYouTubeToken && !publicLookupEnabled ? (
              <div className="flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-slate-50 py-8 px-4 text-center">
                <h4 className="text-sm font-semibold text-slate-900">
                  Connect YouTube or Add a Public YouTube Key
                </h4>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-600">
                  Sign in with Google to inspect any YouTube video and post replies, or configure <code className="font-mono">YOUTUBE_API_KEY</code> in Settings &gt; Secrets to allow credential-free public lookups.
                </p>
                <div className="mt-4">
                  <GoogleSignInButton
                    onClick={onSignInGoogle}
                    disabled={isSigningIn}
                    label={isSigningIn ? 'Connecting...' : 'Sign in with Google'}
                  />
                </div>
              </div>
            ) : null}

            {youtubeVideo ? (
              <div className="space-y-5">
                <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 sm:flex-row">
                  {youtubeVideo.thumbnailUrl ? (
                    <img
                      src={youtubeVideo.thumbnailUrl}
                      alt={youtubeVideo.title}
                      referrerPolicy="no-referrer"
                      className="h-20 w-36 shrink-0 rounded-md object-cover bg-slate-200"
                    />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 tabular-nums">
                      <span className="font-semibold text-slate-800">{youtubeVideo.channelTitle}</span>
                      <span aria-hidden="true">·</span>
                      <span>{Number(youtubeVideo.viewCount).toLocaleString()} views</span>
                      <span aria-hidden="true">·</span>
                      <span>{Number(youtubeVideo.commentCount).toLocaleString()} total comments</span>
                    </div>
                    <h4 className="mt-1 text-sm font-semibold text-slate-900">
                      {youtubeVideo.title}
                    </h4>
                  </div>
                </div>

                {hasYouTubeToken ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!ytTopCommentInput.trim()) return;
                      onRequestYouTubeTopComment(ytTopCommentInput.trim());
                      setYtTopCommentInput('');
                    }}
                    className="flex items-stretch gap-2"
                  >
                    <input
                      type="text"
                      value={ytTopCommentInput}
                      onChange={(e) => setYtTopCommentInput(e.target.value)}
                      placeholder="Write a new top-level comment on this YouTube video..."
                      maxLength={2000}
                      className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none"
                    />
                    <EmojiPickerButton
                      label="Add emoji to YouTube comment"
                      onSelectEmoji={(emoji) =>
                        setYtTopCommentInput((prev) => appendEmoji(prev, emoji))
                      }
                    />
                    <button
                      type="submit"
                      disabled={!ytTopCommentInput.trim()}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Post Comment</span>
                    </button>
                  </form>
                ) : (
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-600">
                    <span>Public read mode active. Sign in with Google to publish replies directly to YouTube.</span>
                    <button
                      type="button"
                      onClick={onSignInGoogle}
                      className="whitespace-nowrap shrink-0 font-semibold text-rose-600 hover:underline"
                    >
                      Sign in
                    </button>
                  </div>
                )}

                {youtubeCommentsNotice && youtubeComments.length === 0 ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
                    {youtubeCommentsNotice}
                  </div>
                ) : null}

                <ul className="divide-y divide-slate-200">
                  {youtubeComments.map((thread) => {
                    const draft = ytReplyDrafts[thread.topLevelCommentId] || '';
                    const speechKey = `yt-${thread.topLevelCommentId}`;
                    const audioUrl = audioUrlByKey[speechKey];
                    return (
                      <li key={thread.id} className="py-4 first:pt-0 last:pb-0">
                        <div className="flex items-start gap-3">
                          {thread.authorProfileImageUrl ? (
                            <img
                              src={thread.authorProfileImageUrl}
                              alt={thread.authorDisplayName}
                              referrerPolicy="no-referrer"
                              className="h-8 w-8 shrink-0 rounded-full object-cover bg-slate-200"
                            />
                          ) : (
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold text-slate-700">
                              {thread.authorDisplayName.slice(0, 1).toUpperCase()}
                            </div>
                          )}

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                              <span className="font-semibold text-slate-900">
                                {thread.authorDisplayName}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{thread.likeCount} likes</span>
                              <span aria-hidden="true">·</span>
                              <span>{thread.totalReplyCount} replies</span>
                            </div>
                            <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-800">
                              {thread.textDisplay}
                            </p>

                            <div className="mt-2.5 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={isGeneratingVideo}
                                onClick={() =>
                                  onGenerateVideoFromComment({
                                    videoTitle: youtubeVideo.title,
                                    commentAuthor: thread.authorDisplayName,
                                    commentText: thread.textDisplay,
                                    mode: 'reply_clip',
                                  })
                                }
                                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-rose-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50"
                              >
                                <Film className="h-3 w-3" />
                                <span>Generate AI Video Reply</span>
                              </button>

                              <button
                                type="button"
                                disabled={draftingCommentId === thread.topLevelCommentId}
                                onClick={() => handleDraftYouTubeReply(thread)}
                                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                              >
                                <span>
                                  {draftingCommentId === thread.topLevelCommentId
                                    ? 'Drafting...'
                                    : 'Draft Reply with Gemini'}
                                </span>
                              </button>

                              <button
                                type="button"
                                disabled={speakingKey === speechKey}
                                onClick={() =>
                                  onSpeakText(
                                    `${thread.authorDisplayName} wrote: ${thread.textDisplay}`,
                                    speechKey
                                  )
                                }
                                className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                              >
                                <Volume2 className="h-3 w-3" />
                                <span>{speakingKey === speechKey ? 'Synthesizing...' : 'Listen'}</span>
                              </button>
                            </div>

                            {audioUrl ? (
                              <audio controls src={audioUrl} className="mt-2.5 h-8 w-full max-w-sm" />
                            ) : null}

                            {hasYouTubeToken ? (
                              <div className="mt-3 flex items-stretch gap-2">
                                <input
                                  type="text"
                                  value={draft}
                                  onChange={(e) =>
                                    setYtReplyDrafts((prev) => ({
                                      ...prev,
                                      [thread.topLevelCommentId]: e.target.value,
                                    }))
                                  }
                                  placeholder="Write or edit reply to post on YouTube..."
                                  className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none"
                                />
                                <EmojiPickerButton
                                  label="Add emoji to YouTube reply"
                                  onSelectEmoji={(emoji) =>
                                    setYtReplyDrafts((prev) => ({
                                      ...prev,
                                      [thread.topLevelCommentId]: appendEmoji(
                                        prev[thread.topLevelCommentId] || '',
                                        emoji
                                      ),
                                    }))
                                  }
                                />
                                <button
                                  type="button"
                                  disabled={!draft.trim()}
                                  onClick={() => onRequestYouTubeReply(thread, draft.trim())}
                                  className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                                >
                                  <Send className="h-3 w-3" />
                                  <span>Reply</span>
                                </button>
                              </div>
                            ) : null}

                            {thread.replies.length > 0 ? (
                              <div className="mt-3 space-y-2 border-t border-slate-100 pt-2.5">
                                {thread.replies.map((reply) => (
                                  <div key={reply.id} className="text-xs text-slate-700">
                                    <span className="font-semibold text-slate-900">
                                      {reply.authorDisplayName}:
                                    </span>{' '}
                                    <span>{reply.textDisplay}</span>
                                  </div>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}
