'use client';

import Link from 'next/link';
import { useCurrentUser } from '@/lib/use-current-user';

export function TopBar({ overlay = false }: { overlay?: boolean }) {
  const { user, loading, logout } = useCurrentUser();

  return (
    <header
      className={`z-20 flex items-center justify-between px-4 py-3 text-sm ${
        overlay
          ? 'pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/70 to-transparent'
          : 'border-b border-neutral-800'
      }`}
    >
      <Link href="/" className="pointer-events-auto font-semibold tracking-tight">
        Video Trader
      </Link>
      <nav className="pointer-events-auto flex items-center gap-4">
        {!loading && user?.role === 'seller' && <Link href="/seller">Dashboard</Link>}
        {!loading && user && (
          <button type="button" onClick={() => void logout()} className="text-neutral-300 hover:text-white">
            Log out
          </button>
        )}
        {!loading && !user && (
          <>
            <Link href="/login">Log in</Link>
            <Link href="/register" className="rounded-full bg-white px-3 py-1 font-medium text-black">
              Sign up
            </Link>
          </>
        )}
      </nav>
    </header>
  );
}
