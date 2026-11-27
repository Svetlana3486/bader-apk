"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useGame } from "@/lib/store";
import type { LiveComment, LiveEngagement, MiniGameId } from "@/lib/types";

/* ───── تعريف الألعاب ───── */

export interface MiniGameMeta {
  id: MiniGameId;
  name: string;
  emoji: string;
  icon: string;
  tagline: string;
  description: string;
  mode: "players" | "chat" | "mixed";
  from: string;
  to: string;
  /** لعبة ثلاثية الأبعاد */
  three?: boolean;
}

export const MINI_GAMES: MiniGameMeta[] = [
  {
    id: "race3d",
    name: "سباق الفرسان",
    emoji: "🏁",
    icon: "/icons/challenges.png",
    tagline: "كل تعليق خطوة — والهدايا تيربو",
    description: "اكتب 5 وادخل السباق بجملك. التعليقات تقدمك، اللايكات تسرعك، والهدايا تيربو. احذر الحفر!",
    mode: "chat",
    from: "#f59e0b",
    to: "#7c2d12",
    three: true,
  },
  {
    id: "island",
    name: "جزيرة النجاة",
    emoji: "🏝️",
    icon: "/icons/challenges.png",
    tagline: "آخر واحد يضل حي يفوز",
    description: "اكتب 5 وانزل الجزيرة. كل جولة اختار منطقة (1 - 4) قبل ما تجي الموجة أو البركان أو النيزك!",
    mode: "chat",
    from: "#0ea5e9",
    to: "#0c4a6e",
    three: true,
  },
  {
    id: "tiles",
    name: "سقوط البلاطات",
    emoji: "🧱",
    icon: "/icons/challenges.png",
    tagline: "اختر اللون الصح وانجُ",
    description: "بلاطات ملونة طايرة بالسما — اكتب اللون عشان تنط عليه، والبلاطات الغلط تطيح باللي فوقها!",
    mode: "chat",
    from: "#ec4899",
    to: "#581c87",
    three: true,
  },
  {
    id: "arena",
    name: "ساحة الأبطال",
    emoji: "⚔️",
    icon: "/icons/challenges.png",
    tagline: "الأحمر ضد الأزرق",
    description: "اختر فريقك واكتب عشان بطلك يضرب! الهدايا ضربات خاصة. أول بطل تخلص صحته يخسر.",
    mode: "chat",
    from: "#ef4444",
    to: "#1e3a8a",
    three: true,
  },
  {
    id: "monster",
    name: "وحش البث",
    emoji: "🐉",
    icon: "/icons/challenges.png",
    tagline: "كل المشاهدين ضد الوحش",
    description: "وحش ضخم يهاجم المدينة! كل تعليق رصاصة والهدايا صواريخ. اقضوا عليه قبل ما يخلص الوقت.",
    mode: "chat",
    from: "#22c55e",
    to: "#14532d",
    three: true,
  },
  {
    id: "castle",
    name: "القلعة والحصار",
    emoji: "🏰",
    icon: "/icons/challenges.png",
    tagline: "بناء أو هجوم؟",
    description: "فريق يكتب «بناء» وفريق يكتب «هجوم» — تشوف حجارة القلعة تنبني وتنهدم قدامك!",
    mode: "chat",
    from: "#a8a29e",
    to: "#44403c",
    three: true,
  },
  {
    id: "cannon",
    name: "مدفع الحظ",
    emoji: "🎯",
    icon: "/icons/challenges.png",
    tagline: "وجّه المدفع برقم",
    description: "اكتب رقم من 1 إلى 8 وتنطلق كرة فوقها صورتك على الأهداف. بعض الأهداف تنقّص نقاط!",
    mode: "chat",
    from: "#f97316",
    to: "#7c2d12",
    three: true,
  },
  {
    id: "bowling",
    name: "بولينج البث",
    emoji: "🎳",
    icon: "/icons/challenges.png",
    tagline: "الجمهور يوجّه الكرة",
    description: "يُختار رامي، والجمهور يكتب «يمين» «يسار» «نص» «قوة». كل قارورة ما طاحت = تحدي!",
    mode: "chat",
    from: "#8b5cf6",
    to: "#312e81",
    three: true,
  },
  {
    id: "tower",
    name: "برج التحديات",
    emoji: "🗼",
    icon: "/icons/challenges.png",
    tagline: "جاوب صح واطلع طابق",
    description: "كل طابق فيه تحدي (عواصم، أعلام، إيموجي، حروف، حساب). أول من يوصل القمة يفوز.",
    mode: "chat",
    from: "#d4af37",
    to: "#3b2f57",
    three: true,
  },
  {
    id: "mystery",
    name: "مين القاتل؟",
    emoji: "🕵️",
    icon: "/icons/challenges.png",
    tagline: "حلّ لغز الجريمة",
    description: "6 مشتبهين وأدلة تطلع وحدة وحدة. صوّت برقم المجرم، واللي يعرفه ياخذ نقطة.",
    mode: "chat",
    from: "#78350f",
    to: "#1c1917",
    three: true,
  },
  {
    id: "pet",
    name: "حيوان البث الأليف",
    emoji: "🐣",
    icon: "/icons/challenges.png",
    tagline: "ربّوه مع بعض",
    description: "حيوان لطيف يكبر مع البث: «أكل» «لعب» «نوم». الهدايا تعطيه إكسسوارات، وإذا أهملتوه يزعل!",
    mode: "chat",
    from: "#f9a8d4",
    to: "#be185d",
    three: true,
  },
  {
    id: "spaceship",
    name: "سفينة الفضاء",
    emoji: "🚀",
    icon: "/icons/challenges.png",
    tagline: "أنتم الطاقم",
    description: "نيازك وأعطال وفضائيين! اكتبوا «دروع» أو «إصلاح» أو «ليزر» بسرعة عشان تنقذون السفينة.",
    mode: "chat",
    from: "#38bdf8",
    to: "#1e1b4b",
    three: true,
  },
  {
    id: "horror",
    name: "بيت الرعب",
    emoji: "👻",
    icon: "/icons/challenges.png",
    tagline: "يمين ولا يسار؟",
    description: "ممر مظلم وأبواب… الأغلبية تختار الطريق. كنوز وفخاخ وأشياء تخوّف. لقوا المخرج قبل ما تخلص القلوب!",
    mode: "chat",
    from: "#4b5563",
    to: "#030712",
    three: true,
  },
  {
    id: "party",
    name: "نجم الحفلة",
    emoji: "🎤",
    icon: "/icons/challenges.png",
    tagline: "قيّموا النجم من 10",
    description: "يُختار نجم عشوائي يطلع المسرح ويسوي تحدي، والجمهور يقيّمه. تصفيق أو طماطم!",
    mode: "chat",
    from: "#c026d3",
    to: "#4a044e",
    three: true,
  },
  {
    id: "roulette",
    name: "الروليت",
    emoji: "🎡",
    icon: "/icons/random.png",
    tagline: "اكتب 5 وادخل العجلة",
    description: "عجلة حظ عادية: المشاهدون يكتبون 5 في التعليقات ويدخلون تلقائيًا بصورهم، وتتصل بالبث أول ما تفتحها.",
    mode: "chat",
    from: "#d4af37",
    to: "#7c2d12",
  },
  {
    id: "dice",
    name: "سباق النردات",
    emoji: "🎲",
    icon: "/icons/random.png",
    tagline: "رقم الحظ من 0 إلى 99",
    description: "كل لاعب يرمي رقم حظ، ويتحول الرقم لنقاط تقدّمه في السباق حتى خط النهاية.",
    mode: "players",
    from: "#d4af37",
    to: "#8a6420",
  },
  {
    id: "guess",
    name: "خمّن الرقم",
    emoji: "🔢",
    icon: "/icons/mind.png",
    tagline: "الجمهور يخمّن في التعليقات",
    description: "رقم سري بين 1 و 100 — المشاهدون يكتبون تخميناتهم والبوت يقول أكبر أو أصغر.",
    mode: "chat",
    from: "#38bdf8",
    to: "#6366f1",
  },
  {
    id: "namegame",
    name: "اسم حيوان نبات جماد",
    emoji: "🦁",
    icon: "/icons/relations.png",
    tagline: "حرف ونوع ووقت… والأسرع يفوز",
    description: "المذيع يختار الحرف والنوع (حيوان، دولة، اسم بنت…) والوقت، والمشاهدين يكتبون كلمة تبدأ بالحرف في التعليقات.",
    mode: "chat",
    from: "#d4af37",
    to: "#7c3aed",
  },
  {
    id: "islamic",
    name: "تحدي الأسئلة الدينية",
    emoji: "🕌",
    icon: "/icons/mind.png",
    tagline: "200 سؤال: قرآن، سيرة، أنبياء، عبادات",
    description: "أسئلة دينية بثلاث خيارات من أربعة أقسام، والمشاهدين يكتبون رقم الإجابة في التعليقات، وكل اللي جاوبوا صح ياخذون نقطة.",
    mode: "chat",
    from: "#0f766e",
    to: "#d4af37",
  },
  {
    id: "guessword",
    name: "خمّن الكلمة",
    emoji: "🕵️",
    icon: "/icons/mind.png",
    tagline: "أول حرف والنوع… مين يعرف الكلمة؟",
    description: "المذيع يختار كلمة مخفية (من البنك أو من عنده) ويطلع للمشاهدين نوعها وأول حرف، وأول واحد يكتبها صح يفوز.",
    mode: "chat",
    from: "#7c3aed",
    to: "#f472b6",
  },
  {
    id: "typer",
    name: "أسرع كاتب",
    emoji: "⚡",
    icon: "/icons/challenges.png",
    tagline: "أول من يكتب الكلمة يفوز",
    description: "تظهر كلمة على الشاشة، وأول مشاهد يكتبها صح في التعليقات يأخذ النقطة.",
    mode: "chat",
    from: "#fde047",
    to: "#ef4444",
  },
  {
    id: "truefalse",
    name: "صح أو خطأ",
    emoji: "✅",
    icon: "/icons/truth.png",
    tagline: "تصويت الجمهور بالتعليقات",
    description: "عبارة على الشاشة، والجمهور يصوت «صح» أو «خطأ» — ثم تكشف الإجابة ومن أصاب.",
    mode: "chat",
    from: "#22c55e",
    to: "#ef4444",
  },
  {
    id: "versus",
    name: "المواجهة",
    emoji: "⚔️",
    icon: "/icons/wyr.png",
    tagline: "1 أو 2 — مين يفوز؟",
    description: "خيارين أمام الجمهور، يصوتون بكتابة 1 أو 2 وتتحرك أشرطة النتيجة مباشرة.",
    mode: "chat",
    from: "#f472b6",
    to: "#8b5cf6",
  },
  {
    id: "bomb",
    name: "القنبلة الموقوتة",
    emoji: "💣",
    icon: "/icons/embarrassment.png",
    tagline: "مررها قبل ما تنفجر!",
    description: "القنبلة تتنقل بين اللاعبين، ومن تنفجر عنده يخرج من الجولة حتى يبقى فائز واحد.",
    mode: "players",
    from: "#f97316",
    to: "#7f1d1d",
  },
  {
    id: "letters",
    name: "حروف وكلمات",
    emoji: "🔤",
    icon: "/icons/relations.png",
    tagline: "إنسان، حيوان، نبات، جماد، بلاد",
    description: "حرف عشوائي ومؤقت — كل لاعب يكتب كلمات تبدأ بالحرف، والمشرف يوزع النقاط.",
    mode: "players",
    from: "#2dd4bf",
    to: "#0f766e",
  },
  {
    id: "proverb",
    name: "كمّل المثل",
    emoji: "📜",
    icon: "/icons/friends.png",
    tagline: "أول من يكمل المثل يفوز",
    description: "يظهر نصف مثل شعبي، وأول مشاهد يكتب بقيته صح في التعليقات يأخذ النقطة.",
    mode: "chat",
    from: "#e9c46a",
    to: "#b45309",
  },
  {
    id: "poetry",
    name: "كمّل البيت",
    emoji: "🪶",
    icon: "/icons/love.png",
    tagline: "أول من يكمل بيت الشعر يفوز",
    description: "يظهر بيت شعر مشهور ناقص آخر كلمة أو كلمتين، وأول مشاهد يكمله صح في التعليقات يأخذ النقطة.",
    mode: "chat",
    from: "#c084fc",
    to: "#6b21a8",
  },
  {
    id: "quiz",
    name: "مسابقة الأسئلة",
    emoji: "🧠",
    icon: "/icons/mind.png",
    tagline: "سؤال و4 خيارات",
    description: "سؤال ثقافي بأربعة خيارات، والمشاهدون يجاوبون بكتابة رقم الإجابة 1 أو 2 أو 3 أو 4.",
    mode: "chat",
    from: "#a78bfa",
    to: "#6d28d9",
  },
  {
    id: "rps",
    name: "حجرة ورقة مقص",
    emoji: "✂️",
    icon: "/icons/challenges.png",
    tagline: "الجمهور ضد المذيع",
    description: "المذيع يختار سرًا، والمشاهدون يكتبون حجرة أو ورقة أو مقص — من يغلب المذيع يأخذ نقطة.",
    mode: "chat",
    from: "#94a3b8",
    to: "#334155",
  },
  {
    id: "scramble",
    name: "فك الكلمة",
    emoji: "🧩",
    icon: "/icons/mind.png",
    tagline: "رتّب الحروف المبعثرة",
    description: "حروف كلمة مخلوطة، وأول مشاهد يكتب الكلمة صح في التعليقات يفوز.",
    mode: "chat",
    from: "#22d3ee",
    to: "#0e7490",
  },
  {
    id: "flags",
    name: "خمّن الدولة",
    emoji: "🏳️",
    icon: "/icons/friends.png",
    tagline: "من العلم للدولة",
    description: "يظهر علم دولة، وأول من يكتب اسمها صح في التعليقات يفوز.",
    mode: "chat",
    from: "#ef4444",
    to: "#1d4ed8",
  },
  {
    id: "emoji",
    name: "حزّر من الإيموجي",
    emoji: "😀",
    icon: "/icons/funny.png",
    tagline: "أفلام وأشياء وأمثال",
    description: "مجموعة إيموجي ترمز لشي معروف، وأول من يعرفه في التعليقات يفوز.",
    mode: "chat",
    from: "#facc15",
    to: "#f97316",
  },
  {
    id: "math",
    name: "أسرع حسبة",
    emoji: "🧮",
    icon: "/icons/mind.png",
    tagline: "سؤال رياضيات سريع",
    description: "عملية حسابية على الشاشة، وأول من يكتب الناتج الصحيح يفوز.",
    mode: "chat",
    from: "#4ade80",
    to: "#15803d",
  },
  {
    id: "capitals",
    name: "العواصم",
    emoji: "🌍",
    icon: "/icons/friends.png",
    tagline: "اسم الدولة ← عاصمتها",
    description: "يظهر اسم دولة، وأول من يكتب عاصمتها صح في التعليقات يفوز.",
    mode: "chat",
    from: "#38bdf8",
    to: "#1e3a8a",
  },
  {
    id: "neverhave",
    name: "ما عمري…",
    emoji: "🙋",
    icon: "/icons/truth.png",
    tagline: "سويتها أو ما سويتها؟",
    description: "عبارة «ما عمري…» والجمهور يصوت 1 سويتها أو 2 ما سويتها، وتطلع النسبة.",
    mode: "chat",
    from: "#f472b6",
    to: "#be185d",
  },
  {
    id: "higherlower",
    name: "أعلى أو أقل",
    emoji: "🃏",
    icon: "/icons/random.png",
    tagline: "توقّع الرقم الجاي",
    description: "يظهر رقم، والجمهور يتوقع الرقم الجاي أعلى أو أقل — كم سلسلة صح متتالية تقدرون تسوون؟",
    mode: "chat",
    from: "#a78bfa",
    to: "#4c1d95",
  },
  {
    id: "stopwatch",
    name: "أوقف عند 10",
    emoji: "⏱️",
    icon: "/icons/challenges.png",
    tagline: "أقرب واحد لـ 10 ثواني",
    description: "العداد يختفي بعد 3 ثواني، واللاعب يحاول يوقفه عند 10 بالضبط — الأقرب يفوز.",
    mode: "players",
    from: "#fbbf24",
    to: "#b45309",
  },
  {
    id: "wordchain",
    name: "سلسلة الكلمات",
    emoji: "🔗",
    icon: "/icons/relations.png",
    tagline: "آخر حرف = أول حرف",
    description: "كل كلمة لازم تبدأ بآخر حرف من الكلمة اللي قبلها — الجمهور يكمل السلسلة من التعليقات.",
    mode: "chat",
    from: "#2dd4bf",
    to: "#115e59",
  },
  {
    id: "lottery",
    name: "سحب الحظ",
    emoji: "🎟️",
    icon: "/icons/random.png",
    tagline: "اختر رقمك وانتظر السحب",
    description: "كل مشاهد يكتب رقم من 1 إلى 100، وبعدها سحب عشوائي — الأقرب للرقم المسحوب يفوز.",
    mode: "chat",
    from: "#d4af37",
    to: "#713f12",
  },
];

