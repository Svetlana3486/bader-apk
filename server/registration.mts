/**
 * منطق مطابقة كلمة التسجيل مع دعم الكتابة العربية بأشكالها المختلفة:
 * إزالة التشكيل والتطويل، توحيد الألف والياء، وتجاهل الرموز التعبيرية.
 */

const DIACRITICS = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g;
const INVISIBLE = /[​-‏‪-‮⁦-⁩﻿]/g;

export function normalizeText(value: string): string {
  return value
    .normalize("NFKC")
    .replace(INVISIBLE, "")
    .replace(DIACRITICS, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    // الأرقام العربية (5) والفارسية (5) تعامل مثل 5
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .toLowerCase()
    .trim();
}

function tokens(value: string): string[] {
  return normalizeText(value)
    .split(/[^\p{L}\p{N}_]+/u)
    .filter(Boolean);
}

export function matchesKeyword(comment: string, keyword: string, mode: "word" | "exact"): boolean {
  // أكثر من كلمة تسجيل مفصولة بفاصلة: يكفي تطابق واحدة
  const options = keyword.split(/[,،]+/).map((item) => item.trim()).filter(Boolean);
  if (options.length > 1) return options.some((option) => matchesKeyword(comment, option, mode));
  const keyTokens = tokens(keyword);
  if (!keyTokens.length) return false;
  const commentTokens = tokens(comment);
  if (!commentTokens.length) return false;

  if (mode === "exact") {
    return commentTokens.join(" ") === keyTokens.join(" ");
  }

  // الكلمة (أو العبارة) موجودة ككلمة مستقلة، مع قبول «ال» التعريف قبلها
  const stripAl = (token: string) => (token.startsWith("ال") && token.length > 3 ? token.slice(2) : token);
  const normalizedComment = commentTokens.map(stripAl);
  const normalizedKey = keyTokens.map(stripAl);
  for (let i = 0; i <= normalizedComment.length - normalizedKey.length; i += 1) {
    if (normalizedKey.every((token, offset) => normalizedComment[i + offset] === token)) return true;
  }
  return false;
}

/** تنظيف الاسم الظاهر القادم من TikTok */
export function cleanNickname(value: string, fallback: string): string {
  const clean = value
    .replace(INVISIBLE, "")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);
  return clean || fallback;
}

export function cleanUniqueId(value: string): string | null {
  const clean = value.trim().replace(/^@/, "");
  return /^[A-Za-z0-9._]{1,40}$/.test(clean) ? clean : null;
}
