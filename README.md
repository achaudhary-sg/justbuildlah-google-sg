# VidiPulse Studio

**AI Video Documentation, General Video Production & Live YouTube Sentiment Intelligence Platform**

VidiPulse Studio is a full-stack web platform built for engineering teams, product organizations, developer advocates, and creators to **generate, publish, host, and measure** video content from a single studio.

---

## Watch the Official Product Introduction & Sales Pitch

> **1m 22s HD Walkthrough (`vidipulse-intro.mp4`)** — Live product demo showing Product/API/Codebase video documentation generation, one-click YouTube publishing to **JustBuildLah**, real-time positivity analytics & AI replies, and builder quickstart.

<p align="center">
  <a href="./vidipulse-intro.mp4">
    <img src="./vidipulse-intro-poster.png" alt="Watch VidiPulse Studio Official Introduction & Sales Pitch Video" width="100%" />
  </a>
</p>

<video src="./vidipulse-intro.mp4" poster="./vidipulse-intro-poster.png" controls playsinline width="100%"></video>

- **Direct Repo Video File:** [`./vidipulse-intro.mp4`](./vidipulse-intro.mp4) (1280×720 H.264, synced Gemini TTS narration + Lyria soundtrack)
- **Live App Preview:** [VidiPulse Studio Live App](https://ais-pre-ld5s7ccp6vewyl57nkoe7o-53612950574.asia-northeast1.run.app)

---

## Live YouTube Channel & Performance-Verified Videos

VidiPulse Studio is live-tested end-to-end with real YouTube publishing, real-time comment/reply synchronization, sentiment dashboards, and autonomous crowd load testing on our official channel:

- **YouTube Channel:** [**JustBuildLah (`@JustBuildLahSG`)**](https://www.youtube.com/@JustBuildLahSG)

| Showcase Video | Type | Status & Verified Capabilities | Link |
| --- | --- | --- | --- |
| **JustBuildLah with gemini4 @ Google Singapore** | Live Published YouTube Video | Live performance run verified — 21+ synced YouTube comments & replies, real-time 10s comment sync, instant Positivity Dashboard, AI reply drafting, and Autonomous Crowd YouTube publishing | [Watch on YouTube (`9wxPZvinNhc`)](https://www.youtube.com/watch?v=9wxPZvinNhc) |
| **VidiPulse Studio — Official Introduction & Sales Pitch** | Product Launch Pitch & Live Demo | 6-scene HD walkthrough featuring live OpenAPI blueprint synthesis, real AI-generated video clips, YouTube publishing, live 98% positivity telemetry, and Builder GitHub CTA | [`./vidipulse-intro.mp4`](./vidipulse-intro.mp4) |
| **Google AI Skills on GitHub** | Codebase Video Documentation | Generated inside VidiPulse Studio from a live GitHub repo with grounded storyboard chapters & synced **AI Doc Narrator (Gemini TTS)** | Featured in [`./vidipulse-intro.mp4`](./vidipulse-intro.mp4) & Studio PulseUI |

---

## Executive Summary: Two Core Video Pillars

### 1. Product, Technical API & Codebase Video Documentation
Turn static technical assets into visual, narrated product walkthroughs and developer training videos in minutes:

- **End-User Product Documentation (`Product Docs`)** — Attach product PDFs, user guides, release notes, Markdown manuals, or UI/architecture diagrams. Gemini natively reads PDF documents and visuals to produce crisp onboarding and feature-walkthrough videos.
- **Technical API Reference Videos (`API Reference`)** — Attach OpenAPI/Swagger specs (`.yaml`, `.json`), GraphQL/Protobuf schemas, or paste public API documentation URLs. VidiPulse extracts real endpoints, auth flows, and payloads into structured visual API explainers.
- **Codebase & Developer Training (`Dev Training`)** — Attach local source files, upload an entire code folder, or link a public **GitHub repository** (`https://github.com/owner/repo`, `/tree/...`, or `/blob/...`). The backend ingests the repository tree, README, manifests, and key source/route modules to generate architecture walkthroughs and engineer onboarding lessons.
- **Grounded Video Documentation Blueprint** — Inspect the synthesized title, target audience, discovered APIs/modules, timestamped storyboard chapters, and spoken narration script—with 1-click **AI Doc Voiceover (Gemini TTS)** synced directly to the video player.

### 2. General-Purpose AI Video Production
Create marketing clips, explainers, product teasers, social shorts, and creative visual stories from natural language prompts:

- **Cinematic Text-to-Video & Image-to-Video** — Generate 16:9 YouTube or 9:16 Shorts clips (`5s`–`15s`, `360p` / `720p` / `1080p`) with optional starting-frame image conditioning and automatic cover thumbnails.
- **Synced AI Soundtracks (Lyria)** — Compose tailored instrumental background scores with mood presets and custom musical direction, or regenerate scores on demand from the cinema stage.
- **Interactive Scene Lineage & Remixes** — Refine takes or turn any viewer question or feature request into a branched **Continuation**, **Scene Remix**, or **Video Reply Clip** linked cleanly in Scene Lineage.

---

## End-to-End Publishing, Hosting & Live Audience Intelligence

Built to help any organization host product documentation libraries alongside general-purpose videos and close the feedback loop with viewers:

- **Direct YouTube Publishing** — Connect your organization's Google/YouTube channel via OAuth and publish generated videos directly as `public`, `unlisted`, or `private` with automatic Cloud Firestore linkage.
- **Multi-Video PulseUI Workspace** — Create and manage unlimited videos. Selecting any studio clip or linked YouTube video switches the entire player, live sentiment dashboard, comments, replies, and drafts cleanly to that video.
- **Live Positivity & Sentiment Dashboard** — Instant visual analytics tracking positivity score, live sentiment breakdown (*Positive*, *Curious*, *Creative Requests*, *Critical*), top viewer themes, floating emoji activity, and comment/reply volley indicators.
- **Real-Time YouTube Comment Sync & AI Reply Studio** — Continuously syncs live YouTube comment threads and nested replies (10-second polling + manual `Sync Now`), drafts contextual creator replies (*Friendly*, *Witty*, *Technical*, *Video Tease*) with emoji support, synthesizes audio readouts, and posts comments/replies directly back to YouTube.
- **Autonomous Crowd Simulator** — Start/stop AI-generated viewer comments, replies, and photo callouts for live product demos, sentiment dashboard testing, and engagement dry runs—with optional live posting to YouTube.

---

## Architecture Overview

```text
+------------------------------------------------------------------------------+
|  React + Vite + Tailwind Frontend (src/)                                     |
|  - 1_video_generation/   DocSourceStudioPanel, VideoDirectorForm, CinemaStage|
|  - 2_youtube_publishing/ Google OAuth + Direct YouTube Upload Modal          |
|  - 3_reaction_capture/   Live YouTube & Studio Comment Feed + Emoji Composer |
|  - 4_firebase_persistence/ Cloud Firestore Repositories & Realtime Streams   |
|  - 5_live_dashboard/     Live Positivity Charts, Emoji Overlay, Crowd Sim    |
|  - 6_video_selector/     Multi-Video Switcher Strip & PulseUI Selector       |
+--------------------------------------+---------------------------------------+
                                       |  /api/* (Centralized via config/model.cnf)
                                       v
+------------------------------------------------------------------------------+
|  Express + TypeScript Backend (server.ts & server/)                          |
|  - 1_video_generation/   Doc & GitHub Ingestor, Blueprint Synthesizer,       |
|                          Gemini Omni Flash Video, Thumbnail & Lyria Music    |
|  - 2_youtube_publishing/ YouTube Data API v3 Upload, Channel & Comments      |
|  - 3_reaction_capture/   Live Reaction Poller & Full Reply Hydration         |
|  - 5_live_intelligence/  Sentiment Analyzer, Reply Drafter, TTS, Crowd Sim   |
+--------------------------------------+---------------------------------------+
                                       |
          +----------------------------+----------------------------+
          v                            v                            v
   Gemini AI Models            YouTube Data API v3          Cloud Firestore
  (Text, Video, Image,       (Upload, Live Comments,     (Videos, Reactions,
    TTS & Lyria)                 Replies & Stats)         Analyses & Rules)
```

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons, Motion |
| **Backend** | Node.js 22, Express 4, TypeScript (`tsx` in dev, `node server.ts` / `esbuild` in prod) |
| **AI & Media** | `@google/genai` SDK — Gemini 4 (doc/code/sentiment intelligence), Gemini Omni Flash (video), Gemini Image (thumbnails), Gemini TTS (doc narrator voiceover), Lyria (soundtracks) |
| **Data & Auth** | Firebase Authentication (Google Sign-In) & Cloud Firestore with ESLint-audited security rules |
| **Publishing** | YouTube Data API v3 (OAuth 2.0 Bearer + optional Public Data API key) |
| **Container & CI/CD** | Multi-stage `Dockerfile` (non-root Node 22), Cloud Run, Artifact Registry, `./bin/sh/local_pipeline.sh` |

---

## Centralized Configuration & Security

- **Single Source of Truth (`config/model.cnf`)** — All Gemini model IDs, generation defaults, YouTube/GitHub base URLs, and internal API routes are defined in `config/model.cnf` and validated at build/CI time.
- **Server-Side Secret Isolation** — `GEMINI_API_KEY`, `YOUTUBE_API_KEY`, and optional `GITHUB_TOKEN` stay strictly on the backend and are never bundled into browser code.
- **Hardened External Source Ingestion** — Reference URLs for GitHub repos and public API docs enforce HTTPS-only access, DNS IP verification blocking loopback/private/metadata ranges, bounded payload sizes, and strict timeouts.
- **Audited Firestore Rules** — `firestore.rules` enforces owner-scoped writes, schema validation, and verified-user checks, audited via `@firebase/eslint-plugin-security-rules`.

---

## Local CI/CD & Cloud Run Deployment

VidiPulse Studio includes a multi-stage `Dockerfile` and a local CI/CD runner at `bin/sh/local_pipeline.sh` supporting **Staging (`stg`)** and **Production (`prod`)** rollouts to Google Cloud Run:

1. **`validate`** — Verifies repository integrity, parses `config/model.cnf`, audits zero hardcoded model/API URLs or secrets, runs ESLint on `firestore.rules`, and runs `tsc --noEmit`.
2. **`build`** — Builds the Vite frontend (`dist/`), bundles the Express server (`dist-server/server.mjs`), and executes a live local production smoke test.
3. **`package`** — Builds and pushes an immutable Linux/AMD64 container image to Artifact Registry (via local Docker or remote Cloud Build).
4. **`deploy-stg` / `deploy-prod`** — Deploys `firestore.rules`, rolls out the Cloud Run revision (with canary verification and progressive `10% -> 100%` promotion in production), and verifies live health endpoints.
5. **`rollback`** — Instantly shifts 100% Cloud Run traffic back to the previous healthy revision.

```bash
# Preview the full Staging pipeline safely without mutating cloud resources
./bin/sh/local_pipeline.sh --env stg --stage all --dry-run

# Run all stages and deploy live to Cloud Run Staging
./bin/sh/local_pipeline.sh --env stg --stage all --project <your-gcp-project-id>

# Run all stages and deploy to Cloud Run Production with a 10% canary rollout
./bin/sh/local_pipeline.sh --env prod --stage all --project <your-gcp-project-id> --canary 10

# Roll back Production to the previous healthy revision
./bin/sh/local_pipeline.sh --env prod --stage rollback --project <your-gcp-project-id>
```

---

## Repository Structure

```text
├── vidipulse-intro.mp4           # Official VidiPulse Studio intro & sales pitch video (HD)
├── vidipulse-intro-poster.png    # Video cover poster thumbnail
├── bin/sh/local_pipeline.sh      # Local-to-Cloud CI/CD runner (stg & prod)
├── config/
│   ├── model.cnf                 # Centralized models, defaults & API endpoints
│   └── parseModelCnf.ts          # Shared typed config parser
├── server/
│   ├── 1_video_generation/       # Doc/GitHub ingestor, blueprint synthesizer, video/image/music
│   ├── 2_youtube_publishing/     # YouTube upload, channel lookup & comment/reply posting
│   ├── 3_reaction_capture/       # Real-time YouTube comment & reply fetcher
│   ├── 5_live_intelligence/      # Sentiment analysis, reply drafter, TTS, video remix, crowd sim
│   ├── config/                   # Server Gemini client & model config loader
│   └── routes/apiRouter.ts       # Express API router
├── src/
│   ├── 1_video_generation/       # DocSourceStudioPanel, VideoDirectorForm, VideoCinemaStage
│   ├── 2_youtube_publishing/     # Google/YouTube OAuth & PublishToYouTubeModal
│   ├── 3_reaction_capture/       # ReactionFeedPanel & EmojiPickerButton
│   ├── 4_firebase_persistence/   # Firestore repositories & realtime hooks
│   ├── 5_live_dashboard/         # LivePositivityDashboard, LiveEmojiOverlay & Crowd Simulator
│   └── 6_video_selector/         # VideoSwitcherStrip & PulseVideoSelector
├── Dockerfile                    # Multi-stage non-root production container
├── firestore.rules               # Hardened Cloud Firestore security rules
├── server.ts                     # Full-stack Express entry point
└── README.md                     # Product & developer overview
```

---

## For Builders — Hit Up the GitHub Repo & Start Building

Ready to ship AI-generated product documentation videos, technical API walkthroughs, and real-time YouTube sentiment analytics for your own organization?

- **GitHub Repository:** [`https://github.com/JustBuildLah/vidipulse-studio`](https://github.com/JustBuildLah/vidipulse-studio)
- **YouTube Channel:** [`https://www.youtube.com/@JustBuildLahSG`](https://www.youtube.com/@JustBuildLahSG)
- **Live Performance Demo Video:** [`https://www.youtube.com/watch?v=9wxPZvinNhc`](https://www.youtube.com/watch?v=9wxPZvinNhc)

```bash
# 1. Clone the repository
git clone https://github.com/JustBuildLah/vidipulse-studio.git
cd vidipulse-studio

# 2. Install dependencies & configure secrets
npm install
cp .env.example .env
# Add GEMINI_API_KEY (and optional YOUTUBE_API_KEY / GITHUB_TOKEN)

# 3. Start building locally (Express + Vite on http://localhost:3000)
npm run dev

# 4. Ship to Cloud Run Staging or Prod via the local CI/CD pipeline
./bin/sh/local_pipeline.sh --env stg --stage all
```

Star the repo, fork it, customize `config/model.cnf`, and **Just Build Lah!**
