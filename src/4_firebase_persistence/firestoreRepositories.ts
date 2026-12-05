import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebaseClient';
import { handleFirestoreError, OperationType } from './errorHandling';
import type {
  CommentAnalysisResult,
  VideoProjectRecord,
  VideoReactionRecord,
  VideoVisibility,
  WatchedYouTubeVideoRecord,
  YouTubePrivacyStatus,
  YouTubeVideoInfo,
} from '../types/vidipulse';

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') {
    return value;
  }
  return new Date().toISOString();
}

function makeClientId(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function mapVideoDoc(raw: Record<string, unknown>): VideoProjectRecord {
  return {
    id: String(raw.id || ''),
    ownerId: String(raw.ownerId || ''),
    title: String(raw.title || ''),
    prompt: String(raw.prompt || ''),
    videoUrl: String(raw.videoUrl || ''),
    thumbnailUrl: typeof raw.thumbnailUrl === 'string' ? raw.thumbnailUrl : undefined,
    soundtrackUrl: typeof raw.soundtrackUrl === 'string' ? raw.soundtrackUrl : undefined,
    soundtrackTitle: typeof raw.soundtrackTitle === 'string' ? raw.soundtrackTitle : undefined,
    aspectRatio: (raw.aspectRatio === '9:16' ? '9:16' : '16:9'),
    duration: (typeof raw.duration === 'string' ? raw.duration : '8s') as VideoProjectRecord['duration'],
    resolution: (typeof raw.resolution === 'string' ? raw.resolution : '720p') as VideoProjectRecord['resolution'],
    interactionId: typeof raw.interactionId === 'string' ? raw.interactionId : undefined,
    parentVideoId: typeof raw.parentVideoId === 'string' ? raw.parentVideoId : undefined,
    sourceCommentText: typeof raw.sourceCommentText === 'string' ? raw.sourceCommentText : undefined,
    sourceCommentAuthor: typeof raw.sourceCommentAuthor === 'string' ? raw.sourceCommentAuthor : undefined,
    branchMode: (typeof raw.branchMode === 'string' ? raw.branchMode : 'original') as VideoProjectRecord['branchMode'],
    youtubeVideoId: typeof raw.youtubeVideoId === 'string' ? raw.youtubeVideoId : undefined,
    youtubeUrl: typeof raw.youtubeUrl === 'string' ? raw.youtubeUrl : undefined,
    youtubePrivacyStatus: typeof raw.youtubePrivacyStatus === 'string'
      ? (raw.youtubePrivacyStatus as YouTubePrivacyStatus)
      : undefined,
    visibility: raw.visibility === 'public' ? 'public' : 'private',
    viewCount: typeof raw.viewCount === 'number' ? raw.viewCount : 0,
    likeCount: typeof raw.likeCount === 'number' ? raw.likeCount : 0,
    commentCount: typeof raw.commentCount === 'number' ? raw.commentCount : 0,
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

function mapReactionDoc(raw: Record<string, unknown>): VideoReactionRecord {
  return {
    id: String(raw.id || ''),
    videoId: String(raw.videoId || ''),
    authorId: String(raw.authorId || ''),
    authorName: String(raw.authorName || ''),
    authorAvatar: typeof raw.authorAvatar === 'string' ? raw.authorAvatar : undefined,
    text: String(raw.text || ''),
    source: raw.source === 'youtube' ? 'youtube' : 'studio',
    youtubeCommentId: typeof raw.youtubeCommentId === 'string' ? raw.youtubeCommentId : undefined,
    likes: typeof raw.likes === 'number' ? raw.likes : 0,
    aiReply: typeof raw.aiReply === 'string' ? raw.aiReply : undefined,
    aiReplyTone: typeof raw.aiReplyTone === 'string' ? raw.aiReplyTone : undefined,
    linkedVideoId: typeof raw.linkedVideoId === 'string' ? raw.linkedVideoId : undefined,
    linkedVideoUrl: typeof raw.linkedVideoUrl === 'string' ? raw.linkedVideoUrl : undefined,
    linkedPrompt: typeof raw.linkedPrompt === 'string' ? raw.linkedPrompt : undefined,
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

function mapWatchedDoc(raw: Record<string, unknown>): WatchedYouTubeVideoRecord {
  return {
    id: String(raw.id || ''),
    addedByUid: String(raw.addedByUid || ''),
    title: String(raw.title || ''),
    channelTitle: String(raw.channelTitle || ''),
    channelId: String(raw.channelId || ''),
    thumbnailUrl: typeof raw.thumbnailUrl === 'string' ? raw.thumbnailUrl : undefined,
    viewCount: typeof raw.viewCount === 'number' ? raw.viewCount : 0,
    likeCount: typeof raw.likeCount === 'number' ? raw.likeCount : 0,
    commentCount: typeof raw.commentCount === 'number' ? raw.commentCount : 0,
    isPublic: Boolean(raw.isPublic),
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

export function subscribePublicVideos(
  onData: (items: VideoProjectRecord[]) => void
): Unsubscribe {
  const path = 'videos';
  const q = query(collection(db, path), where('visibility', '==', 'public'), limit(25));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => mapVideoDoc(d.data() as Record<string, unknown>));
      items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeOwnerVideos(
  uid: string,
  onData: (items: VideoProjectRecord[]) => void
): Unsubscribe {
  const path = 'videos';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(30));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => mapVideoDoc(d.data() as Record<string, unknown>));
      items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createVideoProjectInFirestore(params: {
  ownerId: string;
  title: string;
  prompt: string;
  videoUrl: string;
  thumbnailUrl?: string;
  soundtrackUrl?: string;
  soundtrackTitle?: string;
  aspectRatio: VideoProjectRecord['aspectRatio'];
  duration: VideoProjectRecord['duration'];
  resolution: VideoProjectRecord['resolution'];
  interactionId?: string;
  parentVideoId?: string;
  sourceCommentText?: string;
  sourceCommentAuthor?: string;
  branchMode: VideoProjectRecord['branchMode'];
  visibility?: VideoVisibility;
}): Promise<string> {
  const id = makeClientId();
  const docPath = `videos/${id}`;
  try {
    const payload: Record<string, unknown> = {
      id,
      ownerId: params.ownerId,
      title: params.title.trim().slice(0, 140),
      prompt: params.prompt.trim().slice(0, 2000),
      videoUrl: params.videoUrl.slice(0, 500),
      aspectRatio: params.aspectRatio,
      duration: params.duration,
      resolution: params.resolution,
      branchMode: params.branchMode,
      visibility: params.visibility || 'public',
      viewCount: 0,
      likeCount: 0,
      commentCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.thumbnailUrl) payload.thumbnailUrl = params.thumbnailUrl.slice(0, 500);
    if (params.soundtrackUrl) payload.soundtrackUrl = params.soundtrackUrl.slice(0, 500);
    if (params.soundtrackTitle) payload.soundtrackTitle = params.soundtrackTitle.slice(0, 140);
    if (params.interactionId) payload.interactionId = params.interactionId.slice(0, 200);
    if (params.parentVideoId) payload.parentVideoId = params.parentVideoId.slice(0, 64);
    if (params.sourceCommentText) payload.sourceCommentText = params.sourceCommentText.slice(0, 400);
    if (params.sourceCommentAuthor) payload.sourceCommentAuthor = params.sourceCommentAuthor.slice(0, 100);

    await setDoc(doc(db, 'videos', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function updateVideoSoundtrackInFirestore(params: {
  videoId: string;
  soundtrackUrl: string;
  soundtrackTitle: string;
}): Promise<void> {
  if (!params.soundtrackUrl || !params.soundtrackTitle) {
    throw new Error('Soundtrack URL and title are required before saving to Firestore.');
  }
  const docPath = `videos/${params.videoId}`;
  try {
    await updateDoc(doc(db, 'videos', params.videoId), {
      soundtrackUrl: String(params.soundtrackUrl).slice(0, 500),
      soundtrackTitle: String(params.soundtrackTitle).slice(0, 140),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function updateVideoYouTubeLink(params: {
  videoId: string;
  youtubeVideoId: string;
  youtubeUrl: string;
  youtubePrivacyStatus: YouTubePrivacyStatus;
  visibility?: VideoVisibility;
}): Promise<void> {
  const docPath = `videos/${params.videoId}`;
  try {
    await updateDoc(doc(db, 'videos', params.videoId), {
      youtubeVideoId: params.youtubeVideoId.slice(0, 32),
      youtubeUrl: params.youtubeUrl.slice(0, 200),
      youtubePrivacyStatus: params.youtubePrivacyStatus,
      visibility: params.visibility || (params.youtubePrivacyStatus === 'public' ? 'public' : 'private'),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteVideoProjectFromFirestore(videoId: string): Promise<void> {
  const docPath = `videos/${videoId}`;
  try {
    await deleteDoc(doc(db, 'videos', videoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export function subscribeVideoReactions(
  videoId: string,
  onData: (items: VideoReactionRecord[]) => void
): Unsubscribe {
  const path = `videos/${videoId}/reactions`;
  const q = query(collection(db, 'videos', videoId, 'reactions'), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => mapReactionDoc(d.data() as Record<string, unknown>));
      items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function addReactionToFirestore(params: {
  videoId: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  text: string;
  source?: 'studio' | 'youtube';
  youtubeCommentId?: string;
}): Promise<string> {
  const id = makeClientId();
  const docPath = `videos/${params.videoId}/reactions/${id}`;
  try {
    const payload: Record<string, unknown> = {
      id,
      videoId: params.videoId,
      authorId: params.authorId,
      authorName: params.authorName.trim().slice(0, 80) || 'Viewer',
      text: params.text.trim().slice(0, 1200),
      source: params.source || 'studio',
      likes: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.authorAvatar) payload.authorAvatar = params.authorAvatar.slice(0, 500);
    if (params.youtubeCommentId) payload.youtubeCommentId = params.youtubeCommentId.slice(0, 128);

    await setDoc(doc(db, 'videos', params.videoId, 'reactions', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function likeReactionInFirestore(videoId: string, reactionId: string): Promise<void> {
  const docPath = `videos/${videoId}/reactions/${reactionId}`;
  try {
    await updateDoc(doc(db, 'videos', videoId, 'reactions', reactionId), {
      likes: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function attachReactionReplyInFirestore(params: {
  videoId: string;
  reactionId: string;
  aiReply: string;
  aiReplyTone: string;
}): Promise<void> {
  const docPath = `videos/${params.videoId}/reactions/${params.reactionId}`;
  try {
    await updateDoc(doc(db, 'videos', params.videoId, 'reactions', params.reactionId), {
      aiReply: params.aiReply.slice(0, 1200),
      aiReplyTone: params.aiReplyTone.slice(0, 32),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function attachLinkedBranchInFirestore(params: {
  videoId: string;
  reactionId: string;
  linkedVideoId: string;
  linkedVideoUrl: string;
  linkedPrompt: string;
}): Promise<void> {
  const docPath = `videos/${params.videoId}/reactions/${params.reactionId}`;
  try {
    await updateDoc(doc(db, 'videos', params.videoId, 'reactions', params.reactionId), {
      linkedVideoId: params.linkedVideoId.slice(0, 64),
      linkedVideoUrl: params.linkedVideoUrl.slice(0, 500),
      linkedPrompt: params.linkedPrompt.slice(0, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function saveReactionAnalysisInFirestore(params: {
  videoId: string;
  ownerId: string;
  analysis: CommentAnalysisResult;
}): Promise<void> {
  const id = makeClientId();
  const docPath = `videos/${params.videoId}/analyses/${id}`;
  try {
    await setDoc(doc(db, 'videos', params.videoId, 'analyses', id), {
      id,
      videoId: params.videoId,
      ownerId: params.ownerId,
      overallSummary: params.analysis.overallSummary.slice(0, 1000),
      positiveCount: Math.max(0, Math.floor(params.analysis.sentimentBreakdown.positive)),
      curiousCount: Math.max(0, Math.floor(params.analysis.sentimentBreakdown.curious)),
      criticalCount: Math.max(0, Math.floor(params.analysis.sentimentBreakdown.critical)),
      creativeRequestsCount: Math.max(
        0,
        Math.floor(params.analysis.sentimentBreakdown.creativeRequests)
      ),
      topThemes: params.analysis.topThemes.slice(0, 10),
      sceneIdeas: params.analysis.videoSceneIdeas.slice(0, 10),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export function subscribePublicWatchedYouTubeVideos(
  onData: (items: WatchedYouTubeVideoRecord[]) => void
): Unsubscribe {
  const path = 'watchedYoutubeVideos';
  const q = query(collection(db, path), where('isPublic', '==', true), limit(25));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => mapWatchedDoc(d.data() as Record<string, unknown>));
      items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function saveWatchedYouTubeVideoInFirestore(
  uid: string,
  video: YouTubeVideoInfo
): Promise<void> {
  const docPath = `watchedYoutubeVideos/${video.id}`;
  const docRef = doc(db, 'watchedYoutubeVideos', video.id);
  try {
    const existingSnap = await getDoc(docRef);
    const viewCount = Math.max(0, parseInt(video.viewCount || '0', 10) || 0);
    const likeCount = Math.max(0, parseInt(video.likeCount || '0', 10) || 0);
    const commentCount = Math.max(0, parseInt(video.commentCount || '0', 10) || 0);
    const safeTitle = (video.title || '').trim().slice(0, 200) || 'YouTube Video';
    const safeChannelTitle = (video.channelTitle || '').trim().slice(0, 120) || 'YouTube Channel';
    const safeChannelId = (video.channelId || '').trim().slice(0, 64) || 'unknown';

    if (!existingSnap.exists()) {
      const payload: Record<string, unknown> = {
        id: video.id,
        addedByUid: uid,
        title: safeTitle,
        channelTitle: safeChannelTitle,
        channelId: safeChannelId,
        viewCount,
        likeCount,
        commentCount,
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (video.thumbnailUrl) payload.thumbnailUrl = video.thumbnailUrl.slice(0, 500);
      await setDoc(docRef, payload);
      return;
    }

    const existingData = existingSnap.data();
    if (existingData?.addedByUid === uid) {
      const unchanged =
        existingData.title === safeTitle &&
        existingData.channelTitle === safeChannelTitle &&
        existingData.viewCount === viewCount &&
        existingData.likeCount === likeCount &&
        existingData.commentCount === commentCount;
      if (unchanged) {
        return;
      }

      const updatePayload: Record<string, unknown> = {
        title: safeTitle,
        channelTitle: safeChannelTitle,
        viewCount,
        likeCount,
        commentCount,
        isPublic: true,
        updatedAt: serverTimestamp(),
      };
      if (video.thumbnailUrl) updatePayload.thumbnailUrl = video.thumbnailUrl.slice(0, 500);
      await updateDoc(docRef, updatePayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}
