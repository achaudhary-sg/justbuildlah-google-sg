import dns from 'dns/promises';
import net from 'net';
import { MODEL_CONFIG } from '../config/modelConfig.ts';
import type {
  DocAttachedFilePayload,
  IngestedSourceSummary,
} from '../../src/types/vidipulse.ts';

const MAX_FILES = 12;
const MAX_URLS = 5;
const MAX_BINARY_PARTS = 3;
const MAX_BINARY_DECODED_BYTES = 8 * 1024 * 1024; // 8 MB per PDF/image
const MAX_SINGLE_TEXT_CHARS = 40_000;
const MAX_TOTAL_TEXT_CHARS = 160_000;
const MAX_REMOTE_FETCH_BYTES = 1_500_000;
const REMOTE_TIMEOUT_MS = 10_000;
const MAX_GITHUB_FILES = 10;

const SAFE_BINARY_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

const GITHUB_SEGMENT_RE = /^[A-Za-z0-9_.-]{1,100}$/;

const IGNORED_PATH_SEGMENTS = [
  'node_modules/',
  'dist/',
  'build/',
  'out/',
  '.git/',
  '.next/',
  'vendor/',
  'coverage/',
  '__pycache__/',
  '.venv/',
  'target/',
  'bin/',
  'obj/',
];

const IGNORED_FILE_EXTS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.ico',
  '.svg',
  '.mp4',
  '.mov',
  '.mp3',
  '.wav',
  '.woff',
  '.woff2',
  '.ttf',
  '.eot',
  '.zip',
  '.tar',
  '.gz',
  '.pdf',
  '.exe',
  '.dll',
  '.so',
  '.dylib',
  '.lock',
  '.min.js',
  '.min.css',
  '.map',
]);

export interface IngestedInlinePart {
  inlineData: {
    mimeType: string;
    data: string;
  };
}

export interface IngestedDocumentationBundle {
  textSections: string[];
  inlineParts: IngestedInlinePart[];
  summaries: IngestedSourceSummary[];
  firstImageAttachment?: {
    base64Data: string;
    mimeType: string;
  };
}

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 192 && b === 0) return true; // 192.0.0.0/16 IETF/TEST-NET
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmark
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function isPrivateIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === '::' || normalized === '::1') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA fc00::/7
  if (/^fe[89ab]/.test(normalized)) return true; // link-local fe80::/10
  if (normalized.startsWith('ff')) return true; // multicast
  if (normalized.startsWith('::ffff:')) {
    const mapped = normalized.slice('::ffff:'.length);
    if (net.isIPv4(mapped)) {
      return isPrivateIpv4(mapped);
    }
    return true;
  }
  return false;
}

function isBlockedIpAddress(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) return isPrivateIpv4(ip);
  if (version === 6) return isPrivateIpv6(ip);
  return true;
}

async function assertPublicHttpsUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error(`Invalid URL: ${rawUrl}`);
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Only public HTTPS URLs are supported for documentation references.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URLs containing embedded credentials are not allowed.');
  }
  if (parsed.port && parsed.port !== '443') {
    throw new Error('Only standard HTTPS port 443 URLs are supported.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    host === 'metadata'
  ) {
    throw new Error(`Blocked internal hostname: ${host}`);
  }

  if (net.isIP(host)) {
    if (isBlockedIpAddress(host)) {
      throw new Error('Private or loopback IP addresses are not allowed.');
    }
    return parsed;
  }

  const records = await dns.lookup(host, { all: true });
  if (!records.length) {
    throw new Error(`Could not resolve hostname: ${host}`);
  }
  for (const record of records) {
    if (isBlockedIpAddress(record.address)) {
      throw new Error(`Blocked non-public address resolved for ${host}.`);
    }
  }
  return parsed;
}

async function readBoundedText(res: Response, maxBytes: number): Promise<string> {
  if (!res.body) {
    return (await res.text()).slice(0, maxBytes);
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    const remaining = maxBytes - total;
    if (remaining <= 0) {
      await reader.cancel().catch(() => {});
      break;
    }
    if (value.byteLength > remaining) {
      chunks.push(value.subarray(0, remaining));
      total += remaining;
      await reader.cancel().catch(() => {});
      break;
    }
    chunks.push(value);
    total += value.byteLength;
  }

  return Buffer.concat(chunks).toString('utf8');
}

