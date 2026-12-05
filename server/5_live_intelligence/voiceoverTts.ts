import { getTtsClient } from '../config/clients.ts';
import { MODEL_CONFIG } from '../config/modelConfig.ts';

export async function synthesizeCommentSpeech(params: {
  text: string;
  voiceName?: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
  style?: string;
}): Promise<string> {
  const ttsAi = getTtsClient();
  const response = await ttsAi.models.generateContent({
    model: MODEL_CONFIG.GEMINI_MODEL_TTS,
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: params.text.slice(0, 1200),
            speechMetadata: {
              style: params.style || 'Clear, engaging creator voiceover',
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: params.voiceName || MODEL_CONFIG.GEMINI_DEFAULT_TTS_VOICE,
          },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('Speech synthesis returned no audio payload.');
  }
  return `data:audio/wav;base64,${base64Audio}`;
}
