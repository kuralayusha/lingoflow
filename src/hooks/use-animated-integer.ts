import { useEffect, useState } from "react";

function easeOutCubic(t: number): number {
  return 1 - (1 - t) ** 3;
}

/**
 * Smooth requestAnimationFrame transition to a target integer (dashboard metrics etc.).
 */
export function useAnimatedInteger(
  target: number,
  options?: { durationMs?: number; disabled?: boolean },
): number {
  const durationMs = options?.durationMs ?? 1500;
  const disabled = options?.disabled ?? false;
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (disabled) {
      setValue(target);
      return;
    }

    const startVal = value;
    let rafId = 0;
    const t0 = performance.now();

    const step = (now: number) => {
      const elapsed = now - t0;
      const t = Math.min(1, elapsed / durationMs);
      const next = Math.round(
        startVal + (target - startVal) * easeOutCubic(t),
      );
      setValue(next);
      if (t < 1) rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
    // value is intentionally not a dependency: restart only when target changes; startVal is the current render state.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- animation start depends only on target/disabled changes
  }, [target, disabled, durationMs]);

  return value;
}
