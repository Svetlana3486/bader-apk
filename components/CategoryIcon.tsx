import { cn } from "@/lib/utils";

/** أيقونة التصنيف: صورة ثلاثية الأبعاد، أو الرمز التعبيري إذا خصّصه المشرف */
export function CategoryIcon({ icon, emoji, className }: { icon?: string; emoji: string; className?: string }) {
  if (icon) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={icon} alt="" draggable={false} className={cn("object-contain drop-shadow-[0_8px_14px_rgba(0,0,0,0.55)]", className)} />;
  }
  return <span className={cn("grid place-items-center leading-none", className)}>{emoji}</span>;
}
