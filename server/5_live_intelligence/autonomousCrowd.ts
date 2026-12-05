import crypto from 'crypto';
import { ThinkingLevel, Type } from '@google/genai';
import { saveMediaBuffer } from '../1_video_generation/mediaStorage.ts';
import { getBetaClient, getGeminiClient } from '../config/clients.ts';
import { MODEL_CONFIG } from '../config/modelConfig.ts';
import type {
  AutonomousVibe,
  SimulatedReactionItem,
} from '../../src/types/vidipulse.ts';

const AVATAR_PALETTES = [
  'bg-rose-500',
  'bg-emerald-500',
  'bg-sky-500',
  'bg-amber-500',
  'bg-violet-500',
  'bg-fuchsia-500',
  'bg-teal-500',
  'bg-indigo-500',
];

const VIBE_INSTRUCTIONS: Record<AutonomousVibe, string> = {
  funny_magical:
    'Hilarious, witty, whimsical, magical, awe-struck, and super entertaining viewer reactions with rich emojis, playful metaphors, mini jokes, creative sequel requests, and snappy replies. Aim for ~75% positive/funny hype, ~15% creative ideas, ~10% playful curious questions.',
  pure_positivity:
    'Euphoric, uplifting, mind-blown, wholesome, celebratory fan comments bursting with energy, compliments, and enthusiastic emojis. Aim for ~88% positive hype, ~12% creative sequel requests.',
  mixed_debate:
    'Lively live-stream chat mix with funny hype, sharp creative remix ideas, curious technical questions, and occasional spicy constructive critiques so sentiment charts swing dynamically. Aim for ~50% positive, ~20% creative, ~15% curious, ~15% critical.',
};

