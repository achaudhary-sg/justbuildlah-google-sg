import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

export interface LiveBanterExchange {
  id: string;
  side: 'comment' | 'reply';
  author: string;
  text: string;
  emojis: string[];
  timestamp: string;
  isYouTube?: boolean;
}

interface FloatingParticle {
  id: string;
  emoji: string;
  xPercent: number;
  driftX: number;
  scale: number;
  duration: number;
}

const EMOJI_REGEX = /\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*/gu;

export function extractEmojisFromText(text: string): string[] {
  const matches = text.match(EMOJI_REGEX);
  if (!matches || matches.length === 0) return [];
  return matches.slice(0, 6);
}

const FALLBACK_UPBEAT_EMOJIS = ['🔥', '✨', '🙌', '🚀', '😂', '❤️', '👏', '🤩'];

export function LiveEmojiOverlay({
  exchanges,
  isLiveActive,
}: {
  exchanges: LiveBanterExchange[];
  isLiveActive: boolean;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [particles, setParticles] = useState<FloatingParticle[]>([]);
  const seenExchangeIdsRef = useRef<Set<string>>(new Set());
  const counterRef = useRef(0);

  // Pool of real emojis extracted from the current video's comments & replies
  const emojiPool = useMemo(() => {
    const found: string[] = [];
    for (const ex of exchanges) {
      for (const em of ex.emojis) {
        found.push(em);
      }
    }
    return found.length > 0 ? found : FALLBACK_UPBEAT_EMOJIS;
  }, [exchanges]);

  const emojiPoolRef = useRef(emojiPool);
  useEffect(() => {
    emojiPoolRef.current = emojiPool;
  }, [emojiPool]);

  // Reset seen tracking when exchanges reset (e.g. switching to a different video)
  const firstId = exchanges[0]?.id || '';
  useEffect(() => {
    if (exchanges.length === 0) {
      seenExchangeIdsRef.current.clear();
      setParticles([]);
    }
  }, [exchanges.length, firstId]);

  const spawnParticle = (emoji: string, preferRight = false) => {
    counterRef.current += 1;
    const id = `em-${Date.now()}-${counterRef.current}`;
    const xPercent = preferRight
      ? 62 + Math.random() * 32
      : 10 + Math.random() * 82;
    const driftX = (Math.random() - 0.5) * 34;
    const scale = 0.92 + Math.random() * 0.45;
    const duration = 2.6 + Math.random() * 1.3;

    setParticles((prev) => [...prev.slice(-14), { id, emoji, xPercent, driftX, scale, duration }]);

    window.setTimeout(() => {
      setParticles((prev) => prev.filter((p) => p.id !== id));
    }, Math.ceil(duration * 1000) + 150);
  };

  // Immediate burst whenever brand-new comments or replies arrive
  useEffect(() => {
    if (prefersReducedMotion) return;
    const newlyArrived: LiveBanterExchange[] = [];
    for (const ex of exchanges) {
      if (!seenExchangeIdsRef.current.has(ex.id)) {
        seenExchangeIdsRef.current.add(ex.id);
        newlyArrived.push(ex);
      }
    }

    if (newlyArrived.length > 0) {
      const burstItems = newlyArrived.slice(0, 4);
      burstItems.forEach((ex, idx) => {
        const chosen = ex.emojis.length > 0 ? ex.emojis.slice(0, 2) : [emojiPoolRef.current[idx % emojiPoolRef.current.length]];
        chosen.forEach((em, eIdx) => {
          window.setTimeout(() => {
            spawnParticle(em, ex.side === 'reply');
          }, idx * 180 + eIdx * 110);
        });
      });
    }
  }, [exchanges, prefersReducedMotion]);

  // Steady gentle upward float of the active video's real comment emojis
  useEffect(() => {
    if (prefersReducedMotion || exchanges.length === 0) return;
    const intervalMs = isLiveActive ? 750 : 1250;
    const timer = window.setInterval(() => {
      const pool = emojiPoolRef.current;
      if (pool.length === 0) return;
      const picked = pool[Math.floor(Math.random() * pool.length)];
      spawnParticle(picked, Math.random() > 0.45);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [exchanges.length, isLiveActive, prefersReducedMotion]);

  if (prefersReducedMotion) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden select-none"
    >
      <AnimatePresence>
        {particles.map((p) => (
          <motion.span
            key={p.id}
            initial={{
              opacity: 0,
              y: 26,
              x: 0,
              scale: 0.45,
            }}
            animate={{
              opacity: [0, 0.95, 0.9, 0],
              y: -230,
              x: [0, p.driftX, -p.driftX * 0.6, p.driftX * 0.4],
              scale: [0.55, p.scale, p.scale * 1.06, 0.85],
            }}
            exit={{ opacity: 0 }}
            transition={{
              duration: p.duration,
              ease: 'easeOut',
            }}
            style={{ left: `${p.xPercent}%`, bottom: '6px' }}
            className="absolute text-xl drop-shadow-xs will-change-transform"
          >
            {p.emoji}
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function LiveEmojiBanterStrip({
  exchanges,
}: {
  exchanges: LiveBanterExchange[];
}) {
  if (exchanges.length === 0) return null;

  // Show the latest 4 back-and-forth comments & replies (newest at bottom or top; newest on top reads crisply)
  const latest = exchanges.slice(0, 4);

  return (
    <div className="space-y-2 rounded-lg border border-slate-200/80 bg-white/90 p-3 backdrop-blur-[1px]">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-semibold text-slate-800">
          Live Comment &amp; Reply Volley
        </span>
        <span className="text-slate-400">
          Viewer comments ↔ Replies &amp; emojis
        </span>
      </div>

      <div className="space-y-1.5">
        <AnimatePresence initial={false}>
          {latest.map((item) => {
            const isReply = item.side === 'reply';
            return (
              <motion.div
                key={item.id}
                layout
                initial={{ opacity: 0, x: isReply ? 18 : -18, scale: 0.97 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
                className={`flex items-end gap-2 ${isReply ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-xl px-3 py-1.5 text-xs leading-snug ${
                    isReply
                      ? 'bg-emerald-50 text-emerald-950 border border-emerald-200/80'
                      : 'bg-slate-100 text-slate-800 border border-slate-200/80'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold">
                    <span className={isReply ? 'text-emerald-700' : 'text-slate-600'}>
                      {isReply ? `↩ ${item.author}` : item.author}
                    </span>
                    {item.emojis.length > 0 ? (
                      <span className="text-sm leading-none">
                        {item.emojis.slice(0, 3).join(' ')}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-[11px]">{item.text}</p>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