async function safeFetchRemote(
  rawUrl: string,
  extraHeaders: Record<string, string> = {},
  maxBytes = MAX_REMOTE_FETCH_BYTES,
  redirectsLeft = 2
): Promise<{ url: string; contentType: string; text: string; ok: boolean; status: number }> {
  const safeUrl = await assertPublicHttpsUrl(rawUrl);
  const res = await fetch(safeUrl.toString(), {
    method: 'GET',
    redirect: 'manual',
    signal: AbortSignal.timeout(REMOTE_TIMEOUT_MS),
    headers: {
      'User-Agent': 'VidiPulse-DocIngestor/1.0',
      Accept: 'application/json, text/plain, text/markdown, text/html, application/yaml, */*;q=0.5',
      ...extraHeaders,
    },
  });

  if (res.status >= 300 && res.status < 400) {
    const location = res.headers.get('location');
    if (location && redirectsLeft > 0) {
      const nextUrl = new URL(location, safeUrl).toString();
      return safeFetchRemote(nextUrl, extraHeaders, maxBytes, redirectsLeft - 1);
    }
    return {
      url: safeUrl.toString(),
      contentType: res.headers.get('content-type') || '',
      text: '',
      ok: false,
      status: res.status,
    };
  }

  const text = await readBoundedText(res, maxBytes);
  return {
    url: safeUrl.toString(),
    contentType: res.headers.get('content-type') || '',
    text,
    ok: res.ok,
    status: res.status,
  };
}

function getGitHubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  const token = process.env.GITHUB_TOKEN?.trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function scoreRepoFilePath(filePath: string): number {
  const lower = filePath.toLowerCase();
  for (const ignored of IGNORED_PATH_SEGMENTS) {
    if (lower.includes(ignored) || lower.startsWith(ignored)) return -1;
  }
  for (const ext of IGNORED_FILE_EXTS) {
    if (lower.endsWith(ext)) return -1;
  }
  if (lower.endsWith('package-lock.json') || lower.endsWith('yarn.lock') || lower.endsWith('pnpm-lock.yaml')) {
    return -1;
  }

  let score = 0;
  if (/^readme(\.[a-z0-9]+)?$/i.test(lower)) score += 120;
  if (/(openapi|swagger).*\.(ya?ml|json)$/i.test(lower)) score += 115;
  if (/\.(graphql|gql|proto)$/i.test(lower)) score += 95;
  if (/(^|\/)(docs|documentation)\/.*\.(md|mdx|txt)$/i.test(lower)) score += 85;
  if (/(route|router|controller|endpoint|handler|server|app|client|sdk|service)/i.test(lower)) {
    score += 75;
  }
  if (/^(package\.json|pyproject\.toml|go\.mod|cargo\.toml|pom\.xml|build\.gradle)$/i.test(lower)) {
    score += 70;
  }
  if (/(types|schema|model|interface|config)/i.test(lower)) score += 55;
  if (/\.(ts|tsx|js|jsx|py|go|java|kt|rs|rb|cs|php|md|mdx|yaml|yml|json)$/i.test(lower)) {
    score += 30;
  }

  // Prefer shallower, higher-level architecture files slightly
  const depth = filePath.split('/').length;
  score -= Math.min(depth * 3, 18);
  return score;
}

