import { describe, expect, it } from 'vitest';
import { localToUtc, parseCents, parseWholeNumber } from './input.ts';

describe('parseCents', () => {
  it('reads euros with at most two decimals as exact cents', () => {
    expect(parseCents('10')).toBe(1000);
    expect(parseCents('4.35')).toBe(435);
    expect(parseCents('0.5')).toBe(50);
    expect(parseCents(' 1.01 ')).toBe(101);
  });

  it('rejects anything else', () => {
    for (const text of ['', '1.234', '-1', '1,5', '1e3', '.5', 'ten']) expect(parseCents(text)).toBeNull();
  });
});

describe('parseWholeNumber', () => {
  it('reads digits only', () => {
    expect(parseWholeNumber('1000')).toBe(1000);
    for (const text of ['', '10.5', '-1', '1e3', '99999999999999999999']) expect(parseWholeNumber(text)).toBeNull();
  });
});

describe('localToUtc', () => {
  it('turns local time into UTC, and leaves an empty value for the server to reject', () => {
    expect(localToUtc('2026-12-05T18:00')).toBe(new Date(2026, 11, 5, 18, 0).toISOString());
    expect(localToUtc('')).toBe('');
  });
});
