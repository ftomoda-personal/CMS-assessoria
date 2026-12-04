import { useEffect, useRef } from "react";
import { Toast } from "@ftomoda/spectra-design-system";
import type { ToastProps } from "@ftomoda/spectra-design-system";

/** Only confirmed, simple success messages; critical notices stay persistent. */
export function SuccessToast({ notification, onDismiss, ...props }: Omit<ToastProps, "variant"> & { notification?: unknown }) {
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;
  const controller = useRef<{ pause(): void; resume(): void; cancel(): void } | null>(null);
  const hover = useRef(false), focus = useRef(false);
  useEffect(() => {
    let remaining = 5000, started = 0, timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;
    const pause = () => {
      if (timer === undefined) return;
      clearTimeout(timer); timer = undefined;
      remaining = Math.max(0, remaining - (performance.now() - started));
    };
    const resume = () => {
      if (cancelled || timer !== undefined || hover.current || focus.current) return;
      started = performance.now();
      timer = setTimeout(() => { timer = undefined; cancelled = true; dismiss.current?.(); }, remaining);
    };
    const cancel = () => { cancelled = true; pause(); };
    controller.current = { pause, resume, cancel };
    resume();
    return () => { cancel(); controller.current = null; };
  }, [notification, props.title, props.description]);
  return <Toast {...props} variant="success" onDismiss={() => { controller.current?.cancel(); dismiss.current?.(); }}
    onMouseEnter={() => { hover.current = true; controller.current?.pause(); }}
    onMouseLeave={() => { hover.current = false; controller.current?.resume(); }}
    onFocusCapture={() => { focus.current = true; controller.current?.pause(); }}
    onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) { focus.current = false; controller.current?.resume(); } }} />;
}
