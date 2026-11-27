/**
 * استخراج اسم صاحب البث من رابط TikTok.
 * يدعم:
 *   https://www.tiktok.com/@user/live
 *   https://tiktok.com/@user  أو  m.tiktok.com/@user/live?...
 *   @user  أو  user
 *   الروابط المختصرة vm.tiktok.com/xxx و vt.tiktok.com/xxx و tiktok.com/t/xxx (تُحل في الخادم)
 */

const USERNAME_RE = /^[A-Za-z0-9._]{2,30}$/;
const SHORT_HOSTS = new Set(["vm.tiktok.com", "vt.tiktok.com"]);

export class LiveUrlError extends Error {}

function isTikTokHost(host: string) {
  const lower = host.toLowerCase();
  return lower === "tiktok.com" || lower.endsWith(".tiktok.com");
}

function usernameFromPath(pathname: string): string | null {
  const match = pathname.match(/\/@([^/?#]+)/);
  if (!match) return null;
  const name = decodeURIComponent(match[1]).trim();
  return USERNAME_RE.test(name) ? name : null;
}

async function resolveShortLink(url: URL, hops = 0): Promise<string | null> {
  if (hops > 4) return null;
  const response = await fetch(url, {
    method: "GET",
    redirect: "manual",
    signal: AbortSignal.timeout(8000),
    headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) BaderChallenges/2.0" },
  });
  const location = response.headers.get("location");
  if (!location) return null;
  const next = new URL(location, url);
  if (next.protocol !== "https:" || !isTikTokHost(next.hostname)) return null;
  const name = usernameFromPath(next.pathname);
  if (name) return name;
  return resolveShortLink(next, hops + 1);
}

export async function parseLiveTarget(input: string): Promise<string> {
  const raw = (input ?? "").trim();
  if (!raw) throw new LiveUrlError("أدخل رابط البث أو اسم المستخدم.");
  if (raw.length > 500) throw new LiveUrlError("الرابط طويل جدًا.");

  // اسم مستخدم مباشر
  const bare = raw.replace(/^@/, "");
  if (USERNAME_RE.test(bare) && !bare.includes("tiktok.com")) return bare;

  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    throw new LiveUrlError("صيغة الرابط غير صحيحة.");
  }
  if (!isTikTokHost(url.hostname)) {
    throw new LiveUrlError("الرابط ليس من tiktok.com — انسخ رابط البث من تطبيق TikTok.");
  }

  const direct = usernameFromPath(url.pathname);
  if (direct) return direct;

  const isShort = SHORT_HOSTS.has(url.hostname.toLowerCase()) || /^\/t\//.test(url.pathname);
  if (isShort) {
    try {
      const resolved = await resolveShortLink(url);
      if (resolved) return resolved;
    } catch {
      throw new LiveUrlError("تعذر فتح الرابط المختصر — جرّب الرابط الكامل tiktok.com/@user/live");
    }
  }
  throw new LiveUrlError("لم نجد اسم الحساب في الرابط. الصيغة المطلوبة: tiktok.com/@username/live");
}
