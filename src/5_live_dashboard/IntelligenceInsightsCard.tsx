import { Film } from 'lucide-react';
import type { CommentAnalysisResult } from '../types/vidipulse';

interface IntelligenceInsightsCardProps {
  analysis: CommentAnalysisResult | null;
  isGeneratingVideo: boolean;
  onDismiss: () => void;
  onGenerateSceneFromIdea: (idea: {
    sourceCommentId: string;
    author: string;
    suggestedVideoPrompt: string;
  }) => void;
}

export function IntelligenceInsightsCard({
  analysis,
  isGeneratingVideo,
  onDismiss,
  onGenerateSceneFromIdea,
}: IntelligenceInsightsCardProps) {
  if (!analysis) return null;

  return (
    <div className="space-y-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h4 className="text-xs font-semibold text-slate-900">
            05. Gemini Live Reaction Intelligence
          </h4>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            {analysis.overallSummary}
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="whitespace-nowrap shrink-0 text-xs font-medium text-slate-500 hover:text-slate-900"
        >
          Dismiss
        </button>
      </div>

      {analysis.topThemes.length > 0 ? (
        <div className="grid gap-2 border-t border-slate-200 pt-3 sm:grid-cols-2">
          {analysis.topThemes.slice(0, 4).map((theme) => (
            <div
              key={theme.theme}
              className="rounded-md border border-slate-200 bg-white px-3 py-2"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-900">
                <span className="truncate">{theme.theme}</span>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {theme.count}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                {theme.takeaway}
              </p>
            </div>
          ))}
        </div>
      ) : null}

      {analysis.videoSceneIdeas.length > 0 ? (
        <div className="space-y-2 border-t border-slate-200 pt-3">
          <div className="text-xs font-semibold text-slate-900">
            Viewer Requests Ready for AI Video Generation
          </div>
          <div className="space-y-2">
            {analysis.videoSceneIdeas.slice(0, 3).map((idea, idx) => (
              <div
                key={`${idea.sourceCommentId}-${idx}`}
                className="flex flex-col justify-between gap-2 rounded-lg border border-slate-200 bg-white p-3 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900">{idea.hookTitle}</div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    From {idea.author}: “{idea.commentExcerpt}”
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isGeneratingVideo}
                  onClick={() =>
                    onGenerateSceneFromIdea({
                      sourceCommentId: idea.sourceCommentId,
                      author: idea.author,
                      suggestedVideoPrompt: idea.suggestedVideoPrompt,
                    })
                  }
                  className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-rose-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-rose-700 disabled:opacity-50"
                >
                  <Film className="h-3.5 w-3.5" />
                  <span>Generate Scene</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
