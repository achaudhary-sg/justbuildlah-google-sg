interface ReactionMetricsStripProps {
  totalComments: number;
  positiveCount?: number;
  curiousCount?: number;
  creativeRequestsCount?: number;
  viewCount?: string;
  likeCount?: string;
}

export function ReactionMetricsStrip({
  totalComments,
  positiveCount,
  curiousCount,
  creativeRequestsCount,
  viewCount,
  likeCount,
}: ReactionMetricsStripProps) {
  return (
    <div className="grid grid-cols-2 gap-3 border-b border-slate-200 pb-4 sm:grid-cols-4">
      <div>
        <div className="text-[11px] text-slate-500">Reactions Loaded</div>
        <div className="mt-0.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
          {totalComments.toLocaleString()}
        </div>
      </div>
      <div>
        <div className="text-[11px] text-slate-500">
          {typeof positiveCount === 'number' ? 'Positive Sentiment' : 'Video Views'}
        </div>
        <div className="mt-0.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
          {typeof positiveCount === 'number'
            ? positiveCount.toLocaleString()
            : viewCount
              ? Number(viewCount).toLocaleString()
              : '—'}
        </div>
      </div>
      <div>
        <div className="text-[11px] text-slate-500">
          {typeof curiousCount === 'number' ? 'Curious Questions' : 'Video Likes'}
        </div>
        <div className="mt-0.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
          {typeof curiousCount === 'number'
            ? curiousCount.toLocaleString()
            : likeCount
              ? Number(likeCount).toLocaleString()
              : '—'}
        </div>
      </div>
      <div>
        <div className="text-[11px] text-slate-500">Scene Requests</div>
        <div className="mt-0.5 font-mono text-base font-semibold text-rose-600 tabular-nums">
          {typeof creativeRequestsCount === 'number'
            ? creativeRequestsCount.toLocaleString()
            : 'Run Analyze'}
        </div>
      </div>
    </div>
  );
}
