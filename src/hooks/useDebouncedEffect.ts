import { type DependencyList, useEffect } from "react";

export function useDebouncedEffect(
  effect: () => void | (() => void),
  deps: DependencyList,
  delayMs: number,
  enabled = true,
) {
  useEffect(() => {
    if (!enabled) return;
    let cleanup: void | (() => void);
    const timer = window.setTimeout(() => {
      cleanup = effect();
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
      cleanup?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, delayMs, enabled]);
}
