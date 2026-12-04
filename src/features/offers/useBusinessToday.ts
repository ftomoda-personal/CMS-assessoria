import { useEffect, useState } from "react";
import type { CalendarDate } from "./model";

/** Same calendar-day reference as publication validation; no Offer status derivation. */
export function businessToday(now = new Date()): CalendarDate {
  const parts = new Intl.DateTimeFormat("en", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  return ["year", "month", "day"].map(type => parts.find(part => part.type === type)?.value).join("-") as CalendarDate;
}
export function useBusinessToday() {
  const [today, setToday] = useState(() => businessToday());
  useEffect(() => {
    let midnight: ReturnType<typeof setTimeout>;
    const update = () => {
      const now = new Date();
      setToday(businessToday(now));
      clearTimeout(midnight);
      const parts = new Intl.DateTimeFormat("en", { timeZone: "America/Sao_Paulo", hourCycle: "h23", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(now);
      const part = (type: string) => Number(parts.find(value => value.type === type)?.value);
      const remaining = ((24 - part("hour")) * 3600 - part("minute") * 60 - part("second")) * 1000 - now.getMilliseconds();
      midnight = setTimeout(update, Math.max(1, remaining));
    };
    const timer = window.setInterval(update, 30_000);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    update();
    return () => { clearTimeout(midnight); window.clearInterval(timer); window.removeEventListener("focus", update); document.removeEventListener("visibilitychange", update); };
  }, []);
  return today;
}
