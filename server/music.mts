import { randomUUID } from "node:crypto";
import type { MusicSettings, MusicSource, MusicState, MusicTrack } from "../lib/types.ts";
import type { Database } from "./db.mts";
import { CommandError } from "./game.mts";
import type { LiveUser } from "./live/provider.mts";
import { logger } from "./logger.mts";
import { cleanNickname, cleanUniqueId, normalizeText } from "./registration.mts";

/**
 * بوت الأغاني: المشاهد المسموح له يكتب «اغنية + اسم الأغنية» في التعليقات،
 * فيبحث البوت ويضيفها لقائمة التشغيل.
 *
 * مصادر البحث:
 *  - YouTube Data API (رسمي) عند ضبط YOUTUBE_API_KEY ← الأغنية كاملة عبر مشغل يوتيوب الرسمي.
 *  - iTunes Search API (رسمي ومجاني بدون مفتاح) ← مقطع معاينة 30 ثانية فقط.
 *
 * التشغيل متزامن بتوقيت الخادم (مثل العجلة): الخادم يعرف متى بدأت الأغنية ومتى تنتهي.
 */

const DEFAULT_SETTINGS: MusicSettings = {
  enabled: true,
  command: "اغنية",
  mode: "allowed",
  allowed: [],
  maxQueue: 30,
  perUserLimit: 2,
  maxMinutes: 8,
  volume: 70,
};

const USER_COOLDOWN_MS = 15_000;

type Candidate = Omit<MusicTrack, "id" | "query" | "requestedBy" | "requestedAt">;

function parseIsoDuration(value: string): number {
  const match = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(value);
  if (!match) return 0;
  const [, d, h, m, s] = match.map((part) => Number(part ?? 0));
  return (((d * 24 + h) * 60 + m) * 60 + s) * 1000;
}

function decodeEntities(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

class YouTubeKeyError extends Error {
  readonly kind: "quota" | "invalid";
  constructor(kind: "quota" | "invalid", message: string) {
    super(message);
    this.kind = kind;
  }
}

async function youtubeError(response: Response): Promise<Error> {
  let reason = "";
  try {
    const body = (await response.json()) as { error?: { errors?: Array<{ reason?: string }>; message?: string } };
    reason = body.error?.errors?.[0]?.reason ?? body.error?.message ?? "";
  } catch {
    /* ignore */
  }
  if (/quota|dailyLimit|rateLimit/i.test(reason)) return new YouTubeKeyError("quota", reason);
  if (/keyInvalid|API key not valid|forbidden|accessNotConfigured|blocked/i.test(reason) || response.status === 400) {
    return new YouTubeKeyError("invalid", reason || `HTTP ${response.status}`);
  }
  return new Error(`YouTube HTTP ${response.status} ${reason}`);
}

/** يبدأ الحد اليومي من جديد عند منتصف الليل بتوقيت المحيط الهادئ (~ 08:00 UTC) */
function nextQuotaReset(): number {
  const now = new Date();
  const reset = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 8, 0, 0));
  if (reset.getTime() <= now.getTime()) reset.setUTCDate(reset.getUTCDate() + 1);
  return reset.getTime();
}

function maskKey(key: string) {
  return key.length > 10 ? `${key.slice(0, 6)}…${key.slice(-4)}` : "••••";
}

async function searchYouTube(query: string, key: string, maxMs: number): Promise<Candidate[]> {
  const params = new URLSearchParams({
    part: "snippet",
    type: "video",
    videoEmbeddable: "true",
    maxResults: "6",
    q: query,
    key,
  });
  const search = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`, { signal: AbortSignal.timeout(8000) });
  if (!search.ok) throw await youtubeError(search);
  const data = (await search.json()) as { items?: Array<{ id?: { videoId?: string }; snippet?: Record<string, unknown> }> };
  const items = (data.items ?? []).filter((item) => item.id?.videoId);
  if (!items.length) return [];
  const ids = items.map((item) => item.id!.videoId!).join(",");
  const details = await fetch(
    `https://www.googleapis.com/youtube/v3/videos?${new URLSearchParams({ part: "contentDetails,status", id: ids, key })}`,
    { signal: AbortSignal.timeout(8000) },
  );
  const info = details.ok
    ? ((await details.json()) as { items?: Array<{ id: string; contentDetails?: { duration?: string }; status?: { embeddable?: boolean } }> })
    : { items: [] };
  const durations = new Map((info.items ?? []).map((item) => [item.id, { ms: parseIsoDuration(item.contentDetails?.duration ?? ""), ok: item.status?.embeddable !== false }]));
  return items
    .map((item) => {
      const id = item.id!.videoId!;
      const snippet = item.snippet ?? {};
      const thumbs = (snippet.thumbnails ?? {}) as Record<string, { url?: string }>;
      const meta = durations.get(id);
      return {
        source: "youtube" as MusicSource,
        ref: id,
        title: decodeEntities(String(snippet.title ?? query)).slice(0, 120),
        artist: decodeEntities(String(snippet.channelTitle ?? "")).slice(0, 80),
        thumbnail: thumbs.medium?.url ?? thumbs.default?.url,
        durationMs: meta?.ms ?? 0,
        embeddable: meta?.ok ?? true,
      };
    })
    .filter((item) => item.embeddable && item.durationMs > 0 && item.durationMs <= maxMs)
    .map(({ embeddable: _embeddable, ...rest }) => rest);
}

