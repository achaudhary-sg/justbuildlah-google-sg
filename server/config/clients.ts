import { GoogleGenAI } from '@google/genai';
import type express from 'express';
import { MODEL_CONFIG } from './modelConfig.ts';

export function getGeminiApiKey(): string {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please select a billing-enabled API key in Settings > Secrets.'
    );
  }
  return key;
}

export function getPublicYouTubeApiKey(): string | null {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key || key === 'MY_YOUTUBE_DATA_API_KEY') {
    return null;
  }
  return key;
}

let cachedAi: GoogleGenAI | null = null;
let cachedBetaAi: GoogleGenAI | null = null;
let cachedKey: string | null = null;

export function getGeminiClient(): GoogleGenAI {
  const key = getGeminiApiKey();
  if (!cachedAi || cachedKey !== key) {
    cachedAi = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedKey = key;
  }
  return cachedAi;
}

export function getBetaClient(): GoogleGenAI {
  const key = getGeminiApiKey();
  if (!cachedBetaAi || cachedKey !== key) {
    cachedBetaAi = new GoogleGenAI({
      apiKey: key,
      apiVersion: MODEL_CONFIG.GEMINI_API_VERSION_BETA,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedKey = key;
  }
  return cachedBetaAi;
}

export function getTtsClient(): GoogleGenAI {
  return getBetaClient();
}

export function getBearerToken(req: express.Request): string | null {
  const customHeader = req.headers['x-youtube-access-token'];
  if (typeof customHeader === 'string' && customHeader.trim().length > 0) {
    return customHeader.trim();
  }
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

/**
 * Container nginx uses `proxy_intercept_errors on` for 403, 502, 503, and 504,
 * replacing JSON API payloads with HTML error pages. Map those codes to safe
 * JSON-preserving HTTP statuses so the client receives the real error details.
 */
export function toSafeProxyStatus(status: number): number {
  if (status === 403) return 422;
  if (status === 502 || status === 503 || status === 504) return 500;
  return status >= 400 && status < 600 ? status : 500;
}

export function getFriendlyGeminiError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  if (
    rawMessage.includes('PERMISSION_DENIED') ||
    rawMessage.includes('403') ||
    rawMessage.includes('API_KEY_INVALID')
  ) {
    return {
      status: 422,
      message:
        'Gemini API authentication failed. Verify a valid billing-enabled API key is configured in Settings > Secrets.',
    };
  }
  if (rawMessage.includes('RESOURCE_EXHAUSTED') || rawMessage.includes('429')) {
    return {
      status: 429,
      message:
        'Gemini API quota exceeded. Check your billing-enabled key in Settings > Secrets or retry shortly.',
    };
  }
  return {
    status: 500,
    message: rawMessage || 'Unexpected server error.',
  };
}
