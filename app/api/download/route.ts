import { NextRequest, NextResponse } from 'next/server';
import { Readable, PassThrough } from 'node:stream';
import ytdl from '@distube/ytdl-core';
import ffmpegPath from 'ffmpeg-static';
import ffmpeg from 'fluent-ffmpeg';
import { parseYouTubeUrl, safeFilename, contentDisposition } from '@/lib/youtube';
import { rateLimit, clientKey } from '@/lib/ratelimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type Format = 'mp4' | 'mp3';

export async function GET(req: NextRequest) {
  const limit = rateLimit(clientKey(req));
  if (!limit.ok) {
    return NextResponse.json(
      { error: 'Too many requests. Please slow down.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } }
    );
  }

  const params = req.nextUrl.searchParams;
  const parsed = parseYouTubeUrl(params.get('url'));
  if (!parsed) {
    return NextResponse.json({ error: 'Please enter a valid YouTube URL.' }, { status: 400 });
  }

  const format: Format = params.get('format') === 'mp3' ? 'mp3' : 'mp4';

  // itag is optional; must be a plain integer if present.
  const itagRaw = params.get('itag');
  const itag = itagRaw && /^\d{1,4}$/.test(itagRaw) ? Number(itagRaw) : null;

  try {
    const info = await ytdl.getInfo(parsed.canonicalUrl);

    if (info.videoDetails.isLiveContent && info.videoDetails.isLive) {
      return NextResponse.json({ error: 'Live streams are not supported.' }, { status: 400 });
    }

    const title = info.videoDetails.title;

    if (format === 'mp3') {
      return streamMp3(parsed.canonicalUrl, info, title);
    }
    return streamMp4(parsed.canonicalUrl, info, title, itag);
  } catch (err) {
    console.error('download error:', err);
    return NextResponse.json(
      { error: 'Download failed. The video may be private, age-restricted, or YouTube blocked the request.' },
      { status: 502 }
    );
  }
}

function streamMp4(
  url: string,
  info: ytdl.videoInfo,
  title: string,
  itag: number | null
): Response {
  // Pick a muxed (audio+video) mp4 format. If a specific itag was requested and
  // is valid+muxed, use it; otherwise fall back to the highest muxed quality.
  let chosen = itag
    ? info.formats.find(
        (f) => f.itag === itag && f.hasAudio && f.hasVideo && f.container === 'mp4'
      )
    : undefined;

  if (!chosen) {
    chosen = ytdl.chooseFormat(info.formats, {
      quality: 'highest',
      filter: 'audioandvideo',
    });
  }

  const stream = ytdl.downloadFromInfo(info, { format: chosen });
  return nodeStreamToResponse(stream, {
    'Content-Type': 'video/mp4',
    'Content-Disposition': contentDisposition(safeFilename(title, 'mp4')),
  });
}

function streamMp3(url: string, info: ytdl.videoInfo, title: string): Response {
  if (!ffmpegPath) {
    return NextResponse.json({ error: 'Audio conversion is unavailable.' }, { status: 500 });
  }
  ffmpeg.setFfmpegPath(ffmpegPath);

  const audio = ytdl.downloadFromInfo(info, { quality: 'highestaudio', filter: 'audioonly' });
  const output = new PassThrough();

  ffmpeg(audio)
    .audioBitrate(192)
    .format('mp3')
    .on('error', (e) => {
      console.error('ffmpeg error:', e.message);
      output.destroy(e);
    })
    .pipe(output, { end: true });

  // Surface upstream download errors onto the output stream too.
  audio.on('error', (e) => {
    console.error('audio stream error:', (e as Error).message);
    output.destroy(e as Error);
  });

  return nodeStreamToResponse(output, {
    'Content-Type': 'audio/mpeg',
    'Content-Disposition': contentDisposition(safeFilename(title, 'mp3')),
  });
}

function nodeStreamToResponse(stream: Readable, headers: Record<string, string>): Response {
  const webStream = Readable.toWeb(stream) as unknown as ReadableStream<Uint8Array>;
  return new Response(webStream, {
    status: 200,
    headers: {
      ...headers,
      'Cache-Control': 'no-store',
    },
  });
}
