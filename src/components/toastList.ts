import type { ToastItem } from './Toast';

const MOST_AT_ONCE = 4;

/** The newest at the end. A toast with the id of one that is showing takes its place. */
export function addToast(toasts: ToastItem[], item: ToastItem): ToastItem[] {
  const showing = toasts.some((t) => t.id === item.id);
  return (showing ? toasts.map((t) => (t.id === item.id ? item : t)) : [...toasts, item]).slice(-MOST_AT_ONCE);
}

/** One timer per toast, so that a new, closed or paused one leaves the time of the others alone. */
export function createToastTimers(remove: (id: string) => void) {
  const running = new Map<ToastItem, ReturnType<typeof setTimeout>>();
  return (toasts: ToastItem[], pausedId: string | null) => {
    const timed = new Set(toasts.filter((t) => t.duration > 0 && t.id !== pausedId));
    running.forEach((timer, item) => {
      if (timed.has(item)) return;
      clearTimeout(timer);
      running.delete(item);
    });
    timed.forEach((item) => {
      if (!running.has(item)) running.set(item, setTimeout(() => remove(item.id), item.duration));
    });
  };
}
