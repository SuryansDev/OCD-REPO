/** Loads can overtake each other, and an action can change a list while an older copy of it is still on its way. */
export function createLoadOrder() {
  let started = 0;
  let shown = 0;
  let changes = 0;
  return {
    /** Call it before loading. The result says what to do with the answer. */
    start() {
      const mine = ++started;
      const seen = changes;
      return {
        /** Something newer is on screen already. */
        isOld: () => mine < shown,
        /** `again`: it was read before something changed here, so it has to be loaded once more. */
        arrive(): 'show' | 'drop' | 'again' {
          if (mine < shown) return 'drop';
          if (seen !== changes) return 'again';
          shown = mine;
          return 'show';
        },
      };
    },
    changed() {
      changes++;
    },
  };
}

/** Which rows wait for the server. Several can wait at once, and a second click on the same one does nothing. */
export function createBusyIds<T>(onChange: (busy: ReadonlySet<T>) => void) {
  const busy = new Set<T>();
  return async (id: T, action: () => Promise<void>) => {
    if (busy.has(id)) return;
    busy.add(id);
    onChange(new Set(busy));
    try {
      await action();
    } finally {
      busy.delete(id);
      onChange(new Set(busy));
    }
  };
}

/**
 * Saves a switch that can be pressed faster than the server answers: one at a time, and the last press wins.
 * `save` returns what went wrong, if anything. `onFail` gets the value that is really stored.
 */
export function createSwitchSaver<T>(save: (value: T) => Promise<string | null>, onFail: (stored: T, message: string) => void) {
  let next: { value: T } | null = null;
  let saving = false;
  return async (value: T, before: T) => {
    next = { value };
    if (saving) return;
    saving = true;
    let stored = before;
    while (next) {
      const wanted: { value: T } = next;
      next = null;
      const error = await save(wanted.value).catch(() => 'Could not reach the server. Please try again.');
      if (!error) stored = wanted.value;
      else if (!next) onFail(stored, error);
    }
    saving = false;
  };
}
