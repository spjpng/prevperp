# YT Downloader (MP4 & MP3)

A simple, secure YouTube downloader built with **Next.js (App Router)** and
deployable on **Vercel**. Paste a YouTube URL, then download the video as **MP4**
or extract the audio as **MP3**.

## Features

- 🎬 Download videos as MP4 (best available muxed quality, up to ~720p)
- 🎵 Extract audio as MP3 (192 kbps, transcoded with ffmpeg)
- 🔒 Security-first: strict URL allow-listing, no shell injection, security headers, basic rate limiting
- ⚡ Streams directly to the browser — no temp files written to disk

## Local development

```bash
npm install
npm run dev
# open http://localhost:3000
```

## Deploy to Vercel

1. Push this repo to GitHub.
2. Import the project in Vercel (it auto-detects Next.js).
3. Deploy. `vercel.json` already raises the download function's `maxDuration` to 60s
   and memory to 1 GB.

## ⚠️ Important caveat: YouTube blocks datacenter IPs

YouTube actively blocks requests coming from cloud/datacenter IP ranges — which is
exactly what Vercel functions use. As a result, downloads will work reliably when
running **locally**, but on Vercel you will frequently see errors like *"Sign in to
confirm you're not a bot"* or HTTP 403. **This is a platform limitation, not a bug
in this code.**

Mitigations (advanced, optional):

- **Cookies**: Pass authenticated YouTube cookies to `ytdl-core` via an `agent`
  (`ytdl.createAgent([...cookies])`). Store them in an environment variable, never
  commit them.
- **Proxy**: Route requests through a residential proxy.
- **Self-host** on a residential/VPS IP instead of serverless.

See the [@distube/ytdl-core docs](https://github.com/distubejs/ytdl-core) for details.

## Security notes

- **Input validation** (`lib/youtube.ts`): only an allow-list of YouTube hostnames
  and strictly-shaped 11-character video IDs are accepted. The canonical URL passed
  to `ytdl-core` is constructed by us — raw user input never reaches a network call,
  which prevents SSRF and open-redirect abuse.
- **No command injection**: ffmpeg is invoked through `fluent-ffmpeg` with the
  bundled `ffmpeg-static` binary and a stream input — no user input is ever placed
  on a shell command line.
- **Safe headers**: `Content-Disposition` filenames are sanitised (ASCII fallback +
  RFC 5987 UTF-8 variant). Security headers (CSP, HSTS, X-Frame-Options, etc.) are
  set in `next.config.js`.
- **Rate limiting** (`lib/ratelimit.ts`): a cheap in-memory throttle. For production
  use a shared store (Upstash Redis / `@vercel/kv`) since serverless instances don't
  share memory.
- **No data leakage**: internal errors are logged server-side; clients get generic
  messages.

## Legal

This tool is for **personal use only**. Downloading copyrighted content without
permission may violate YouTube's Terms of Service and applicable copyright law. Only
download content you own or are authorized to download. You are responsible for how
you use this software.

## Project structure

```
app/
  page.tsx              UI
  layout.tsx            HTML shell + metadata
  globals.css           styles
  api/info/route.ts     fetch video metadata + available MP4 qualities
  api/download/route.ts stream MP4 / transcode + stream MP3
lib/
  youtube.ts            URL validation + filename helpers (security core)
  ratelimit.ts          in-memory rate limiter
next.config.js          security headers + external package config
vercel.json             function duration/memory limits
```