export const MINI_GAME_MAP = Object.fromEntries(MINI_GAMES.map((game) => [game.id, game])) as Record<MiniGameId, MiniGameMeta>;

/* ───── نص عربي ───── */

const DIACRITICS = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g;

export function normalizeArabic(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[​-‏‪-‮⁦-⁩﻿]/g, "")
    .replace(DIACRITICS, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** أول رقم صحيح في النص (يدعم الأرقام العربية) */
export function firstNumber(value: string): number | null {
  const match = normalizeArabic(value).match(/-?\d+/);
  return match ? Number(match[0]) : null;
}

export function randomInt(min: number, max: number): number {
  if (typeof crypto !== "undefined" && "getRandomValues" in crypto) {
    const buffer = new Uint32Array(1);
    crypto.getRandomValues(buffer);
    return min + (buffer[0] % (max - min + 1));
  }
  return min + Math.floor(Math.random() * (max - min + 1));
}

export function shuffled<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = randomInt(0, i);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function uid(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
}

/* ───── لاعبو الألعاب ───── */

export interface GamePlayer {
  id: string;
  name: string;
  avatar?: string;
  uniqueId?: string;
}

/** لوحة نقاط عامة لمن يفوز من التعليقات */
export interface ChatScore {
  uniqueId: string;
  nickname: string;
  avatar?: string;
  points: number;
}

export function addChatPoint(scores: ChatScore[], comment: LiveComment, points = 1): ChatScore[] {
  const existing = scores.find((item) => item.uniqueId === comment.uniqueId);
  const next = existing
    ? scores.map((item) => (item.uniqueId === comment.uniqueId ? { ...item, points: item.points + points, avatar: comment.avatar ?? item.avatar } : item))
    : [...scores, { uniqueId: comment.uniqueId, nickname: comment.nickname, avatar: comment.avatar, points }];
  return next.sort((a, b) => b.points - a.points).slice(0, 100);
}

/* ───── مزامنة الحالة مع الخادم ───── */

/**
 * معرّف هذه الصفحة (يبقى ثابتًا عند تحديث نفس التبويب).
 * الصفحة التي تبدأ الجولة تصبح «المالكة» وهي وحدها تعالج تعليقات البث،
 * حتى لا تُحتسب الأصوات مرتين إذا كانت اللعبة مفتوحة في أكثر من جهاز.
 */
const TAB_ID: string = (() => {
  if (typeof window === "undefined") return "server";
  try {
    const saved = window.sessionStorage.getItem("bader-tab-id");
    if (saved) return saved;
    const id = Math.random().toString(36).slice(2) + Date.now().toString(36);
    window.sessionStorage.setItem("bader-tab-id", id);
    return id;
  } catch {
    return Math.random().toString(36).slice(2);
  }
})();

/** هل هذه الصفحة هي التي بدأت الجولة الحالية؟ */
export function isRoundOwner(state: unknown): boolean {
  const owner = (state as { _owner?: string } | null)?._owner;
  return !owner || owner === TAB_ID;
}

/**
 * حالة اللعبة: تُحدّث محليًا فورًا ثم تُرسل للخادم الذي يبثها لشاشة البث.
 */
export function useMiniGame<T>(id: MiniGameId, initial: () => T): [T, (update: T | ((current: T) => T)) => void, () => void] {
  const { minigames, command, role } = useGame();
  const remote = minigames.games[id];
  // الحالة المحفوظة قد تكون من نسخة أقدم ناقصها حقول جديدة: نكملها من القيم الافتراضية
  const withDefaults = (data: unknown): T => {
    const base = initial();
    return data && typeof data === "object" && !Array.isArray(data) && base && typeof base === "object" ? ({ ...base, ...(data as object) } as T) : (data as T);
  };
  const [local, setLocal] = useState<{ rev: number; data: T }>(() =>
    remote ? { rev: remote.rev, data: withDefaults(remote.data) } : { rev: 0, data: initial() },
  );
  const localRef = useRef(local);
  localRef.current = local;
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);

  // نعتمد نسخة الخادم إذا كانت أحدث (مثلًا تعديل من جهاز آخر)
  useEffect(() => {
    if (remote && remote.rev > localRef.current.rev) {
      setLocal({ rev: remote.rev, data: withDefaults(remote.data) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remote]);

  const update = useCallback(
    (value: T | ((current: T) => T)) => {
      const current = localRef.current;
      let data = typeof value === "function" ? (value as (current: T) => T)(current.data) : value;
      // بدء جولة جديدة من هذه الصفحة = تصبح هي المالكة لتعليقات البث
      const previousRound = (current.data as { round?: unknown } | null)?.round;
      const nextRound = (data as { round?: unknown } | null)?.round;
      if (nextRound !== undefined && nextRound !== previousRound) {
        data = { ...(data as object), _owner: TAB_ID } as T;
      }
      const next = { rev: current.rev + 1, data };
      localRef.current = next;
      setLocal(next);
      if (role !== "admin") return;
      if (pending.current) clearTimeout(pending.current);
      // دمج التحديثات السريعة (مثل التصويت الكثيف) في طلب واحد
      pending.current = setTimeout(() => {
        pending.current = null;
        void command("games.update", { id, rev: localRef.current.rev, data: localRef.current.data }, { silent: true });
      }, 120);
    },
    [command, id, role],
  );

  const reset = useCallback(() => {
    update(initial());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [update]);

  return [local.data, update, reset];
}

/** قراءة الحالة فقط (لشاشة البث) */
export function useMiniGameView<T>(id: MiniGameId): T | null {
  const { minigames } = useGame();
  return (minigames.games[id]?.data as T | undefined) ?? null;
}

/* ───── تعليقات البث ───── */

/**
 * يستدعي callback لكل تعليق جديد من البث (فقط أثناء enabled).
 * التعليقات السابقة لتفعيل اللعبة لا تُحتسب.
 */
export function useChatComments(enabled: boolean, callback: (comment: LiveComment) => void) {
  const { comments, serverNow } = useGame();
  const seen = useRef<Set<string>>(new Set());
  const ready = useRef(false);
  const since = useRef(0);
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  useEffect(() => {
    // عند التفعيل نعتبر كل التعليقات الحالية مقروءة
    seen.current = new Set(comments.map((comment) => comment.id));
    ready.current = enabled;
    since.current = serverNow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !ready.current) return;
    comments.forEach((comment) => {
      if (seen.current.has(comment.id)) return;
      seen.current.add(comment.id);
      // التعليقات القديمة اللي توصل بعد فتح الصفحة (سجل آخر التعليقات) ما تنحسب
      if (comment.at < since.current - 1500) return;
      callbackRef.current(comment);
    });
    if (seen.current.size > 2000) seen.current = new Set(comments.map((comment) => comment.id));
  }, [comments, enabled]);
}

/** مثل useChatComments لكن لللايكات والهدايا */
export function useEngagement(enabled: boolean, callback: (engagement: LiveEngagement) => void) {
  const { engagements, serverNow } = useGame();
  const seen = useRef<Set<string>>(new Set());
  const ready = useRef(false);
  const since = useRef(0);
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  useEffect(() => {
    seen.current = new Set(engagements.map((item) => item.id));
    ready.current = enabled;
    since.current = serverNow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !ready.current) return;
    engagements.forEach((item) => {
      if (seen.current.has(item.id)) return;
      seen.current.add(item.id);
      if (item.at < since.current - 1500) return;
      callbackRef.current(item);
    });
    if (seen.current.size > 2000) seen.current = new Set(engagements.map((item) => item.id));
  }, [engagements, enabled]);
}

/** عدّاد تنازلي بتوقيت الخادم */
export function useCountdown(endsAt: number | null | undefined): number {
  const { serverNow } = useGame();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!endsAt) return;
    const timer = setInterval(() => setNow(serverNow()), 200);
    return () => clearInterval(timer);
  }, [endsAt, serverNow]);
  if (!endsAt) return 0;
  // نحسب من ساعة الخادم مباشرة (القيمة المخزنة ممكن تكون قديمة أول ما يبدأ عداد جديد)
  void now;
  return Math.max(0, endsAt - serverNow());
}
