import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type express from 'express';
import { MODEL_CONFIG } from '../config/modelConfig.ts';

export const MEDIA_DIR = path.resolve(process.cwd(), 'generated_media');
const SAFE_FILENAME_RE = /^[a-zA-Z0-9_-]+\.(mp4|mp3|wav|png|jpg|jpeg|webp)$/;

export function ensureMediaDir(): void {
  if (!fs.existsSync(MEDIA_DIR)) {
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
  }
}

export function buildMediaUrl(filename: string): string {
  return `${MODEL_CONFIG.API_MEDIA_BASE_PATH}/${filename}`;
}

export function resolveSafeMediaPath(filename: string): string | null {
  if (!SAFE_FILENAME_RE.test(filename)) {
    return null;
  }
  ensureMediaDir();
  const resolved = path.resolve(MEDIA_DIR, filename);
  if (!resolved.startsWith(MEDIA_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

export function resolveSafeMediaPathFromUrl(mediaUrl: string): string | null {
  const prefix = `${MODEL_CONFIG.API_MEDIA_BASE_PATH}/`;
  if (!mediaUrl.startsWith(prefix)) return null;
  const filename = mediaUrl.slice(prefix.length);
  return resolveSafeMediaPath(filename);
}

export function saveMediaBuffer(
  extension: 'mp4' | 'mp3' | 'wav' | 'png' | 'jpg',
  buffer: Buffer
): { filename: string; url: string } {
  ensureMediaDir();
  const id = crypto.randomBytes(10).toString('hex');
  const filename = `${id}.${extension}`;
  const fullPath = resolveSafeMediaPath(filename);
  if (!fullPath) {
    throw new Error('Failed to construct safe media path.');
  }
  fs.writeFileSync(fullPath, buffer);
  return {
    filename,
    url: buildMediaUrl(filename),
  };
}

export function deleteMediaByUrl(url?: string): void {
  if (!url) return;
  const fullPath = resolveSafeMediaPathFromUrl(url);
  if (fullPath && fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch {
      // Ignore cleanup errors
    }
  }
}

export function streamMediaFile(req: express.Request, res: express.Response): void {
  const filePath = resolveSafeMediaPath(req.params.filename);
  if (!filePath || !fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Media asset not found.' });
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType =
    ext === '.mp4'
      ? 'video/mp4'
      : ext === '.mp3'
        ? 'audio/mpeg'
        : ext === '.wav'
          ? 'audio/wav'
          : ext === '.png'
            ? 'image/png'
            : ext === '.webp'
              ? 'image/webp'
              : 'image/jpeg';

  if (ext === '.mp4' || ext === '.mp3' || ext === '.wav') {
    const stat = fs.statSync(filePath);
    const fileSize = stat.size;
    const range = req.headers.range;
    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
      if (
        Number.isNaN(start) ||
        Number.isNaN(end) ||
        start >= fileSize ||
        end >= fileSize ||
        start > end
      ) {
        res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
        return;
      }
      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': contentType,
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      'Content-Length': fileSize,
      'Accept-Ranges': 'bytes',
      'Content-Type': contentType,
    });
    fs.createReadStream(filePath).pipe(res);
    return;
  }

  res.setHeader('Content-Type', contentType);
  res.sendFile(filePath);
}
