import { expect, test } from 'vitest';
import { bidState, campaignState } from './states.ts';

const now = new Date('2026-12-03T12:00:00Z');
const later = new Date('2026-12-03T12:00:01Z');
const earlier = new Date('2026-12-03T11:59:59Z');

test('an open campaign is closing from its deadline until it is closed', () => {
  expect(campaignState('open', later, now)).toBe('open');
  expect(campaignState('open', now, now)).toBe('closing');
  expect(campaignState('open', earlier, now)).toBe('closing');
  expect(campaignState('closed', earlier, now)).toBe('closed');
  expect(campaignState('closing_failed', earlier, now)).toBe('closing_failed');
});

test('a bid shows its campaign state, or its result once closed', () => {
  expect(bidState('open', null)).toBe('open');
  expect(bidState('closing', null)).toBe('closing');
  expect(bidState('closing_failed', null)).toBe('closing_failed');
  expect(bidState('closed', 'won')).toBe('won');
  expect(bidState('closed', 'lost')).toBe('lost');
  expect(() => bidState('closed', null)).toThrow();
});
