import type { CategoryId, Player, Question } from "./types";

export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export function uid(prefix = "id"): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/** اختيار عشوائي عادل باستخدام crypto عند توفره */
export function randomIndex(length: number): number {
  if (length <= 0) return -1;
  if (typeof crypto !== "undefined" && "getRandomValues" in crypto) {
    const buffer = new Uint32Array(1);
    const limit = Math.floor(0xffffffff / length) * length;
    let value = 0;
    do {
      crypto.getRandomValues(buffer);
      value = buffer[0];
    } while (value >= limit);
    return value % length;
  }
  return Math.floor(Math.random() * length);
}

export function pickRandom<T>(items: T[]): T | null {
  if (!items.length) return null;
  return items[randomIndex(items.length)];
}

export function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = randomIndex(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function formatTime(timestamp: number): string {
  return new Intl.DateTimeFormat("ar-SA-u-nu-latn", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(timestamp));
}

export function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat("ar-SA-u-nu-latn", {
    day: "numeric",
    month: "long",
  }).format(new Date(timestamp));
}

export function initials(name: string): string {
  // نأخذ الحروف والأرقام فقط (نتجاهل الرموز التعبيرية) مع احترام الحروف المركبة
  const parts = name
    .trim()
    .split(/\s+/)
    .map((part) => Array.from(part).filter((char) => /[\p{L}\p{N}]/u.test(char)).join(""))
    .filter(Boolean);
  if (!parts.length) return Array.from(name.trim())[0] ?? "؟";
  if (parts.length === 1) return Array.from(parts[0]).slice(0, 2).join("");
  return `${Array.from(parts[0])[0]}${Array.from(parts[1])[0]}`;
}

const AVATAR_GRADIENTS = [
  "from-violet-500 to-cyan-400",
  "from-fuchsia-500 to-violet-600",
  "from-amber-400 to-rose-500",
  "from-sky-400 to-indigo-500",
  "from-emerald-400 to-cyan-500",
  "from-pink-500 to-purple-500",
];

export function avatarGradient(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) % 997;
  return AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length];
}

export function playerStatusLabel(
  player: Player,
  eligible: Player[],
  selected: string[],
): { label: string; tone: "ready" | "done" | "paused" } {
  if (!player.active) return { label: "موقوف", tone: "paused" };
  if (player.excluded) return { label: "مستبعد", tone: "paused" };
  if (selected.includes(player.id)) return { label: "تم اختياره", tone: "done" };
  if (eligible.some((p) => p.id === player.id)) return { label: "جاهز", tone: "ready" };
  return { label: "جاهز", tone: "ready" };
}

export function resolveQuestions(
  builtin: Question[],
  custom: Question[],
  overrides: Record<string, Partial<Pick<Question, "text" | "category" | "level">>>,
  hidden: string[],
): Question[] {
  const hiddenSet = new Set(hidden);
  const resolved = builtin
    .filter((question) => !hiddenSet.has(question.id))
    .map((question) => {
      const override = overrides[question.id];
      if (!override) return question;
      return { ...question, ...override, edited: true };
    });
  return [...resolved, ...custom];
}

/** اختيار سؤال عشوائي مع تفضيل الأسئلة غير المستخدمة في الجولة */
export function pickQuestion(
  questions: Question[],
  target: CategoryId | "random",
  enabledCategories: Set<CategoryId>,
  seen: string[],
  avoidId?: string,
): { question: Question | null; recycled: boolean } {
  const pool = questions.filter((question) =>
    target === "random" ? enabledCategories.has(question.category) : question.category === target,
  );
  if (!pool.length) return { question: null, recycled: false };
  const seenSet = new Set(seen);
  let source = pool.filter((question) => !seenSet.has(question.id));
  const recycled = source.length === 0;
  if (recycled) source = pool;
  // الأسئلة الجديدة تنسأل أول قبل القديمة
  const fresh = source.filter((question) => question.fresh);
  if (fresh.length) source = fresh;
  const avoidable = avoidId ? source.filter((question) => question.id !== avoidId) : source;
  const finalPool = avoidable.length ? avoidable : source;
  return { question: finalPool[randomIndex(finalPool.length)] ?? null, recycled };
}

export function timeAgo(timestamp: number, now = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - timestamp) / 1000));
  if (seconds < 60) return `قبل ${seconds} ث`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `قبل ${minutes} د`;
  return `قبل ${Math.round(minutes / 60)} س`;
}

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}
