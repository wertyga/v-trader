import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Video Trader',
  description: 'Shoppable short videos',
};

export const viewport: Viewport = { themeColor: '#000000' };

// No web fonts: the system font stack from Tailwind keeps the app fully offline.
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-neutral-950 text-neutral-100 antialiased">{children}</body>
    </html>
  );
}