async function generateReactionPhoto(prompt: string): Promise<string | undefined> {
  try {
    const ai = getBetaClient();
    const response = await ai.models.generateContent({
      model: MODEL_CONFIG.GEMINI_MODEL_IMAGE,
      contents: {
        parts: [
          {
            text: `Vibrant, expressive, funny, magical social-media reaction photo or fan-art sticker, high-craft studio photography or whimsical illustration, no watermarks: ${prompt.slice(0, 260)}`,
          },
        ],
      },
      config: {
        imageConfig: {
          aspectRatio: '16:9',
        },
      },
    });

    for (const part of response.candidates?.[0]?.content?.parts ?? []) {
      if (part.inlineData?.data) {
        const buffer = Buffer.from(part.inlineData.data, 'base64');
        return saveMediaBuffer('png', buffer).url;
      }
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export async function generateAutonomousReactionBatch(params: {
  videoTitle: string;
  videoContext: string;
  vibe: AutonomousVibe;
  count?: number;
  includePhotos?: boolean;
  batchIndex?: number;
}): Promise<SimulatedReactionItem[]> {
  const ai = getGeminiClient();
  const safeCount = Math.min(Math.max(params.count || 10, 4), 16);
  const vibeGuide = VIBE_INSTRUCTIONS[params.vibe] || VIBE_INSTRUCTIONS.funny_magical;
  const nonce = crypto.randomBytes(3).toString('hex');

  const response = await ai.models.generateContent({
    model: MODEL_CONFIG.GEMINI_MODEL_TEXT,
    contents: `Generate ${safeCount} completely unique, lively, realistic live-stream viewer reactions for an AI video showcase.
Video Title: ${params.videoTitle.slice(0, 140)}
Video Context: ${params.videoContext.slice(0, 600)}
Batch Wave #: ${(params.batchIndex || 1)} (variation token: ${nonce} — invent brand new personas and jokes every time)
Tone & Vibe Guide: ${vibeGuide}

Rules:
- Every comment must feel authentic, funny, magical, or super engaging, with natural emojis.
- Include varied creative viewer names and @handles.
- About 60-70% of comments should include 1 or 2 funny/helpful replies (either from the Creator or another viewer).
- For 2 or 3 standout comments in this batch, provide a vivid, funny, or magical "photoPrompt" (e.g. a hilarious fan reaction snapshot, cute glowing mascot celebrating, futuristic kopi cup floating in neon light, wizard coding on a holographic laptop) and short "photoCaption". Leave photoPrompt empty string "" for the rest.
- Assign each comment a category ("positive", "creative", "curious", or "critical") and an integer positivityScore from 15 to 100.`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                authorName: { type: Type.STRING },
                authorHandle: { type: Type.STRING },
                avatarEmoji: { type: Type.STRING },
                text: { type: Type.STRING },
                category: { type: Type.STRING },
                positivityScore: { type: Type.INTEGER },
                likes: { type: Type.INTEGER },
                photoPrompt: { type: Type.STRING },
                photoCaption: { type: Type.STRING },
                replies: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      authorName: { type: Type.STRING },
                      authorBadge: { type: Type.STRING },
                      text: { type: Type.STRING },
                      isCreator: { type: Type.BOOLEAN },
                    },
                    required: ['authorName', 'authorBadge', 'text', 'isCreator'],
                  },
                },
              },
              required: [
                'authorName',
                'authorHandle',
                'avatarEmoji',
                'text',
                'category',
                'positivityScore',
                'likes',
                'photoPrompt',
                'photoCaption',
                'replies',
              ],
            },
          },
        },
        required: ['items'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{"items":[]}').trim()) as {
    items?: Array<{
      authorName: string;
      authorHandle: string;
      avatarEmoji: string;
      text: string;
      category: string;
      positivityScore: number;
      likes: number;
      photoPrompt: string;
      photoCaption: string;
      replies: Array<{
        authorName: string;
        authorBadge: string;
        text: string;
        isCreator: boolean;
      }>;
    }>;
  };

  const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
  const now = Date.now();

  // Select up to 2 items with non-empty photoPrompt to render real AI reaction photos in parallel
  const photoUrlsByIndex = new Map<number, string>();
  if (params.includePhotos !== false) {
    const candidates = rawItems
      .map((item, idx) => ({ idx, prompt: (item.photoPrompt || '').trim() }))
      .filter((c) => c.prompt.length >= 6)
      .slice(0, 2);

    const rendered = await Promise.all(
      candidates.map(async (c) => ({
        idx: c.idx,
        url: await generateReactionPhoto(c.prompt),
      }))
    );

    for (const r of rendered) {
      if (r.url) photoUrlsByIndex.set(r.idx, r.url);
    }
  }

  return rawItems.map((item, idx) => {
    const cat =
      item.category === 'creative' ||
      item.category === 'curious' ||
      item.category === 'critical'
        ? item.category
        : 'positive';

    const score = Math.min(100, Math.max(10, Math.round(Number(item.positivityScore) || 85)));
    const handle = item.authorHandle.startsWith('@')
      ? item.authorHandle
      : `@${item.authorHandle.replace(/\s+/g, '')}`;

    return {
      id: `sim-${crypto.randomBytes(5).toString('hex')}`,
      authorName: item.authorName.trim().slice(0, 50) || 'Live Fan',
      authorHandle: handle.slice(0, 40),
      avatarBg: AVATAR_PALETTES[idx % AVATAR_PALETTES.length],
      avatarEmoji: (item.avatarEmoji || '✨').slice(0, 4),
      text: item.text.trim().slice(0, 500),
      category: cat,
      positivityScore: score,
      likes: Math.max(1, Math.min(999, Math.round(Number(item.likes) || 12))),
      createdAt: new Date(now + idx * 1000).toISOString(),
      photoUrl: photoUrlsByIndex.get(idx),
      photoCaption: photoUrlsByIndex.has(idx)
        ? (item.photoCaption || 'Live fan reaction snapshot').slice(0, 120)
        : undefined,
      replies: (item.replies || []).slice(0, 2).map((rep) => ({
        id: `simrep-${crypto.randomBytes(4).toString('hex')}`,
        authorName: rep.authorName.trim().slice(0, 50) || 'Creator',
        authorBadge: (rep.authorBadge || (rep.isCreator ? 'Creator' : 'Fan')).slice(0, 24),
        text: rep.text.trim().slice(0, 350),
        createdAt: new Date(now + idx * 1000 + 500).toISOString(),
        isCreator: Boolean(rep.isCreator),
      })),
    };
  });
}
