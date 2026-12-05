import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import { MODEL_CONFIG } from '../config/modelConfig';
import { auth } from '../4_firebase_persistence/firebaseClient';

export const SCOPES = [MODEL_CONFIG.YOUTUBE_OAUTH_SCOPE];

let isSigningIn = false;
let cachedAccessToken: string | null = null;

export function initYouTubeAuth(
  onAuthReady: (user: User | null, token: string | null) => void
): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthReady(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthReady(user, null);
      }
    } else {
      cachedAccessToken = null;
      onAuthReady(null, null);
    }
  });
}

export async function signInWithYouTubeAccess(
  forceConsent = false
): Promise<{ user: User; accessToken: string }> {
  isSigningIn = true;
  try {
    const authProvider = new GoogleAuthProvider();
    for (const scope of SCOPES) {
      authProvider.addScope(scope);
    }
    if (forceConsent) {
      authProvider.setCustomParameters({ prompt: 'consent select_account' });
    }
    const result = await signInWithPopup(auth, authProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google sign-in completed, but no YouTube access token was returned.');
    }
    cachedAccessToken = credential.accessToken;
    return {
      user: result.user,
      accessToken: cachedAccessToken,
    };
  } finally {
    isSigningIn = false;
  }
}

export function getCachedYouTubeToken(): string | null {
  return cachedAccessToken;
}

export async function signOutYouTube(): Promise<void> {
  await auth.signOut();
  cachedAccessToken = null;
}

export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const vParam = parsed.searchParams.get('v');
      if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) {
        return vParam;
      }
      const parts = parsed.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') && parts[1]) {
        return /^[a-zA-Z0-9_-]{11}$/.test(parts[1]) ? parts[1] : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}
