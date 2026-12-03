import { useLayoutEffect, useRef } from "react";
/** Measures only the local notification slot; no Spectra changes or global styles. */
export function useEditFeedbackSpace(active: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const toast = ref.current, surface = toast?.closest<HTMLElement>(".edit-feedback-surface");
    if (!active || !toast || !surface) return;
    const measure = () => surface.style.setProperty("--edit-feedback-height", `${toast.getBoundingClientRect().height}px`);
    measure(); const observer = new ResizeObserver(measure); observer.observe(toast);
    return () => { observer.disconnect(); surface.style.removeProperty("--edit-feedback-height"); };
  }, [active]);
  return ref;
}
