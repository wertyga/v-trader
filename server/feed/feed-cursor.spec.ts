import { describe, expect, it } from 'vitest';
import { decodeCursor, encodeCursor } from './feed-cursor.js';

describe('feed cursor', () => {
  it('round-trips', () => {
    const c = { createdAt: new Date('2026-12-13T10:00:00.123Z'), id: '5f0c2a52-8f5e-4a63-9a40-7f1c3b1f2e10' };
    expect(decodeCursor(encodeCursor(c))).toEqual(c);
  });

  it('rejects garbage', () => {
    expect(decodeCursor('not-a-cursor')).toBeNull();
    expect(decodeCursor(undefined)).toBeNull();
  });
});
