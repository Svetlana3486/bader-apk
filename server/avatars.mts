import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { AVATAR_HOST_SUFFIXES } from "../lib/constants.ts";
import { logger } from "./logger.mts";

/**
 * معالجة آمنة لصور الحسابات:
 * - لا نجلب إلا روابط https من نطاقات TikTok المعروفة (حماية من SSRF).
 * - حد أقصى للحجم 2 ميجابايت، ومهلة 8 ثوانٍ، ونوع محتوى صورة فقط.
 * - تُخزّن الصورة محليًا لأن روابط TikTok الموقّعة تنتهي صلاحيتها.
 * - المتصفح يطلب الصورة من /api/avatar/<id> فقط، ولا يرى الرابط الأصلي.
 */

const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"]);

let dir = "";
const inflight = new Map<string, Promise<string | null>>();
let active = 0;
const waiting: Array<() => void> = [];

export async function initAvatars(dataDir: string) {
  dir = join(dataDir, "avatars");
  await mkdir(dir, { recursive: true });
}

export function isAllowedAvatarUrl(raw: string | undefined | null): boolean {
  if (!raw || raw.length > 2048) return false;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return false;
    if (url.username || url.password) return false;
    if (url.port && url.port !== "443") return false;
    const host = url.hostname.toLowerCase();
    return AVATAR_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
  } catch {
    return false;
  }
}

async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= 4) await new Promise<void>((resolve) => waiting.push(resolve));
  active += 1;
  try {
    return await fn();
  } finally {
    active -= 1;
    waiting.shift()?.();
  }
}

/** يجلب الصورة ويخزنها، ويُرجع اسم الملف أو null */
export function cacheAvatar(remoteUrl: string): Promise<string | null> {
  if (!isAllowedAvatarUrl(remoteUrl)) return Promise.resolve(null);
  const key = createHash("sha1").update(remoteUrl).digest("hex");
  const existing = inflight.get(key);
  if (existing) return existing;

  const task = slot(async () => {
    const file = `${key}.img`;
    const path = join(dir, file);
    if (existsSync(path)) return file;
    try {
      const response = await fetch(remoteUrl, {
        redirect: "error",
        signal: AbortSignal.timeout(8000),
        headers: { "user-agent": "Mozilla/5.0 BaderChallenges/2.0", accept: "image/*" },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const type = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
      if (!ALLOWED_TYPES.has(type)) throw new Error(`نوع غير مسموح: ${type || "غير معروف"}`);
      const declared = Number(response.headers.get("content-length") ?? 0);
      if (declared > MAX_BYTES) throw new Error("الصورة كبيرة جدًا");
      const buffer = Buffer.from(await response.arrayBuffer());
      if (buffer.length > MAX_BYTES || buffer.length < 32) throw new Error("حجم غير صالح");
      await writeFile(path, buffer);
      await writeFile(`${path}.type`, type, "utf8");
      return file;
    } catch (error) {
      logger.warn("avatar", `تعذر جلب صورة الحساب: ${error instanceof Error ? error.message : String(error)}`);
      return null;
    }
  });

  inflight.set(key, task);
  void task.finally(() => inflight.delete(key));
  return task;
}

/** آخر رابط صورة لكل حساب علّق في البث (لعرض صور المعلقين) — بحد أقصى 3000 */
const remembered = new Map<string, string>();

export function rememberAvatar(uniqueId: string, url: string) {
  const key = uniqueId.toLowerCase();
  remembered.delete(key);
  remembered.set(key, url);
  if (remembered.size > 3000) {
    const oldest = remembered.keys().next().value;
    if (oldest !== undefined) remembered.delete(oldest);
  }
}

export function rememberedAvatar(uniqueId: string): string | undefined {
  return remembered.get(uniqueId.toLowerCase());
}

export async function readCachedAvatar(file: string): Promise<{ data: Buffer; type: string } | null> {
  if (!/^[a-f0-9]{40}\.img$/.test(file)) return null;
  const path = join(dir, file);
  try {
    const [data, type] = await Promise.all([readFile(path), readFile(`${path}.type`, "utf8")]);
    return { data, type: ALLOWED_TYPES.has(type.trim()) ? type.trim() : "image/jpeg" };
  } catch {
    return null;
  }
}

const PALETTE: Array<[string, string]> = [
  ["#8b5cf6", "#22d3ee"],
  ["#ec4899", "#8b5cf6"],
  ["#f59e0b", "#ef4444"],
  ["#06b6d4", "#3b82f6"],
  ["#10b981", "#14b8a6"],
  ["#a855f7", "#f6c453"],
];

function escapeXml(value: string) {
  return value.replace(/[<>&"']/g, (char) =>
    char === "<" ? "&lt;" : char === ">" ? "&gt;" : char === "&" ? "&amp;" : char === '"' ? "&quot;" : "&#39;",
  );
}

/** صورة بديلة SVG بالأحرف الأولى عند عدم توفر صورة */
export function fallbackAvatarSvg(seed: string, name: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) % 9973;
  const [from, to] = PALETTE[hash % PALETTE.length];
  const parts = name
    .trim()
    .split(/\s+/)
    .map((part) => Array.from(part).filter((char) => /[\p{L}\p{N}]/u.test(char)).join(""))
    .filter(Boolean);
  const letters =
    parts.length > 1
      ? `${Array.from(parts[0])[0]}${Array.from(parts[1])[0]}`
      : Array.from(parts[0] ?? "").slice(0, 2).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="128" height="128" fill="url(#g)"/><text x="64" y="66" font-family="Cairo, Tahoma, sans-serif" font-size="50" font-weight="800" fill="#fff" text-anchor="middle" dominant-baseline="middle">${escapeXml(letters || "؟")}</text></svg>`;
}
