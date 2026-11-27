import { randomUUID } from "node:crypto";
import { primaryKeyword } from "../../lib/constants.ts";
import { isAllowedAvatarUrl, rememberAvatar } from "../avatars.mts";
import type { LiveComment, LiveEngagement, LiveStatus } from "../../lib/types.ts";
import type { Game } from "../game.mts";
import type { Leaderboard } from "../leaderboard.mts";
import type { MusicBot } from "../music.mts";
import { OUTCOME_LABELS } from "../game.mts";
import { logger } from "../logger.mts";
import { LiveConnectError, type LiveCommentEvent, type LiveProvider, type LiveUser } from "./provider.mts";
import { SimulatorProvider } from "./simulator-provider.mts";
import { TikTokProvider } from "./tiktok-provider.mts";
import { LiveUrlError, parseLiveTarget } from "./url.mts";

/**
 * مدير الاتصال بالبث: يختار الموفّر، يتابع الحالة، يعيد الاتصال تلقائيًا عند الانقطاع،
 * ويمرّر التعليقات لنظام التسجيل.
 */

const MAX_RETRIES = 10;
const COMMENT_FEED_SIZE = 80;

export class LiveManager {
  private game: Game;
  private leaderboard: Leaderboard;
  private music: MusicBot;
  private emitStatus: (status: LiveStatus) => void;
  private emitComment: (comment: LiveComment) => void;
  private emitEngage: (engagement: LiveEngagement) => void;

  private provider: LiveProvider | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private wantConnected = false;
  private target: { username: string; simulate: boolean } | null = null;
  private feed: LiveComment[] = [];
  private statusTimer: ReturnType<typeof setTimeout> | null = null;

  status: LiveStatus = {
    status: "idle",
    provider: "tiktok-live-connector",
    username: null,
    roomId: null,
    error: null,
    connectedAt: null,
    commentCount: 0,
    registeredCount: 0,
    viewerCount: null,
    reconnectAttempt: 0,
    nextRetryAt: null,
    simulated: false,
  };

  constructor(
    game: Game,
    leaderboard: Leaderboard,
    music: MusicBot,
    emitStatus: (status: LiveStatus) => void,
    emitComment: (comment: LiveComment) => void,
    emitEngage: (engagement: LiveEngagement) => void = () => undefined,
  ) {
    this.game = game;
    this.leaderboard = leaderboard;
    this.music = music;
    this.emitStatus = emitStatus;
    this.emitComment = emitComment;
    this.emitEngage = emitEngage;
  }

  /** نرسل اللايكات والهدايا للألعاب */
  private engage(kind: "like" | "gift", user: LiveUser, amount: number) {
    const hasAvatar = isAllowedAvatarUrl(user.avatarUrl);
    if (hasAvatar && user.avatarUrl) rememberAvatar(user.uniqueId, user.avatarUrl);
    this.emitEngage({
      id: randomUUID(),
      kind,
      uniqueId: user.uniqueId,
      nickname: user.nickname || user.uniqueId,
      avatar: hasAvatar ? `/api/avatar/u/${encodeURIComponent(user.uniqueId)}` : undefined,
      amount: Math.max(1, Math.round(amount)),
      at: Date.now(),
    });
  }

  /** لايك أو هدية تجريبية من مركز التحكم */
  injectTestEngage(kind: "like" | "gift", nickname: string, uniqueId: string, amount: number) {
    const cleanId = uniqueId.trim().replace(/^@/, "") || `test_${Math.floor(Math.random() * 9999)}`;
    this.engage(kind, { uniqueId: cleanId, nickname: nickname.trim() || cleanId }, amount);
  }

  recentComments(): LiveComment[] {
    return [...this.feed];
  }

  private update(patch: Partial<LiveStatus>, immediate = false) {
    this.status = { ...this.status, ...patch };
    if (immediate) {
      if (this.statusTimer) clearTimeout(this.statusTimer);
      this.statusTimer = null;
      this.emitStatus(this.status);
      return;
    }
    // العدادات تتغير بسرعة — نرسلها بحد أقصى 4 مرات في الثانية
    if (this.statusTimer) return;
    this.statusTimer = setTimeout(() => {
      this.statusTimer = null;
      this.emitStatus(this.status);
    }, 250);
  }

