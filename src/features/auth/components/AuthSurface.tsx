import type { ReactNode } from "react";
import "../login.css";

/** Existing authentication defaults remain dark; isolated invitation previews may select a theme. */
export function AuthSurface({ recovery = false, children, theme="dark", className="" }: { recovery?: boolean; children: ReactNode; theme?:"light"|"dark";className?:string }) {
  return <main className={`login-page${recovery ? " login-page--recovery" : ""}${className?" "+className:""}`} data-theme={theme}>{children}</main>;
}
