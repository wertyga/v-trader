'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { api } from '@/lib/api';
import type { Role, User } from '@/lib/types';

const input = 'rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 outline-none focus:border-neutral-400';

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [role, setRole] = useState<Role>('seller');

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const body = Object.fromEntries(form) as Record<string, string>;
      const { user } = await api<{ user: User }>(`/auth/${mode}`, {
        method: 'POST',
        json: mode === 'register' ? { ...body, role } : body,
      });
      const next = params.get('next');
      router.replace(next?.startsWith('/') ? next : user.role === 'seller' ? '/seller' : '/');
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-6">
      <h1 className="text-2xl font-semibold">{mode === 'login' ? 'Log in' : 'Create an account'}</h1>
      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        {mode === 'register' && (
          <>
            <div className="grid grid-cols-2 gap-2">
              {(['seller', 'buyer'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRole(r)}
                  className={`rounded-lg border px-3 py-2 capitalize ${role === r ? 'border-white bg-white text-black' : 'border-neutral-700'}`}
                >
                  {r}
                </button>
              ))}
            </div>
            <input name="name" placeholder="Name" required className={input} />
          </>
        )}
        <input name="email" type="email" placeholder="Email" autoComplete="email" required className={input} />
        <input
          name="password"
          type="password"
          placeholder="Password"
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          minLength={mode === 'register' ? 8 : undefined}
          required
          className={input}
        />
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button disabled={busy} className="rounded-lg bg-white px-3 py-2 font-medium text-black disabled:opacity-50">
          {busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Sign up'}
        </button>
      </form>
      <p className="text-sm text-neutral-400">
        {mode === 'login' ? (
          <>
            No account?{' '}
            <Link href="/register" className="text-white underline">
              Sign up
            </Link>
          </>
        ) : (
          <>
            Have an account?{' '}
            <Link href="/login" className="text-white underline">
              Log in
            </Link>
          </>
        )}
      </p>
    </main>
  );
}
