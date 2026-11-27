import type { VipMember } from "@/lib/types";

/**
 * أعضاء VIP: القائمة تجي من السيرفر (تنضاف وتتعدل من الإدارة).
 * يطلعون بتاج + اسم ذهبي لامع + شارة + بنر خاص في كل الموقع.
 */
export type VipInfo = VipMember;

let registry: VipMember[] = [];

/** المتجر يحدّث القائمة كل ما تغيرت في السيرفر */
export function setVipList(list: VipMember[] | undefined) {
  registry = list ?? [];
}

function clean(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase()
    .replace(/^@/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** يرجّع العضو إذا كان الحساب أو الاسم من أعضاء VIP */
export function vipOf(...keys: Array<string | null | undefined>): VipMember | null {
  const values = keys.filter((key): key is string => Boolean(key)).map(clean);
  if (!values.length || !registry.length) return null;
  return registry.find((vip) => vip.uniqueIds.some((id) => values.includes(clean(id))) || vip.names.some((name) => values.includes(clean(name)))) ?? null;
}

/** رابط صورة البنر للعضو (أو null) */
export function vipBannerUrl(vip: VipMember): string | null {
  return vip.bannerVersion ? `/api/vip/banner/${encodeURIComponent(vip.id)}?v=${vip.bannerVersion}` : null;
}
