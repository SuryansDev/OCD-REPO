import { useEffect, useLayoutEffect } from 'react';

/** Runs before the first paint in the browser, without React's warning on the server. */
export const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
