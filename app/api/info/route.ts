import { NextRequest, NextResponse } from 'next/server';
import ytdl from '@distube/ytdl-core';
import { parseYouTubeUrl } from '@/lib/youtube';
import { rateLimit, clientKey } from '@/lib/ratelimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function GET(req: NextRequest) {
  const limit = rateLimit(clientKey(req));
  if (!limit.ok) {
    return NextResponse.json(
      { error: 'Too many requests. Please slow down.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } }
    );
  }

  const parsed = parseYouTubeUrl(req.nextUrl.searchParams.get('url'));
  if (!parsed) {
    return NextResponse.json({ error: 'Please enter a valid YouTube URL.' }, { status: 400 });
  }

  try {
    const info = await ytdl.getInfo(parsed.canonicalUrl);
    const d = info.videoDetails;

    // Combined (muxed) MP4 formats — these have both audio and video and can be
    // downloaded directly without server-side merging. Typically up to 720p.
    const muxed = ytdl
      .filterFormats(info.formats, 'audioandvideo')
      .filter((f) => f.container === 'mp4' && f.qualityLabel)
      .map((f) => ({
        itag: f.itag,
        qualityLabel: f.qualityLabel,
        height: f.height ?? 0,
      }))
      // de-duplicate by quality label, keep highest height
      .reduce<{ itag: number; qualityLabel: string; height: number }[]>((acc, cur) => {
        const existing = acc.find((x) => x.qualityLabel === cur.qualityLabel);
        if (!existing) acc.push(cur);
        return acc;
      }, [])
      .sort((a, b) => b.height - a.height);

    const thumbnails = d.thumbnails || [];
    const thumbnail = thumbnails.length ? thumbnails[thumbnails.length - 1].url : null;

    return NextResponse.json({
      id: parsed.id,
      title: d.title,
      author: d.author?.name ?? null,
      lengthSeconds: Number(d.lengthSeconds) || 0,
      thumbnail,
      isLive: Boolean(d.isLiveContent),
      mp4Formats: muxed,
    });
  } catch (err) {
    // Never leak internal error details to the client.
    console.error('info error:', err);
    return NextResponse.json(
      { error: 'Could not fetch video info. The video may be private, age-restricted, or YouTube blocked the request.' },
      { status: 502 }
    );
  }
}
