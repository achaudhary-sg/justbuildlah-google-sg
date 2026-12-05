import { getBetaClient, getGeminiApiKey } from '../config/clients.ts';
import { MODEL_CONFIG } from '../config/modelConfig.ts';
import type { VideoAspectRatio, VideoDuration, VideoResolution } from '../../src/types/vidipulse.ts';

export async function extractVideoBufferFromInteraction(
  interaction: unknown
): Promise<{ buffer: Buffer; mimeType: string }> {
  const obj = interaction as {
    output_video?: { data?: string; uri?: string; mime_type?: string } | null;
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; data?: string; uri?: string; mime_type?: string }>;
    }>;
  };

  let videoPart = obj.output_video ?? null;
  if (!videoPart && Array.isArray(obj.steps)) {
    for (let i = obj.steps.length - 1; i >= 0; i -= 1) {
      const step = obj.steps[i];
      if (step.type === 'model_output' && Array.isArray(step.content)) {
        const found = step.content.find((c) => c.type === 'video');
        if (found) {
          videoPart = found;
          break;
        }
      }
    }
  }

  if (!videoPart) {
    throw new Error('The AI video model completed without returning a video output.');
  }

  if (videoPart.data) {
    return {
      buffer: Buffer.from(videoPart.data, 'base64'),
      mimeType: videoPart.mime_type || 'video/mp4',
    };
  }

  if (videoPart.uri) {
    const key = getGeminiApiKey();
    const res = await fetch(videoPart.uri, {
      headers: {
        'x-goog-api-key': key,
      },
    });
    if (!res.ok) {
      throw new Error(`Failed to download generated video asset (${res.status}).`);
    }
    const arrayBuffer = await res.arrayBuffer();
    return {
      buffer: Buffer.from(arrayBuffer),
      mimeType: videoPart.mime_type || 'video/mp4',
    };
  }

  throw new Error('Generated video output had neither inline data nor a downloadable URI.');
}

export async function generateAiVideo(params: {
  prompt: string;
  aspectRatio: VideoAspectRatio;
  duration: VideoDuration;
  resolution: VideoResolution;
  referenceImageBase64?: string;
  referenceMimeType?: string;
}): Promise<{ buffer: Buffer; interactionId: string }> {
  const ai = getBetaClient();

  const inputPayload = params.referenceImageBase64
    ? [
        {
          type: 'image' as const,
          mime_type: params.referenceMimeType || 'image/png',
          data: params.referenceImageBase64,
        },
        {
          type: 'text' as const,
          text: params.prompt,
        },
      ]
    : params.prompt;

  const interaction = await ai.interactions.create(
    {
      model: MODEL_CONFIG.GEMINI_MODEL_VIDEO,
      input: inputPayload,
      background: false,
      store: true,
      stream: false,
      response_format: {
        type: 'video',
        aspect_ratio: params.aspectRatio,
        duration: params.duration,
        resolution: params.resolution,
      },
    },
    { timeout: MODEL_CONFIG.GEMINI_VIDEO_TIMEOUT_MS }
  );

  const { buffer } = await extractVideoBufferFromInteraction(interaction);
  return {
    buffer,
    interactionId: interaction.id || '',
  };
}

export async function generateThumbnailImage(
  prompt: string,
  aspectRatio: VideoAspectRatio = MODEL_CONFIG.GEMINI_DEFAULT_VIDEO_ASPECT
): Promise<Buffer> {
  const ai = getBetaClient();
  const response = await ai.models.generateContent({
    model: MODEL_CONFIG.GEMINI_MODEL_IMAGE,
    contents: {
      parts: [
        {
          text: `High-craft YouTube video cover frame, clean editorial composition without text overlays unless requested: ${prompt}`,
        },
      ],
    },
    config: {
      imageConfig: {
        aspectRatio,
      },
    },
  });

  for (const part of response.candidates?.[0]?.content?.parts ?? []) {
    if (part.inlineData?.data) {
      return Buffer.from(part.inlineData.data, 'base64');
    }
  }

  throw new Error('Thumbnail generation returned no image data.');
}

export async function generateAiSoundtrack(params: {
  scenePrompt: string;
  mood?: string;
  customDirection?: string;
}): Promise<{ buffer: Buffer; ext: 'mp3' | 'wav'; soundtrackTitle: string }> {
  const ai = getBetaClient();
  const moodLabel = (params.mood || 'Cinematic Synth Pulse').trim().slice(0, 80);
  const customNote = (params.customDirection || '').trim().slice(0, 500);
  const musicPrompt = [
    `Instrumental background soundtrack (${moodLabel}) with rich studio production and dynamic progression.`,
    customNote ? `Sound & musical direction: ${customNote}.` : '',
    `Tailored for this video scene: ${params.scenePrompt.slice(0, 400)}`,
  ]
    .filter(Boolean)
    .join(' ');

  const response = await ai.models.generateContentStream({
    model: MODEL_CONFIG.GEMINI_MODEL_MUSIC,
    contents: musicPrompt,
  });

  const audioChunks: Buffer[] = [];
  let mimeType = 'audio/mpeg';

  for await (const chunk of response) {
    const parts = chunk.candidates?.[0]?.content?.parts;
    if (!parts) continue;
    for (const part of parts) {
      if (part.inlineData?.data) {
        if (audioChunks.length === 0 && part.inlineData.mimeType) {
          mimeType = part.inlineData.mimeType;
        }
        audioChunks.push(Buffer.from(part.inlineData.data, 'base64'));
      }
    }
  }

  if (audioChunks.length === 0) {
    throw new Error('AI soundtrack model returned no audio output.');
  }

  const ext = mimeType.includes('wav') ? 'wav' : 'mp3';
  return {
    buffer: Buffer.concat(audioChunks),
    ext,
    soundtrackTitle: `Lyria · ${moodLabel}`.slice(0, 140),
  };
}
