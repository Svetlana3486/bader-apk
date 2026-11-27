"use client";

import type { LiveStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export const LIVE_STATUS_TEXT: Record<LiveStatus["status"], string> = {
  idle: "غير متصل",
  connecting: "جاري الاتصال…",
  connected: "متصل بالبث",
  reconnecting: "إعادة الاتصال…",
  error: "فشل الاتصال",
  ended: "انتهى البث",
};

export function LiveStatusBadge({ live, large = false }: { live: LiveStatus; large?: boolean }) {
  const tone =
    live.status === "connected"
      ? "live-badge-on"
      : live.status === "connecting" || live.status === "reconnecting"
        ? "live-badge-wait"
        : live.status === "error"
          ? "live-badge-error"
          : "live-badge-off";
  return (
    <span className={cn("live-badge", tone, large && "live-badge-lg")}>
      <span className="live-dot" />
      {live.status === "connected" ? (live.simulated ? "محاكاة LIVE" : "LIVE") : LIVE_STATUS_TEXT[live.status]}
    </span>
  );
}
