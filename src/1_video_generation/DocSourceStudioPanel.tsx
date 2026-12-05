import { useRef, useState, type ChangeEvent, type DragEvent, type KeyboardEvent } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Code2,
  FileCode2,
  FileText,
  FolderUp,
  GitBranch,
  Globe,
  Image as ImageIcon,
  Layers,
  Link2,
  Loader2,
  Paperclip,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import type {
  DocAttachedFilePayload,
  DocVideoBlueprint,
  DocVideoMode,
} from '../types/vidipulse';

interface DocSourceStudioPanelProps {
  docMode: DocVideoMode;
  onDocModeChange: (mode: DocVideoMode) => void;
  attachedFiles: DocAttachedFilePayload[];
  onAddFiles: (files: DocAttachedFilePayload[]) => void;
  onRemoveFile: (id: string) => void;
  referenceUrls: string[];
  onAddReferenceUrl: (url: string) => void;
  onRemoveReferenceUrl: (url: string) => void;
  onAnalyzeSources: () => Promise<void>;
  isAnalyzing: boolean;
  analyzeError: string | null;
  blueprint: DocVideoBlueprint | null;
  onClearBlueprint: () => void;
  onPreviewNarrator?: (script: string) => Promise<void>;
  isPreviewingVoiceover?: boolean;
  previewAudioUrl?: string | null;
}

const MAX_ATTACHMENTS = 12;
const MAX_BINARY_BYTES = 8 * 1024 * 1024;
const MAX_TEXT_BYTES = 350 * 1024;

const IGNORED_FOLDER_PATTERNS = [
  'node_modules/',
  '.git/',
  'dist/',
  'build/',
  '.next/',
  'vendor/',
  '__pycache__/',
  'coverage/',
];

const CODE_EXTENSIONS = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.py', '.go', '.java', '.kt',
  '.rs', '.rb', '.php', '.cs', '.cpp', '.c', '.h', '.hpp', '.swift', '.sh',
  '.sql', '.css', '.scss', '.vue', '.svelte', '.tf', '.dockerfile', '.cnf', '.toml',
]);

const API_SPEC_EXTENSIONS = new Set(['.yaml', '.yml', '.json', '.graphql', '.gql', '.proto', '.xml']);
const DOC_EXTENSIONS = new Set(['.md', '.mdx', '.txt', '.rst', '.csv', '.html', '.htm']);
const IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

const ACCEPTED_FILE_TYPES = [
  '.pdf', '.md', '.mdx', '.txt', '.csv', '.html', '.json', '.yaml', '.yml',
  '.graphql', '.proto', '.xml', '.toml', '.cnf', '.ts', '.tsx', '.js', '.jsx',
  '.py', '.go', '.java', '.kt', '.rs', '.rb', '.php', '.cs', '.cpp', '.c', '.h',
  '.sh', '.sql', 'image/png', 'image/jpeg', 'image/webp',
].join(',');

const DOC_MODE_OPTIONS: Array<{
  id: DocVideoMode;
  label: string;
  subtitle: string;
  icon: typeof BookOpen;
}> = [
  {
    id: 'product_walkthrough',
    label: 'Product Docs',
    subtitle: 'PDFs & guides for end users',
    icon: BookOpen,
  },
  {
    id: 'api_reference',
    label: 'API Reference',
    subtitle: 'OpenAPI, endpoints & SDKs',
    icon: Code2,
  },
  {
    id: 'developer_training',
    label: 'Dev Training',
    subtitle: 'GitHub repos & codebase dive',
    icon: Layers,
  },
];

function getExtension(name: string): string {
  const lower = name.toLowerCase();
  const idx = lower.lastIndexOf('.');
  return idx >= 0 ? lower.slice(idx) : '';
}

function classifyFileKind(file: File): DocAttachedFilePayload['kind'] {
  const mime = (file.type || '').toLowerCase();
  const ext = getExtension(file.name);
  if (mime === 'application/pdf' || ext === '.pdf') return 'pdf';
  if (IMAGE_MIMES.has(mime) || ['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) return 'image';
  if (API_SPEC_EXTENSIONS.has(ext) || /(openapi|swagger)/i.test(file.name)) return 'api_spec';
  if (CODE_EXTENSIONS.has(ext)) return 'code';
  return 'document';
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function readAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsText(file);
  });
}

