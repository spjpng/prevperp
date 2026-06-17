// Centralised YouTube URL validation + helpers.
//
// SECURITY: All user-supplied URLs flow through `parseYouTubeUrl`. We never pass
// raw user input to ytdl-core or any network call. Only an allow-listed set of
// YouTube hostnames and a strictly-shaped 11-character video ID are accepted,
// which prevents SSRF (e.g. forcing requests to internal/metadata endpoints) and
// open-redirect style abuse. The canonical URL we build is always a literal
// `https://www.youtube.com/watch?v=<id>` string we construct ourselves.

const ALLOWED_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
]);

// YouTube video IDs are exactly 11 chars from this alphabet.
const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export type ParsedVideo = {
  id: string;
  canonicalUrl: string;
};

export function parseYouTubeUrl(input: unknown): ParsedVideo | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 2048) return null;

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }

  // Only allow https (and http, which we normalise away).
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (!ALLOWED_HOSTS.has(url.hostname.toLowerCase())) return null;

  let id: string | null = null;

  if (url.hostname.toLowerCase().endsWith('youtu.be')) {
    // https://youtu.be/<id>
    id = url.pathname.slice(1).split('/')[0] || null;
  } else if (url.pathname === '/watch') {
    id = url.searchParams.get('v');
  } else if (url.pathname.startsWith('/shorts/')) {
    id = url.pathname.split('/')[2] || null;
  } else if (url.pathname.startsWith('/embed/')) {
    id = url.pathname.split('/')[2] || null;
  } else if (url.pathname.startsWith('/live/')) {
    id = url.pathname.split('/')[2] || null;
  }

  if (!id || !VIDEO_ID_RE.test(id)) return null;

  return {
    id,
    canonicalUrl: `https://www.youtube.com/watch?v=${id}`,
  };
}

// Produce a filesystem/header-safe filename. Strips control chars, quotes,
// path separators and anything outside a conservative whitelist so the value is
// safe to drop into a Content-Disposition header.
export function safeFilename(title: string, ext: string): string {
  const base = (title || 'video')
    .normalize('NFKD')
    .replace(/[^\w\s.-]/g, '') // keep word chars, whitespace, dot, dash
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
    .replace(/^[.\s]+|[.\s]+$/g, ''); // no leading/trailing dots/spaces
  const name = base || 'video';
  return `${name}.${ext}`;
}

// RFC 5987 / 6266 compatible Content-Disposition value with both a sanitised
// ASCII fallback and a UTF-8 encoded variant.
export function contentDisposition(filename: string): string {
  const asciiFallback = filename.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, '');
  const encoded = encodeURIComponent(filename);
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}
