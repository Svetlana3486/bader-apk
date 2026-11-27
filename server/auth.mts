import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { IncomingMessage } from "node:http";
import { logger } from "./logger.mts";

/**
 * حماية لوحة التحكم بكلمة مرور واحدة (ADMIN_PASSWORD).
 * الجلسة: كوكي HttpOnly موقّع بـ HMAC — لا يُخزّن شيء حساس في المتصفح.
 */

export const SESSION_COOKIE = "bc_admin";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

let secret: Buffer;
let passwordDigest: Buffer;

function sha256(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

export function initAuth(dataDir: string) {
  // مفتاح توقيع الجلسات
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    secret = Buffer.from(envSecret, "utf8");
  } else {
    const file = join(dataDir, ".session-secret");
    if (existsSync(file)) {
      secret = Buffer.from(readFileSync(file, "utf8").trim(), "hex");
    } else {
      secret = randomBytes(32);
      writeFileSync(file, secret.toString("hex"), { encoding: "utf8", mode: 0o600 });
    }
  }

  // كلمة مرور الإدارة
  let password = process.env.ADMIN_PASSWORD?.trim();
  if (!password) {
    const file = join(dataDir, ".admin-password");
    if (existsSync(file)) {
      password = readFileSync(file, "utf8").trim();
    } else {
      password = randomBytes(6).toString("base64url");
      writeFileSync(file, password, { encoding: "utf8", mode: 0o600 });
    }
    logger.warn(
      "auth",
      `لم يتم ضبط ADMIN_PASSWORD — كلمة المرور المولّدة محفوظة في data/.admin-password: ${password}`,
    );
  }
  if (password.length < 6) {
    logger.warn("auth", "كلمة مرور الإدارة قصيرة جدًا — استخدم 6 أحرف على الأقل");
  }
  passwordDigest = sha256(password);
}

export function verifyPassword(candidate: string): boolean {
  return timingSafeEqual(sha256(candidate ?? ""), passwordDigest);
}

function sign(payload: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function createSessionToken(): { token: string; maxAge: number } {
  const expires = Date.now() + SESSION_TTL_MS;
  const nonce = randomBytes(8).toString("base64url");
  const payload = `${expires}.${nonce}`;
  return { token: `${payload}.${sign(payload)}`, maxAge: Math.floor(SESSION_TTL_MS / 1000) };
}

export function verifySessionToken(token: string | undefined | null): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [expires, nonce, signature] = parts;
  const expected = sign(`${expires}.${nonce}`);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  return Number(expires) > Date.now();
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!header) return result;
  header.split(";").forEach((part) => {
    const index = part.indexOf("=");
    if (index < 0) return;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(value);
      } catch {
        result[key] = value;
      }
    }
  });
  return result;
}

export function isAuthenticated(req: IncomingMessage): boolean {
  return verifySessionToken(parseCookies(req.headers.cookie)[SESSION_COOKIE]);
}

export function sessionCookie(token: string, maxAge: number, secure: boolean): string {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; ${secure ? "SameSite=None; Secure" : "SameSite=Lax"}; Max-Age=${maxAge}`;
}

export function clearSessionCookie(secure = false): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; ${secure ? "SameSite=None; Secure" : "SameSite=Lax"}; Max-Age=0`;
}

/** حماية بسيطة من التخمين: 8 محاولات خاطئة لكل IP كل 10 دقائق */
const attempts = new Map<string, { count: number; resetAt: number }>();

export function loginRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = attempts.get(ip);
  if (!entry || entry.resetAt < now) return false;
  return entry.count >= 8;
}

export function recordFailedLogin(ip: string) {
  const now = Date.now();
  const entry = attempts.get(ip);
  if (!entry || entry.resetAt < now) {
    attempts.set(ip, { count: 1, resetAt: now + 10 * 60 * 1000 });
  } else {
    entry.count += 1;
  }
}

export function clearFailedLogins(ip: string) {
  attempts.delete(ip);
}

/** التأكد أن الطلب قادم من نفس الموقع (حماية CSRF / Cross-Site WebSocket) */
export function sameOrigin(req: IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin) return true; // طلبات غير متصفحية أو نفس المصدر في بعض المتصفحات
  try {
    const originHost = new URL(origin).host;
    const forwardedHost = String(req.headers["x-forwarded-host"] ?? "").split(",")[0].trim();
    return originHost === req.headers.host || (Boolean(forwardedHost) && originHost === forwardedHost);
  } catch {
    return false;
  }
}
