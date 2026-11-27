import Link from "next/link";
import { cn } from "@/lib/utils";

/** شعار تحديات بدر */
export function Logo({
  size = "md",
  withText = true,
  className,
}: {
  size?: "sm" | "md" | "lg" | "header";
  withText?: boolean;
  className?: string;
}) {
  // header: ضعف الحجم السابق على الكمبيوتر حتى يكون واضحًا في البث
  const mark =
    size === "header"
      ? "brand-logo-header"
      : size === "lg"
        ? "h-28 w-28"
        : size === "sm"
          ? "h-11 w-11"
          : "h-14 w-14";
  const title =
    size === "header" ? "brand-title-header" : size === "lg" ? "text-4xl" : size === "sm" ? "text-xl" : "text-2xl";
  const sub =
    size === "header"
      ? "brand-sub-header mt-1.5 tracking-[0.25em] lg:mt-2 lg:tracking-[0.28em]"
      : "mt-1 text-[11px] tracking-[0.3em]";

  return (
    <Link href="/" className={cn("group flex items-center gap-3", className)} aria-label="تحديات بدر">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo.webp"
        alt="تحديات بدر"
        className={cn(
          "logo-mark shrink-0 rounded-full object-contain transition-transform duration-300 group-hover:scale-105",
          mark,
        )}
      />
      {withText ? (
        <span className="flex flex-col items-start leading-none">
          <span className={cn("brand-title gold-text", title)}>تحديات بدر</span>
          <span className={cn("hidden whitespace-nowrap font-bold text-[#d4af37]/80 sm:block", sub)}>
            BADER CHALLENGES
          </span>
        </span>
      ) : null}
    </Link>
  );
}
