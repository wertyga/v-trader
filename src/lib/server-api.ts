import 'server-only';

/**
 * Server Components call the NestJS API over loopback: both run in the same
 * process, so this never leaves the machine.
 */
export async function serverApi<T>(path: string): Promise<{ status: number; data: T | null }> {
  const res = await fetch(`http://127.0.0.1:${process.env.PORT ?? 3000}/api${path}`, { cache: 'no-store' });
  return { status: res.status, data: res.ok ? ((await res.json()) as T) : null };
}
