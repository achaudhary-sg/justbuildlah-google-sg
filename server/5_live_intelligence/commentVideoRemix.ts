import { ThinkingLevel } from '@google/genai';
import { getBetaClient, getGeminiClient } from '../config/clients.ts';
import { MODEL_CONFIG } from '../config/modelConfig.ts';
import { extractVideoBufferFromInteraction } from '../1_video_generation/videoGenerator.ts';
import type { VideoAspectRatio, VideoDuration } from '../../src/types/vidipulse.ts';

export async function generateCommentDrivenVideo(params: {
  parentInteractionId?: string;
  parentPrompt?: string;
  videoTitle: string;
  commentAuthor: string;
  commentText: string;
  mode: 'extend' | 'edit' | 'reply_clip';
  aspectRatio: VideoAspectRatio;
  duration: VideoDuration;
}): Promise<{ buffer: Buffer; interactionId: string; directorPrompt: string }> {
  const ai = getGeminiClient();

  const promptSynthesis = await ai.models.generateContent({
    model: MODEL_CONFIG.GEMINI_MODEL_TEXT,
    contents: `You are an AI film director translating a viewer's comment into a concrete visual video prompt for Gemini Omni Flash.
Video Title: ${params.videoTitle}
Original Scene Context: ${params.parentPrompt || 'Not provided'}
Viewer (${params.commentAuthor}) commented: "${params.commentText}"
Requested Action Mode: ${params.mode}

Write a single crisp, cinematic 1-2 sentence video generation instruction.
- If mode is "extend", describe how the current scene naturally continues to fulfill the viewer's comment (e.g. "Continue the scene as...").
- If mode is "edit", describe the specific visual transformation to apply to the current scene while preserving composition.
- If mode is "reply_clip", write a vivid standalone visual scene that directly illustrates or responds to the viewer's idea.
Return ONLY the prompt text, with no quotes or markdown.`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const directorPrompt = (promptSynthesis.text ?? params.commentText).trim();

  const canChain = Boolean(params.parentInteractionId) && params.mode !== 'reply_clip';
  const durationForApi =
    canChain && params.mode === 'extend' && (params.duration === '12s' || params.duration === '15s')
      ? '10s'
      : params.duration;

  const betaAi = getBetaClient();
  const interaction = await betaAi.interactions.create(
    {
      model: MODEL_CONFIG.GEMINI_MODEL_VIDEO,
      ...(canChain ? { previous_interaction_id: params.parentInteractionId } : {}),
      input: directorPrompt,
      background: false,
      store: true,
      stream: false,
      response_format: {
        type: 'video',
        aspect_ratio: params.aspectRatio,
        duration: durationForApi,
      },
    },
    { timeout: MODEL_CONFIG.GEMINI_VIDEO_TIMEOUT_MS }
  );

  const { buffer } = await extractVideoBufferFromInteraction(interaction);
  return {
    buffer,
    interactionId: interaction.id || '',
    directorPrompt,
  };
}