function encodePathSegments(filePath: string): string {
  return filePath
    .split('/')
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

async function ingestGitHubUrl(
  parsed: URL
): Promise<{ section: string; summary: IngestedSourceSummary }> {
  const host = parsed.hostname.toLowerCase();
  const segments = parsed.pathname.split('/').filter(Boolean);

  // Direct raw.githubusercontent.com file
  if (host === 'raw.githubusercontent.com' && segments.length >= 4) {
    const [owner, repo, branch, ...rest] = segments;
    if (!GITHUB_SEGMENT_RE.test(owner) || !GITHUB_SEGMENT_RE.test(repo)) {
      throw new Error('Invalid GitHub repository owner or name.');
    }
    const filePath = rest.join('/');
    const fetched = await safeFetchRemote(parsed.toString(), {}, 220_000);
    if (!fetched.ok) {
      throw new Error(`Could not fetch GitHub file (${fetched.status}).`);
    }
    const snippet = fetched.text.slice(0, MAX_SINGLE_TEXT_CHARS);
    return {
      section: `=== GITHUB RAW FILE: ${owner}/${repo}@${branch}/${filePath} ===\n${snippet}`,
      summary: {
        label: `${owner}/${repo}/${filePath}`,
        kind: 'github_repo',
        detail: `Raw GitHub file (${Math.ceil(snippet.length / 1024)} KB)`,
        status: 'ingested',
        url: parsed.toString(),
      },
    };
  }

  // Standard github.com/{owner}/{repo}[/blob|/tree/{branch}/{path}]
  if (segments.length < 2) {
    throw new Error('GitHub URL must include both owner and repository (e.g., github.com/owner/repo).');
  }
  const owner = segments[0];
  const repo = segments[1].replace(/\.git$/i, '');
  if (!GITHUB_SEGMENT_RE.test(owner) || !GITHUB_SEGMENT_RE.test(repo)) {
    throw new Error('Invalid GitHub owner or repository name.');
  }

  const mode = segments[2]; // 'blob' | 'tree' | undefined
  const ghHeaders = getGitHubHeaders();

  // Single file via github.com/{owner}/{repo}/blob/{branch}/{path}
  if (mode === 'blob' && segments.length >= 5) {
    const branch = segments[3];
    const filePath = segments.slice(4).join('/');
    const rawUrl = `${MODEL_CONFIG.GITHUB_RAW_BASE_URL}/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(branch)}/${encodePathSegments(filePath)}`;
    const fetched = await safeFetchRemote(rawUrl, {}, 220_000);
    if (!fetched.ok) {
      throw new Error(`Could not fetch GitHub file ${filePath} (${fetched.status}).`);
    }
    const snippet = fetched.text.slice(0, MAX_SINGLE_TEXT_CHARS);
    return {
      section: `=== GITHUB FILE: ${owner}/${repo} (${filePath}) ===\n${snippet}`,
      summary: {
        label: `${owner}/${repo} · ${filePath}`,
        kind: 'github_repo',
        detail: `Single GitHub file (${Math.ceil(snippet.length / 1024)} KB)`,
        status: 'ingested',
        url: parsed.toString(),
      },
    };
  }

  // Repository or directory tree via GitHub REST
  const repoMetaUrl = `${MODEL_CONFIG.GITHUB_API_BASE_URL}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const metaRes = await safeFetchRemote(repoMetaUrl, ghHeaders, 250_000);
  if (!metaRes.ok) {
    if (metaRes.status === 404) {
      throw new Error(`GitHub repository ${owner}/${repo} was not found or is private.`);
    }
    if (metaRes.status === 403) {
      throw new Error(`GitHub rate limit reached while reading ${owner}/${repo}. Try again shortly or configure GITHUB_TOKEN.`);
    }
    throw new Error(`Failed to read GitHub repository ${owner}/${repo} (${metaRes.status}).`);
  }

  const meta = JSON.parse(metaRes.text) as {
    full_name?: string;
    description?: string;
    default_branch?: string;
    language?: string;
    topics?: string[];
    homepage?: string;
  };

  const targetBranch =
    mode === 'tree' && segments.length >= 4 ? segments[3] : meta.default_branch || 'main';
  const subPathPrefix =
    mode === 'tree' && segments.length >= 5 ? `${segments.slice(4).join('/')}/` : '';

  const treeUrl = `${MODEL_CONFIG.GITHUB_API_BASE_URL}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(targetBranch)}?recursive=1`;
  const treeRes = await safeFetchRemote(treeUrl, ghHeaders, 1_200_000);

  let candidateFiles: Array<{ path: string; size?: number; score: number }> = [];
  let treePreview: string[] = [];

  if (treeRes.ok) {
    const treeJson = JSON.parse(treeRes.text) as {
      tree?: Array<{ path?: string; type?: string; size?: number }>;
    };
    const blobs = (treeJson.tree || []).filter(
      (item): item is { path: string; type: string; size?: number } =>
        item.type === 'blob' &&
        typeof item.path === 'string' &&
        (!subPathPrefix || item.path.startsWith(subPathPrefix)) &&
        (item.size ?? 0) <= 180_000
    );

    treePreview = blobs.slice(0, 75).map((b) => b.path);
    candidateFiles = blobs
      .map((b) => ({ path: b.path, size: b.size, score: scoreRepoFilePath(b.path) }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_GITHUB_FILES);
  }

  const fetchedFileBlocks: string[] = [];
  let ingestedFileCount = 0;

  // Always try README.md if not already in candidates
  if (!candidateFiles.some((f) => /^readme/i.test(f.path)) && !subPathPrefix) {
    candidateFiles.unshift({ path: 'README.md', score: 999 });
  }

  const fileFetches = await Promise.allSettled(
    candidateFiles.slice(0, MAX_GITHUB_FILES).map(async (item) => {
      const rawUrl = `${MODEL_CONFIG.GITHUB_RAW_BASE_URL}/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(targetBranch)}/${encodePathSegments(item.path)}`;
      const res = await safeFetchRemote(rawUrl, {}, 120_000);
      if (!res.ok || !res.text.trim()) return null;
      return {
        path: item.path,
        content: res.text.slice(0, 9_500),
      };
    })
  );

  for (const outcome of fileFetches) {
    if (outcome.status === 'fulfilled' && outcome.value) {
      ingestedFileCount += 1;
      fetchedFileBlocks.push(
        `--- FILE: ${outcome.value.path} ---\n${outcome.value.content}`
      );
    }
  }

  const headerLines = [
    `=== GITHUB REPOSITORY: ${meta.full_name || `${owner}/${repo}`} (branch: ${targetBranch}) ===`,
    meta.description ? `Description: ${meta.description}` : '',
    meta.language ? `Primary Language: ${meta.language}` : '',
    Array.isArray(meta.topics) && meta.topics.length > 0
      ? `Topics: ${meta.topics.join(', ')}`
      : '',
    meta.homepage ? `Homepage: ${meta.homepage}` : '',
    treePreview.length > 0
      ? `Repository File Tree (sample of ${treePreview.length} files):\n${treePreview.join('\n')}`
      : '',
  ].filter(Boolean);

  const section = [...headerLines, ...fetchedFileBlocks].join('\n\n').slice(0, 85_000);

  return {
    section,
    summary: {
      label: meta.full_name || `${owner}/${repo}`,
      kind: 'github_repo',
      detail: `${ingestedFileCount} key files + ${treePreview.length}-file tree (${meta.language || 'multi-lang'})`,
      status: ingestedFileCount > 0 ? 'ingested' : 'partial',
      url: parsed.toString(),
    },
  };
}

function htmlToReadableText(html: string): string {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : '';

  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<\/(p|div|section|article|li|h[1-6]|pre|code|tr|br)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return title ? `Page Title: ${title}\n\n${cleaned}` : cleaned;
}

async function ingestGenericDocUrl(
  parsed: URL
): Promise<{ section: string; summary: IngestedSourceSummary }> {
  const fetched = await safeFetchRemote(parsed.toString(), {}, MAX_REMOTE_FETCH_BYTES);
  if (!fetched.ok) {
    throw new Error(`Could not fetch documentation URL (${fetched.status}).`);
  }

  const ct = fetched.contentType.toLowerCase();
  const isHtml = ct.includes('text/html') || /^\s*<!doctype html|^\s*<html/i.test(fetched.text);
  const readable = isHtml ? htmlToReadableText(fetched.text) : fetched.text;
  const trimmed = readable.slice(0, MAX_SINGLE_TEXT_CHARS);

  if (!trimmed.trim()) {
    throw new Error('Documentation URL returned empty readable text.');
  }

  return {
    section: `=== REMOTE DOC / SPEC URL: ${parsed.toString()} (${ct || 'text'}) ===\n${trimmed}`,
    summary: {
      label: `${parsed.hostname}${parsed.pathname.slice(0, 38)}`,
      kind: 'api_url',
      detail: `${isHtml ? 'Web documentation' : 'Spec / text doc'} (${Math.max(1, Math.ceil(trimmed.length / 1024))} KB)`,
      status: 'ingested',
      url: parsed.toString(),
    },
  };
}

export async function ingestDocumentationSources(params: {
  files?: DocAttachedFilePayload[];
  referenceUrls?: string[];
}): Promise<IngestedDocumentationBundle> {
  const textSections: string[] = [];
  const inlineParts: IngestedInlinePart[] = [];
  const summaries: IngestedSourceSummary[] = [];
  let firstImageAttachment: { base64Data: string; mimeType: string } | undefined;
  let totalTextChars = 0;

  // 1. Ingest attached local files (PDFs, images, OpenAPI/Swagger specs, docs, codebase files)
  const files = Array.isArray(params.files) ? params.files.slice(0, MAX_FILES) : [];
  for (const file of files) {
    if (!file || typeof file.name !== 'string') continue;
    const safeName = (file.relativePath || file.name).replace(/[\r\n\0]/g, '').slice(0, 180);
    const mime = typeof file.mimeType === 'string' ? file.mimeType.toLowerCase() : 'text/plain';

    // Multimodal PDF or Image attachment -> send natively as inlineData to Gemini!
    if (file.base64Data && typeof file.base64Data === 'string' && SAFE_BINARY_MIMES.has(mime)) {
      const approxBytes = Math.floor((file.base64Data.length * 3) / 4);
      if (approxBytes > MAX_BINARY_DECODED_BYTES) {
        summaries.push({
          label: safeName,
          kind: mime === 'application/pdf' ? 'pdf' : 'image',
          detail: 'Skipped (exceeds 8 MB single-file limit)',
          status: 'skipped',
        });
        continue;
      }

      if (mime.startsWith('image/') && !firstImageAttachment) {
        firstImageAttachment = {
          base64Data: file.base64Data,
          mimeType: mime,
        };
      }

      if (inlineParts.length < MAX_BINARY_PARTS) {
        inlineParts.push({
          inlineData: {
            mimeType: mime,
            data: file.base64Data,
          },
        });
        summaries.push({
          label: safeName,
          kind: mime === 'application/pdf' ? 'pdf' : 'image',
          detail: `${mime === 'application/pdf' ? 'PDF document' : 'Visual diagram'} (${Math.max(1, Math.round(approxBytes / 1024))} KB)`,
          status: 'ingested',
        });
      } else {
        summaries.push({
          label: safeName,
          kind: mime === 'application/pdf' ? 'pdf' : 'image',
          detail: `Skipped (max ${MAX_BINARY_PARTS} binary PDF/image files per brief)`,
          status: 'skipped',
        });
      }
      continue;
    }

    // Text, Markdown, OpenAPI JSON/YAML, or Source Code file
    if (typeof file.textContent === 'string' && file.textContent.trim().length > 0) {
      const remainingBudget = MAX_TOTAL_TEXT_CHARS - totalTextChars;
      if (remainingBudget <= 200) {
        summaries.push({
          label: safeName,
          kind: file.kind || 'document',
          detail: 'Skipped (context budget reached)',
          status: 'skipped',
        });
        continue;
      }
      const chunk = file.textContent.slice(0, Math.min(MAX_SINGLE_TEXT_CHARS, remainingBudget));
      totalTextChars += chunk.length;
      textSections.push(`=== ATTACHED FILE: ${safeName} (${file.kind || 'document'}) ===\n${chunk}`);
      summaries.push({
        label: safeName,
        kind: file.kind || 'document',
        detail: `${Math.max(1, Math.ceil(chunk.length / 1024))} KB read`,
        status: chunk.length < file.textContent.length ? 'partial' : 'ingested',
      });
    } else {
      summaries.push({
        label: safeName,
        kind: file.kind || 'document',
        detail: 'Empty or unsupported binary content',
        status: 'skipped',
      });
    }
  }

  // 2. Ingest remote Reference URLs (GitHub repos, single GitHub files, or public API docs/specs)
  const urls = Array.isArray(params.referenceUrls)
    ? params.referenceUrls
        .map((u) => (typeof u === 'string' ? u.trim() : ''))
        .filter(Boolean)
        .slice(0, MAX_URLS)
    : [];

  for (const rawUrl of urls) {
    try {
      const parsed = await assertPublicHttpsUrl(rawUrl);
      const host = parsed.hostname.toLowerCase();
      const isGitHub =
        host === 'github.com' ||
        host === 'www.github.com' ||
        host === 'raw.githubusercontent.com';

      const result = isGitHub
        ? await ingestGitHubUrl(parsed)
        : await ingestGenericDocUrl(parsed);

      const remainingBudget = MAX_TOTAL_TEXT_CHARS - totalTextChars;
      if (remainingBudget > 200) {
        const clipped = result.section.slice(0, remainingBudget);
        totalTextChars += clipped.length;
        textSections.push(clipped);
        summaries.push(result.summary);
      } else {
        summaries.push({
          ...result.summary,
          status: 'skipped',
          detail: 'Skipped (context budget reached)',
        });
      }
    } catch (err) {
      summaries.push({
        label: rawUrl.slice(0, 72),
        kind: rawUrl.includes('github.com') ? 'github_repo' : 'api_url',
        detail: err instanceof Error ? err.message : 'Failed to fetch source URL',
        status: 'skipped',
        url: rawUrl,
      });
    }
  }

  return {
    textSections,
    inlineParts,
    summaries,
    firstImageAttachment,
  };
}
