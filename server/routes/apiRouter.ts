import express from 'express';
import { toRouterSubPath } from '../../config/parseModelCnf.ts';
import {
  getBearerToken,
  getFriendlyGeminiError,
  getPublicYouTubeApiKey,
  toSafeProxyStatus,
} from '../config/clients.ts';
import { MODEL_CONFIG } from '../config/modelConfig.ts';
import {
  buildMediaUrl,
  deleteMediaByUrl,
  saveMediaBuffer,
  streamMediaFile,
} from '../1_video_generation/mediaStorage.ts';
import {
  generateAiSoundtrack,
  generateAiVideo,
  generateThumbnailImage,
} from '../1_video_generation/videoGenerator.ts';
import { synthesizeDocVideoBlueprint } from '../1_video_generation/docVideoSynthesizer.ts';
import {
  fetchMyYouTubeChannel,
  postReplyToYouTube,
  postTopCommentToYouTube,
  publishVideoToYouTube,
  YouTubeApiError,
} from '../2_youtube_publishing/youtubePublisher.ts';
import {
  fetchYouTubeVideoReactions,
  YOUTUBE_VIDEO_ID_RE,
} from '../3_reaction_capture/reactionPoller.ts';
import {
  analyzeVideoComments,
  draftCreatorReply,
} from '../5_live_intelligence/commentAnalyzer.ts';
import { generateAutonomousReactionBatch } from '../5_live_intelligence/autonomousCrowd.ts';
import { generateCommentDrivenVideo } from '../5_live_intelligence/commentVideoRemix.ts';
import {
  synthesizeCommentSpeech,
  synthesizeSpeechBuffer,
} from '../5_live_intelligence/voiceoverTts.ts';
import type {
  AudioTrackMode,
  AutonomousVibe,
  DocAttachedFilePayload,
  DocVideoMode,
  VideoAspectRatio,
  VideoDuration,
  VideoResolution,
  YouTubePrivacyStatus,
} from '../../src/types/vidipulse.ts';

const ALLOWED_ASPECTS: VideoAspectRatio[] = ['16:9', '9:16'];
const ALLOWED_DURATIONS: VideoDuration[] = ['5s', '8s', '10s', '12s', '15s'];
const ALLOWED_RESOLUTIONS: VideoResolution[] = ['360p', '720p', '1080p'];
const ALLOWED_PRIVACY: YouTubePrivacyStatus[] = ['private', 'unlisted', 'public'];

function routePath(fullPath: string): string {
  return toRouterSubPath(fullPath, MODEL_CONFIG.API_BASE_PREFIX);
}

