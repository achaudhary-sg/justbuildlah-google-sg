import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { LogOut } from 'lucide-react';
import {
  analyzeCommentsApi,
  deleteMediaAssetApi,
  draftReplyApi,
  fetchMyYouTubeChannelApi,
  fetchReactionCapabilitiesApi,
  fetchYouTubeReactionsApi,
  generateAiSoundtrackApi,
  generateAiVideoApi,
  generateVideoFromCommentApi,
  postYouTubeReplyApi,
  postYouTubeTopCommentApi,
  publishVideoToYouTubeApi,
  speakCommentAudioApi,
} from './lib/apiClient';
import { MODEL_CONFIG } from './config/modelConfig';
import { VideoCinemaStage } from './1_video_generation/VideoCinemaStage';
import { VideoDirectorForm } from './1_video_generation/VideoDirectorForm';
import { GoogleSignInButton } from './2_youtube_publishing/GoogleSignInButton';
import {
  extractYouTubeVideoId,
  getCachedYouTubeToken,
  initYouTubeAuth,
  signInWithYouTubeAccess,
  signOutYouTube,
} from './2_youtube_publishing/GoogleYouTubeAuth';
import { PublishToYouTubeModal } from './2_youtube_publishing/PublishToYouTubeModal';
import { ReactionFeedPanel } from './3_reaction_capture/ReactionFeedPanel';
import {
  addReactionToFirestore,
  attachLinkedBranchInFirestore,
  attachReactionReplyInFirestore,
  createVideoProjectInFirestore,
  deleteVideoProjectFromFirestore,
  likeReactionInFirestore,
  saveReactionAnalysisInFirestore,
  saveWatchedYouTubeVideoInFirestore,
  subscribeOwnerVideos,
  subscribePublicVideos,
  subscribePublicWatchedYouTubeVideos,
  subscribeVideoReactions,
  updateVideoSoundtrackInFirestore,
  updateVideoYouTubeLink,
} from './4_firebase_persistence/firestoreRepositories';
import { useAutonomousCrowd } from './5_live_dashboard/useAutonomousCrowd';
import { PulseVideoSelector } from './6_video_selector/PulseVideoSelector';
import { VideoSwitcherStrip } from './6_video_selector/VideoSwitcherStrip';
import { ConfirmDialog } from './components/ConfirmDialog';
import { StackArchitectureSection } from './components/StackArchitectureSection';
import type {
  AudioTrackMode,
  VideoAspectRatio,
  VideoDuration,
  VideoProjectRecord,
  VideoReactionRecord,
  VideoResolution,
  VideoVisibility,
  WatchedYouTubeVideoRecord,
  YouTubeChannelInfo,
  YouTubeCommentThread,
  YouTubePrivacyStatus,
  YouTubeVideoInfo,
} from './types/vidipulse';

type PendingConfirmAction =
  | { type: 'delete_project'; project: VideoProjectRecord }
  | { type: 'yt_reply'; thread: YouTubeCommentThread; replyText: string }
  | { type: 'yt_comment'; videoId: string; channelId: string; text: string };

