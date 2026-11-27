import type { SpinPlan } from "./types";

/** تباطؤ تدريجي واقعي: انطلاقة سريعة ثم توقف ناعم */
export function easeOutSpin(t: number): number {
  return 1 - Math.pow(1 - t, 4.6);
}

/** زاوية العجلة في لحظة معينة حسب خطة الدوران القادمة من الخادم */
export function rotationAt(plan: SpinPlan, now: number): { rotation: number; progress: number } {
  const raw = (now - plan.startedAt) / plan.duration;
  const progress = Math.min(1, Math.max(0, raw));
  const eased = easeOutSpin(progress);
  return { rotation: plan.startRotation + (plan.endRotation - plan.startRotation) * eased, progress };
}

/** رقم المقطع الواقع تحت المؤشر (أعلى العجلة) */
export function indexAtPointer(rotation: number, count: number): number {
  if (count <= 0) return -1;
  const seg = 360 / count;
  const angle = (((360 - (rotation % 360)) % 360) + 360) % 360;
  return Math.min(count - 1, Math.floor(angle / seg));
}

/** أسود × ذهبي بالتناوب */
export const WHEEL_COLORS: Array<[string, string]> = [
  ["#e6be4a", "#8a6420"],
  ["#2a2520", "#0b0a08"],
  ["#c9952b", "#6b4c16"],
  ["#36302a", "#121010"],
  ["#f0cf6a", "#9a7424"],
  ["#221e1a", "#090807"],
  ["#b8862b", "#5c4312"],
  ["#2f2a24", "#0f0e0c"],
];