  private createProvider(simulate: boolean): LiveProvider {
    const provider: LiveProvider = simulate
      ? new SimulatorProvider(() => primaryKeyword(this.game.registration.keyword))
      : new TikTokProvider();
    provider.on("comment", (event) => this.handleComment(event));
    provider.on("viewers", (count) => this.update({ viewerCount: count }));
    provider.on("like", ({ user, count }) => {
      this.leaderboard.like(user, count);
      this.engage("like", user, count);
    });
    provider.on("gift", ({ user, diamonds, count }) => {
      this.leaderboard.gift(user, diamonds, count);
      this.engage("gift", user, diamonds * count);
    });
    provider.on("share", ({ user }) => this.leaderboard.share(user));
    provider.on("follow", ({ user }) => this.leaderboard.follow(user));
    provider.on("disconnected", ({ reason }) => this.handleDrop(reason));
    provider.on("streamEnd", () => void this.handleStreamEnd());
    provider.on("warning", ({ message }) => logger.warn("live", `تحذير من الموفّر: ${message}`));
    return provider;
  }

  async connect(input: string, simulate: boolean): Promise<LiveStatus> {
    let username: string;
    try {
      username = simulate
        ? await parseLiveTarget(input).catch(() => "demo")
        : await parseLiveTarget(input);
    } catch (error) {
      const message = error instanceof LiveUrlError ? error.message : "تعذر قراءة الرابط";
      this.update({ status: "error", error: message }, true);
      throw new LiveConnectError("bad_url", message, false);
    }

    await this.teardown();
    this.wantConnected = true;
    this.target = { username, simulate };
    this.feed = [];
    this.update(
      {
        status: "connecting",
        provider: simulate ? "simulator" : "tiktok-live-connector",
        username,
        roomId: null,
        error: null,
        connectedAt: null,
        commentCount: 0,
        registeredCount: 0,
        viewerCount: null,
        reconnectAttempt: 0,
        nextRetryAt: null,
        simulated: simulate,
      },
      true,
    );
    logger.info("live", `بدء الاتصال ببث @${username}${simulate ? " (محاكاة)" : ""}`);
    await this.attempt();
    return this.status;
  }

  private async attempt() {
    if (!this.wantConnected || !this.target) return;
    const { username, simulate } = this.target;
    const provider = this.createProvider(simulate);
    this.provider = provider;
    try {
      const info = await provider.connect(username);
      if (this.provider !== provider || !this.wantConnected) {
        await provider.disconnect();
        return;
      }
      this.update(
        {
          status: "connected",
          roomId: info.roomId,
          error: null,
          connectedAt: this.status.connectedAt ?? Date.now(),
          viewerCount: info.viewerCount ?? this.status.viewerCount,
          reconnectAttempt: 0,
          nextRetryAt: null,
        },
        true,
      );
      logger.info("live", `تم الاتصال بنجاح ببث @${username} — الغرفة ${info.roomId ?? "؟"}`);
    } catch (error) {
      provider.removeAllListeners();
      if (this.provider === provider) this.provider = null;
      const failure =
        error instanceof LiveConnectError
          ? error
          : new LiveConnectError("unknown", error instanceof Error ? error.message : "خطأ غير معروف", true);
      logger.error("live", `فشل الاتصال ببث @${username}: ${failure.message}`);

      const isReconnect = this.status.reconnectAttempt > 0;
      if (isReconnect && failure.code === "offline") {
        this.wantConnected = false;
        this.update({ status: "ended", error: "انتهى البث المباشر أو أصبح الحساب غير متصل.", nextRetryAt: null }, true);
        return;
      }
      if (isReconnect && failure.retryable) {
        this.scheduleRetry(failure.message);
        return;
      }
      this.wantConnected = false;
      this.update({ status: "error", error: failure.message, nextRetryAt: null }, true);
      throw failure;
    }
  }

