import {
  ControlEvent,
  TikTokLiveConnection,
  WebcastEvent,
} from "tiktok-live-connector";
import { LiveConnectError, LiveProvider, type LiveConnectInfo, type LiveUser } from "./provider.mts";

/**
 * موفّر TikTok LIVE مبني على مكتبة tiktok-live-connector.
 *
 * ⚠️ مهم: هذه المكتبة غير رسمية (هندسة عكسية لخدمة Webcast الداخلية لـ TikTok)
 * وغير تابعة لـ ByteDance، وتعتمد على خادم توقيع خارجي (Euler Stream).
 * قد تتوقف أو يتغير سلوكها في أي وقت إذا غيّرت TikTok نظامها، لذلك عزلناها خلف
 * واجهة LiveProvider ليسهل استبدالها مستقبلاً.
 *
 * لا نرسل أي كوكيز أو بيانات دخول — الاتصال للقراءة فقط (تعليقات عامة).
 */

type AnyRecord = Record<string, unknown>;

function pickString(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function firstUrl(image: unknown): string | undefined {
  if (!image || typeof image !== "object") return undefined;
  const record = image as AnyRecord;
  const list = (record.urlList ?? record.url ?? record.urls) as unknown;
  if (Array.isArray(list)) {
    const found = list.find((item) => typeof item === "string" && item.startsWith("https://"));
    if (typeof found === "string") return found;
  }
  return undefined;
}

/** استخراج بيانات المستخدم بشكل دفاعي لأن شكل البيانات يختلف بين إصدارات المكتبة */
export function extractUser(raw: unknown): LiveUser | null {
  if (!raw || typeof raw !== "object") return null;
  const user = raw as AnyRecord;
  const uniqueId = pickString(user.uniqueId, user.displayId, user.username);
  if (!uniqueId) return null;
  const nickname = pickString(user.nickname, user.nickName, uniqueId);
  const avatarUrl =
    firstUrl(user.profilePicture) ??
    firstUrl(user.avatarThumb) ??
    firstUrl(user.avatarMedium) ??
    firstUrl(user.avatarLarge);
  const userId = pickString(user.userId, user.id) || undefined;
  return { uniqueId, nickname, avatarUrl, userId };
}

function describeError(error: unknown): LiveConnectError {
  const name = error instanceof Error ? error.constructor.name || error.name : "";
  const message = error instanceof Error ? error.message : String(error ?? "");
  const lower = `${name} ${message}`.toLowerCase();

  if (name === "UserOfflineError" || lower.includes("isn't online") || lower.includes("offline")) {
    return new LiveConnectError("offline", "صاحب الحساب ليس في بث مباشر الآن — ابدأ البث ثم حاول مجددًا.", false);
  }
  if (name === "InvalidUniqueIdError" || lower.includes("invalid unique")) {
    return new LiveConnectError("invalid_user", "اسم المستخدم غير صالح أو الحساب غير موجود.", false);
  }
  if (name === "InvalidResponseCompositeError" || lower.includes("room id")) {
    return new LiveConnectError(
      "not_found",
      "تعذر العثور على بث مباشر لهذا الحساب — تأكد من اسم الحساب وأنه يبث الآن.",
      false,
    );
  }
  if (name === "SignatureRateLimitError" || lower.includes("rate limit") || lower.includes("429")) {
    return new LiveConnectError(
      "rate_limited",
      "تم تجاوز حد خادم التوقيع (Euler Stream). انتظر دقيقة أو أضف EULER_API_KEY في ملف ‎.env.local.",
      true,
    );
  }
  if (name === "AlreadyConnectingError" || name === "AlreadyConnectedError") {
    return new LiveConnectError("busy", "يوجد اتصال قيد التنفيذ بالفعل.", false);
  }
  if (name === "ConnectTimeoutError" || lower.includes("timeout") || lower.includes("timed out")) {
    return new LiveConnectError("timeout", "انتهت مهلة الاتصال بـ TikTok — تحقق من الإنترنت وحاول مجددًا.", true);
  }
  if (/enotfound|econnrefused|econnreset|eai_again|network|fetch failed|socket hang up/.test(lower)) {
    return new LiveConnectError("network", "تعذر الوصول إلى خوادم TikTok — تحقق من اتصال الإنترنت.", true);
  }
  if (name === "PremiumFeatureError" || name.includes("SignAPI")) {
    return new LiveConnectError("sign", `خادم التوقيع رفض الطلب: ${message}`, true);
  }
  return new LiveConnectError("unknown", `تعذر الاتصال بالبث: ${message || "خطأ غير معروف"}`, true);
}

export class TikTokProvider extends LiveProvider {
  readonly name = "tiktok-live-connector";
  readonly simulated = false;
  private connection: TikTokLiveConnection | null = null;
  private manualClose = false;

  async connect(username: string): Promise<LiveConnectInfo> {
    await this.disconnect();
    this.manualClose = false;

    const apiKey = process.env.EULER_API_KEY?.trim() || undefined;
    const connection = new TikTokLiveConnection(username, {
      // لا نعالج التعليقات القديمة الموجودة قبل الاتصال حتى لا يُسجَّل أحد بأثر رجعي
      processInitialData: false,
      fetchRoomInfoOnConnect: true,
      enableExtendedGiftInfo: false,
      signApiKey: apiKey,
      wsClientOptions: { handshakeTimeout: 15000 },
    });
    this.connection = connection;

    connection.on(WebcastEvent.CHAT, (data: unknown) => {
      const record = (data ?? {}) as AnyRecord;
      const user = extractUser(record.user);
      const comment = pickString(record.comment, record.content);
      if (!user || !comment) return;
      this.emit("comment", { user, comment, at: Date.now() });
    });

    connection.on(WebcastEvent.LIKE, (data: unknown) => {
      const record = (data ?? {}) as AnyRecord;
      const user = extractUser(record.user);
      const count = Number(record.likeCount ?? record.count ?? 1);
      if (user) this.emit("like", { user, count: Number.isFinite(count) ? count : 1 });
    });

    connection.on(WebcastEvent.GIFT, (data: unknown) => {
      const record = (data ?? {}) as AnyRecord;
      const user = extractUser(record.user);
      if (!user) return;
      const details = (record.giftDetails ?? record.gift ?? {}) as AnyRecord;
      const giftType = Number(details.giftType ?? details.type ?? 0);
      const repeatEnd = Boolean(record.repeatEnd);
      // الهدايا المتتالية (النوع 1) تُحتسب عند نهاية السلسلة فقط
      if (giftType === 1 && !repeatEnd) return;
      const diamonds = Number(details.diamondCount ?? record.diamondCount ?? 0);
      const count = Number(record.repeatCount ?? 1);
      this.emit("gift", {
        user,
        diamonds: Number.isFinite(diamonds) ? diamonds : 0,
        count: Number.isFinite(count) && count > 0 ? count : 1,
        name: pickString(details.giftName, details.name) || "هدية",
      });
    });

    connection.on(WebcastEvent.SHARE, (data: unknown) => {
      const user = extractUser(((data ?? {}) as AnyRecord).user);
      if (user) this.emit("share", { user });
    });

    connection.on(WebcastEvent.FOLLOW, (data: unknown) => {
      const user = extractUser(((data ?? {}) as AnyRecord).user);
      if (user) this.emit("follow", { user });
    });

    connection.on(WebcastEvent.ROOM_USER, (data: unknown) => {
      const count = Number((data as AnyRecord)?.viewerCount ?? (data as AnyRecord)?.total);
      if (Number.isFinite(count) && count >= 0) this.emit("viewers", count);
    });

    connection.on(WebcastEvent.STREAM_END, () => {
      this.emit("streamEnd");
    });

    connection.on(ControlEvent.DISCONNECTED, (info: unknown) => {
      if (this.connection !== connection || this.manualClose) return;
      const record = (info ?? {}) as AnyRecord;
      const reason = pickString(record.reason, record.code ? `code ${String(record.code)}` : "") || "انقطع الاتصال";
      this.emit("disconnected", { reason });
    });

    connection.on(ControlEvent.ERROR, (info: unknown) => {
      const record = (info ?? {}) as AnyRecord;
      const exception = record.exception instanceof Error ? record.exception.message : "";
      const text = pickString(record.info, exception) || "خطأ غير معروف في الاتصال";
      this.emit("warning", { message: text });
    });

    try {
      const state = (await connection.connect()) as unknown as AnyRecord;
      const roomInfo = (state?.roomInfo ?? null) as AnyRecord | null;
      const stats = (roomInfo?.stats ?? roomInfo?.liveRoomStats ?? null) as AnyRecord | null;
      const viewers = Number(roomInfo?.user_count ?? roomInfo?.userCount ?? stats?.userCount);
      return {
        roomId: state?.roomId ? String(state.roomId) : null,
        title: typeof roomInfo?.title === "string" ? roomInfo.title : null,
        viewerCount: Number.isFinite(viewers) ? viewers : null,
      };
    } catch (error) {
      this.connection = null;
      connection.removeAllListeners();
      try {
        await connection.disconnect();
      } catch {
        /* ignore */
      }
      throw describeError(error);
    }
  }

  async disconnect(): Promise<void> {
    const connection = this.connection;
    this.connection = null;
    this.manualClose = true;
    if (!connection) return;
    connection.removeAllListeners();
    try {
      await Promise.race([connection.disconnect(), new Promise((resolve) => setTimeout(resolve, 4000))]);
    } catch {
      /* ignore */
    }
  }
}
