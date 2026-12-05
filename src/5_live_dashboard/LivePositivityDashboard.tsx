import { useState } from 'react';
import { motion } from 'motion/react';
import { Activity, Camera, Eye, Flame, Heart, MessageCircle, Sparkles } from 'lucide-react';
import type { CommentAnalysisResult } from '../types/vidipulse';
import {
  LiveEmojiBanterStrip,
  LiveEmojiOverlay,
  type LiveBanterExchange,
} from './LiveEmojiOverlay';
import type { LiveDashboardMetrics, TimelinePoint } from './sentimentCalculator';

export interface DashboardPhotoPreview {
  id: string;
  url: string;
  caption?: string;
  author: string;
}

interface LivePositivityDashboardProps {
  metrics: LiveDashboardMetrics;
  analysis: CommentAnalysisResult | null;
  mode: 'studio' | 'youtube';
  activeVideoTitle?: string;
  isLiveSyncing: boolean;
  isAutonomousRunning?: boolean;
  viewCount?: string;
  likeCount?: string;
  recentPhotos?: DashboardPhotoPreview[];
  liveBanter?: LiveBanterExchange[];
}

const CATEGORY_COLORS = {
  positive: {
    bar: 'bg-emerald-500',
    dot: 'bg-emerald-500',
    text: 'text-emerald-700',
    stroke: '#10b981',
    label: 'Positive',
  },
  creative: {
    bar: 'bg-rose-500',
    dot: 'bg-rose-500',
    text: 'text-rose-700',
    stroke: '#f43f5e',
    label: 'Ideas',
  },
  curious: {
    bar: 'bg-sky-500',
    dot: 'bg-sky-500',
    text: 'text-sky-700',
    stroke: '#0ea5e9',
    label: 'Curious',
  },
  critical: {
    bar: 'bg-amber-500',
    dot: 'bg-amber-500',
    text: 'text-amber-700',
    stroke: '#f59e0b',
    label: 'Critical',
  },
};

