import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ToastItem } from '@/components/Toast';
import { addToast, createToastTimers } from '@/components/toastList';

const item = (id: string, duration = 4000): ToastItem => ({ id, title: id, type: 'info', duration, createdAt: 0 });

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('gives every toast its own time, whatever the others do', () => {
  const closed: string[] = [];
  const run = createToastTimers((id) => closed.push(id));
  const [a, b] = [item('a'), item('b')];
  run([a], null);
  vi.advanceTimersByTime(3000);
  run([a, b], null);
  vi.advanceTimersByTime(500);
  run([a, b], 'b');
  vi.advanceTimersByTime(500);
  expect(closed).toEqual(['a']);
  run([b], 'b');
  vi.advanceTimersByTime(60_000);
  expect(closed).toEqual(['a']);
  run([b], null);
  vi.advanceTimersByTime(4000);
  expect(closed).toEqual(['a', 'b']);
});

it('keeps one without a time until it is closed, and stops with the page', () => {
  const closed: string[] = [];
  const run = createToastTimers((id) => closed.push(id));
  run([item('a', 0), item('b')], null);
  run([], null);
  vi.advanceTimersByTime(60_000);
  expect(closed).toEqual([]);
});

it('replaces a toast with the same id and shows four at most', () => {
  const list = ['a', 'b', 'c', 'd'].map((id) => item(id));
  const again = { ...item('b'), title: 'new' };
  expect(addToast(list, again).map((t) => t.title)).toEqual(['a', 'new', 'c', 'd']);
  expect(addToast(list, item('e')).map((t) => t.id)).toEqual(['b', 'c', 'd', 'e']);
});
