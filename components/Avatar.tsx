"use client";

import { useState } from "react";
import { avatarGradient, cn, initials } from "@/lib/utils";

/**
 * صورة المشارك — تُحمّل من الخادم (/api/avatar/...) فقط،
 * مع بديل بالأحرف الأولى عند غياب الصورة أو فشل تحميلها.
 */
export function Avatar({
  id,
  name,
  src,
  className,
  ring = false,
}: {
  id: string;
  name: string;
  src?: string;
  className?: string;
  ring?: boolean;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const showImage = Boolean(src) && failed !== src;

  return (
    <span
      className={cn(
        "player-avatar relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br font-black text-white",
        avatarGradient(id),
        ring && "ring-2 ring-cyan-300/60 ring-offset-2 ring-offset-[#060504]",
        className,
      )}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setFailed(src ?? null)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span className="leading-none">{initials(name)}</span>
      )}
    </span>
  );
}