async function searchITunes(query: string): Promise<Candidate[]> {
  const params = new URLSearchParams({ term: query, media: "music", entity: "song", limit: "6", country: "SA" });
  const response = await fetch(`https://itunes.apple.com/search?${params}`, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`iTunes HTTP ${response.status}`);
  const data = (await response.json()) as { results?: Array<Record<string, unknown>> };
  return (data.results ?? [])
    .filter((item) => typeof item.previewUrl === "string" && String(item.previewUrl).startsWith("https://"))
    .map((item) => ({
      source: "itunes" as MusicSource,
      ref: String(item.previewUrl),
      title: String(item.trackName ?? query).slice(0, 120),
      artist: String(item.artistName ?? "").slice(0, 80),
      thumbnail: typeof item.artworkUrl100 === "string" ? item.artworkUrl100 : undefined,
      durationMs: 30_000,
    }));
}

export class MusicBot {
  private db: Database;
  private onChange: () => void;
  private onEvent: (name: string, data: unknown, audience: "all" | "admin") => void;
  private isParticipant: (uniqueId: string) => boolean;
  private settings: MusicSettings;
  private current: MusicTrack | null = null;
  private startedAt: number | null = null;
  private paused = false;
  private pausedAt: number | null = null;
  private queue: MusicTrack[] = [];
  private endTimer: ReturnType<typeof setTimeout> | null = null;
  private cooldown = new Map<string, number>();
  private searching: Promise<unknown> = Promise.resolve();
  /** مفاتيح مضافة من لوحة التحكم (تُحفظ في قاعدة البيانات المحلية فقط) */
  private storedKeys: string[] = [];
  /** مفتاح ← وقت انتهاء الحظر (نفاد الحد اليومي) */
  private exhausted = new Map<string, number>();
  private invalid = new Set<string>();

  constructor(
    db: Database,
    onChange: () => void,
    onEvent: (name: string, data: unknown, audience: "all" | "admin") => void,
    isParticipant: (uniqueId: string) => boolean,
  ) {
    this.db = db;
    this.onChange = onChange;
    this.onEvent = onEvent;
    this.isParticipant = isParticipant;
    const saved = db.getKV<{ settings?: Partial<MusicSettings>; queue?: MusicTrack[] }>("music", {});
    this.settings = { ...DEFAULT_SETTINGS, ...saved.settings };
    this.queue = saved.queue ?? [];
    this.storedKeys = db.getKV<string[]>("youtube_keys", []);
  }

  private allKeys(): string[] {
    const env = (process.env.YOUTUBE_API_KEY ?? "")
      .split(/[,\s]+/)
      .map((key) => key.trim())
      .filter(Boolean);
    return [...new Set([...env, ...this.storedKeys])];
  }

  private usableKeys(): string[] {
    const now = Date.now();
    return this.allKeys().filter((key) => !this.invalid.has(key) && (this.exhausted.get(key) ?? 0) <= now);
  }

  keyStatus() {
    const now = Date.now();
    const env = new Set((process.env.YOUTUBE_API_KEY ?? "").split(/[,\s]+/).filter(Boolean));
    return this.allKeys().map((key, index) => ({
      id: index,
      masked: maskKey(key),
      source: env.has(key) ? "env" : "panel",
      status: this.invalid.has(key) ? "invalid" : (this.exhausted.get(key) ?? 0) > now ? "exhausted" : "active",
      resetAt: (this.exhausted.get(key) ?? 0) > now ? this.exhausted.get(key) ?? null : null,
    }));
  }

  get provider(): MusicSource {
    return this.usableKeys().length ? "youtube" : "itunes";
  }