async function parseDroppedOrSelectedFiles(
  fileList: FileList | File[],
  existingCount: number
): Promise<{ parsed: DocAttachedFilePayload[]; warning: string | null }> {
  const rawFiles = Array.from(fileList);
  const parsed: DocAttachedFilePayload[] = [];
  const skippedReasons: string[] = [];

  for (const file of rawFiles) {
    if (existingCount + parsed.length >= MAX_ATTACHMENTS) {
      skippedReasons.push(`Reached max ${MAX_ATTACHMENTS} attached files.`);
      break;
    }

    const relPath =
      (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    const lowerRel = relPath.toLowerCase();
    if (IGNORED_FOLDER_PATTERNS.some((pat) => lowerRel.includes(pat))) {
      continue;
    }
    if (lowerRel.endsWith('package-lock.json') || lowerRel.endsWith('yarn.lock') || lowerRel.endsWith('.lock')) {
      continue;
    }

    const kind = classifyFileKind(file);
    const ext = getExtension(file.name);
    const mime =
      file.type ||
      (kind === 'pdf'
        ? 'application/pdf'
        : kind === 'image'
          ? 'image/png'
          : 'text/plain');

    if (kind === 'pdf' || kind === 'image') {
      if (file.size > MAX_BINARY_BYTES) {
        skippedReasons.push(`${file.name} exceeds 8 MB limit.`);
        continue;
      }
      const dataUrl = await readAsDataUrl(file);
      const comma = dataUrl.indexOf(',');
      if (comma === -1) continue;
      parsed.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: file.name,
        relativePath: relPath !== file.name ? relPath : undefined,
        mimeType: mime,
        size: file.size,
        kind,
        base64Data: dataUrl.slice(comma + 1),
      });
      continue;
    }

    const isSupportedText =
      DOC_EXTENSIONS.has(ext) ||
      CODE_EXTENSIONS.has(ext) ||
      API_SPEC_EXTENSIONS.has(ext) ||
      mime.startsWith('text/') ||
      mime.includes('json') ||
      mime.includes('yaml') ||
      mime.includes('xml') ||
      mime.includes('javascript') ||
      mime === '';

    if (!isSupportedText) {
      skippedReasons.push(`${file.name} is an unsupported binary format.`);
      continue;
    }
    if (file.size > MAX_TEXT_BYTES) {
      skippedReasons.push(`${file.name} exceeds 350 KB text file limit.`);
      continue;
    }

    const textContent = await readAsText(file);
    if (!textContent.trim() || textContent.includes('\u0000')) {
      continue;
    }

    parsed.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: file.name,
      relativePath: relPath !== file.name ? relPath : undefined,
      mimeType: mime || 'text/plain',
      size: file.size,
      kind,
      textContent: textContent.slice(0, 45_000),
    });
  }

  return {
    parsed,
    warning: skippedReasons.length > 0 ? skippedReasons.slice(0, 2).join(' ') : null,
  };
}

function FileKindIcon({ kind }: { kind: DocAttachedFilePayload['kind'] }) {
  if (kind === 'pdf') return <FileText className="h-3.5 w-3.5 text-rose-600" />;
  if (kind === 'image') return <ImageIcon className="h-3.5 w-3.5 text-amber-600" />;
  if (kind === 'api_spec') return <Code2 className="h-3.5 w-3.5 text-indigo-600" />;
  if (kind === 'code') return <FileCode2 className="h-3.5 w-3.5 text-emerald-600" />;
  return <BookOpen className="h-3.5 w-3.5 text-slate-600" />;
}

