import type { Settings, SoundEffectId } from "./types";

/**
 * التخزين المحلي في المتصفح أصبح مخصصًا لإعدادات الجهاز فقط (الصوت والسرعة).
 * بيانات اللعبة (المشاركون، الأسئلة، السجل) تُحفظ الآن في قاعدة بيانات الخادم.
 */

/** مفتاح الإصدار الأول — نقرأه فقط لترحيل البيانات القديمة إلى الخادم */
export const STORAGE_KEY = "bader-challenges-state-v1";
const DEVICE_KEY = "bader-challenges-device-v2";
const MIGRATED_KEY = "bader-challenges-migrated-v2";

export const SOUND_EFFECTS: Array<{ id: SoundEffectId; label: string; hint: string }> = [
  { id: "register", label: "تسجيل مشارك", hint: "عند انضمام مشارك جديد من التعليقات" },
  { id: "spin", label: "دوران العجلة", hint: "انطلاق العجلة وتكتكة المقاطع" },
  { id: "stop", label: "توقف العجلة", hint: "لحظة توقف المؤشر" },
  { id: "select", label: "اختيار اللاعب", hint: "إعلان اسم اللاعب المختار" },
  { id: "question", label: "ظهور السؤال", hint: "عند كشف السؤال على الشاشة" },
  { id: "win", label: "صوت الفوز", hint: "عند الإجابة على التحدي" },
  { id: "challenge", label: "صوت التحدي", hint: "التحدي الإضافي والعقوبات" },
];

export function defaultSettings(): Settings {
  return {
    muted: false,
    volume: 0.7,
    speed: 2,
    sfx: {
      register: true,
      spin: true,
      stop: true,
      select: true,
      question: true,
      win: true,
      challenge: true,
    },
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function loadSettings(): Settings {
  const defaults = defaultSettings();
  if (typeof window === "undefined") return defaults;
  try {
    const raw = window.localStorage.getItem(DEVICE_KEY);
    let source: Record<string, unknown> | null = raw ? JSON.parse(raw) : null;
    if (!source) {
      // ترحيل إعدادات الإصدار الأول
      const legacy = window.localStorage.getItem(STORAGE_KEY);
      const parsed = legacy ? JSON.parse(legacy) : null;
      source = isObject(parsed) && isObject(parsed.settings) ? parsed.settings : null;
    }
    if (!isObject(source)) return defaults;
    const sfx = isObject(source.sfx) ? source.sfx : {};
    return {
      muted: typeof source.muted === "boolean" ? source.muted : defaults.muted,
      volume: typeof source.volume === "number" ? Math.min(1, Math.max(0, source.volume)) : defaults.volume,
      speed: source.speed === 1 || source.speed === 3 ? source.speed : 2,
      sfx: Object.fromEntries(
        Object.entries(defaults.sfx).map(([key, value]) => [key, typeof sfx[key] === "boolean" ? sfx[key] : value]),
      ) as Settings["sfx"],
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: Settings) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DEVICE_KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
}

/** بيانات الإصدار الأول المحفوظة في المتصفح (إن وُجدت ولم تُرحّل بعد) */
export function readLegacyData(): Record<string, unknown> | null {
  if (typeof window === "undefined") return null;
  try {
    if (window.localStorage.getItem(MIGRATED_KEY)) return null;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isObject(parsed)) return null;
    const hasData =
      (Array.isArray(parsed.players) && parsed.players.length > 0) ||
      (Array.isArray(parsed.customQuestions) && parsed.customQuestions.length > 0) ||
      (Array.isArray(parsed.history) && parsed.history.length > 0);
    return hasData ? parsed : null;
  } catch {
    return null;
  }
}

export function markLegacyMigrated() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MIGRATED_KEY, String(Date.now()));
  } catch {
    /* ignore */
  }
}

export function clearDeviceSettings() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(DEVICE_KEY);
  } catch {
    /* ignore */
  }
}
