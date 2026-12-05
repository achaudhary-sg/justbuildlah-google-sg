import { useCallback, useEffect, useRef, useState } from 'react';
import { simulateReactionBatchApi } from '../lib/apiClient';
import type {
  AutonomousPace,
  AutonomousVibe,
  SimulatedReactionItem,
  SimulatedReactionReply,
} from '../types/vidipulse';

interface PendingReplyDelivery {
  parentId: string;
  reply: SimulatedReactionReply;
  deliverAt: number;
}

const PACE_MS: Record<AutonomousPace, number> = {
  natural: 2200,
  fast: 1100,
  turbo: 550,
};

const MAX_DISPLAYED_ITEMS = 80;

export function useAutonomousCrowd(params: {
  videoTitle: string;
  videoContext: string;
}) {
  const [isRunning, setIsRunning] = useState(false);
  const [vibe, setVibe] = useState<AutonomousVibe>('funny_magical');
  const [pace, setPace] = useState<AutonomousPace>('fast');
  const [includePhotos, setIncludePhotos] = useState(true);
  const [isFetchingBatch, setIsFetchingBatch] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [simulatedReactions, setSimulatedReactions] = useState<SimulatedReactionItem[]>([]);

  const runningRef = useRef(false);
  const isFetchingRef = useRef(false);
  const batchIndexRef = useRef(0);
  const pendingQueueRef = useRef<SimulatedReactionItem[]>([]);
  const pendingRepliesRef = useRef<PendingReplyDelivery[]>([]);
  const timerRef = useRef<number | null>(null);

  // Keep latest config in refs so continuous prefetch uses current choices
  const titleRef = useRef(params.videoTitle);
  const contextRef = useRef(params.videoContext);
  const vibeRef = useRef(vibe);
  const paceRef = useRef(pace);
  const includePhotosRef = useRef(includePhotos);

  useEffect(() => {
    titleRef.current = params.videoTitle;
    contextRef.current = params.videoContext;
  }, [params.videoTitle, params.videoContext]);

  useEffect(() => {
    vibeRef.current = vibe;
  }, [vibe]);

  useEffect(() => {
    paceRef.current = pace;
  }, [pace]);

  useEffect(() => {
    includePhotosRef.current = includePhotos;
  }, [includePhotos]);

  const fetchNextBatch = useCallback(async () => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    setIsFetchingBatch(true);
    setError(null);
    try {
      batchIndexRef.current += 1;
      const result = await simulateReactionBatchApi({
        videoTitle: titleRef.current || 'VidiPulse AI Video',
        videoContext: contextRef.current || 'Live AI video premiere and interactive crowd reaction test',
        vibe: vibeRef.current,
        count: 10,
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

    // 1. Deliver any due replies so conversations visibly unfold live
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
          const stampedReplies = matching.map((m) => ({
            ...m.reply,
            createdAt: new Date().toISOString(),
          }));
          return {
            ...item,
            likes: item.likes + matching.length * 3,
            replies: [...item.replies, ...stampedReplies],
          };
        })
      );
    }

    // 2. Drip next queued top-level comment
    const nextItem = pendingQueueRef.current.shift();
    if (nextItem) {
      const stagedReplies = nextItem.replies || [];
      const liveItem: SimulatedReactionItem = {
        ...nextItem,
        createdAt: new Date().toISOString(),
        replies: [],
      };

      stagedReplies.forEach((reply, idx) => {
        pendingRepliesRef.current.push({
          parentId: liveItem.id,
          reply,
          deliverAt: now + Math.max(700, tickMs * (idx + 1.2)),
        });
      });

      setSimulatedReactions((prev) => [liveItem, ...prev].slice(0, MAX_DISPLAYED_ITEMS));
    }

    // 3. Keep the stream infinite by prefetching when queue gets low
    if (pendingQueueRef.current.length <= 3 && !isFetchingRef.current && runningRef.current) {
      void fetchNextBatch();
    }
  }, [fetchNextBatch]);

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
    runningRef.current = true;
    setIsRunning(true);
    setError(null);
    if (pendingQueueRef.current.length === 0) {
      void fetchNextBatch().then(() => {
        // Immediately pop the first comment once the first wave arrives
        if (runningRef.current) {
          dripTick();
        }
      });
    } else {
      dripTick();
    }
  }, [fetchNextBatch, dripTick]);

  const stop = useCallback(() => {
    runningRef.current = false;
    setIsRunning(false);
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const clear = useCallback(() => {
    pendingQueueRef.current = [];
    pendingRepliesRef.current = [];
    batchIndexRef.current = 0;
    setSimulatedReactions([]);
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
    // Clear queued items of the previous vibe so the new vibe starts on the next wave
    pendingQueueRef.current = [];
  }, []);

  return {
    isRunning,
    vibe,
    pace,
    includePhotos,
    isFetchingBatch,
    error,
    simulatedReactions,
    setVibe: handleVibeChange,
    setPace,
    setIncludePhotos,
    start,
    stop,
    toggle,
    clear,
  };
}