export function DocSourceStudioPanel({
  docMode,
  onDocModeChange,
  attachedFiles,
  onAddFiles,
  onRemoveFile,
  referenceUrls,
  onAddReferenceUrl,
  onRemoveReferenceUrl,
  onAnalyzeSources,
  isAnalyzing,
  analyzeError,
  blueprint,
  onClearBlueprint,
  onPreviewNarrator,
  isPreviewingVoiceover,
  previewAudioUrl,
}: DocSourceStudioPanelProps) {
  const [urlInput, setUrlInput] = useState('');
  const [urlWarning, setUrlWarning] = useState<string | null>(null);
  const [fileWarning, setFileWarning] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const hasSources = attachedFiles.length > 0 || referenceUrls.length > 0;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files;
    if (!list || list.length === 0) return;
    setFileWarning(null);
    const { parsed, warning } = await parseDroppedOrSelectedFiles(list, attachedFiles.length);
    if (parsed.length > 0) onAddFiles(parsed);
    if (warning) setFileWarning(warning);
    e.target.value = '';
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (!e.dataTransfer.files || e.dataTransfer.files.length === 0) return;
    setFileWarning(null);
    const { parsed, warning } = await parseDroppedOrSelectedFiles(
      e.dataTransfer.files,
      attachedFiles.length
    );
    if (parsed.length > 0) onAddFiles(parsed);
    if (warning) setFileWarning(warning);
  };

  const submitUrl = (rawValue?: string) => {
    const trimmed = (rawValue ?? urlInput).trim();
    if (!trimmed) return;
    setUrlWarning(null);
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:') {
        setUrlWarning('Please enter a public https:// GitHub repository or documentation URL.');
        return;
      }
      if (referenceUrls.includes(trimmed)) {
        setUrlInput('');
        return;
      }
      if (referenceUrls.length >= 5) {
        setUrlWarning('Up to 5 reference links can be attached per video brief.');
        return;
      }
      onAddReferenceUrl(trimmed);
      if (!rawValue) setUrlInput('');
    } catch {
      setUrlWarning('Enter a valid URL starting with https:// (e.g., https://github.com/owner/repo).');
    }
  };

  const handleUrlKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitUrl();
    }
  };

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
            <Paperclip className="h-3.5 w-3.5 text-rose-600" />
            <span>Product Docs, Codebase &amp; Reference Links</span>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Attach PDFs, docs, OpenAPI specs, source files, or paste GitHub repo / reference links to auto-direct product &amp; developer training videos.
          </p>
        </div>

        {/* Video Documentation Mode Segmented Control */}
        <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-200 bg-white p-1 shrink-0">
          {DOC_MODE_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = docMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onDocModeChange(opt.id)}
                title={opt.subtitle}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3 w-3 shrink-0" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Dropzone & Attachment Pickers */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => void handleDrop(e)}
        className={`rounded-lg border border-dashed px-3.5 py-3 transition-colors ${
          isDragging
            ? 'border-rose-500 bg-rose-50/60'
            : 'border-slate-300 bg-white hover:border-slate-400'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="text-xs text-slate-600">
            <span className="font-medium text-slate-800">Drop files here</span>{' '}
            <span className="text-slate-400">·</span> PDF, Markdown, OpenAPI YAML/JSON, TS/JS/PY/GO/Java code, diagrams
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
            >
              <Paperclip className="h-3.5 w-3.5 text-rose-600" />
              <span>Attach Files</span>
            </button>
            <button
              type="button"
              onClick={() => folderInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
            >
              <FolderUp className="h-3.5 w-3.5 text-slate-600" />
              <span>Attach Code Folder</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={ACCEPTED_FILE_TYPES}
              onChange={(e) => void handleFileChange(e)}
              className="sr-only"
            />
            <input
              ref={folderInputRef}
              type="file"
              multiple
              webkitdirectory=""
              onChange={(e) => void handleFileChange(e)}
              className="sr-only"
            />
          </div>
        </div>

        {attachedFiles.length > 0 ? (
          <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2.5">
            {attachedFiles.map((file) => (
              <div
                key={file.id}
                className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-800"
              >
                <FileKindIcon kind={file.kind} />
                <span className="max-w-[180px] truncate font-medium">
                  {file.relativePath || file.name}
                </span>
                <span className="text-slate-400 tabular-nums">{formatBytes(file.size)}</span>
                <button
                  type="button"
                  onClick={() => onRemoveFile(file.id)}
                  aria-label={`Remove ${file.name}`}
                  className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-800"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        ) : null}

        {fileWarning ? (
          <p className="mt-2 text-[11px] text-amber-700">{fileWarning}</p>
        ) : null}
      </div>

      {/* Reference URL Input (GitHub repos & Public API Docs) */}
      <div className="space-y-2">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Link2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="url"
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
                if (urlWarning) setUrlWarning(null);
              }}
              onKeyDown={handleUrlKeyDown}
              placeholder="Paste GitHub repo URL (https://github.com/owner/repo) or public OpenAPI / doc URL..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => submitUrl()}
            disabled={!urlInput.trim()}
            className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-50"
          >
            <Link2 className="h-3.5 w-3.5 text-rose-600" />
            <span>Add Reference</span>
          </button>
        </div>

        {/* Quick one-click sample references for instant testing */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
          <span>Try sample ref:</span>
          <button
            type="button"
            onClick={() => {
              onDocModeChange('api_reference');
              submitUrl(
                'https://raw.githubusercontent.com/swagger-api/swagger-petstore/master/src/main/resources/openapi.yaml'
              );
            }}
            className="rounded border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-100"
          >
            + OpenAPI 3.0 Petstore Spec
          </button>
          <button
            type="button"
            onClick={() => {
              onDocModeChange('developer_training');
              submitUrl('https://github.com/honojs/hono');
            }}
            className="rounded border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-100"
          >
            + Hono GitHub Codebase
          </button>
        </div>

        {urlWarning ? <p className="text-[11px] text-amber-700">{urlWarning}</p> : null}

        {referenceUrls.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {referenceUrls.map((url) => {
              const isGh = url.includes('github.com') || url.includes('githubusercontent.com');
              return (
                <div
                  key={url}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-800"
                >
                  {isGh ? (
                    <GitBranch className="h-3.5 w-3.5 shrink-0 text-slate-700" />
                  ) : (
                    <Globe className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                  )}
                  <span className="max-w-[260px] truncate font-medium">
                    {url.replace(/^https:\/\//, '')}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveReferenceUrl(url)}
                    aria-label={`Remove reference ${url}`}
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-800"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* Action Bar to Analyze & Build Grounded Video Documentation Plan */}
      {hasSources ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
          <span className="text-[11px] text-slate-600">
            Ready to inspect{' '}
            <strong className="text-slate-900">
              {attachedFiles.length} {attachedFiles.length === 1 ? 'file' : 'files'}
            </strong>
            {referenceUrls.length > 0 ? (
              <>
                {' '}and{' '}
                <strong className="text-slate-900">
                  {referenceUrls.length} {referenceUrls.length === 1 ? 'link' : 'links'}
                </strong>
              </>
            ) : null}{' '}
            — or click Generate AI Video directly.
          </span>
          <button
            type="button"
            disabled={isAnalyzing}
            onClick={() => void onAnalyzeSources()}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
          >
            {isAnalyzing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-rose-400" />
            )}
            <span>
              {isAnalyzing ? 'Reading Docs & Codebase...' : 'Analyze Sources & Build Plan'}
            </span>
          </button>
        </div>
      ) : null}

      {analyzeError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
          {analyzeError}
        </div>
      ) : null}

      {/* Synthesized Video Documentation Blueprint */}
      {blueprint ? (
        <div className="space-y-3 rounded-lg border border-emerald-200 bg-white p-3.5 text-xs">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Grounded Video Documentation Blueprint</span>
                </span>
                <span className="text-[11px] text-slate-500">
                  Audience: <strong className="text-slate-800">{blueprint.targetAudience}</strong>
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{blueprint.summary}</p>
            </div>
            <button
              type="button"
              onClick={onClearBlueprint}
              aria-label="Dismiss blueprint"
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Ingested Sources Status */}
          {blueprint.ingestedSources.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {blueprint.ingestedSources.map((src, idx) => (
                <span
                  key={`${src.label}-${idx}`}
                  className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] ${
                    src.status === 'skipped'
                      ? 'border-amber-200 bg-amber-50 text-amber-800'
                      : 'border-slate-200 bg-slate-50 text-slate-700'
                  }`}
                >
                  <span className="font-medium">{src.label}</span>
                  <span className="text-slate-400">·</span>
                  <span>{src.detail}</span>
                </span>
              ))}
            </div>
          ) : null}

          {/* Discovered APIs / Codebase Modules */}
          {blueprint.discoveredApisOrModules.length > 0 ? (
            <div>
              <div className="text-[11px] font-semibold text-slate-700">
                Discovered APIs, Modules &amp; Features
              </div>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {blueprint.discoveredApisOrModules.map((item) => (
                  <code
                    key={item}
                    className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-800"
                  >
                    {item}
                  </code>
                ))}
              </div>
            </div>
          ) : null}

          {/* Timestamped Storyboard Chapters */}
          {blueprint.storyboardChapters.length > 0 ? (
            <div>
              <div className="text-[11px] font-semibold text-slate-700">Storyboard Chapters</div>
              <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
                {blueprint.storyboardChapters.map((ch, idx) => (
                  <div
                    key={`${ch.timecode}-${idx}`}
                    className="rounded-md border border-slate-100 bg-slate-50/80 p-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">{ch.heading}</span>
                      <span className="font-mono text-[10px] text-rose-600 tabular-nums">
                        {ch.timecode}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
                      {ch.visualAction}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Narrator Script + Instant Voiceover Preview */}
          {blueprint.narratorScript ? (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-800">
                  Synthesized Narrator Voiceover Script
                </span>
                {onPreviewNarrator ? (
                  <button
                    type="button"
                    disabled={isPreviewingVoiceover}
                    onClick={() => void onPreviewNarrator(blueprint.narratorScript)}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    {isPreviewingVoiceover ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Volume2 className="h-3 w-3 text-rose-600" />
                    )}
                    <span>{isPreviewingVoiceover ? 'Synthesizing...' : 'Preview Voiceover'}</span>
                  </button>
                ) : null}
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-700">
                “{blueprint.narratorScript}”
              </p>
              {previewAudioUrl ? (
                <audio controls src={previewAudioUrl} className="mt-2 h-8 w-full" />
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