export function LivePositivityDashboard({
  metrics,
  analysis,
  mode,
  activeVideoTitle,
  isLiveSyncing,
  isAutonomousRunning = false,
  viewCount,
  likeCount,
  recentPhotos = [],
  liveBanter = [],
}: LivePositivityDashboardProps) {
  const [hoveredPoint, setHoveredPoint] = useState<TimelinePoint | null>(null);

  const ringRadius = 32;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const dashOffset =
    ringCircumference - (metrics.positivityPercent / 100) * ringCircumference;

  const breakdownTotal =
    metrics.positive + metrics.creative + metrics.curious + metrics.critical || 1;

  const pct = (count: number) => Math.round((count / breakdownTotal) * 100);

  // Build SVG polyline points for the timeline sparkline
  const chartW = 320;
  const chartH = 78;
  const timeline = metrics.timeline;
  const svgPoints = timeline.map((pt, idx) => {
    const x =
      timeline.length <= 1
        ? chartW / 2
        : 12 + (idx / (timeline.length - 1)) * (chartW - 24);
    const y = chartH - 12 - (pt.positivityScore / 100) * (chartH - 22);
    return { x, y, pt };
  });

  const polylineStr = svgPoints.map((p) => `${p.x},${p.y}`).join(' ');
  const areaStr =
    svgPoints.length > 0
      ? `12,${chartH - 8} ${polylineStr} ${svgPoints[svgPoints.length - 1].x},${chartH - 8}`
      : '';

  return (
    <div
      id="live-dashboard"
      className="relative overflow-hidden space-y-4 rounded-xl border border-slate-200 bg-gradient-to-br from-slate-50 via-white to-emerald-50/40 p-4 shadow-2xs"
    >
      {/* Floating upward emojis sourced directly from live comments & replies */}
      <LiveEmojiOverlay
        exchanges={liveBanter}
        isLiveActive={isAutonomousRunning || isLiveSyncing}
      />

      {/* Header strip */}
      <div className="relative z-20 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-emerald-100 text-emerald-700">
            <Activity className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-xs font-semibold text-slate-900">
              Live Positivity Dashboard
              {activeVideoTitle ? ` · ${activeVideoTitle}` : ''}
            </h3>
            <p className="text-[11px] text-slate-500">
              {isAutonomousRunning
                ? 'Live autonomous crowd + YouTube reactions streaming'
                : metrics.sourceMode === 'gemini'
                  ? 'Gemini-scored semantic breakdown'
                  : mode === 'youtube'
                    ? 'YouTube Live comments & smiley pulse'
                    : 'Studio reaction pulse'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 tabular-nums">
          {mode === 'youtube' && viewCount ? (
            <span className="inline-flex items-center gap-1 font-medium">
              <Eye className="h-3 w-3 text-slate-400" />
              {Number(viewCount).toLocaleString()}
            </span>
          ) : null}
          {mode === 'youtube' && likeCount ? (
            <span className="inline-flex items-center gap-1 font-medium">
              <Heart className="h-3 w-3 text-rose-500" />
              {Number(likeCount).toLocaleString()}
            </span>
          ) : null}
          {metrics.totalReplies > 0 ? (
            <span className="inline-flex items-center gap-1 font-medium text-slate-700">
              <MessageCircle className="h-3 w-3 text-sky-500" />
              {metrics.totalReplies}
            </span>
          ) : null}
          {metrics.totalPhotos > 0 ? (
            <span className="inline-flex items-center gap-1 font-medium text-rose-700">
              <Camera className="h-3 w-3 text-rose-500" />
              {metrics.totalPhotos}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
            <span
              className={`h-2 w-2 rounded-full ${
                isAutonomousRunning ? 'bg-rose-500 animate-ping' : 'bg-emerald-500'
              } ${isLiveSyncing || metrics.total > 0 ? 'animate-pulse' : ''}`}
            />
            <span>
              {isAutonomousRunning
                ? 'Auto-Crowd Live'
                : isLiveSyncing
                  ? 'Live Sync On'
                  : 'Instant'}
            </span>
          </span>
        </div>
      </div>

      {/* Main Positivity Gauge + Stacked Sentiment Mix */}
      <div className="relative z-20 grid gap-4 sm:grid-cols-12 items-center">
        <div className="flex items-center gap-3.5 sm:col-span-5">
          <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
            <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80">
              <circle
                cx="40"
                cy="40"
                r={ringRadius}
                fill="none"
                stroke="#e2e8f0"
                strokeWidth="7"
              />
              <motion.circle
                cx="40"
                cy="40"
                r={ringRadius}
                fill="none"
                stroke={
                  metrics.positivityPercent >= 70
                    ? '#10b981'
                    : metrics.positivityPercent >= 45
                      ? '#0ea5e9'
                      : '#f59e0b'
                }
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                initial={{ strokeDashoffset: ringCircumference }}
                animate={{ strokeDashoffset: dashOffset }}
                transition={{ duration: 0.45, ease: 'easeOut' }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                {metrics.total > 0 ? `${metrics.positivityPercent}%` : '—'}
              </span>
            </div>
          </div>

          <div className="min-w-0">
            <div className="text-[11px] font-medium text-slate-500">Audience Vibe</div>
            <div className="text-sm font-semibold text-slate-900 leading-tight">
              {metrics.verdictLabel}
            </div>
            <div className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
              {metrics.total.toLocaleString()} live {metrics.total === 1 ? 'signal' : 'signals'}
              {metrics.simulatedCount > 0 ? ` (${metrics.simulatedCount} AI crowd)` : ''}
            </div>
          </div>
        </div>

        {/* Stacked Sentiment Bar + Legend */}
        <div className="space-y-2.5 sm:col-span-7">
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-200/80">
            {metrics.total > 0 ? (
              <>
                {metrics.positive > 0 ? (
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${pct(metrics.positive)}%` }}
                    transition={{ duration: 0.35 }}
                    className="h-full bg-emerald-500"
                    title={`Positive: ${metrics.positive}`}
                  />
                ) : null}
                {metrics.creative > 0 ? (
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${pct(metrics.creative)}%` }}
                    transition={{ duration: 0.35 }}
                    className="h-full bg-rose-500"
                    title={`Creative Ideas: ${metrics.creative}`}
                  />
                ) : null}
                {metrics.curious > 0 ? (
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${pct(metrics.curious)}%` }}
                    transition={{ duration: 0.35 }}
                    className="h-full bg-sky-500"
                    title={`Curious: ${metrics.curious}`}
                  />
                ) : null}
                {metrics.critical > 0 ? (
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${pct(metrics.critical)}%` }}
                    transition={{ duration: 0.35 }}
                    className="h-full bg-amber-500"
                    title={`Critical: ${metrics.critical}`}
                  />
                ) : null}
              </>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] sm:grid-cols-4">
            {(
              [
                ['positive', metrics.positive],
                ['creative', metrics.creative],
                ['curious', metrics.curious],
                ['critical', metrics.critical],
              ] as const
            ).map(([key, count]) => {
              const cfg = CATEGORY_COLORS[key];
              return (
                <div key={key} className="flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1.5 text-slate-600">
                    <span className={`h-2 w-2 rounded-full ${cfg.dot}`} />
                    <span>{cfg.label}</span>
                  </span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {count}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live Back-and-Forth YouTube Comment & Reply Smiley Volley */}
      <div className="relative z-20">
        <LiveEmojiBanterStrip exchanges={liveBanter} />
      </div>

      {/* Live Positivity Timeline Chart */}
      <div className="relative z-20 rounded-lg border border-slate-200/80 bg-white/95 p-3">
        <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1 font-medium text-slate-700">
            <Flame className="h-3 w-3 text-rose-500" />
            <span>Positivity Wave (Latest {timeline.length} Reactions)</span>
          </span>
          {hoveredPoint ? (
            <span className="truncate font-medium text-slate-600">
              {hoveredPoint.author}: {hoveredPoint.positivityScore}% · “{hoveredPoint.excerpt}”
            </span>
          ) : (
            <span className="text-slate-400">Hover dots to inspect</span>
          )}
        </div>

        {timeline.length === 0 ? (
          <div className="flex h-16 items-center justify-center text-center text-[11px] text-slate-400">
            Post a comment, sync YouTube Live, or click Start Auto-Crowd below to watch the live wave animate.
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${chartW} ${chartH}`}
            className="h-20 w-full overflow-visible"
            role="img"
            aria-label="Live reaction positivity trajectory chart"
          >
            <defs>
              <linearGradient id="vidipulsePosGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <line x1="8" y1={chartH - 8} x2={chartW - 8} y2={chartH - 8} stroke="#e2e8f0" strokeWidth="1" />
            <line x1="8" y1={chartH / 2} x2={chartW - 8} y2={chartH / 2} stroke="#f1f5f9" strokeDasharray="3 3" strokeWidth="1" />

            {areaStr ? <polygon points={areaStr} fill="url(#vidipulsePosGrad)" /> : null}
            {svgPoints.length > 1 ? (
              <polyline
                fill="none"
                stroke="#10b981"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={polylineStr}
              />
            ) : null}

            {svgPoints.map(({ x, y, pt }) => {
              const color = CATEGORY_COLORS[pt.category].stroke;
              return (
                <g key={pt.id}>
                  <rect
                    x={x - 2.5}
                    y={y}
                    width="5"
                    height={Math.max(2, chartH - 8 - y)}
                    rx="2"
                    fill={color}
                    fillOpacity="0.16"
                  />
                  <circle
                    cx={x}
                    cy={y}
                    r={hoveredPoint?.id === pt.id ? 5.5 : 3.8}
                    fill={color}
                    stroke="#ffffff"
                    strokeWidth="1.5"
                    className="cursor-pointer transition-all"
                    onMouseEnter={() => setHoveredPoint(pt)}
                    onMouseLeave={() => setHoveredPoint(null)}
                  />
                </g>
              );
            })}
          </svg>
        )}
      </div>

      {/* Live AI Reaction Photos Strip when autonomous photos arrive */}
      {recentPhotos.length > 0 ? (
        <div className="relative z-20 space-y-1.5 border-t border-slate-200/80 pt-3">
          <div className="flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
              <Camera className="h-3 w-3 text-rose-500" />
              <span>Latest Crowd Reaction Photos (VidiPulse Live)</span>
            </span>
            <span className="font-mono text-slate-400 tabular-nums">
              {recentPhotos.length} generated
            </span>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {recentPhotos.slice(0, 6).map((photo) => (
              <motion.div
                key={photo.id}
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.25 }}
                className="w-24 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white"
              >
                <img
                  src={photo.url}
                  alt={photo.caption || `Reaction photo by ${photo.author}`}
                  referrerPolicy="no-referrer"
                  className="h-16 w-24 object-cover bg-slate-100"
                />
                <div className="truncate px-1.5 py-1 text-[10px] font-medium text-slate-600">
                  {photo.author}
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Theme Pulse Bars when Gemini Analysis has run */}
      {analysis && analysis.topThemes.length > 0 ? (
        <div className="relative z-20 space-y-1.5 border-t border-slate-200/80 pt-3">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-800">
            <Sparkles className="h-3 w-3 text-rose-500" />
            <span>Top Audience Themes</span>
          </div>
          <div className="space-y-1.5">
            {analysis.topThemes.slice(0, 4).map((theme) => {
              const maxTheme = Math.max(
                ...analysis.topThemes.slice(0, 4).map((t) => t.count),
                1
              );
              const widthPct = Math.max(12, Math.round((theme.count / maxTheme) * 100));
              return (
                <div key={theme.theme} className="space-y-0.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="truncate font-medium text-slate-700">{theme.theme}</span>
                    <span className="font-mono text-slate-500 tabular-nums">{theme.count}</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${widthPct}%` }}
                      transition={{ duration: 0.5 }}
                      className="h-full rounded-full bg-rose-500"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
