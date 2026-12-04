import { useLayoutEffect, useRef } from "react";
import { useCmsData } from "../../../app/useCmsData";
import type { MutationSuccessNotice } from "./feedback";

// A notice can outlive a list unmount; ordinary navigation must not consume it twice.
const consumed = new WeakSet<MutationSuccessNotice>();
export function useConfirmedListScroll(section: "partners" | "offers") {
  const list = useRef<HTMLDivElement>(null);
  const { mutationNotice, status } = useCmsData();
  useLayoutEffect(() => {
    if (status !== "ready" || !list.current || mutationNotice?.listArrival !== section || consumed.has(mutationNotice)) return;
    consumed.add(mutationNotice);
    const reset = () => {
      if (!list.current) return;
      // Run after destination commit; cover actual scroll ancestors, not unrelated panels.
      for (let element = list.current.parentElement; element; element = element.parentElement) {
        if (/(auto|scroll)/.test(getComputedStyle(element).overflowY) && element.scrollHeight > element.clientHeight) element.scrollTo({ top: 0, behavior: "instant" });
      }
      window.scrollTo({ top: 0, behavior: "instant" });
    };
    reset();
    // Let route focus and browser scroll anchoring settle before the final position.
    const frame = requestAnimationFrame(reset);
    return () => cancelAnimationFrame(frame);
  }, [mutationNotice, section, status]);
  return list;
}