export default function App() {
  const [publicVideos, setPublicVideos] = useState<VideoProjectRecord[]>([]);
  const [ownerVideos, setOwnerVideos] = useState<VideoProjectRecord[]>([]);
  const [watchedYouTubeVideos, setWatchedYouTubeVideos] = useState<WatchedYouTubeVideoRecord[]>([]);

  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [studioReactions, setStudioReactions] = useState<VideoReactionRecord[]>([]);
  const [commentMode, setCommentMode] = useState<'studio' | 'youtube'>('studio');

  const [isGeneratingVideo, setIsGeneratingVideo] = useState(false);
  const [isGeneratingSoundtrack, setIsGeneratingSoundtrack] = useState(false);
  const [generationMessage, setGenerationMessage] = useState('');
  const [globalError, setGlobalError] = useState<string | null>(null);

  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const [audioUrlByKey, setAudioUrlByKey] = useState<Record<string, string>>({});

  // Auth & YouTube state
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [hasYouTubeToken, setHasYouTubeToken] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [publicLookupEnabled, setPublicLookupEnabled] = useState(false);

  const [youtubeUrlInput, setYoutubeUrlInput] = useState('');
  const [isLoadingYouTube, setIsLoadingYouTube] = useState(false);
  const [youtubeAuthMode, setYoutubeAuthMode] = useState<'oauth' | 'public_key' | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [youtubeVideo, setYoutubeVideo] = useState<YouTubeVideoInfo | null>(null);
  const [youtubeComments, setYoutubeComments] = useState<YouTubeCommentThread[]>([]);
  const [youtubeCommentsNotice, setYoutubeCommentsNotice] = useState<string | null>(null);
  const [youtubeLastSyncedAt, setYoutubeLastSyncedAt] = useState<string | null>(null);
  const autoLoadedYouTubeIdRef = useRef<string | null>(null);
  const hasAutoOpenedYouTubeRef = useRef(false);
  const lastSavedWatchedKeyRef = useRef<string | null>(null);

  const [publishTargetProject, setPublishTargetProject] = useState<VideoProjectRecord | null>(null);
  const [targetYouTubeChannel, setTargetYouTubeChannel] = useState<YouTubeChannelInfo | null>(null);
  const [isLoadingChannel, setIsLoadingChannel] = useState(false);
  const [isPublishingYouTube, setIsPublishingYouTube] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishSuccess, setPublishSuccess] = useState<{
    youtubeVideoId: string;
    youtubeUrl: string;
    channelTitle?: string;
  } | null>(null);

  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmAction | null>(null);
  const [isConfirmBusy, setIsConfirmBusy] = useState(false);

  // Merge owner & public videos cleanly without duplicates
  const allProjects = useMemo(() => {
    const map = new Map<string, VideoProjectRecord>();
    for (const p of ownerVideos) map.set(p.id, p);
    for (const p of publicVideos) {
      if (!map.has(p.id)) map.set(p.id, p);
    }
    return Array.from(map.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [ownerVideos, publicVideos]);

  const activeProject = allProjects.find((p) => p.id === activeProjectId) || allProjects[0] || null;

  const autonomousCrowd = useAutonomousCrowd({
    videoTitle:
      commentMode === 'youtube' && youtubeVideo
        ? youtubeVideo.title
        : activeProject?.title || 'VidiPulse Studio Video',
    videoContext:
      commentMode === 'youtube' && youtubeVideo
        ? youtubeVideo.description
        : activeProject?.prompt || 'AI generated video premiere on VidiPulse Studio',
    youtubeVideo,
    hasYouTubeToken,
    getYouTubeAccessToken: getCachedYouTubeToken,
    onYouTubeCommentPosted: (createdThread) => {
      setYoutubeComments((prev) => {
        if (prev.some((t) => t.topLevelCommentId === createdThread.topLevelCommentId)) {
          return prev;
        }
        return [createdThread, ...prev];
      });
    },
    onYouTubeReplyPosted: (parentCommentId, reply) => {
      setYoutubeComments((prev) =>
        prev.map((t) =>
          t.topLevelCommentId === parentCommentId
            ? {
                ...t,
                totalReplyCount: t.totalReplyCount + 1,
                replies: t.replies.some((r) => r.id === reply.id)
                  ? t.replies
                  : [...t.replies, reply],
              }
            : t
        )
      );
    },
  });

  useEffect(() => {
    void fetchReactionCapabilitiesApi()
      .then((res) => setPublicLookupEnabled(res.publicYouTubeLookupEnabled))
      .catch(() => setPublicLookupEnabled(false));
  }, []);

  useEffect(() => {
    const unsubAuth = initYouTubeAuth((user, token) => {
      setGoogleUser(user);
      setHasYouTubeToken(Boolean(token));
      setAuthReady(true);
    });
    return () => unsubAuth();
  }, []);

  // Public Firestore streams
  useEffect(() => {
    const unsubPublicVideos = subscribePublicVideos(setPublicVideos);
    const unsubWatchedYt = subscribePublicWatchedYouTubeVideos(setWatchedYouTubeVideos);
    return () => {
      unsubPublicVideos();
      unsubWatchedYt();
    };
  }, []);

  // Owner Firestore stream (gated on authReady + uid)
  const uid = googleUser?.uid || null;
  useEffect(() => {
    if (!authReady || !uid) {
      setOwnerVideos([]);
      return;
    }
    const unsubOwner = subscribeOwnerVideos(uid, setOwnerVideos);
    return () => unsubOwner();
  }, [authReady, uid]);

  // Real-time reactions listener for active video
  const currentVideoId = activeProject?.id || null;
  useEffect(() => {
    if (!currentVideoId) {
      setStudioReactions([]);
      return;
    }
    const unsubReactions = subscribeVideoReactions(currentVideoId, setStudioReactions);
    return () => unsubReactions();
  }, [currentVideoId]);

  const handleSignInGoogle = async (forceConsent = false) => {
    setIsSigningIn(true);
    setGlobalError(null);
    setPublishError(null);
    try {
      const { user } = await signInWithYouTubeAccess(forceConsent);
      setGoogleUser(user);
      setHasYouTubeToken(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setGlobalError(msg);
      setPublishError(msg);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOutYouTube();
    setGoogleUser(null);
    setHasYouTubeToken(false);
    setTargetYouTubeChannel(null);
    setAutoRefresh(false);
  };

  useEffect(() => {
    if (!hasYouTubeToken) {
      setTargetYouTubeChannel(null);
      return;
    }
    const token = getCachedYouTubeToken();
    if (!token) return;
    let cancelled = false;
    setIsLoadingChannel(true);
    void fetchMyYouTubeChannelApi(token)
      .then((ch) => {
        if (!cancelled) setTargetYouTubeChannel(ch);
      })
      .catch(() => {
        if (!cancelled) setTargetYouTubeChannel(null);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingChannel(false);
      });
    return () => {
      cancelled = true;
    };
  }, [hasYouTubeToken]);

  const handleGenerateVideo = async (params: {
    title: string;
    prompt: string;
    aspectRatio: VideoAspectRatio;
    duration: VideoDuration;
    resolution: VideoResolution;
    visibility: VideoVisibility;
    referenceImageBase64?: string;
    referenceMimeType?: string;
    includeSoundtrack: boolean;
    audioTrackMode: AudioTrackMode;
    soundtrackMood: string;
    soundtrackDirection?: string;
    voiceoverScript?: string;
    voiceoverVoice?: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
  }) => {
    if (!googleUser) {
      await handleSignInGoogle();
      return;
    }

    setIsGeneratingVideo(true);
    setGenerationMessage(
      params.audioTrackMode === 'voiceover'
        ? 'Rendering AI documentation video & synced narrator voiceover...'
        : params.audioTrackMode === 'soundtrack'
          ? 'Rendering AI video & Lyria soundtrack...'
          : 'Rendering AI video...'
    );
    setGlobalError(null);
    try {
      const generated = await generateAiVideoApi({
        prompt: params.prompt,
        aspectRatio: params.aspectRatio,
        duration: params.duration,
        resolution: params.resolution,
        referenceImageBase64: params.referenceImageBase64,
        referenceMimeType: params.referenceMimeType,
        includeSoundtrack: params.includeSoundtrack,
        audioTrackMode: params.audioTrackMode,
        soundtrackMood: params.soundtrackMood,
        soundtrackDirection: params.soundtrackDirection,
        voiceoverScript: params.voiceoverScript,
        voiceoverVoice: params.voiceoverVoice,
      });

      const newId = await createVideoProjectInFirestore({
        ownerId: googleUser.uid,
        title: params.title,
        prompt: params.prompt,
        videoUrl: generated.videoUrl,
        thumbnailUrl: generated.thumbnailUrl,
        soundtrackUrl: generated.soundtrackUrl,
        soundtrackTitle: generated.soundtrackTitle,
        aspectRatio: generated.aspectRatio,
        duration: generated.duration,
        resolution: generated.resolution,
        interactionId: generated.interactionId,
        branchMode: 'original',
        visibility: params.visibility,
      });

      autonomousCrowd.stop();
      autonomousCrowd.clear();
      setYoutubeVideo(null);
      setYoutubeComments([]);
      setYoutubeCommentsNotice(null);
      setYoutubeLastSyncedAt(null);
      setYoutubeUrlInput('');
      setActiveProjectId(newId);
      setCommentMode('studio');
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Video generation failed.');
    } finally {
      setIsGeneratingVideo(false);
      setGenerationMessage('');
    }
  };

  const handleRegenerateVideo = async (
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
  ) => {
    if (!googleUser || project.ownerId !== googleUser.uid) return;
    setIsGeneratingVideo(true);
    setGenerationMessage(
      overrides.includeSoundtrack
        ? 'Regenerating new AI video take & Lyria soundtrack...'
        : 'Regenerating new AI video take...'
    );
    setGlobalError(null);
    try {
      const generated = await generateAiVideoApi({
        prompt: overrides.prompt,
        aspectRatio: overrides.aspectRatio,
        duration: overrides.duration,
        resolution: overrides.resolution,
        includeSoundtrack: overrides.includeSoundtrack,
        soundtrackMood: overrides.soundtrackMood,
        soundtrackDirection: overrides.soundtrackDirection,
      });

      const newId = await createVideoProjectInFirestore({
        ownerId: googleUser.uid,
        title: overrides.title,
        prompt: overrides.prompt,
        videoUrl: generated.videoUrl,
        thumbnailUrl: generated.thumbnailUrl,
        soundtrackUrl: generated.soundtrackUrl,
        soundtrackTitle: generated.soundtrackTitle,
        aspectRatio: generated.aspectRatio,
        duration: generated.duration,
        resolution: generated.resolution,
        interactionId: generated.interactionId,
        parentVideoId: project.parentVideoId || project.id,
        branchMode: 'edit',
        visibility: project.visibility,
      });

      autonomousCrowd.stop();
      autonomousCrowd.clear();
      setYoutubeVideo(null);
      setYoutubeComments([]);
      setYoutubeCommentsNotice(null);
      setYoutubeLastSyncedAt(null);
      setYoutubeUrlInput('');
      setActiveProjectId(newId);
      setCommentMode('studio');
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Video regeneration failed.');
    } finally {
      setIsGeneratingVideo(false);
      setGenerationMessage('');
    }
  };

  const handleGenerateSoundtrack = async (
    project: VideoProjectRecord,
    options?: { mood?: string; customDirection?: string }
  ) => {
    if (!googleUser || project.ownerId !== googleUser.uid) return;
    setIsGeneratingSoundtrack(true);
    setGlobalError(null);
    try {
      const score = await generateAiSoundtrackApi({
        scenePrompt: project.prompt?.trim() || project.title?.trim() || 'Cinematic video score',
        mood: options?.mood,
        customDirection: options?.customDirection,
      });
      await updateVideoSoundtrackInFirestore({
        videoId: project.id,
        soundtrackUrl: score.soundtrackUrl,
        soundtrackTitle: score.soundtrackTitle,
      });
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Soundtrack generation failed.');
    } finally {
      setIsGeneratingSoundtrack(false);
    }
  };

  const handleGenerateVideoFromComment = async (params: {
    parentProjectId?: string;
    parentInteractionId?: string;
    parentPrompt?: string;
    videoTitle: string;
    reactionId?: string;
    commentAuthor: string;
    commentText: string;
    mode: 'extend' | 'edit' | 'reply_clip';
  }) => {
    if (!googleUser) {
      await handleSignInGoogle();
      return;
    }

    setIsGeneratingVideo(true);
    setGenerationMessage(
      params.mode === 'edit'
        ? `Remixing scene from ${params.commentAuthor}'s comment...`
        : params.mode === 'extend'
          ? `Extending video from ${params.commentAuthor}'s comment...`
          : `Generating AI video reply for ${params.commentAuthor}...`
    );
    setGlobalError(null);
    try {
      const result = await generateVideoFromCommentApi({
        parentInteractionId: params.parentInteractionId,
        parentPrompt: params.parentPrompt,
        videoTitle: params.videoTitle,
        commentAuthor: params.commentAuthor,
        commentText: params.commentText,
        mode: params.mode,
        aspectRatio: activeProject?.aspectRatio || MODEL_CONFIG.GEMINI_DEFAULT_VIDEO_ASPECT,
        duration: MODEL_CONFIG.GEMINI_DEFAULT_VIDEO_DURATION,
      });

      const newId = await createVideoProjectInFirestore({
        ownerId: googleUser.uid,
        title: `${params.mode === 'edit' ? 'Remix' : params.mode === 'extend' ? 'Continuation' : 'Video Reply'} for ${params.commentAuthor}`,
        prompt: result.directorPrompt,
        videoUrl: result.videoUrl,
        thumbnailUrl: result.thumbnailUrl,
        soundtrackUrl: result.soundtrackUrl,
        soundtrackTitle: result.soundtrackTitle,
        aspectRatio: result.aspectRatio,
        duration: result.duration,
        resolution: activeProject?.resolution || MODEL_CONFIG.GEMINI_DEFAULT_VIDEO_RESOLUTION,
        interactionId: result.interactionId,
        parentVideoId: params.parentProjectId,
        sourceCommentText: params.commentText.slice(0, 400),
        sourceCommentAuthor: params.commentAuthor.slice(0, 100),
        branchMode: result.mode,
        visibility: activeProject?.visibility || 'public',
      });

      if (params.parentProjectId && params.reactionId && activeProject?.ownerId === googleUser.uid) {
        await attachLinkedBranchInFirestore({
          videoId: params.parentProjectId,
          reactionId: params.reactionId,
          linkedVideoId: newId,
          linkedVideoUrl: result.videoUrl,
          linkedPrompt: result.directorPrompt,
        });
      }

      autonomousCrowd.stop();
      autonomousCrowd.clear();
      setYoutubeVideo(null);
      setYoutubeComments([]);
      setYoutubeCommentsNotice(null);
      setYoutubeLastSyncedAt(null);
      setYoutubeUrlInput('');
      setActiveProjectId(newId);
      setCommentMode('studio');
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to generate video from comment.');
    } finally {
      setIsGeneratingVideo(false);
      setGenerationMessage('');
    }
  };

  const handleAddStudioReaction = async (text: string) => {
    if (!activeProject || !googleUser) return;
    await addReactionToFirestore({
      videoId: activeProject.id,
      authorId: googleUser.uid,
      authorName: googleUser.displayName || googleUser.email || 'Viewer',
      authorAvatar: googleUser.photoURL || undefined,
      text,
      source: 'studio',
    });
  };

  const handleLikeStudioReaction = async (reactionId: string) => {
    if (!activeProject) return;
    if (!googleUser) {
      await handleSignInGoogle();
      return;
    }
    await likeReactionInFirestore(activeProject.id, reactionId);
  };

  const handleDraftReply = async (params: {
    videoId?: string;
    reactionId?: string;
    videoTitle: string;
    commentAuthor: string;
    commentText: string;
    tone: 'friendly' | 'witty' | 'technical' | 'video_tease';
  }) => {
    const result = await draftReplyApi({
      videoTitle: params.videoTitle,
      commentAuthor: params.commentAuthor,
      commentText: params.commentText,
      tone: params.tone,
    });
    if (params.videoId && params.reactionId && googleUser) {
      await attachReactionReplyInFirestore({
        videoId: params.videoId,
        reactionId: params.reactionId,
        aiReply: result.replyText,
        aiReplyTone: params.tone,
      });
    }
    return result;
  };

  const handleSaveStudioReply = async (reactionId: string, replyText: string) => {
    if (!activeProject || !googleUser || activeProject.ownerId !== googleUser.uid) return;
    await attachReactionReplyInFirestore({
      videoId: activeProject.id,
      reactionId,
      aiReply: replyText.trim(),
      aiReplyTone: 'creator',
    });
  };

  const handleAnalyzeComments = async (params: {
    videoId?: string;
    videoTitle: string;
    videoDescription: string;
    comments: Array<{ id: string; author: string; text: string; likeCount: number }>;
  }) => {
    const analysis = await analyzeCommentsApi({
      videoTitle: params.videoTitle,
      videoDescription: params.videoDescription,
      comments: params.comments,
    });
    if (params.videoId && googleUser && activeProject?.ownerId === googleUser.uid) {
      await saveReactionAnalysisInFirestore({
        videoId: params.videoId,
        ownerId: googleUser.uid,
        analysis,
      });
    }
    return analysis;
  };

  const handleSpeakText = async (text: string, key: string) => {
    setSpeakingKey(key);
    setGlobalError(null);
    try {
      const audioDataUrl = await speakCommentAudioApi({
        text,
        voiceName: MODEL_CONFIG.GEMINI_DEFAULT_TTS_VOICE,
      });
      setAudioUrlByKey((prev) => ({ ...prev, [key]: audioDataUrl }));
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Speech synthesis failed.');
    } finally {
      setSpeakingKey(null);
    }
  };

  const loadYouTubeByIdOrUrl = useCallback(
    async (rawInput: string, options?: { silentOnError?: boolean }) => {
      const videoId = extractYouTubeVideoId(rawInput);
      if (!videoId) {
        if (!options?.silentOnError) {
          setGlobalError('Enter a valid YouTube URL or 11-character video ID.');
        }
        return;
      }

      const token = getCachedYouTubeToken();
      setIsLoadingYouTube(true);
      if (!options?.silentOnError) {
        setGlobalError(null);
      }
      try {
        const data = await fetchYouTubeReactionsApi(videoId, token);
        setYoutubeVideo(data.video);
        setYoutubeComments(data.comments);
        setYoutubeCommentsNotice(data.commentsNotice || null);
        setYoutubeAuthMode(data.authMode);
        setYoutubeUrlInput(videoId);
        setYoutubeLastSyncedAt(data.syncedAt || new Date().toISOString());
        if (googleUser) {
          const watchedKey = `${googleUser.uid}:${data.video.id}:${data.video.viewCount}:${data.video.likeCount}:${data.video.commentCount}:${data.video.title}`;
          if (lastSavedWatchedKeyRef.current !== watchedKey) {
            await saveWatchedYouTubeVideoInFirestore(googleUser.uid, data.video);
            lastSavedWatchedKeyRef.current = watchedKey;
          }
        }
      } catch (err) {
        if (!options?.silentOnError) {
          setGlobalError(
            err instanceof Error ? err.message : 'Could not fetch YouTube video reactions.'
          );
        }
      } finally {
        setIsLoadingYouTube(false);
      }
    },
    [googleUser]
  );

  // Unified per-video switchers: selecting any video refreshes its entire dashboard, comments & replies
  const { stop: stopAutonomousCrowd, clear: clearAutonomousCrowd } = autonomousCrowd;

  const handleSelectStudioProject = useCallback(
    (project: VideoProjectRecord) => {
      stopAutonomousCrowd();
      clearAutonomousCrowd();
      setGlobalError(null);
      setPublishSuccess(null);
      setActiveProjectId(project.id);

      if (project.youtubeVideoId) {
        autoLoadedYouTubeIdRef.current = project.youtubeVideoId;
        setYoutubeVideo(null);
        setYoutubeComments([]);
        setYoutubeCommentsNotice(null);
        setYoutubeLastSyncedAt(null);
        setYoutubeUrlInput(project.youtubeVideoId);
        setCommentMode('youtube');
        void loadYouTubeByIdOrUrl(project.youtubeVideoId);
      } else {
        autoLoadedYouTubeIdRef.current = null;
        setYoutubeVideo(null);
        setYoutubeComments([]);
        setYoutubeCommentsNotice(null);
        setYoutubeLastSyncedAt(null);
        setYoutubeUrlInput('');
        setCommentMode('studio');
      }
    },
    [stopAutonomousCrowd, clearAutonomousCrowd, loadYouTubeByIdOrUrl]
  );

  const handleSelectYouTubeVideo = useCallback(
    (ytVideoId: string) => {
      stopAutonomousCrowd();
      clearAutonomousCrowd();
      setGlobalError(null);
      setPublishSuccess(null);
      autoLoadedYouTubeIdRef.current = ytVideoId;

      const matchingStudioProject = allProjects.find((p) => p.youtubeVideoId === ytVideoId);
      if (matchingStudioProject) {
        setActiveProjectId(matchingStudioProject.id);
      }

      setYoutubeVideo(null);
      setYoutubeComments([]);
      setYoutubeCommentsNotice(null);
      setYoutubeLastSyncedAt(null);
      setYoutubeUrlInput(ytVideoId);
      setCommentMode('youtube');
      void loadYouTubeByIdOrUrl(ytVideoId);
    },
    [allProjects, stopAutonomousCrowd, clearAutonomousCrowd, loadYouTubeByIdOrUrl]
  );

  // Auto-load linked YouTube video on initial page refresh
  const linkedYouTubeId = activeProject?.youtubeVideoId || null;
  useEffect(() => {
    if (!linkedYouTubeId) return;
    if (!publicLookupEnabled && !hasYouTubeToken) return;
    if (autoLoadedYouTubeIdRef.current === linkedYouTubeId) return;

    autoLoadedYouTubeIdRef.current = linkedYouTubeId;
    setYoutubeUrlInput(linkedYouTubeId);
    if (!hasAutoOpenedYouTubeRef.current) {
      hasAutoOpenedYouTubeRef.current = true;
      setCommentMode('youtube');
    }
    void loadYouTubeByIdOrUrl(linkedYouTubeId, { silentOnError: true });
  }, [linkedYouTubeId, publicLookupEnabled, hasYouTubeToken, loadYouTubeByIdOrUrl]);

  // Stage 3 live auto-refresh timer when active (every 10 seconds)
  const loadedYtId = youtubeVideo?.id || null;
  useEffect(() => {
    if (!autoRefresh || !loadedYtId || commentMode !== 'youtube') return;
    const timer = window.setInterval(() => {
      void loadYouTubeByIdOrUrl(loadedYtId, { silentOnError: true });
    }, 10000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, loadedYtId, commentMode, loadYouTubeByIdOrUrl]);

  const handlePublishToYouTube = async (params: {
    title: string;
    description: string;
    privacyStatus: YouTubePrivacyStatus;
  }) => {
    if (!publishTargetProject) return;
    const token = getCachedYouTubeToken();
    if (!token) {
      const msg = 'Google OAuth session expired. Click Re-authorize Google YouTube Access to sign in again.';
      setPublishError(msg);
      setGlobalError(msg);
      return;
    }

    setIsPublishingYouTube(true);
    setPublishError(null);
    setGlobalError(null);
    setPublishSuccess(null);
    try {
      const published = await publishVideoToYouTubeApi({
        mediaUrl: publishTargetProject.videoUrl,
        title: params.title,
        description: params.description,
        privacyStatus: params.privacyStatus,
        accessToken: token,
      });

      await updateVideoYouTubeLink({
        videoId: publishTargetProject.id,
        youtubeVideoId: published.youtubeVideoId,
        youtubeUrl: published.youtubeUrl,
        youtubePrivacyStatus: params.privacyStatus,
        visibility: params.privacyStatus === 'public' ? 'public' : publishTargetProject.visibility,
      });

      setPublishTargetProject(null);
      setPublishSuccess({
        youtubeVideoId: published.youtubeVideoId,
        youtubeUrl: published.youtubeUrl,
        channelTitle: published.channelTitle || targetYouTubeChannel?.channelTitle,
      });
      autonomousCrowd.stop();
      autonomousCrowd.clear();
      autoLoadedYouTubeIdRef.current = published.youtubeVideoId;
      setYoutubeVideo(null);
      setYoutubeComments([]);
      setYoutubeCommentsNotice(null);
      setYoutubeLastSyncedAt(null);
      setYoutubeUrlInput(published.youtubeVideoId);
      setCommentMode('youtube');
      void loadYouTubeByIdOrUrl(published.youtubeVideoId, { silentOnError: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'YouTube upload failed.';
      setPublishError(msg);
      setGlobalError(msg);
    } finally {
      setIsPublishingYouTube(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!pendingConfirm) return;
    setIsConfirmBusy(true);
    setGlobalError(null);
    try {
      if (pendingConfirm.type === 'delete_project') {
        await deleteVideoProjectFromFirestore(pendingConfirm.project.id);
        await deleteMediaAssetApi(pendingConfirm.project.videoUrl);
        if (pendingConfirm.project.thumbnailUrl) {
          await deleteMediaAssetApi(pendingConfirm.project.thumbnailUrl);
        }
        if (pendingConfirm.project.soundtrackUrl) {
          await deleteMediaAssetApi(pendingConfirm.project.soundtrackUrl);
        }
        if (activeProjectId === pendingConfirm.project.id) {
          setActiveProjectId(null);
        }
      } else if (pendingConfirm.type === 'yt_reply') {
        const token = getCachedYouTubeToken();
        if (!token) throw new Error('YouTube sign-in expired. Please sign in again.');
        const reply = await postYouTubeReplyApi(
          pendingConfirm.thread.topLevelCommentId,
          pendingConfirm.replyText,
          token
        );
        setYoutubeComments((prev) =>
          prev.map((t) =>
            t.id === pendingConfirm.thread.id
              ? { ...t, totalReplyCount: t.totalReplyCount + 1, replies: [...t.replies, reply] }
              : t
          )
        );
        if (youtubeVideo?.id) {
          window.setTimeout(() => {
            void loadYouTubeByIdOrUrl(youtubeVideo.id, { silentOnError: true });
          }, 2500);
        }
      } else if (pendingConfirm.type === 'yt_comment') {
        const token = getCachedYouTubeToken();
        if (!token) throw new Error('YouTube sign-in expired. Please sign in again.');
        const createdThread = await postYouTubeTopCommentApi(
          pendingConfirm.videoId,
          pendingConfirm.channelId,
          pendingConfirm.text,
          token
        );
        setYoutubeComments((prev) => [createdThread, ...prev]);
        window.setTimeout(() => {
          void loadYouTubeByIdOrUrl(pendingConfirm.videoId, { silentOnError: true });
        }, 2500);
      }
      setPendingConfirm(null);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setIsConfirmBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-neutral-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-6 py-3.5">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            VidiPulse Studio
          </a>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <a
              href="#video-studio"
              onClick={() => setCommentMode('studio')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 hover:underline underline-offset-4"
            >
              Video Studio
            </a>
            <a
              href="#live-dashboard"
              onClick={() => {
                if (activeProject?.youtubeVideoId) {
                  setCommentMode('youtube');
                  if (youtubeVideo?.id !== activeProject.youtubeVideoId) {
                    void loadYouTubeByIdOrUrl(activeProject.youtubeVideoId, { silentOnError: true });
                  }
                }
              }}
              className="whitespace-nowrap shrink-0 font-semibold text-rose-600 transition-colors hover:text-rose-700 hover:underline underline-offset-4"
            >
              Live Dashboard
            </a>
            <a
              href="#comment-lab"
              onClick={() => setCommentMode('studio')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 hover:underline underline-offset-4"
            >
              Reaction Lab
            </a>
            <a
              href="#comment-lab"
              onClick={() => {
                setCommentMode('youtube');
                if (activeProject?.youtubeVideoId && youtubeVideo?.id !== activeProject.youtubeVideoId) {
                  void loadYouTubeByIdOrUrl(activeProject.youtubeVideoId, { silentOnError: true });
                }
              }}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 hover:underline underline-offset-4"
            >
              YouTube Live
            </a>
            <a
              href="#architecture"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 hover:underline underline-offset-4"
            >
              Architecture
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {googleUser ? (
              <div className="flex items-center gap-2.5">
                <img
                  src={
                    googleUser.photoURL ||
                    '/src/assets/images/creator_director_avatar_1796440063299.jpg'
                  }
                  alt={googleUser.displayName || 'Connected Google user'}
                  referrerPolicy="no-referrer"
                  className="h-8 w-8 rounded-full border border-slate-200 object-cover"
                />
                <span className="hidden max-w-[140px] truncate text-xs font-medium text-slate-700 sm:inline">
                  {googleUser.displayName || googleUser.email}
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign out</span>
                </button>
              </div>
            ) : (
              <GoogleSignInButton
                onClick={() => void handleSignInGoogle(false)}
                disabled={isSigningIn}
                label={isSigningIn ? 'Connecting...' : 'Sign in with Google'}
              />
            )}
          </div>
        </div>
      </header>

      <main id="top" className="mx-auto max-w-[1440px] space-y-12 px-6 py-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="max-w-2xl text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl text-balance">
              AI Video Production &amp; Live YouTube Reaction Studio
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
              Generate scenes with Gemini Omni Flash, publish to YouTube, persist reaction threads in Cloud Firestore, and switch across videos in PulseUI.
            </p>
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-500 tabular-nums shrink-0">
            <span>{allProjects.length} Firestore clips</span>
            <span aria-hidden="true">·</span>
            <span>{watchedYouTubeVideos.length} YouTube tracked</span>
          </div>
        </div>

        {publishSuccess ? (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
            <span>
              Published
              {publishSuccess.channelTitle ? (
                <>
                  {' '}
                  to <strong>{publishSuccess.channelTitle}</strong>
                </>
              ) : (
                ' to YouTube'
              )}{' '}
              (Video ID: <code className="font-mono font-semibold">{publishSuccess.youtubeVideoId}</code>).{' '}
              <a
                href={publishSuccess.youtubeUrl}
                target="_blank"
                rel="noreferrer"
                className="font-semibold underline"
              >
                Open on YouTube
              </a>
            </span>
            <button
              type="button"
              onClick={() => setPublishSuccess(null)}
              className="whitespace-nowrap shrink-0 font-semibold text-emerald-900 hover:underline"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {globalError ? (
          <div className="flex items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
            <span>{globalError}</span>
            <button
              type="button"
              onClick={() => setGlobalError(null)}
              className="whitespace-nowrap shrink-0 font-semibold text-red-900 hover:underline"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        <VideoSwitcherStrip
          studioProjects={allProjects}
          watchedYouTubeVideos={watchedYouTubeVideos}
          activeProjectId={activeProject?.id || null}
          activeYouTubeId={youtubeVideo?.id || null}
          commentMode={commentMode}
          onSelectStudioProject={handleSelectStudioProject}
          onSelectYouTubeVideo={handleSelectYouTubeVideo}
          onCreateNewVideo={() => {
            document.getElementById('create-video')?.scrollIntoView({ behavior: 'smooth' });
          }}
        />

        <div className="grid gap-8 lg:grid-cols-12 items-start">
          <div id="video-studio" className="space-y-6 lg:col-span-7">
            <VideoCinemaStage
              activeProject={activeProject}
              allProjects={allProjects}
              currentUserId={googleUser?.uid || null}
              onSelectProject={handleSelectStudioProject}
              onOpenPublishModal={(p) => {
                setPublishError(null);
                setPublishTargetProject(p);
              }}
              onDeleteRequest={(project) => setPendingConfirm({ type: 'delete_project', project })}
              onRegenerateVideo={handleRegenerateVideo}
              onGenerateSoundtrack={handleGenerateSoundtrack}
              isGeneratingSoundtrack={isGeneratingSoundtrack}
              isGenerating={isGeneratingVideo}
              generationMessage={generationMessage}
            />

            <VideoDirectorForm
              onGenerate={handleGenerateVideo}
              isGenerating={isGeneratingVideo}
              isSignedIn={Boolean(googleUser)}
              onPromptSignIn={() => void handleSignInGoogle(false)}
            />

            <PulseVideoSelector
              studioProjects={allProjects}
              activeProjectId={activeProject?.id || null}
              onSelectStudioProject={handleSelectStudioProject}
              watchedYouTubeVideos={watchedYouTubeVideos}
              activeYouTubeId={youtubeVideo?.id || null}
              onSelectYouTubeVideo={handleSelectYouTubeVideo}
            />
          </div>

          <div id="comment-lab" className="lg:col-span-5">
            <ReactionFeedPanel
              activeContextKey={`${commentMode}:${activeProject?.id || 'none'}:${youtubeVideo?.id || 'none'}`}
              mode={commentMode}
              onModeChange={setCommentMode}
              activeProject={activeProject}
              studioReactions={studioReactions}
              onAddStudioReaction={handleAddStudioReaction}
              onLikeStudioReaction={handleLikeStudioReaction}
              onSaveStudioReply={handleSaveStudioReply}
              onGenerateVideoFromComment={handleGenerateVideoFromComment}
              onDraftReply={handleDraftReply}
              onSpeakText={handleSpeakText}
              speakingKey={speakingKey}
              audioUrlByKey={audioUrlByKey}
              onAnalyzeComments={handleAnalyzeComments}
              isGeneratingVideo={isGeneratingVideo}
              onSelectProjectById={(id) => {
                const target = allProjects.find((p) => p.id === id);
                if (target) handleSelectStudioProject(target);
                else setActiveProjectId(id);
              }}
              googleUser={googleUser}
              hasYouTubeToken={hasYouTubeToken}
              isSigningIn={isSigningIn}
              onSignInGoogle={() => void handleSignInGoogle(false)}
              publicLookupEnabled={publicLookupEnabled}
              youtubeUrlInput={youtubeUrlInput}
              onYoutubeUrlInputChange={setYoutubeUrlInput}
              onLoadYouTubeVideo={() => {
                void loadYouTubeByIdOrUrl(youtubeUrlInput);
              }}
              onSyncYouTubeNow={() => {
                const target = youtubeVideo?.id || youtubeUrlInput;
                if (target) void loadYouTubeByIdOrUrl(target);
              }}
              isLoadingYouTube={isLoadingYouTube}
              youtubeAuthMode={youtubeAuthMode}
              autoRefresh={autoRefresh}
              onToggleAutoRefresh={() => setAutoRefresh((v) => !v)}
              youtubeLastSyncedAt={youtubeLastSyncedAt}
              youtubeVideo={youtubeVideo}
              youtubeComments={youtubeComments}
              youtubeCommentsNotice={youtubeCommentsNotice}
              onOpenLinkedYouTube={(videoIdOrUrl) => {
                setCommentMode('youtube');
                void loadYouTubeByIdOrUrl(videoIdOrUrl);
              }}
              onRequestYouTubeReply={(thread, replyText) =>
                setPendingConfirm({ type: 'yt_reply', thread, replyText })
              }
              onRequestYouTubeTopComment={(text) => {
                if (!youtubeVideo) return;
                setPendingConfirm({
                  type: 'yt_comment',
                  videoId: youtubeVideo.id,
                  channelId: youtubeVideo.channelId,
                  text,
                });
              }}
              isAutonomousRunning={autonomousCrowd.isRunning}
              autonomousVibe={autonomousCrowd.vibe}
              autonomousPace={autonomousCrowd.pace}
              autonomousIncludePhotos={autonomousCrowd.includePhotos}
              autonomousPostToYouTube={autonomousCrowd.postToYouTube}
              isFetchingAutonomous={autonomousCrowd.isFetchingBatch}
              isPostingAutonomousToYouTube={autonomousCrowd.isPostingToYouTube}
              autonomousPostedCommentsCount={autonomousCrowd.postedCommentsCount}
              autonomousPostedRepliesCount={autonomousCrowd.postedRepliesCount}
              autonomousError={autonomousCrowd.error}
              simulatedReactions={autonomousCrowd.simulatedReactions}
              onToggleAutonomous={autonomousCrowd.toggle}
              onAutonomousVibeChange={autonomousCrowd.setVibe}
              onAutonomousPaceChange={autonomousCrowd.setPace}
              onAutonomousIncludePhotosChange={autonomousCrowd.setIncludePhotos}
              onAutonomousPostToYouTubeChange={autonomousCrowd.setPostToYouTube}
              onClearAutonomous={autonomousCrowd.clear}
            />
          </div>
        </div>

        <StackArchitectureSection />
      </main>

      <footer className="mt-16 border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-3 px-6 py-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <span>VidiPulse Studio</span>
          <span>Powered by Gemini Omni Flash, Gemini 4, Gemini TTS, Cloud Firestore, and YouTube Data API v3</span>
        </div>
      </footer>

      <PublishToYouTubeModal
        open={publishTargetProject !== null}
        project={publishTargetProject}
        hasYouTubeToken={hasYouTubeToken}
        targetChannel={targetYouTubeChannel}
        isLoadingChannel={isLoadingChannel}
        isBusy={isPublishingYouTube}
        errorMessage={publishError}
        onSignIn={() => void handleSignInGoogle(false)}
        onReauthorize={() => void handleSignInGoogle(true)}
        onPublish={handlePublishToYouTube}
        onClose={() => {
          if (!isPublishingYouTube) {
            setPublishTargetProject(null);
            setPublishError(null);
          }
        }}
      />

      <ConfirmDialog
        open={pendingConfirm !== null}
        title={
          pendingConfirm?.type === 'delete_project'
            ? 'Delete AI Video Project?'
            : pendingConfirm?.type === 'yt_reply'
              ? 'Publish Reply to YouTube?'
              : 'Publish Comment to YouTube?'
        }
        description={
          pendingConfirm?.type === 'delete_project'
            ? `This will permanently remove "${pendingConfirm.project.title}" from Cloud Firestore and delete its generated media file.`
            : pendingConfirm?.type === 'yt_reply'
              ? `Confirm posting this public reply to ${pendingConfirm.thread.authorDisplayName} on YouTube:`
              : `Confirm posting this public top-level comment on "${youtubeVideo?.title || 'YouTube Video'}":`
        }
        previewText={
          pendingConfirm?.type === 'yt_reply'
            ? pendingConfirm.replyText
            : pendingConfirm?.type === 'yt_comment'
              ? pendingConfirm.text
              : undefined
        }
        confirmLabel={
          pendingConfirm?.type === 'delete_project' ? 'Delete Video' : 'Confirm & Post'
        }
        destructive={pendingConfirm?.type === 'delete_project'}
        busy={isConfirmBusy}
        onConfirm={handleConfirmAction}
        onCancel={() => {
          if (!isConfirmBusy) setPendingConfirm(null);
        }}
      />
    </div>
  );
}
