import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'YT Downloader — MP4 & MP3',
  description: 'Download YouTube videos as MP4 or MP3.',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
