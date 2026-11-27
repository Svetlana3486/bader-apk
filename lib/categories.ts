import type { CategoryId, CategoryOverride } from "./types";

export interface CategoryMeta {
  id: CategoryId;
  name: string;
  short: string;
  emoji: string;
  /** أيقونة ثلاثية الأبعاد (Microsoft Fluent Emoji — MIT) */
  icon: string;
  description: string;
  from: string;
  to: string;
  glow: string;
}

export interface RandomCategoryMeta extends Omit<CategoryMeta, "id"> {
  id: "random";
}

export const CATEGORIES: CategoryMeta[] = [
  {
    id: "love",
    name: "الحب والرومانسية",
    short: "حب",
    emoji: "❤️",
    icon: "/icons/love.png",
    description: "أسئلة تلمس القلب وتكشف المشاعر",
    from: "#ff2d75",
    to: "#ff7a9c",
    glow: "rgba(255, 45, 117, .5)",
  },
  {
    id: "friends",
    name: "الأصدقاء",
    short: "أصدقاء",
    emoji: "👥",
    icon: "/icons/friends.png",
    description: "أسرار وسوالف عن الشلة والأصحاب",
    from: "#22d3ee",
    to: "#3b82f6",
    glow: "rgba(34, 211, 238, .45)",
  },
  {
    id: "truth",
    name: "الصراحة والجرأة",
    short: "صراحة",
    emoji: "🔥",
    icon: "/icons/truth.png",
    description: "صراحة بلا فلاتر… على مسؤوليتك",
    from: "#ff5a1f",
    to: "#ffb020",
    glow: "rgba(255, 90, 31, .5)",
  },
  {
    id: "funny",
    name: "الضحك والمواقف",
    short: "ضحك",
    emoji: "😂",
    icon: "/icons/funny.png",
    description: "مواقف تكسر الجو وتفكّ الضحك",
    from: "#facc15",
    to: "#fb923c",
    glow: "rgba(250, 204, 21, .45)",
  },
  {
    id: "embarrassment",
    name: "الإحراج",
    short: "إحراج",
    emoji: "💀",
    icon: "/icons/embarrassment.png",
    description: "مواقف ترفع حرارة الوجه",
    from: "#f472b6",
    to: "#a855f7",
    glow: "rgba(244, 114, 182, .45)",
  },
  {
    id: "mind",
    name: "الذكاء والتفكير",
    short: "ذكاء",
    emoji: "🧠",
    icon: "/icons/mind.png",
    description: "ألغاز وأسئلة تخلي المخ يشتغل",
    from: "#38bdf8",
    to: "#8b5cf6",
    glow: "rgba(56, 189, 248, .45)",
  },
  {
    id: "challenges",
    name: "التحديات",
    short: "تحديات",
    emoji: "⚡",
    icon: "/icons/challenges.png",
    description: "تحديات فعلية… نفّذها أو خذ عقوبة",
    from: "#fde047",
    to: "#ef4444",
    glow: "rgba(239, 68, 68, .5)",
  },
  {
    id: "exes",
    name: "العلاقات السابقة",
    short: "سابقة",
    emoji: "💔",
    icon: "/icons/exes.png",
    description: "ذكريات وقصص من الماضي العاطفي",
    from: "#e11d48",
    to: "#7c3aed",
    glow: "rgba(225, 29, 72, .45)",
  },
  {
    id: "wyr",
    name: "لو خيروك",
    short: "لو خيروك",
    emoji: "🎭",
    icon: "/icons/wyr.png",
    description: "خيارين أحلاهما مُرّ… اختر واحد",
    from: "#2dd4bf",
    to: "#a3e635",
    glow: "rgba(45, 212, 191, .45)",
  },
  {
    id: "relations",
    name: "علاقات ومشاعر",
    short: "علاقات",
    emoji: "💬",
    icon: "/icons/relations.png",
    description: "نقاشات عن الحب والارتباط",
    from: "#c084fc",
    to: "#f472b6",
    glow: "rgba(192, 132, 252, .4)",
  },
];

export const CATEGORY_MAP: Record<CategoryId, CategoryMeta> = CATEGORIES.reduce(
  (acc, category) => {
    acc[category.id] = category;
    return acc;
  },
  {} as Record<CategoryId, CategoryMeta>,
);

export const LEVELS: Record<number, { label: string; short: string; color: string }> = {
  1: { label: "جرأة خفيفة", short: "خفيف", color: "#30d158" },
  2: { label: "جرأة متوسطة", short: "متوسط", color: "#ffd60a" },
  3: { label: "جرأة عالية", short: "جريء", color: "#ff3b30" },
};

export const RANDOM_META: RandomCategoryMeta = {
  id: "random",
  name: "أسئلة عشوائية",
  short: "عشوائي",
  emoji: "🎲",
  icon: "/icons/random.png",
  description: "خلّها على الحظ من جميع الأقسام",
  from: "#a855f7",
  to: "#f6c453",
  glow: "rgba(168, 85, 247, .5)",
};

export function getCategory(id: CategoryId | "random"): CategoryMeta | RandomCategoryMeta {
  if (id === "random") return RANDOM_META;
  return CATEGORY_MAP[id] ?? RANDOM_META;
}

/** دمج تخصيصات لوحة الإدارة (الاسم/الوصف/الأيقونة) مع التعريف الأساسي */
export function applyCategoryOverrides(
  overrides: Partial<Record<CategoryId, CategoryOverride>>,
): Array<CategoryMeta & { enabled: boolean }> {
  return CATEGORIES.map((category) => {
    const override = overrides[category.id];
    return {
      ...category,
      name: override?.name?.trim() || category.name,
      description: override?.description?.trim() || category.description,
      emoji: override?.emoji?.trim() || category.emoji,
      // إذا غيّر المشرف الأيقونة نعرض الرمز الذي اختاره بدل الصورة
      icon: override?.emoji?.trim() && override.emoji.trim() !== category.emoji ? "" : category.icon,
      enabled: override?.enabled !== false,
    };
  });
}
