import type { CSSProperties, ReactNode } from "react";
import { vipBannerUrl, vipOf, type VipInfo } from "@/lib/vip";
import { cn } from "@/lib/utils";

/** اسم المشارك: عادي، أو بشكل المميزين (تاج + ذهبي لامع + شارة DEV) */
export function VipName({ name, ids = [], className, badge = true }: { name: string; ids?: Array<string | null | undefined>; className?: string; badge?: boolean }) {
  const vip = vipOf(...ids, name);
  if (!vip) return <span className={className}>{name}</span>;
  return (
    <span className={cn("inline-flex min-w-0 max-w-full items-center gap-1.5", className)}>
      <span className={cn("vip-crown shrink-0", vip.theme === "red" && "vip-red")} aria-hidden>
        👑
      </span>
      <span className={cn("vip-name truncate", vip.theme === "red" && "vip-red")}>{name}</span>
      {badge ? <span className={cn("vip-badge shrink-0", vip.theme === "red" && "vip-red")}>⚡ {vip.badge}</span> : null}
    </span>
  );
}

/** الكلاس والستايل لمربع المشارك المميز (إطار متحرك + بنر ورا الاسم) */
export function vipBox(vip: VipInfo | null): { className: string; style?: CSSProperties } {
  if (!vip) return { className: "" };
  // كل عضو له بنره ومقاسه
  const url = vipBannerUrl(vip);
  return {
    className: vip.theme === "red" ? "vip-box vip-box-red" : "vip-box",
    style: {
      ["--vip-banner" as string]: url ? `url("${url}")` : "none",
      ["--vip-size" as string]: vip.bannerFit ? "cover" : `${vip.bannerZoom}% auto`,
      ["--vip-pos" as string]: `${vip.bannerX}% ${vip.bannerY}%`,
      ["--vip-dim" as string]: String(vip.bannerDim / 100),
    } as CSSProperties,
  };
}

/** غلاف جاهز: يحط مربع المميز حول أي محتوى */
export function VipFrame({ ids, name, className, children }: { ids: Array<string | null | undefined>; name: string; className?: string; children: ReactNode }) {
  const box = vipBox(vipOf(...ids, name));
  return (
    <div className={cn(className, box.className)} style={box.style}>
      {children}
    </div>
  );
}