export function createApiRouter(): express.Router {
  const router = express.Router();

  router.use((_req, res, next) => {
    const originalStatus = res.status.bind(res);
    res.status = ((code: number) => {
      const safeCode = code >= 400 ? toSafeProxyStatus(code) : code;
      return originalStatus(safeCode);
    }) as typeof res.status;
    next();
  });

  const mediaSubPath = routePath(MODEL_CONFIG.API_MEDIA_BASE_PATH);

  // Media streaming & cleanup
  router.get(`${mediaSubPath}/:filename`, streamMediaFile);

  router.delete(`${mediaSubPath}/:filename`, (req, res) => {
    deleteMediaByUrl(buildMediaUrl(req.params.filename));
    res.json({ deleted: true });
  });

  // Stage 1: AI Video Generation (+ optional Lyria AI Soundtrack)
  router.post(routePath(MODEL_CONFIG.API_STAGE1_GENERATE_VIDEO), async (req, res) => {
    try {
      const {
        prompt,
        aspectRatio = MODEL_CONFIG.GEMINI_DEFAULT_VIDEO_ASPECT,
        duration = MODEL_CONFIG.GEMINI_DEFAULT_VIDEO_DURATION,
        resolution = MODEL_CONFIG.GEMINI_DEFAULT_VIDEO_RESOLUTION,
        referenceImageBase64,
        referenceMimeType,
        generateThumbnail = true,
        includeSoundtrack = true,
        audioTrackMode,
        soundtrackMood,
        soundtrackDirection,
        voiceoverScript,
        voiceoverVoice,
      } = req.body as {
        prompt?: string;
        aspectRatio?: VideoAspectRatio;
        duration?: VideoDuration;
        resolution?: VideoResolution;
        referenceImageBase64?: string;
        referenceMimeType?: string;
        generateThumbnail?: boolean;
        includeSoundtrack?: boolean;
        audioTrackMode?: AudioTrackMode;
        soundtrackMood?: string;
        soundtrackDirection?: string;
        voiceoverScript?: string;
        voiceoverVoice?: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
      };

      if (!prompt || typeof prompt !== 'string' || prompt.trim().length < 3) {
        res.status(400).json({ error: 'Please provide a descriptive video prompt.' });
        return;
      }

      const safeAspect = ALLOWED_ASPECTS.includes(aspectRatio)
        ? aspectRatio
        : MODEL_CONFIG.GEMINI_DEFAULT_VIDEO_ASPECT;
      const safeDuration = ALLOWED_DURATIONS.includes(duration)
        ? duration
        : MODEL_CONFIG.GEMINI_DEFAULT_VIDEO_DURATION;
      const safeResolution = ALLOWED_RESOLUTIONS.includes(resolution)
        ? resolution
        : MODEL_CONFIG.GEMINI_DEFAULT_VIDEO_RESOLUTION;
      const cleanPrompt = prompt.trim().slice(0, 1500);

      const { buffer, interactionId } = await generateAiVideo({
        prompt: cleanPrompt,
        aspectRatio: safeAspect,
        duration: safeDuration,
        resolution: safeResolution,
        referenceImageBase64:
          typeof referenceImageBase64 === 'string' ? referenceImageBase64 : undefined,
        referenceMimeType: typeof referenceMimeType === 'string' ? referenceMimeType : undefined,
      });

      const savedVideo = saveMediaBuffer('mp4', buffer);

      let thumbnailUrl: string | undefined;
      if (generateThumbnail) {
        try {
          const thumbBuffer = await generateThumbnailImage(cleanPrompt, safeAspect);
          thumbnailUrl = saveMediaBuffer('png', thumbBuffer).url;
        } catch {
          // Thumbnail generation is optional
        }
      }

      let soundtrackUrl: string | undefined;
      let soundtrackTitle: string | undefined;
      const resolvedAudioMode: AudioTrackMode =
        audioTrackMode === 'voiceover' || audioTrackMode === 'none' || audioTrackMode === 'soundtrack'
          ? audioTrackMode
          : includeSoundtrack
            ? 'soundtrack'
            : 'none';

      if (resolvedAudioMode === 'voiceover' && typeof voiceoverScript === 'string' && voiceoverScript.trim().length >= 5) {
        try {
          const voiceTrack = await synthesizeSpeechBuffer({
            text: voiceoverScript.trim(),
            voiceName: voiceoverVoice,
            style: 'Crisp, authoritative product documentation & developer training narrator',
          });
          soundtrackUrl = saveMediaBuffer(voiceTrack.ext, voiceTrack.buffer).url;
          soundtrackTitle = `AI Doc Narrator · ${voiceTrack.voiceName}`;
        } catch {
          // Voiceover synthesis can also be retried later
        }
      } else if (resolvedAudioMode === 'soundtrack') {
        try {
          const score = await generateAiSoundtrack({
            scenePrompt: cleanPrompt,
            mood: soundtrackMood,
            customDirection: soundtrackDirection,
          });
          soundtrackUrl = saveMediaBuffer(score.ext, score.buffer).url;
          soundtrackTitle = score.soundtrackTitle;
        } catch {
          // Soundtrack generation can also be triggered later from the player bar
        }
      }

      res.status(201).json({
        videoUrl: savedVideo.url,
        thumbnailUrl,
        soundtrackUrl,
        soundtrackTitle,
        interactionId,
        aspectRatio: safeAspect,
        duration: safeDuration,
        resolution: safeResolution,
      });
    } catch (err) {
      const { status, message } = getFriendlyGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Stage 1: Analyze attached PDFs, docs, codebase files & GitHub/API doc links into a Video Documentation Blueprint
  router.post(routePath(MODEL_CONFIG.API_STAGE1_ANALYZE_DOC_SOURCES), async (req, res) => {
    try {
      const {
        docMode = 'product_walkthrough',
        userIntent = '',
        duration = MODEL_CONFIG.GEMINI_DEFAULT_VIDEO_DURATION,
        files = [],
        referenceUrls = [],
      } = req.body as {
        docMode?: DocVideoMode;
        userIntent?: string;
        duration?: VideoDuration;
        files?: DocAttachedFilePayload[];
        referenceUrls?: string[];
      };

      const safeMode: DocVideoMode =
        docMode === 'api_reference' || docMode === 'developer_training'
          ? docMode
          : 'product_walkthrough';
      const safeDuration = ALLOWED_DURATIONS.includes(duration)
        ? duration
        : MODEL_CONFIG.GEMINI_DEFAULT_VIDEO_DURATION;

      const hasFiles = Array.isArray(files) && files.length > 0;
      const hasUrls =
        Array.isArray(referenceUrls) &&
        referenceUrls.some((u) => typeof u === 'string' && u.trim().length > 0);

      if (!hasFiles && !hasUrls) {
        res.status(400).json({
          error:
            'Attach at least one file (PDF, doc, OpenAPI spec, or source code) or add a GitHub / API documentation URL.',
        });
        return;
      }

      const { blueprint, firstImageAttachment } = await synthesizeDocVideoBlueprint({
        docMode: safeMode,
        userIntent: typeof userIntent === 'string' ? userIntent : '',
        duration: safeDuration,
        files: Array.isArray(files) ? files : [],
        referenceUrls: Array.isArray(referenceUrls) ? referenceUrls : [],
      });

      res.json({
        blueprint,
        referenceImageBase64: firstImageAttachment?.base64Data,
        referenceMimeType: firstImageAttachment?.mimeType,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (
        msg.startsWith('No readable documentation sources') ||
        msg.startsWith('Attach at least one')
      ) {
        res.status(400).json({ error: msg });
        return;
      }
      const { status, message } = getFriendlyGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Stage 1: On-demand AI Soundtrack synthesis (Lyria)
  router.post(routePath(MODEL_CONFIG.API_STAGE1_GENERATE_SOUNDTRACK), async (req, res) => {
    try {
      const { scenePrompt, mood, customDirection } = req.body as {
        scenePrompt?: string;
        mood?: string;
        customDirection?: string;
      };
      if (!scenePrompt || typeof scenePrompt !== 'string' || scenePrompt.trim().length < 3) {
        res.status(400).json({ error: 'Scene prompt is required to synthesize a soundtrack.' });
        return;
      }

      const score = await generateAiSoundtrack({
        scenePrompt: scenePrompt.trim(),
        mood,
        customDirection,
      });
      const saved = saveMediaBuffer(score.ext, score.buffer);

      res.status(201).json({
        soundtrackUrl: saved.url,
        soundtrackTitle: score.soundtrackTitle,
      });
    } catch (err) {
      const { status, message } = getFriendlyGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Stage 2: YouTube Channel Info, Video Upload & Comment Publishing
  router.get(routePath(MODEL_CONFIG.API_STAGE2_YOUTUBE_CHANNEL), async (req, res) => {
    const token = getBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Sign in with Google to inspect your YouTube channel.' });
      return;
    }
    try {
      const channel = await fetchMyYouTubeChannel(token);
      res.json({ channel });
    } catch (err) {
      const status = err instanceof YouTubeApiError ? err.statusCode : 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Failed to fetch YouTube channel.' });
    }
  });

  router.post(routePath(MODEL_CONFIG.API_STAGE2_YOUTUBE_UPLOAD), async (req, res) => {
    const token = getBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Sign in with Google to publish videos to YouTube.' });
      return;
    }

    const { mediaUrl, title, description = '', privacyStatus = 'unlisted' } = req.body as {
      mediaUrl?: string;
      title?: string;
      description?: string;
      privacyStatus?: YouTubePrivacyStatus;
    };

    if (!mediaUrl || !title?.trim()) {
      res.status(400).json({ error: 'mediaUrl and title are required to publish to YouTube.' });
      return;
    }

    try {
      const safePrivacy = ALLOWED_PRIVACY.includes(privacyStatus) ? privacyStatus : 'unlisted';
      const published = await publishVideoToYouTube({
        mediaUrl,
        title: title.trim(),
        description: description.trim(),
        privacyStatus: safePrivacy,
        accessToken: token,
      });
      res.status(201).json(published);
    } catch (err) {
      console.error('[YouTube Upload Error]', err);
      const status = err instanceof YouTubeApiError ? err.statusCode : 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'YouTube upload failed.' });
    }
  });

  router.post(routePath(MODEL_CONFIG.API_STAGE2_YOUTUBE_REPLY), async (req, res) => {
    const token = getBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Sign in with Google to reply on YouTube.' });
      return;
    }

    const { parentId, textOriginal } = req.body as {
      parentId?: string;
      textOriginal?: string;
    };

    if (!parentId || !textOriginal?.trim()) {
      res.status(400).json({ error: 'parentId and reply text are required.' });
      return;
    }

    try {
      const reply = await postReplyToYouTube({
        parentId,
        textOriginal,
        accessToken: token,
      });
      res.status(201).json({ reply });
    } catch (err) {
      console.error('[YouTube Reply Error]', err);
      const status = err instanceof YouTubeApiError ? err.statusCode : 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'YouTube reply failed.' });
    }
  });

  router.post(routePath(MODEL_CONFIG.API_STAGE2_YOUTUBE_COMMENT), async (req, res) => {
    const token = getBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Sign in with Google to comment on YouTube.' });
      return;
    }

    const { videoId, channelId, textOriginal } = req.body as {
      videoId?: string;
      channelId?: string;
      textOriginal?: string;
    };

    if (!videoId || !YOUTUBE_VIDEO_ID_RE.test(videoId) || !textOriginal?.trim()) {
      res.status(400).json({ error: 'Valid videoId and comment text are required.' });
      return;
    }

    try {
      const commentThread = await postTopCommentToYouTube({
        videoId,
        channelId,
        textOriginal,
        accessToken: token,
      });
      res.status(201).json({ commentThread });
    } catch (err) {
      console.error('[YouTube Comment Error]', err);
      const status = err instanceof YouTubeApiError ? err.statusCode : 500;
      res.status(status).json({ error: err instanceof Error ? err.message : 'YouTube comment failed.' });
    }
  });

  // Stage 3: Reaction Capture (Public Key OR OAuth Bearer Token)
  router.get(routePath(MODEL_CONFIG.API_STAGE3_CAPABILITIES), (_req, res) => {
    res.json({
      publicYouTubeLookupEnabled: Boolean(getPublicYouTubeApiKey()),
    });
  });

  router.get(routePath(MODEL_CONFIG.API_STAGE3_YOUTUBE_REACTIONS), async (req, res) => {
    const rawId = typeof req.query.videoId === 'string' ? req.query.videoId.trim() : '';
    if (!YOUTUBE_VIDEO_ID_RE.test(rawId)) {
      res.status(400).json({
        error: 'Invalid YouTube video ID. Paste a valid YouTube URL or 11-character video ID.',
      });
      return;
    }

    const bearerToken = getBearerToken(req);

    try {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      const result = await fetchYouTubeVideoReactions({
        videoId: rawId,
        bearerToken,
      });
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch YouTube reactions.';
      const status = message.includes('Sign in with Google') ? 401 : 500;
      res.status(status).json({ error: message });
    }
  });

  // Stage 5: Live Intelligence, Comment-to-Video Remix, & TTS
  router.post(routePath(MODEL_CONFIG.API_STAGE5_ANALYZE), async (req, res) => {
    try {
      const { videoTitle, videoDescription = '', comments } = req.body as {
        videoTitle?: string;
        videoDescription?: string;
        comments?: Array<{ id: string; author: string; text: string; likeCount: number }>;
      };

      if (!Array.isArray(comments) || comments.length === 0) {
        res.status(400).json({ error: 'At least one comment is required for analysis.' });
        return;
      }

      const analysis = await analyzeVideoComments({
        videoTitle: videoTitle || 'Video',
        videoDescription,
        comments,
      });

      res.json({ analysis });
    } catch (err) {
      const { status, message } = getFriendlyGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  router.post(routePath(MODEL_CONFIG.API_STAGE5_DRAFT_REPLY), async (req, res) => {
    try {
      const { videoTitle, commentAuthor, commentText, tone = 'friendly' } = req.body as {
        videoTitle?: string;
        commentAuthor?: string;
        commentText?: string;
        tone?: 'friendly' | 'witty' | 'technical' | 'video_tease';
      };

      if (!commentText || typeof commentText !== 'string') {
        res.status(400).json({ error: 'commentText is required.' });
        return;
      }

      const result = await draftCreatorReply({
        videoTitle: videoTitle || 'Video',
        commentAuthor: commentAuthor || 'Viewer',
        commentText,
        tone,
      });
      res.json(result);
    } catch (err) {
      const { status, message } = getFriendlyGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  router.post(routePath(MODEL_CONFIG.API_STAGE5_VIDEO_FROM_COMMENT), async (req, res) => {
    try {
      const {
        parentInteractionId,
        parentPrompt,
        videoTitle,
        commentAuthor,
        commentText,
        mode = 'extend',
        aspectRatio = MODEL_CONFIG.GEMINI_DEFAULT_VIDEO_ASPECT,
        duration = MODEL_CONFIG.GEMINI_DEFAULT_VIDEO_DURATION,
      } = req.body as {
        parentInteractionId?: string;
        parentPrompt?: string;
        videoTitle?: string;
        commentAuthor?: string;
        commentText?: string;
        mode?: 'extend' | 'edit' | 'reply_clip';
        aspectRatio?: VideoAspectRatio;
        duration?: VideoDuration;
      };

      if (!commentText || typeof commentText !== 'string' || commentText.trim().length < 2) {
        res.status(400).json({ error: 'Comment text is required to generate a video response.' });
        return;
      }

      const safeAspect = ALLOWED_ASPECTS.includes(aspectRatio)
        ? aspectRatio
        : MODEL_CONFIG.GEMINI_DEFAULT_VIDEO_ASPECT;
      const safeDuration = ALLOWED_DURATIONS.includes(duration)
        ? duration
        : MODEL_CONFIG.GEMINI_DEFAULT_VIDEO_DURATION;
      const safeMode = mode === 'edit' || mode === 'reply_clip' ? mode : 'extend';

      const { buffer, interactionId, directorPrompt } = await generateCommentDrivenVideo({
        parentInteractionId,
        parentPrompt,
        videoTitle: videoTitle || 'Interactive Video',
        commentAuthor: commentAuthor || 'Viewer',
        commentText: commentText.trim().slice(0, 1000),
        mode: safeMode,
        aspectRatio: safeAspect,
        duration: safeDuration,
      });

      const savedVideo = saveMediaBuffer('mp4', buffer);

      let thumbnailUrl: string | undefined;
      try {
        const thumbBuffer = await generateThumbnailImage(directorPrompt, safeAspect);
        thumbnailUrl = saveMediaBuffer('png', thumbBuffer).url;
      } catch {
        // Optional thumbnail
      }

      let soundtrackUrl: string | undefined;
      let soundtrackTitle: string | undefined;
      try {
        const score = await generateAiSoundtrack({ scenePrompt: directorPrompt });
        soundtrackUrl = saveMediaBuffer(score.ext, score.buffer).url;
        soundtrackTitle = score.soundtrackTitle;
      } catch {
        // Optional soundtrack
      }

      res.status(201).json({
        videoUrl: savedVideo.url,
        thumbnailUrl,
        soundtrackUrl,
        soundtrackTitle,
        interactionId,
        directorPrompt,
        aspectRatio: safeAspect,
        duration: safeDuration,
        mode: safeMode,
      });
    } catch (err) {
      const { status, message } = getFriendlyGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  router.post(routePath(MODEL_CONFIG.API_STAGE5_SPEAK), async (req, res) => {
    try {
      const { text, voiceName = MODEL_CONFIG.GEMINI_DEFAULT_TTS_VOICE, style } = req.body as {
        text?: string;
        voiceName?: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
        style?: string;
      };

      if (!text || typeof text !== 'string' || !text.trim()) {
        res.status(400).json({ error: 'Text is required for speech synthesis.' });
        return;
      }

      const audioDataUrl = await synthesizeCommentSpeech({ text, voiceName, style });
      res.json({ audioDataUrl });
    } catch (err) {
      const { status, message } = getFriendlyGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  router.post(routePath(MODEL_CONFIG.API_STAGE5_SIMULATE_BATCH), async (req, res) => {
    try {
      const {
        videoTitle = 'VidiPulse AI Showcase',
        videoContext = '',
        vibe = 'funny_magical',
        count = 10,
        includePhotos = true,
        batchIndex = 1,
      } = req.body as {
        videoTitle?: string;
        videoContext?: string;
        vibe?: AutonomousVibe;
        count?: number;
        includePhotos?: boolean;
        batchIndex?: number;
      };

      const safeVibe: AutonomousVibe =
        vibe === 'pure_positivity' || vibe === 'mixed_debate' ? vibe : 'funny_magical';

      const items = await generateAutonomousReactionBatch({
        videoTitle: String(videoTitle),
        videoContext: String(videoContext),
        vibe: safeVibe,
        count: Number(count) || 10,
        includePhotos: Boolean(includePhotos),
        batchIndex: Number(batchIndex) || 1,
      });

      res.json({ items });
    } catch (err) {
      const { status, message } = getFriendlyGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  router.use((req, res) => {
    res.status(404).json({ error: `API endpoint not found: ${req.method} ${req.originalUrl}` });
  });

  return router;
}
