/**
 * ثوابت مشتركة بين الواجهة والخادم.
 * هذا الملف يجب ألا يستورد أي شيء حتى يمكن تشغيله مباشرة في Node.
 */

export const CATEGORY_IDS = [
  "love",
  "friends",
  "truth",
  "funny",
  "embarrassment",
  "mind",
  "challenges",
  "exes",
  "wyr",
  "relations",
] as const;

/** حساب TikTok الافتراضي للبث */
export const DEFAULT_LIVE_URL = "https://www.tiktok.com/@ba.d90/live";

/** يمكن وضع أكثر من كلمة مفصولة بفاصلة */
export const DEFAULT_KEYWORD = "1";

export function splitKeywords(value: string): string[] {
  return value
    .split(/[,،]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

/** الكلمة الأولى (تُستخدم في الأمثلة والمحاكاة) */
export function primaryKeyword(value: string): string {
  return splitKeywords(value)[0] ?? value.trim();
}

/** للعرض: دخول أو ادخل */
export function keywordLabel(value: string): string {
  return splitKeywords(value).join(" أو ");
}

/** عقوبات الدفعة الثانية — تنضاف تلقائيًا للقائمة المحفوظة مرة وحدة */
export const PENALTIES_V2 = [
  "خل الجمهور يكتب لك كلمة وقلها بعد كل جملة لين الدور الجاي 🗣️",
  "تكلم بصوت هامس لين الدور الجاي 🤫",
  "امدح الشخص اللي اختارك بالعجلة لمدة 20 ثانية 🌟",
  "قل «أنا أحلى واحد بالبث» بثقة ثلاث مرات 😎",
  "خل الجمهور يختار لك وضعية وجه وثبت عليها 30 ثانية 😜",
  "اعترف بأغرب شيء تسويه لحالك 🙈",
  "غنّ أغنية أطفال كاملة بحماس 🎶",
  "سوّ 15 قرفصاء على الكاميرا 🏋️",
  "قلّد مذيع رياضي يعلق على آخر شيء صار بالبث ⚽",
  "تكلم بلهجة غير لهجتك لين الدور الجاي 🌍",
];

export const DEFAULT_PENALTIES = [
  "قل نكتة تضحّك الجميع خلال 30 ثانية 😂",
  "غنِّ مقطعًا من أغنية يختارها الجمهور 🎤",
  "قلّد صوت حيوان يختاره المشاهدون 🐒",
  "تكلّم بلهجة مختلفة لمدة دقيقة كاملة 🗣️",
  "امدح ثلاثة مشاركين بأسمائهم 🌟",
  "اكتب في التعليقات: «أنا خسرت التحدي» 😅",
  "اعمل رقصة قصيرة لمدة 10 ثوانٍ 💃",
  "قل أبجدية الحروف بالعكس… حاول على الأقل 🔤",
  "جاوب على سؤالين بدل سؤال واحد في دورك القادم ⚡",
  "خلّي المشاهدين يختارون لك لقبًا لبقية البث 🏷️",
  "قل «بدر أسطورة التحديات» بحماس ثلاث مرات 🔥",
  "اعترف بأغرب عادة عندك 🙈",
  ...PENALTIES_V2,
];

/** نطاقات الصور المسموح بجلبها من TikTok (حماية من SSRF) */
export const AVATAR_HOST_SUFFIXES = [
  ".tiktokcdn.com",
  ".tiktokcdn-us.com",
  ".tiktokcdn-eu.com",
  ".tiktokv.com",
  ".ibyteimg.com",
  ".byteimg.com",
  ".muscdn.com",
];
