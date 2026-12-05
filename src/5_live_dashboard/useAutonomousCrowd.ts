import { useCallback, useEffect, useRef, useState } from 'react';
import {
  postYouTubeReplyApi,
  postYouTubeTopCommentApi,
  simulateReactionBatchApi,
} from '../lib/apiClient';
import type {
  AutonomousPace,
  AutonomousVibe,
  SimulatedReactionItem,
  SimulatedReactionReply,
  YouTubeCommentThread,
  YouTubeReplyItem,
  YouTubeVideoInfo,
} from '../types/vidipulse';

interface PendingReplyDelivery {
  parentId: string;
  reply: SimulatedReactionReply;
  deliverAt: number;
}

type YouTubeWriteTask =
  | {
      kind: 'comment';
      localId: string;
      text: string;
    }
  | {
      kind: 'reply';
      localParentId: string;
      localReplyId: string;
      text: string;
    };

const PACE_MS: Record<AutonomousPace, number> = {
  natural: 2600,
  fast: 1400,
  turbo: 750,
};

const YOUTUBE_POST_COOLDOWN_MS = 1400;
const MAX_DISPLAYED_ITEMS = 80;

function sleep(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export function useAutonomousCrowd(params: {
  videoTitle: string;
  videoContext: string;
  youtubeVideo: YouTubeVideoInfo | null;
  hasYouTubeToken: boolean;
  getYouTubeAccessToken: () => string | null;
  onYouTubeCommentPosted?: (thread: YouTubeCommentThread) => void;
  onYouTubeReplyPosted?: (parentCommentId: string, reply: YouTubeReplyItem) => void;
}) {
  const [isRunning, setIsRunning] = useState(false);
  const [vibe, setVibe] = useState<AutonomousVibe>('funny_magical');
  const [pace, setPace] = useState<AutonomousPace>('natural');
  const [includePhotos, setIncludePhotos] = useState(true);
  const [postToYouTube, setPostToYouTube] = useState(true);
  const [isFetchingBatch, setIsFetchingBatch] = useState(false);
  const [isPostingToYouTube, setIsPostingToYouTube] = useState(false);
  const [postedCommentsCount, setPostedCommentsCount] = useState(0);
  const [postedRepliesCount, setPostedRepliesCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [simulatedReactions, setSimulatedReactions] = useState<SimulatedReactionItem[]>([]);

  const runningRef = useRef(false);
  const isFetchingRef = useRef(false);
  const batchIndexRef = useRef(0);
  const pendingQueueRef = useRef<SimulatedReactionItem[]>([]);
  const pendingRepliesRef = useRef<PendingReplyDelivery[]>([]);
  const timerRef = useRef<number | null>(null);

  // Sequential YouTube write queue so comments post first and replies link cleanly to real YouTube IDs
  const ytWriteQueueRef = useRef<YouTubeWriteTask[]>([]);
  const ytWriteInFlightRef = useRef(false);
  const localToYtCommentIdRef = useRef<Map<string, string>>(new Map());

  // Latest values in refs
  const titleRef = useRef(params.videoTitle);
  const contextRef = useRef(params.videoContext);
  const youtubeVideoRef = useRef(params.youtubeVideo);
  const getTokenRef = useRef(params.getYouTubeAccessToken);
  const onCommentPostedRef = useRef(params.onYouTubeCommentPosted);
  const onReplyPostedRef = useRef(params.onYouTubeReplyPosted);
  const vibeRef = useRef(vibe);
  const paceRef = useRef(pace);
  const includePhotosRef = useRef(includePhotos);
  const postToYouTubeRef = useRef(postToYouTube);

  useEffect(() => {
    titleRef.current = params.videoTitle;
    contextRef.current = params.videoContext;
    youtubeVideoRef.current = params.youtubeVideo;
    getTokenRef.current = params.getYouTubeAccessToken;
    onCommentPostedRef.current = params.onYouTubeCommentPosted;
    onReplyPostedRef.current = params.onYouTubeReplyPosted;
  }, [
    params.videoTitle,
    params.videoContext,
    params.youtubeVideo,
    params.getYouTubeAccessToken,
    params.onYouTubeCommentPosted,
    params.onYouTubeReplyPosted,
  ]);

  useEffect(() => {
    vibeRef.current = vibe;
  }, [vibe]);

  useEffect(() => {
    paceRef.current = pace;
  }, [pace]);

  useEffect(() => {
    includePhotosRef.current = includePhotos;
  }, [includePhotos]);

  useEffect(() => {
    postToYouTubeRef.current = postToYouTube;
  }, [postToYouTube]);

  const stopInternal = useCallback(() => {
    runningRef.current = false;
    setIsRunning(false);
    ytWriteQueueRef.current = [];
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const drainYouTubeQueue = useCallback(async () => {
    if (ytWriteInFlightRef.current) return;
    ytWriteInFlightRef.current = true;
    setIsPostingToYouTube(true);

    try {
      while (ytWriteQueueRef.current.length > 0 && runningRef.current && postToYouTubeRef.current) {
        const task = ytWriteQueueRef.current.shift();
        if (!task) break;

        const ytVideo = youtubeVideoRef.current;
        const token = getTokenRef.current();
        if (!ytVideo || !token) {
          setError(
            !ytVideo
              ? 'Load your YouTube video first to post comments live on YouTube.'
              : 'Google YouTube session expired. Click Sign in with Google to continue posting live.'
          );
          stopInternal();
          break;
        }

        if (task.kind === 'comment') {
          try {
            const createdThread = await postYouTubeTopCommentApi(
              ytVideo.id,
              ytVideo.channelId,
              task.text,
              token
            );
            localToYtCommentIdRef.current.set(task.localId, createdThread.topLevelCommentId);
            setPostedCommentsCount((c) => c + 1);
            setSimulatedReactions((prev) =>
              prev.map((item) =>
                item.id === task.localId
                  ? {
                      ...item,
                      youtubeStatus: 'posted',
                      youtubeCommentId: createdThread.topLevelCommentId,
                      youtubeError: undefined,
                    }
                  : item
              )
            );
            onCommentPostedRef.current?.(createdThread);
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Failed to post comment to YouTube.';
            setSimulatedReactions((prev) =>
              prev.map((item) =>
                item.id === task.localId
                  ? { ...item, youtubeStatus: 'failed', youtubeError: msg }
                  : item
              )
            );
            setError(`YouTube comment post failed: ${msg}`);
            if (/expired|401|403|quota|disabled|permission|token/i.test(msg)) {
              stopInternal();
              break;
            }
          }
        } else if (task.kind === 'reply') {
          const parentYtId = localToYtCommentIdRef.current.get(task.localParentId);
          if (!parentYtId) {
            // Parent wasn't posted to YouTube (or failed), keep reply local
            setSimulatedReactions((prev) =>
              prev.map((item) =>
                item.id === task.localParentId
                  ? {
                      ...item,
                      replies: item.replies.map((r) =>
                        r.id === task.localReplyId ? { ...r, youtubeStatus: 'local' } : r
                      ),
                    }
                  : item
              )
            );
            continue;
          }

          try {
            const createdReply = await postYouTubeReplyApi(parentYtId, task.text, token);
            setPostedRepliesCount((c) => c + 1);
            setSimulatedReactions((prev) =>
              prev.map((item) =>
                item.id === task.localParentId
                  ? {
                      ...item,
                      replies: item.replies.map((r) =>
                        r.id === task.localReplyId
                          ? {
                              ...r,
                              youtubeStatus: 'posted',
                              youtubeCommentId: createdReply.id,
                              youtubeError: undefined,
                            }
                          : r
                      ),
                    }
                  : item
              )
            );
            onReplyPostedRef.current?.(parentYtId, createdReply);
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Failed to post reply to YouTube.';
            setSimulatedReactions((prev) =>
              prev.map((item) =>
                item.id === task.localParentId
                  ? {
                      ...item,
                      replies: item.replies.map((r) =>
                        r.id === task.localReplyId
                          ? { ...r, youtubeStatus: 'failed', youtubeError: msg }
                          : r
                      ),
                    }
                  : item
              )
            );
            setError(`YouTube reply post failed: ${msg}`);
            if (/expired|401|403|quota|disabled|permission|token/i.test(msg)) {
              stopInternal();
              break;
            }
          }
        }

        if (ytWriteQueueRef.current.length > 0 && runningRef.current) {
          await sleep(YOUTUBE_POST_COOLDOWN_MS);
        }
      }
    } finally {
      ytWriteInFlightRef.current = false;
      setIsPostingToYouTube(false);
    }
  }, [stopInternal]);

  const fetchNextBatch = useCallback(async () => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    setIsFetchingBatch(true);
    setError(null);
    try {
      batchIndexRef.current += 1;
      const result = await simulateReactionBatchApi({
        videoTitle: titleRef.current || 'VidiPulse AI Video',
        videoContext:
          contextRef.current || 'Live AI video premiere and interactive crowd reaction test',
        vibe: vibeRef.current,
        count: 8,
        includePhotos: includePhotosRef.current,
        batchIndex: batchIndexRef.current,
      });

      if (runningRef.current && result.length > 0) {
        pendingQueueRef.current.push(...result);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not generate autonomous reaction wave.'
      );
    } finally {
      isFetchingRef.current = false;
      setIsFetchingBatch(false);
    }
  }, []);

  const dripTick = useCallback(() => {
    if (!runningRef.current) return;

    const now = Date.now();
    const tickMs = PACE_MS[paceRef.current];
    const shouldPostYt =
      postToYouTubeRef.current &&
      Boolean(youtubeVideoRef.current) &&
      Boolean(getTokenRef.current());

    // 1. Deliver due replies so conversations unfold dynamically
    const readyReplies: PendingReplyDelivery[] = [];
    const remainingReplies: PendingReplyDelivery[] = [];
    for (const entry of pendingRepliesRef.current) {
      if (entry.deliverAt <= now) {
        readyReplies.push(entry);
      } else {
        remainingReplies.push(entry);
      }
    }
    pendingRepliesRef.current = remainingReplies;

    if (readyReplies.length > 0) {
      setSimulatedReactions((prev) =>
        prev.map((item) => {
          const matching = readyReplies.filter((r) => r.parentId === item.id);
          if (matching.length === 0) return item;
          const stampedReplies: SimulatedReactionReply[] = matching.map((m) => ({
            ...m.reply,
            createdAt: new Date().toISOString(),
            youtubeStatus: shouldPostYt ? 'posting' : 'local',
          }));
          return {
            ...item,
            likes: item.likes + matching.length * 3,
            replies: [...item.replies, ...stampedReplies],
          };
        })
      );

      if (shouldPostYt) {
        for (const entry of readyReplies) {
          ytWriteQueueRef.current.push({
            kind: 'reply',
            localParentId: entry.parentId,
            localReplyId: entry.reply.id,
            text: `${entry.reply.authorName}: ${entry.reply.text}`,
          });
        }
        void drainYouTubeQueue();
      }
    }

    // 2. Drip next queued top-level comment
    const nextItem = pendingQueueRef.current.shift();
    if (nextItem) {
      const stagedReplies = nextItem.replies || [];
      const liveItem: SimulatedReactionItem = {
        ...nextItem,
        createdAt: new Date().toISOString(),
        replies: [],
        youtubeStatus: shouldPostYt ? 'posting' : 'local',
      };

      stagedReplies.forEach((reply, idx) => {
        pendingRepliesRef.current.push({
          parentId: liveItem.id,
          reply,
          // Wait slightly longer when posting to YouTube so parent comment finishes first
          deliverAt: now + Math.max(shouldPostYt ? 2400 : 800, tickMs * (idx + 1.4)),
        });
      });

      setSimulatedReactions((prev) => [liveItem, ...prev].slice(0, MAX_DISPLAYED_ITEMS));

      if (shouldPostYt) {
        const photoNote = liveItem.photoCaption ? ` 📸 [${liveItem.photoCaption}]` : '';
        ytWriteQueueRef.current.push({
          kind: 'comment',
          localId: liveItem.id,
          text: `${liveItem.avatarEmoji} ${liveItem.authorName}: ${liveItem.text}${photoNote}`,
        });
        void drainYouTubeQueue();
      }
    }

    // 3. Prefetch next wave in background when queue gets low
    if (pendingQueueRef.current.length <= 3 && !isFetchingRef.current && runningRef.current) {
      void fetchNextBatch();
    }
  }, [drainYouTubeQueue, fetchNextBatch]);

  // Restart interval cleanly whenever pace changes while running
  useEffect(() => {
    if (!isRunning) {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    const intervalMs = PACE_MS[pace];
    timerRef.current = window.setInterval(dripTick, intervalMs);
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [isRunning, pace, dripTick]);

  const start = useCallback(() => {
    if (postToYouTubeRef.current) {
      if (!youtubeVideoRef.current) {
        setError(
          'Load a YouTube video under "YouTube Live" first, or uncheck "Post Live to YouTube" for dashboard preview.'
        );
        return;
      }
      if (!getTokenRef.current()) {
        setError(
          'Sign in with Google to post autonomous comments live to YouTube (or uncheck "Post Live to YouTube" for local preview).'
        );
        return;
      }
    }

    runningRef.current = true;
    setIsRunning(true);
    setError(null);
    if (pendingQueueRef.current.length === 0) {
      void fetchNextBatch().then(() => {
        if (runningRef.current) {
          dripTick();
        }
      });
    } else {
      dripTick();
    }
  }, [fetchNextBatch, dripTick]);

  const stop = useCallback(() => {
    stopInternal();
  }, [stopInternal]);

  const clear = useCallback(() => {
    pendingQueueRef.current = [];
    pendingRepliesRef.current = [];
    ytWriteQueueRef.current = [];
    localToYtCommentIdRef.current.clear();
    batchIndexRef.current = 0;
    setSimulatedReactions([]);
    setPostedCommentsCount(0);
    setPostedRepliesCount(0);
    setError(null);
  }, []);

  const toggle = useCallback(() => {
    if (runningRef.current) {
      stop();
    } else {
      start();
    }
  }, [start, stop]);

  const handleVibeChange = useCallback((nextVibe: AutonomousVibe) => {
    setVibe(nextVibe);
    pendingQueueRef.current = [];
  }, []);

  const handlePostToYouTubeChange = useCallback((enabled: boolean) => {
    setPostToYouTube(enabled);
    setError(null);
    if (!enabled) {
      ytWriteQueueRef.current = [];
    }
  }, []);

  return {
    isRunning,
    vibe,
    pace,
    includePhotos,
    postToYouTube,
    isFetchingBatch,
    isPostingToYouTube,
    postedCommentsCount,
    postedRepliesCount,
    error,
    simulatedReactions,
    setVibe: handleVibeChange,
    setPace,
    setIncludePhotos,
    setPostToYouTube: handlePostToYouTubeChange,
    start,
    stop,
    toggle,
    clear,
  };
}
