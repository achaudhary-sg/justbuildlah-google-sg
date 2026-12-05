export function StackArchitectureSection() {
  const stages = [
    {
      step: '01. AI Video Generation',
      folder: '1_video_generation',
      tool: 'Gemini Omni Flash + Nano Banana',
      detail:
        'Synthesizes 16:9 or 9:16 MP4 scenes from prompts or starting frames, saves assets safely, and tracks interaction IDs for multi-turn scene extensions.',
    },
    {
      step: '02. YouTube Publishing',
      folder: '2_youtube_publishing',
      tool: 'YouTube Data API v3 + Google OAuth',
      detail:
        'Resumable MP4 uploads directly to your YouTube channel and confirmation-gated publishing of creator replies and comments.',
    },
    {
      step: '03. Reaction Capture',
      folder: '3_reaction_capture',
      tool: 'Public Lookup + OAuth Polling',
      detail:
        'Captures Studio reactions and YouTube comment threads—supporting credential-free public lookups via API key or OAuth live sync.',
    },
    {
      step: '04. Firebase Persistence',
      folder: '4_firebase_persistence',
      tool: 'Cloud Firestore + Hardened Rules',
      detail:
        'Persists video projects, reaction threads, AI replies, sentiment snapshots, and watched YouTube videos with real-time onSnapshot updates.',
    },
    {
      step: '05. Live Dashboard',
      folder: '5_live_dashboard & 5_live_intelligence',
      tool: 'Gemini 4 Hydrogen + Gemini 3.8 TTS',
      detail:
        'Computes sentiment counts, surfaces theme takeaways, drafts creator replies, speaks comments aloud, and turns viewer requests into video branches.',
    },
    {
      step: '06. PulseUI Selector',
      folder: '6_video_selector',
      tool: 'Unified Project & Public Switcher',
      detail:
        'Lets users switch seamlessly between AI studio clips, published YouTube videos, and tracked public videos to inspect live reactions.',
    },
  ];

  return (
    <section id="architecture" className="border-t border-slate-200 pt-12">
      <div className="max-w-2xl">
        <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
          Modular 1–6 Production Architecture
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Each lifecycle stage is isolated into its own frontend and backend folder so you can track, customize, and scale every stage independently.
        </p>
      </div>

      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {stages.map((stage) => (
          <div
            key={stage.step}
            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5"
          >
            <div>
              <h3 className="text-sm font-semibold text-slate-900">{stage.step}</h3>
              <p className="mt-1 text-xs font-medium text-rose-600">{stage.tool}</p>
              <p className="mt-1 font-mono text-[11px] text-slate-500">{stage.folder}</p>
              <p className="mt-3 text-xs leading-relaxed text-slate-600">{stage.detail}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