  state(): MusicState {
    return {
      settings: this.settings,
      provider: this.provider,
      keysActive: this.usableKeys().length,
      keysTotal: this.allKeys().length,
      current: this.current,
      startedAt: this.startedAt,
      paused: this.paused,
      pausedAt: this.pausedAt,
      queue: this.queue,
    };
  }

  private save() {
    this.db.setKV("music", { settings: this.settings, queue: this.queue });
  }

  private changed() {
    this.save();
    this.onChange();
  }

  /* ───── البحث ───── */

  async search(query: string): Promise<Candidate[]> {
    const clean = query.replace(/\s+/g, " ").trim().slice(0, 100);
    if (clean.length < 2) throw new CommandError("اكتب اسم الأغنية");
    // البحث واحد تلو الآخر لتجنب الضغط على الخدمة
    const run = this.searching.then(async () => {
      const maxMs = this.settings.maxMinutes * 60_000;
      // نجرب المفاتيح بالترتيب — إذا نفد حد مفتاح ننتقل للذي بعده تلقائيًا
      for (const key of this.usableKeys()) {
        try {
          const results = await searchYouTube(clean, key, maxMs);
          if (results.length) return results;
          break;
        } catch (error) {
          if (error instanceof YouTubeKeyError) {
            if (error.kind === "quota") {
              this.exhausted.set(key, nextQuotaReset());
              logger.warn("music", `نفد الحد اليومي لمفتاح يوتيوب ${maskKey(key)} — الانتقال للمفتاح التالي`);
            } else {
              this.invalid.add(key);
              logger.warn("music", `مفتاح يوتيوب ${maskKey(key)} غير صالح: ${error.message}`);
            }
            this.onChange();
            continue;
          }
          logger.warn("music", `فشل بحث يوتيوب، سيتم استخدام iTunes: ${error instanceof Error ? error.message : String(error)}`);
          break;
        }
      }
      return searchITunes(clean);
    });
    this.searching = run.catch(() => undefined);
    try {
      return await run;
    } catch (error) {
      logger.error("music", "فشل البحث عن الأغنية", error);
      throw new CommandError("تعذر البحث عن الأغنية — تحقق من الإنترنت");
    }
  }

  /* ───── الطلب من التعليقات ───── */

