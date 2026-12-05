import { Type } from '@google/genai';
import { getGeminiClient } from '../config/clients.ts';
import { MODEL_CONFIG } from '../config/modelConfig.ts';
import { ingestDocumentationSources } from './docSourceIngestor.ts';
import type {
  DocAttachedFilePayload,
  DocVideoBlueprint,
  DocVideoMode,
  VideoDuration,
} from '../../src/types/vidipulse.ts';

const MODE_INSTRUCTIONS: Record<DocVideoMode, string> = {
  product_walkthrough:
    'Target Audience: Product End Users & Customers. Focus on clear user workflows, value proposition, UI interactions, onboarding steps, and crisp product demo visuals derived directly from the attached product PDFs, guides, or web docs.',
  api_reference:
    'Target Audience: API Integrators & Backend Developers. Focus on exact HTTP endpoints, methods, authentication headers, request/response payloads, SDK calls, and animated request-response architecture diagrams grounded in the attached OpenAPI specs, API doc URLs, or server route code.',
  developer_training:
    'Target Audience: Software Engineers & Onboarding Developers. Focus on codebase architecture, module boundaries, runtime data flow, key services/classes/files, best practices, and developer training visuals grounded directly in the attached source files or GitHub repository.',
};

export async function synthesizeDocVideoBlueprint(params: {
  docMode: DocVideoMode;
  userIntent?: string;
  duration?: VideoDuration;
  files?: DocAttachedFilePayload[];
  referenceUrls?: string[];
}): Promise<{
  blueprint: DocVideoBlueprint;
  firstImageAttachment?: { base64Data: string; mimeType: string };
}> {
  const bundle = await ingestDocumentationSources({
    files: params.files,
    referenceUrls: params.referenceUrls,
  });

  const ingestedCount = bundle.summaries.filter((s) => s.status !== 'skipped').length;
  if (ingestedCount === 0) {
    const firstErr = bundle.summaries.find((s) => s.status === 'skipped')?.detail;
    throw new Error(
      firstErr
        ? `No readable documentation sources were ingested: ${firstErr}`
        : 'Attach at least one file (PDF, doc, OpenAPI spec, or source code) or add a public GitHub / documentation URL.'
    );
  }

  const ai = getGeminiClient();
  const durationLabel = params.duration || MODEL_CONFIG.GEMINI_DEFAULT_VIDEO_DURATION;
  const userIntent = (params.userIntent || '').trim().slice(0, 1500);

  const instructionText = [
    'You are a Principal Technical Video Director and Developer Advocacy Producer.',
    'Analyze ALL provided source materials (attached PDFs, visual diagrams, product docs, OpenAPI specs, source code files, GitHub repository trees/code, and public documentation pages) and produce a grounded, production-ready Video Documentation Blueprint.',
    MODE_INSTRUCTIONS[params.docMode],
    `Target video duration: ${durationLabel}.`,
    userIntent
      ? `Creator focus & intent: "${userIntent}"`
      : 'Creator focus: Produce the clearest, highest-impact visual walkthrough of the primary product features, APIs, or architecture found in the sources.',
    'Rules:',
    '1. Ground every takeaway, discovered API/module name, and chapter strictly in real facts from the provided sources — never invent fictional endpoints or files.',
    '2. directorPrompt (max 1200 chars) must be a vivid, cohesive visual direction for an AI video generator: describe clean modern product/developer motion-graphics scenes, sleek studio UI screens, glowing data-flow arrows, code/endpoint callout cards, smooth camera sweeps, and crisp studio lighting that visually explain the documented product/API/codebase.',
    '3. narratorScript must be natural, spoken voiceover narration tailored to the video duration (25-65 words for 8s-15s) that clearly explains the product, API, or developer workflow for text-to-speech synthesis.',
    '4. discoveredApisOrModules must list 3 to 8 real endpoints, functions, classes, components, or file paths identified in the sources (or key product features if end-user PDF).',
    '5. storyboardChapters must contain 3 to 4 sequential beats covering the full clip duration.',
    '6. recommendedSoundtrackMood must be one of: "Clean Tech Product Demo", "Modern Developer Focus (Lo-Fi)", "Energetic Launch Keynote", "Minimal Studio Documentary".',
    '',
    bundle.textSections.length > 0
      ? `SOURCE MATERIALS:\n\n${bundle.textSections.join('\n\n')}`
      : 'Analyze the attached PDF/image source document(s) provided inline.',
  ].join('\n');

  const parts: Array<
    | { text: string }
    | { inlineData: { mimeType: string; data: string } }
  > = [...bundle.inlineParts, { text: instructionText }];

  const response = await ai.models.generateContent({
    model: MODEL_CONFIG.GEMINI_MODEL_TEXT,
    contents: { parts },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          suggestedTitle: {
            type: Type.STRING,
            description: 'Concise documentation video title under 100 characters.',
          },
          targetAudience: {
            type: Type.STRING,
            description: 'Specific target viewer role (e.g., Backend API Developers, End Users).',
          },
          summary: {
            type: Type.STRING,
            description: '2-sentence executive summary of what this documentation video teaches.',
          },
          directorPrompt: {
            type: Type.STRING,
            description: 'Rich visual video generation prompt describing motion-graphics scenes, UI/API visuals, camera movement, and lighting.',
          },
          narratorScript: {
            type: Type.STRING,
            description: 'Spoken voiceover script timed to the video duration, clean for text-to-speech.',
          },
          keyTakeaways: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '3 to 5 concise grounded takeaways from the attached docs or codebase.',
          },
          discoveredApisOrModules: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Real endpoints, modules, files, or features extracted from the sources.',
          },
          storyboardChapters: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                timecode: { type: Type.STRING },
                heading: { type: Type.STRING },
                visualAction: { type: Type.STRING },
                narrationCue: { type: Type.STRING },
              },
              required: ['timecode', 'heading', 'visualAction', 'narrationCue'],
            },
          },
          recommendedSoundtrackMood: { type: Type.STRING },
          recommendedSoundtrackDirection: { type: Type.STRING },
        },
        required: [
          'suggestedTitle',
          'targetAudience',
          'summary',
          'directorPrompt',
          'narratorScript',
          'keyTakeaways',
          'discoveredApisOrModules',
          'storyboardChapters',
          'recommendedSoundtrackMood',
          'recommendedSoundtrackDirection',
        ],
      },
    },
  });

  const rawJson = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawJson) as Omit<
    DocVideoBlueprint,
    'docMode' | 'ingestedSources'
  >;

  const blueprint: DocVideoBlueprint = {
    docMode: params.docMode,
    suggestedTitle: (parsed.suggestedTitle || 'Product Documentation Walkthrough').slice(0, 120),
    targetAudience: (parsed.targetAudience || 'Developers & Product Users').slice(0, 100),
    summary: (parsed.summary || '').slice(0, 600),
    directorPrompt: (parsed.directorPrompt || userIntent || 'Modern technical product walkthrough animation').slice(0, 1450),
    narratorScript: (parsed.narratorScript || '').slice(0, 1200),
    keyTakeaways: Array.isArray(parsed.keyTakeaways) ? parsed.keyTakeaways.slice(0, 6) : [],
    discoveredApisOrModules: Array.isArray(parsed.discoveredApisOrModules)
      ? parsed.discoveredApisOrModules.slice(0, 10)
      : [],
    storyboardChapters: Array.isArray(parsed.storyboardChapters)
      ? parsed.storyboardChapters.slice(0, 6)
      : [],
    recommendedSoundtrackMood: parsed.recommendedSoundtrackMood || 'Clean Tech Product Demo',
    recommendedSoundtrackDirection:
      parsed.recommendedSoundtrackDirection ||
      'Crisp, modern technology explainer pulse with subtle synth arpeggios and warm clean bassline',
    ingestedSources: bundle.summaries,
  };

  return {
    blueprint,
    firstImageAttachment: bundle.firstImageAttachment,
  };
}
