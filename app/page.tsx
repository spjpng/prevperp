'use client';

import { useState } from 'react';

type Mp4Format = { itag: number; qualityLabel: string; height: number };
type Info = {
  id: string;
  title: string;
  author: string | null;
  lengthSeconds: number;
  thumbnail: string | null;
  isLive: boolean;
  mp4Formats: Mp4Format[];
};

function fmtDuration(s: number): string {
  if (!s) return '';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return `${h ? h + ':' : ''}${mm}:${String(sec).padStart(2, '0')}`;
}

export default function Home() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<Info | null>(null);

  async function handleFetch(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!url.trim()) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/info?url=${encodeURIComponent(url.trim())}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Something went wrong.');
      } else {
        setInfo(data);
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function dlHref(format: 'mp4' | 'mp3', itag?: number) {
    const p = new URLSearchParams({ url: url.trim(), format });
    if (itag) p.set('itag', String(itag));
    return `/api/download?${p.toString()}`;
  }

  return (
    <main className="wrap">
      <h1 className="title">
        YT <span>Downloader</span>
      </h1>
      <p className="subtitle">
        Paste a YouTube link to download it as MP4 (video) or MP3 (audio).
      </p>

      <div className="card">
        <form className="row" onSubmit={handleFetch}>
          <input
            type="text"
            inputMode="url"
            placeholder="https://www.youtube.com/watch?v=…"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            aria-label="YouTube URL"
          />
          <button className="primary" type="submit" disabled={loading || !url.trim()}>
            {loading ? <span className="spinner" /> : 'Fetch'}
          </button>
        </form>

        {error && <div className="error">{error}</div>}

        {info && (
          <div className="result">
            {info.thumbnail && (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="thumb" src={info.thumbnail} alt="" />
            )}
            <div className="meta">
              <h2>{info.title}</h2>
              <p>
                {info.author ? `${info.author} · ` : ''}
                {fmtDuration(info.lengthSeconds)}
              </p>

              <div className="section-label">Video (MP4)</div>
              <div className="downloads">
                {info.mp4Formats.length === 0 && (
                  <a className="dl" href={dlHref('mp4')}>
                    ⬇ Best available
                  </a>
                )}
                {info.mp4Formats.map((f) => (
                  <a key={f.itag} className="dl" href={dlHref('mp4', f.itag)}>
                    ⬇ {f.qualityLabel}
                  </a>
                ))}
              </div>

              <div className="section-label" style={{ marginTop: 14 }}>
                Audio (MP3)
              </div>
              <div className="downloads">
                <a className="dl mp3" href={dlHref('mp3')}>
                  ♪ MP3 (192 kbps)
                </a>
              </div>
            </div>
          </div>
        )}
      </div>

      <p className="foot">
        For personal use only. Downloading copyrighted content without permission may
        violate YouTube&apos;s Terms of Service and applicable law — only download videos
        you own or are authorized to download.
      </p>
    </main>
  );
}