  private parseCommand(comment: string): string | null {
    const command = normalizeText(this.settings.command).replace(/^[!/#]+/, "");
    if (!command) return null;
    const text = comment.trim().replace(/^[!/#]+/, "");
    const [first, ...rest] = text.split(/\s+/);
    if (!first || normalizeText(first).replace(/[:：]+$/, "") !== command) return null;
    const query = rest.join(" ").trim();
    return query || null;
  }

  canRequest(uniqueId: string): boolean {
    const key = uniqueId.toLowerCase();
    if (this.settings.mode === "everyone") return true;
    if (this.settings.mode === "participants") return this.isParticipant(key) || this.settings.allowed.includes(key);
    return this.settings.allowed.includes(key);
  }

  /** يُرجع نص النتيجة إذا كان التعليق طلب أغنية، وإلا null */
  handleComment(user: LiveUser, comment: string): string | null {
    if (!this.settings.enabled) return null;
    const query = this.parseCommand(comment);
    if (!query) return null;
    const uniqueId = cleanUniqueId(user.uniqueId);
    if (!uniqueId) return null;
    if (!this.canRequest(uniqueId)) return "🎵 غير مسموح له بطلب الأغاني";
    const key = uniqueId.toLowerCase();
    const last = this.cooldown.get(key) ?? 0;
    if (Date.now() - last < USER_COOLDOWN_MS) return "🎵 انتظر قليلًا قبل طلب جديد";
    if (this.queue.length >= this.settings.maxQueue) return "🎵 قائمة الأغاني ممتلئة";
    const mine = this.queue.filter((track) => track.requestedBy.uniqueId.toLowerCase() === key).length;
    if (mine >= this.settings.perUserLimit) return `🎵 لديه ${mine} طلبات في القائمة`;
    this.cooldown.set(key, Date.now());

    const requester = {
      uniqueId,
      nickname: cleanNickname(user.nickname, uniqueId),
      avatar: user.avatarUrl ? `/api/avatar/u/${encodeURIComponent(uniqueId)}` : undefined,
    };
    void this.search(query)
      .then((results) => {
        const pick = results[0];
        if (!pick) {
          this.onEvent("songNotFound", { query, requester }, "all");
          logger.info("music", `لم يتم العثور على «${query}» (طلب @${uniqueId})`);
          return;
        }
        this.enqueue({ ...pick, id: randomUUID(), query, requestedBy: requester, requestedAt: Date.now() });
      })
      .catch(() => undefined);
    return "🎵 جاري البحث عن الأغنية…";
  }

  private enqueue(track: MusicTrack) {
    this.queue.push(track);
    logger.info("music", `تمت إضافة «${track.title}» بطلب ${track.requestedBy.nickname}`);
    this.onEvent("songQueued", { track, position: this.queue.length }, "all");
    if (!this.current) this.advance();
    else this.changed();
  }

  /* ───── التشغيل ───── */

  private schedule() {
    if (this.endTimer) clearTimeout(this.endTimer);
    this.endTimer = null;
    if (!this.current || this.paused || this.startedAt === null) return;
    const remaining = this.startedAt + this.current.durationMs - Date.now();
    this.endTimer = setTimeout(() => this.advance(), Math.max(500, remaining + 1500));
  }

  private advance() {
    this.current = this.queue.shift() ?? null;
    this.startedAt = this.current ? Date.now() + 1500 : null;
    this.paused = false;
    this.pausedAt = null;
    if (this.current) logger.info("music", `تشغيل: «${this.current.title}»`);
    this.schedule();
    this.changed();
  }

  dispose() {
    if (this.endTimer) clearTimeout(this.endTimer);
  }

  /* ───── أوامر الإدارة ───── */

  async handle(name: string, payload: Record<string, unknown>): Promise<unknown> {
    switch (name) {
      case "music.update": {
        const next = { ...this.settings };
        if (typeof payload.enabled === "boolean") next.enabled = payload.enabled;
        if (typeof payload.command === "string") {
          const command = payload.command.trim().slice(0, 30);
          if (!normalizeText(command).replace(/^[!/#]+/, "")) throw new CommandError("كلمة الطلب لا يمكن أن تكون فارغة");
          next.command = command;
        }
        if (payload.mode === "allowed" || payload.mode === "participants" || payload.mode === "everyone") next.mode = payload.mode;
        const int = (value: unknown, min: number, max: number, fallback: number) => {
          const number = Number(value);
          return Number.isFinite(number) ? Math.min(max, Math.max(min, Math.round(number))) : fallback;
        };
        if (payload.maxQueue !== undefined) next.maxQueue = int(payload.maxQueue, 1, 200, next.maxQueue);
        if (payload.perUserLimit !== undefined) next.perUserLimit = int(payload.perUserLimit, 1, 20, next.perUserLimit);
        if (payload.maxMinutes !== undefined) next.maxMinutes = int(payload.maxMinutes, 1, 60, next.maxMinutes);
        if (payload.volume !== undefined) next.volume = int(payload.volume, 0, 100, next.volume);
        this.settings = next;
        this.changed();
        return this.settings;
      }
      case "music.allowedAdd": {
        const raw = String(payload.uniqueId ?? "");
        const ids = raw
          .split(/[\s,،]+/)
          .map((item) => cleanUniqueId(item.replace(/^https?:\/\/(www\.)?tiktok\.com\/@/i, "").split(/[/?]/)[0]))
          .filter((item): item is string => Boolean(item))
          .map((item) => item.toLowerCase());
        if (!ids.length) throw new CommandError("اكتب اسم مستخدم TikTok صحيح");
        this.settings = { ...this.settings, allowed: [...new Set([...this.settings.allowed, ...ids])].slice(0, 500) };
        this.changed();
        return { added: ids.length };
      }
      case "music.allowedRemove": {
        const id = String(payload.uniqueId ?? "").toLowerCase();
        this.settings = { ...this.settings, allowed: this.settings.allowed.filter((item) => item !== id) };
        this.changed();
        return { ok: true };
      }
      case "music.keys": {
        return this.keyStatus();
      }
      case "music.keyAdd": {
        const keys = String(payload.key ?? "")
          .split(/[,\s]+/)
          .map((key) => key.trim())
          .filter(Boolean);
        if (!keys.length) throw new CommandError("الصق مفتاح YouTube API");
        let added = 0;
        const problems: string[] = [];
        for (const key of keys) {
          if (!/^AIza[0-9A-Za-z_-]{30,45}$/.test(key)) {
            problems.push(`${maskKey(key)}: صيغة غير صحيحة`);
            continue;
          }
          if (this.allKeys().includes(key)) {
            problems.push(`${maskKey(key)}: موجود مسبقًا`);
            continue;
          }
          // فحص سريع للمفتاح (تكلفة وحدة واحدة فقط من الحد اليومي)
          try {
            const response = await fetch(
              `https://www.googleapis.com/youtube/v3/i18nRegions?${new URLSearchParams({ part: "snippet", hl: "ar", key })}`,
              { signal: AbortSignal.timeout(8000) },
            );
            if (!response.ok) {
              const error = await youtubeError(response);
              if (!(error instanceof YouTubeKeyError && error.kind === "quota")) {
                problems.push(`${maskKey(key)}: المفتاح مرفوض من يوتيوب — تأكد من تفعيل YouTube Data API v3`);
                continue;
              }
            }
          } catch {
            problems.push(`${maskKey(key)}: تعذر فحص المفتاح — تحقق من الإنترنت`);
            continue;
          }
          this.storedKeys.push(key);
          this.invalid.delete(key);
          added += 1;
        }
        this.db.setKV("youtube_keys", this.storedKeys);
        if (added) logger.info("music", `تمت إضافة ${added} مفتاح يوتيوب`);
        this.onChange();
        return { added, problems, keys: this.keyStatus() };
      }
      case "music.keyRemove": {
        const index = Number(payload.id);
        const key = this.allKeys()[index];
        if (!key) throw new CommandError("المفتاح غير موجود");
        if (!this.storedKeys.includes(key)) throw new CommandError("هذا المفتاح من ملف .env.local — احذفه من الملف");
        this.storedKeys = this.storedKeys.filter((item) => item !== key);
        this.db.setKV("youtube_keys", this.storedKeys);
        this.exhausted.delete(key);
        this.invalid.delete(key);
        this.onChange();
        return this.keyStatus();
      }
      case "music.keysReset": {
        this.exhausted.clear();
        this.invalid.clear();
        this.onChange();
        return this.keyStatus();
      }
      case "music.search": {
        return this.search(String(payload.query ?? ""));
      }
      case "music.add": {
        const candidate = payload.candidate as Candidate | undefined;
        if (!candidate || (candidate.source !== "youtube" && candidate.source !== "itunes") || typeof candidate.ref !== "string") {
          throw new CommandError("اختر أغنية من نتائج البحث");
        }
        this.enqueue({
          source: candidate.source,
          ref: candidate.ref.slice(0, 500),
          title: String(candidate.title ?? "").slice(0, 120),
          artist: String(candidate.artist ?? "").slice(0, 80),
          thumbnail: typeof candidate.thumbnail === "string" ? candidate.thumbnail : undefined,
          durationMs: Math.max(5000, Math.min(60 * 60_000, Number(candidate.durationMs) || 30_000)),
          id: randomUUID(),
          query: String(payload.query ?? candidate.title ?? "").slice(0, 100),
          requestedBy: { uniqueId: "admin", nickname: "الإدارة" },
          requestedAt: Date.now(),
        });
        return { ok: true };
      }
      case "music.skip": {
        this.advance();
        return { ok: true };
      }
      case "music.pause": {
        if (!this.current || this.paused) return { ok: true };
        this.paused = true;
        this.pausedAt = Date.now();
        this.schedule();
        this.changed();
        return { ok: true };
      }
      case "music.resume": {
        if (!this.current) {
          this.advance();
          return { ok: true };
        }
        if (!this.paused || this.pausedAt === null || this.startedAt === null) return { ok: true };
        this.startedAt += Date.now() - this.pausedAt;
        this.paused = false;
        this.pausedAt = null;
        this.schedule();
        this.changed();
        return { ok: true };
      }
      case "music.restart": {
        if (!this.current) return { ok: true };
        this.startedAt = Date.now() + 800;
        this.paused = false;
        this.pausedAt = null;
        this.schedule();
        this.changed();
        return { ok: true };
      }
      case "music.remove": {
        const id = String(payload.id ?? "");
        this.queue = this.queue.filter((track) => track.id !== id);
        this.changed();
        return { ok: true };
      }
      case "music.move": {
        const id = String(payload.id ?? "");
        const index = this.queue.findIndex((track) => track.id === id);
        if (index < 0) return { ok: false };
        const target = payload.dir === "up" ? index - 1 : payload.dir === "top" ? 0 : index + 1;
        if (target < 0 || target >= this.queue.length) return { ok: true };
        const [track] = this.queue.splice(index, 1);
        this.queue.splice(target, 0, track);
        this.changed();
        return { ok: true };
      }
      case "music.clear": {
        this.queue = [];
        this.changed();
        return { ok: true };
      }
      case "music.stop": {
        this.current = null;
        this.startedAt = null;
        this.paused = false;
        this.pausedAt = null;
        this.schedule();
        this.changed();
        return { ok: true };
      }
      default:
        throw new CommandError(`أمر غير معروف: ${name}`);
    }
  }
}