  private scheduleRetry(reason: string) {
    if (!this.wantConnected) return;
    const attempt = this.status.reconnectAttempt + 1;
    if (attempt > MAX_RETRIES) {
      this.wantConnected = false;
      this.update(
        { status: "error", error: `تعذرت إعادة الاتصال بعد ${MAX_RETRIES} محاولات. (${reason})`, nextRetryAt: null },
        true,
      );
      logger.error("live", "توقفت محاولات إعادة الاتصال");
      return;
    }
    const delay = Math.min(60_000, 1500 * 2 ** (attempt - 1)) + Math.floor(Math.random() * 800);
    this.update(
      { status: "reconnecting", error: reason, reconnectAttempt: attempt, nextRetryAt: Date.now() + delay },
      true,
    );
    logger.warn("live", `إعادة الاتصال (محاولة ${attempt}/${MAX_RETRIES}) بعد ${Math.round(delay / 1000)} ث — ${reason}`);
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.attempt().catch(() => undefined);
    }, delay);
  }

  private handleDrop(reason: string) {
    if (!this.wantConnected) return;
    logger.warn("live", `انقطع الاتصال بالبث: ${reason}`);
    const provider = this.provider;
    this.provider = null;
    provider?.removeAllListeners();
    void provider?.disconnect();
    this.scheduleRetry(`انقطع الاتصال: ${reason}`);
  }

  private async handleStreamEnd() {
    logger.info("live", "أنهى صاحب الحساب البث المباشر");
    this.wantConnected = false;
    await this.teardown();
    this.update({ status: "ended", error: "انتهى البث المباشر.", nextRetryAt: null }, true);
  }

  private handleComment(event: LiveCommentEvent) {
    this.update({ commentCount: this.status.commentCount + 1 });
    const hasAvatar = isAllowedAvatarUrl(event.user.avatarUrl);
    if (hasAvatar && event.user.avatarUrl) rememberAvatar(event.user.uniqueId, event.user.avatarUrl);
    this.leaderboard.comment(event.user);
    const songOutcome = this.music.handleComment(event.user, event.comment);
    const outcome = this.game.tryRegister(event.user, event.comment);
    const matched = outcome.ok || outcome.reason !== "no_keyword" || Boolean(songOutcome);
    if (outcome.ok) this.update({ registeredCount: this.status.registeredCount + 1 });

    const stored = outcome.ok ? undefined : this.game.players.find((p) => p.uniqueId === event.user.uniqueId);
    const comment: LiveComment = {
      id: randomUUID(),
      uniqueId: event.user.uniqueId,
      nickname: event.user.nickname || event.user.uniqueId,
      avatar:
        (outcome.ok ? outcome.player.avatar : stored ? this.game.publicPlayer(stored).avatar : undefined) ??
        (hasAvatar ? `/api/avatar/u/${encodeURIComponent(event.user.uniqueId)}` : undefined),
      comment: event.comment.slice(0, 300),
      matched,
      outcome: outcome.ok ? OUTCOME_LABELS.registered : OUTCOME_LABELS[outcome.reason] || songOutcome || undefined,
      at: event.at,
    };
    this.feed.push(comment);
    if (this.feed.length > COMMENT_FEED_SIZE) this.feed.shift();
    this.emitComment(comment);
  }

  /** تعليق تجريبي من مركز التحكم — يمر بنفس منطق التسجيل */
  injectTestComment(nickname: string, uniqueId: string, text: string) {
    const cleanId = uniqueId.trim().replace(/^@/, "") || `test_${Math.floor(Math.random() * 9999)}`;
    this.handleComment({
      user: { uniqueId: cleanId, nickname: nickname.trim() || cleanId },
      comment: text.trim() || primaryKeyword(this.game.registration.keyword),
      at: Date.now(),
    });
  }

  private async teardown() {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    const provider = this.provider;
    this.provider = null;
    if (provider) {
      provider.removeAllListeners();
      await provider.disconnect();
    }
  }

  async disconnect(): Promise<LiveStatus> {
    this.wantConnected = false;
    await this.teardown();
    if (this.status.username) logger.info("live", `تم قطع الاتصال ببث @${this.status.username} يدويًا`);
    this.update({ status: "idle", error: null, nextRetryAt: null, reconnectAttempt: 0, roomId: null }, true);
    return this.status;
  }
}
