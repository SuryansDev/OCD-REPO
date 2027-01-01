/**
 * Runs one hook without a page: just enough of React for state, refs and effects with their dependencies.
 * Use it with `vi.mock('react', async () => (await import('./hooks')).react)`.
 */
type Slot = { value?: any; deps?: unknown[]; cleanup?: (() => void) | void };

let slots: Slot[] = [];
let at = 0;
let dirty = false;
let effects: (() => void)[] = [];

const slot = (first: () => Slot) => (slots[at] ??= first(), slots[at++]);
const changed = (a: unknown[] | undefined, b: unknown[] | undefined) => !a || !b || a.length !== b.length || a.some((x, i) => !Object.is(x, b[i]));
const memo = (make: () => any, deps?: unknown[]) => {
  const mine = slot(() => ({}));
  if (changed(mine.deps, deps)) Object.assign(mine, { value: make(), deps });
  return mine.value;
};

export const react = {
  useRef: (value: any) => slot(() => ({ value: { current: value } })).value,
  useState(initial: any) {
    const mine = slot(() => ({ value: typeof initial === 'function' ? initial() : initial }));
    const set = (next: any) => {
      const value = typeof next === 'function' ? next(mine.value) : next;
      if (!Object.is(value, mine.value)) dirty = true;
      mine.value = value;
    };
    return [mine.value, set];
  },
  useMemo: memo,
  useCallback: (run: any, deps?: unknown[]) => memo(() => run, deps),
  useEffect(run: () => (() => void) | void, deps?: unknown[]) {
    const mine = slot(() => ({}));
    if (!changed(mine.deps, deps)) return;
    mine.deps = deps;
    effects.push(() => {
      mine.cleanup?.();
      mine.cleanup = run();
    });
  },
};

/** `render` calls the hook. What it returns is up to date after each `update`. */
export function mount<T>(render: () => T) {
  slots = [];
  let result: T;
  const update = (next: () => T = render) => {
    render = next;
    do {
      dirty = false;
      at = 0;
      effects = [];
      result = render();
      effects.forEach((run) => run());
    } while (dirty);
    return result;
  };
  update();
  return { update, unmount: () => slots.forEach((each) => each.cleanup?.()) };
}
