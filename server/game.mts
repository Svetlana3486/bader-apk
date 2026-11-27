import { randomInt, randomUUID } from "node:crypto";
import { CATEGORY_IDS, DEFAULT_KEYWORD, DEFAULT_PENALTIES, PENALTIES_V2 } from "../lib/constants.ts";
import type {
  VipMember,
  BankSlice,
  BoldnessLevel,
  CategoryId,
  CategoryOverride,
  BrandingSettings,
  ConfigSlice,
  GameSlice,
  GameStats,
  HistoryEntry,
  PenaltySettings,
  Player,
  Question,
  QuestionOverride,
  QuestionResult,
  RegistrationSettings,
  StageQuestion,
  StageState,
  WheelSettings,
} from "../lib/types.ts";
import { cacheAvatar } from "./avatars.mts";
import type { Database, StoredPlayer } from "./db.mts";
import { logger } from "./logger.mts";
import { cleanNickname, cleanUniqueId, matchesKeyword, normalizeText } from "./registration.mts";
import type { LiveUser } from "./live/provider.mts";

export type Channel = "game" | "history" | "bank" | "config" | "stage";

export class CommandError extends Error {}

interface RoundState {
  round: number;
  selectedThisRound: string[];
  seenThisRound: string[];
  stats: GameStats;
  lastWinnerId: string | null;
  nextNumber: number;
}

interface RegistrationSession {
  open: boolean;
  startedAt: number | null;
  closesAt: number | null;
  everRegistered: string[];
  removed: string[];
  sessionRegistered: number;
  rejected: number;
}

export type RegisterOutcome =
  | { ok: true; player: Player }
  | { ok: false; reason: "closed" | "no_keyword" | "invalid" | "duplicate" | "duplicate_name" | "once" | "removed" | "full" };

export const OUTCOME_LABELS: Record<string, string> = {
  registered: "تم التسجيل ✅",
  closed: "التسجيل مغلق",
  no_keyword: "",
  invalid: "حساب غير صالح",
  duplicate: "مسجّل مسبقًا",
  duplicate_name: "اسم مكرر",
  once: "سجّل مرة سابقًا",
  removed: "محذوف — إعادة التسجيل غير مسموحة",
  full: "اكتمل العدد",
};

const DEFAULT_REGISTRATION: RegistrationSettings = {
  keyword: DEFAULT_KEYWORD,
  enabled: true,
  maxParticipants: 0,
  oncePerSession: false,
  allowReRegisterAfterDelete: true,
  autoClose: false,
  durationMinutes: 0,
  preventDuplicateNames: false,
  matchMode: "word",
};

const DEFAULT_WHEEL: WheelSettings = { removeAfterPick: false, showAvatars: true };
const DEFAULT_BRANDING: BrandingSettings = { logoScale: 1, titleScale: 1, wheelScale: 1, showLeaderboard: true, bannerFit: true, bannerZoom: 100, bannerX: 50, bannerY: 50, bannerDim: 45, bannerVersion: 0 };

const DEFAULT_STAGE: StageState = {
  phase: "idle",
  spin: null,
  winnerId: null,
  pickedCategory: null,
  question: null,
  isBonus: false,
  result: null,
  penalty: null,
  rotation: 0,
  updatedAt: 0,
};

const VALID_CATEGORIES = new Set<string>(CATEGORY_IDS);

/* ───── أدوات تحقق ───── */

function asObject(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asString(value: unknown, max: number, field = "القيمة"): string {
  if (typeof value !== "string") throw new CommandError(`${field} غير صالحة`);
  return value.trim().slice(0, max);
}

function asBool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function asInt(value: unknown, min: number, max: number, fallback: number): number {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number)));
}

function asLevel(value: unknown): BoldnessLevel {
  return value === 1 || value === 3 ? value : 2;
}

function asCategory(value: unknown): CategoryId {
  if (typeof value !== "string" || !VALID_CATEGORIES.has(value)) throw new CommandError("التصنيف غير صالح");
  return value as CategoryId;
}

function parseNames(raw: string): string[] {
  return raw
    .split(/[\n,،;؛]+/)
    .map((name) => name.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

export class Game {
  private db: Database;
  private onChange: (channels: Set<Channel>) => void;
  private onEvent: (name: string, data: unknown, audience: "all" | "admin") => void;

  players: StoredPlayer[] = [];
  history: HistoryEntry[] = [];
  roundState: RoundState;
  bank: BankSlice;
  wheel: WheelSettings;
  branding: BrandingSettings;
  vips: VipMember[];
  registration: RegistrationSettings;
  session: RegistrationSession;
  stage: StageState;

  private dirty = new Set<Channel>();
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private spinTimer: ReturnType<typeof setTimeout> | null = null;
  private registrationTimer: ReturnType<typeof setInterval>;

  constructor(
    db: Database,
    onChange: (channels: Set<Channel>) => void,
    onEvent: (name: string, data: unknown, audience: "all" | "admin") => void,
  ) {
    this.db = db;
    this.onChange = onChange;
    this.onEvent = onEvent;

    this.players = db.loadPlayers();
    this.history = db.loadHistory(500);
    this.roundState = {
      round: 1,
      selectedThisRound: [],
      seenThisRound: [],
      stats: { totalSpins: 0, answered: 0, skipped: 0 },
      lastWinnerId: null,
      nextNumber: 1,
      ...db.getKV<Partial<RoundState>>("round", {}),
    };
    const maxNumber = this.players.reduce((max, player) => Math.max(max, player.number), 0);
    this.roundState.nextNumber = Math.max(this.roundState.nextNumber, maxNumber + 1);

    const bankKV = db.getKV<Partial<BankSlice>>("bank", {});
    this.bank = {
      customQuestions: db.loadCustomQuestions(),
      overrides: bankKV.overrides ?? {},
      hiddenQuestions: bankKV.hiddenQuestions ?? [],
      categories: bankKV.categories ?? {},
      penalties: bankKV.penalties ?? { enabled: true, list: [...DEFAULT_PENALTIES] },
    };
    // الدفعة الثانية من العقوبات تنضاف مرة وحدة (بدون ما نرجع اللي حذفته)
    if (!db.getKV<boolean>("penalties_v2_added", false)) {
      const list = this.bank.penalties.list;
      this.bank.penalties = { ...this.bank.penalties, list: [...list, ...PENALTIES_V2.filter((item) => !list.includes(item))] };
      db.setKV("bank", { ...bankKV, penalties: this.bank.penalties });
      db.setKV("penalties_v2_added", true);
    }
    this.wheel = { ...DEFAULT_WHEEL, ...db.getKV<Partial<WheelSettings>>("wheel", {}) };
    this.branding = { ...DEFAULT_BRANDING, ...db.getKV<Partial<BrandingSettings>>("branding", {}) };
    // أول تشغيل: محمد الابرزي (DEV) بإعدادات البنر القديمة
    this.vips = db.getKV<VipMember[] | null>("vips", null) ?? [
      {
        id: "pwrd",
        uniqueIds: ["pwrd"],
        names: ["محمد الابرزي"],
        badge: "DEV",
        theme: "red",
        bannerVersion: this.branding.bannerVersion ?? 0,
        bannerFit: this.branding.bannerFit ?? true,
        bannerZoom: this.branding.bannerZoom ?? 100,
        bannerX: this.branding.bannerX ?? 50,
        bannerY: this.branding.bannerY ?? 50,
        bannerDim: this.branding.bannerDim ?? 45,
      },
    ];
    this.vips = this.vips.map((vip) => (vip.theme ? vip : { ...vip, theme: vip.id === "pwrd" ? "red" : "gold" }));
    this.registration = { ...DEFAULT_REGISTRATION, ...db.getKV<Partial<RegistrationSettings>>("registration", {}) };
    this.session = {
      open: this.registration.enabled,
      startedAt: null,
      closesAt: null,
      everRegistered: [],
      removed: [],
      sessionRegistered: 0,
      rejected: 0,
      ...db.getKV<Partial<RegistrationSession>>("registration_session", {}),
    };
    this.stage = { ...DEFAULT_STAGE, ...db.getKV<Partial<StageState>>("stage", {}) };

    // استكمال دوران انقطع بسبب إعادة تشغيل الخادم
    if (this.stage.phase === "spinning" && this.stage.spin) {
      const remaining = this.stage.spin.startedAt + this.stage.spin.duration - Date.now();
      this.spinTimer = setTimeout(() => this.finishSpin(), Math.max(0, remaining));
    }

    this.registrationTimer = setInterval(() => this.checkRegistrationTimer(), 1000);
  }

  dispose() {
    clearInterval(this.registrationTimer);
    if (this.spinTimer) clearTimeout(this.spinTimer);
  }

  /* ───── البث للعملاء ───── */

  private touch(...channels: Channel[]) {
    channels.forEach((channel) => this.dirty.add(channel));
    if (this.flushTimer) return;
    // دمج التحديثات المتتالية (مثل دفعة تسجيلات) في رسالة واحدة
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      const channels = new Set(this.dirty);
      this.dirty.clear();
      this.onChange(channels);
    }, 60);
  }

  private saveRound() {
    this.db.setKV("round", this.roundState);
  }

  private saveBankMeta() {
    const { overrides, hiddenQuestions, categories, penalties } = this.bank;
    this.db.setKV("bank", { overrides, hiddenQuestions, categories, penalties });
  }

  private saveSession() {
    this.db.setKV("registration_session", this.session);
  }

  private saveStage() {
    this.db.setKV("stage", this.stage);
  }

  /* ───── الإسقاطات العامة ───── */

  publicPlayer(player: StoredPlayer): Player {
    return {
      id: player.id,
      name: player.name,
      active: player.active,
      excluded: player.excluded,
      createdAt: player.createdAt,
      number: player.number,
      source: player.source,
      uniqueId: player.uniqueId,
      pinned: player.pinned,
      avatar: player.avatarFile ? `/api/avatar/${encodeURIComponent(player.id)}?v=${player.avatarFile.slice(0, 8)}` : undefined,
    };
  }

  gameSlice(): GameSlice {
    const { round, selectedThisRound, seenThisRound, stats, lastWinnerId } = this.roundState;
    return {
      players: this.players.map((player) => this.publicPlayer(player)),
      round,
      selectedThisRound,
      seenThisRound,
      stats,
      lastWinnerId,
    };
  }

  bankSlice(full: boolean): BankSlice {
    if (full) return this.bank;
    return {
      customQuestions: [],
      overrides: {},
      hiddenQuestions: [],
      categories: this.bank.categories,
      penalties: { enabled: this.bank.penalties.enabled, list: [] },
    };
  }

  configSlice(): ConfigSlice {
    return {
      wheel: this.wheel,
      branding: this.branding,
      vips: this.vips,
      registration: {
        settings: this.registration,
        open: this.isRegistrationOpen(),
        sessionStartedAt: this.session.startedAt,
        closesAt: this.session.closesAt,
        sessionRegistered: this.session.sessionRegistered,
        rejected: this.session.rejected,
      },
    };
  }

  findPlayer(id: string): StoredPlayer | undefined {
    return this.players.find((player) => player.id === id);
  }

  /* ───── التسجيل من التعليقات ───── */

  isRegistrationOpen(): boolean {
    return this.registration.enabled && this.session.open;
  }

  private checkRegistrationTimer() {
    if (!this.isRegistrationOpen() || !this.session.closesAt) return;
    if (Date.now() >= this.session.closesAt) {
      this.closeRegistration("انتهت مدة التسجيل");
    }
  }

  private closeRegistration(reason: string) {
    this.session.open = false;
    this.session.closesAt = null;
    this.saveSession();
    this.touch("config");
    logger.info("registration", `تم إغلاق التسجيل: ${reason}`);
    this.onEvent("registrationClosed", { reason }, "all");
  }

  openRegistration() {
    this.registration.enabled = true;
    this.db.setKV("registration", this.registration);
    this.session.open = true;
    this.session.startedAt = Date.now();
    this.session.closesAt =
      this.registration.autoClose && this.registration.durationMinutes > 0
        ? Date.now() + this.registration.durationMinutes * 60_000
        : null;
    this.saveSession();
    this.touch("config");
    logger.info("registration", `تم فتح التسجيل — الكلمة: «${this.registration.keyword}»`);
  }

  private countForLimit(): number {
    return this.players.filter((player) => player.active).length;
  }

  wantsToRegister(comment: string): boolean {
    return matchesKeyword(comment, this.registration.keyword, this.registration.matchMode);
  }

  tryRegister(user: LiveUser, comment: string): RegisterOutcome {
    if (!this.wantsToRegister(comment)) return { ok: false, reason: "no_keyword" };

    const reject = (reason: Exclude<RegisterOutcome, { ok: true }>["reason"]): RegisterOutcome => {
      this.session.rejected += 1;
      this.touch("config");
      return { ok: false, reason };
    };

    if (!this.isRegistrationOpen()) return reject("closed");
    const uniqueId = cleanUniqueId(user.uniqueId);
    if (!uniqueId) return reject("invalid");
    const key = uniqueId.toLowerCase();

    // قاعدة ثابتة: لا يُسجل نفس الحساب مرتين
    if (this.players.some((player) => player.uniqueId?.toLowerCase() === key)) return reject("duplicate");

    const nickname = cleanNickname(user.nickname, uniqueId);
    if (this.registration.preventDuplicateNames) {
      const normalized = normalizeText(nickname);
      if (this.players.some((player) => normalizeText(player.name) === normalized)) return reject("duplicate_name");
    }

    if (this.registration.oncePerSession && this.session.everRegistered.includes(key)) return reject("once");
    if (!this.registration.allowReRegisterAfterDelete && this.session.removed.includes(key)) return reject("removed");

    const max = this.registration.maxParticipants;
    if (max > 0 && this.countForLimit() >= max) {
      if (this.registration.autoClose) this.closeRegistration("اكتمل العدد الأقصى");
      return reject("full");
    }

    const player: StoredPlayer = {
      id: `tt-${randomUUID()}`,
      name: nickname,
      uniqueId,
      avatarRemote: user.avatarUrl,
      source: "tiktok",
      active: true,
      excluded: false,
      pinned: false,
      createdAt: Date.now(),
      number: this.roundState.nextNumber++,
    };
    this.players.push(player);
    this.db.upsertPlayer(player);
    this.saveRound();
    if (!this.session.everRegistered.includes(key)) this.session.everRegistered.push(key);
    this.session.removed = this.session.removed.filter((item) => item !== key);
    this.session.sessionRegistered += 1;
    this.saveSession();
    this.touch("game", "config");

    const publicPlayer = this.publicPlayer(player);
    this.onEvent("registered", publicPlayer, "all");
    logger.info("registration", `تسجيل جديد #${player.number}: ${nickname} (@${uniqueId})`);

    if (max > 0 && this.countForLimit() >= max && this.registration.autoClose) {
      this.closeRegistration("اكتمل العدد الأقصى");
    }

    if (user.avatarUrl) {
      void cacheAvatar(user.avatarUrl).then((file) => {
        const current = this.findPlayer(player.id);
        if (!file || !current) return;
        current.avatarFile = file;
        this.db.upsertPlayer(current);
        this.touch("game");
      });
    }
    return { ok: true, player: publicPlayer };
  }

  /* ───── الدوران ───── */

  private activePlayers(): StoredPlayer[] {
    return this.players.filter((player) => player.active && !player.excluded);
  }

  private spin(speed: number, avoidId?: string) {
    if (this.stage.phase === "spinning") throw new CommandError("العجلة تدور بالفعل");
    const active = this.activePlayers();
    if (!active.length) throw new CommandError("أضف لاعبًا واحدًا على الأقل قبل التدوير");

    let pool = active.filter((player) => !this.roundState.selectedThisRound.includes(player.id));
    let newRound = false;
    if (!pool.length) {
      pool = active;
      newRound = true;
    }
    const avoidable = avoidId ? pool.filter((player) => player.id !== avoidId) : pool;
    const finalPool = avoidable.length ? avoidable : pool;
    const chosen = finalPool[randomInt(finalPool.length)];
    const targetIndex = active.findIndex((player) => player.id === chosen.id);

    if (newRound) {
      this.roundState.round += 1;
      this.roundState.selectedThisRound = [];
      this.roundState.seenThisRound = [];
      this.roundState.lastWinnerId = null;
      this.onEvent("toast", { message: "انتهت الجولة — بدأنا جولة جديدة 🔄", tone: "info" }, "admin");
    }

    const count = active.length;
    const seg = 360 / count;
    const centerAngle = targetIndex * seg + seg / 2;
    const jitter = (Math.random() - 0.5) * seg * 0.6;
    const finalMod = (((360 - centerAngle - jitter) % 360) + 360) % 360;
    const startRotation = ((this.stage.rotation % 360) + 360) % 360;
    const delta = (((finalMod - startRotation) % 360) + 360) % 360;
    const safeSpeed = speed === 1 || speed === 3 ? speed : 2;
    const baseTurns = safeSpeed === 3 ? 5 : safeSpeed === 2 ? 7 : 9;
    const turns = baseTurns + randomInt(3);
    const baseDuration = safeSpeed === 3 ? 4200 : safeSpeed === 2 ? 6200 : 8200;
    const duration = Math.round(baseDuration + Math.min(1400, count * 20) + Math.random() * 400);

    this.stage = {
      ...DEFAULT_STAGE,
      phase: "spinning",
      rotation: startRotation,
      spin: {
        id: randomUUID(),
        entries: active.map((player) => {
          const view = this.publicPlayer(player);
          return { id: view.id, name: view.name, avatar: view.avatar };
        }),
        targetIndex,
        targetId: chosen.id,
        startRotation,
        endRotation: startRotation + turns * 360 + delta,
        duration,
        startedAt: Date.now() + 150,
      },
      updatedAt: Date.now(),
    };
    this.roundState.stats.totalSpins += 1;
    this.saveRound();
    this.saveStage();
    this.touch("stage", "game");
    if (this.spinTimer) clearTimeout(this.spinTimer);
    this.spinTimer = setTimeout(() => this.finishSpin(), duration + 150);
  }

  private finishSpin() {
    this.spinTimer = null;
    const spin = this.stage.spin;
    if (!spin || this.stage.phase !== "spinning") return;
    const winner = this.findPlayer(spin.targetId);
    this.stage = {
      ...this.stage,
      phase: winner ? "winner" : "idle",
      rotation: ((spin.endRotation % 360) + 360) % 360,
      winnerId: winner?.id ?? null,
      updatedAt: Date.now(),
    };
    if (winner) {
      if (!this.roundState.selectedThisRound.includes(winner.id)) {
        this.roundState.selectedThisRound.push(winner.id);
      }
      this.roundState.lastWinnerId = winner.id;
      if (this.wheel.removeAfterPick) {
        winner.excluded = true;
        this.db.upsertPlayer(winner);
      }
      logger.info("wheel", `العجلة اختارت: ${winner.name}`);
    }
    this.saveRound();
    this.saveStage();
    this.touch("stage", "game");
  }

  private setStage(patch: Partial<StageState>) {
    this.stage = { ...this.stage, ...patch, updatedAt: Date.now() };
    this.saveStage();
    this.touch("stage");
  }

  private pickPenalty(): string | null {
    const list = this.bank.penalties.list.filter(Boolean);
    if (!this.bank.penalties.enabled || !list.length) return null;
    return list[randomInt(list.length)];
  }

  private recordHistory(entry: Omit<HistoryEntry, "id" | "round" | "at">) {
    const full: HistoryEntry = { ...entry, id: `history-${randomUUID()}`, round: this.roundState.round, at: Date.now() };
    this.history = [full, ...this.history].slice(0, 500);
    this.db.insertHistory(full);
    if (entry.result === "answered") this.roundState.stats.answered += 1;
    if (entry.result === "skipped") this.roundState.stats.skipped += 1;
    this.saveRound();
    this.touch("history", "game");
  }

  /* ───── الأوامر ───── */

  private saveVips() {
    this.db.setKV("vips", this.vips);
    this.touch("config");
  }

  handle(name: string, rawPayload: unknown): unknown {
    const payload = asObject(rawPayload);
    switch (name) {
      /* المشاركون */
      case "players.add": {
        const raw = typeof payload.raw === "string" ? payload.raw : "";
        const names = parseNames(raw).map((item) => item.slice(0, 40));
        const uniqueRaw = typeof payload.uniqueId === "string" ? payload.uniqueId : "";
        const uniqueId = uniqueRaw ? cleanUniqueId(uniqueRaw) : null;
        if (uniqueRaw && !uniqueId) throw new CommandError("اسم مستخدم TikTok غير صالح");
        if (!names.length) throw new CommandError("اكتب اسمًا واحدًا على الأقل");
        let added = 0;
        let duplicates = 0;
        const existing = new Set(this.players.map((player) => player.name.toLowerCase()));
        const existingIds = new Set(this.players.map((player) => player.uniqueId?.toLowerCase()).filter(Boolean));
        names.forEach((name, index) => {
          const key = name.toLowerCase();
          const idForThis = names.length === 1 ? uniqueId : null;
          if (existing.has(key) || (idForThis && existingIds.has(idForThis.toLowerCase()))) {
            duplicates += 1;
            return;
          }
          existing.add(key);
          added += 1;
          const player: StoredPlayer = {
            id: `player-${randomUUID()}`,
            name,
            uniqueId: idForThis ?? undefined,
            source: "manual",
            active: true,
            excluded: false,
            pinned: false,
            createdAt: Date.now() + index,
            number: this.roundState.nextNumber++,
          };
          this.players.push(player);
          this.db.upsertPlayer(player);
        });
        this.saveRound();
        this.touch("game", "config");
        return { added, duplicates };
      }
      case "players.remove": {
        const id = asString(payload.id, 120);
        const player = this.findPlayer(id);
        if (!player) throw new CommandError("المشارك غير موجود");
        this.players = this.players.filter((item) => item.id !== id);
        this.db.deletePlayer(id);
        if (player.uniqueId) {
          const key = player.uniqueId.toLowerCase();
          if (!this.session.removed.includes(key)) this.session.removed.push(key);
          this.saveSession();
        }
        this.roundState.selectedThisRound = this.roundState.selectedThisRound.filter((item) => item !== id);
        if (this.roundState.lastWinnerId === id) this.roundState.lastWinnerId = null;
        this.saveRound();
        this.touch("game", "config");
        return { ok: true };
      }
      case "players.setExcluded":
      case "players.toggleExcluded": {
        const player = this.findPlayer(asString(payload.id, 120));
        if (!player) throw new CommandError("المشارك غير موجود");
        player.excluded = name === "players.setExcluded" ? asBool(payload.value, true) : !player.excluded;
        this.db.upsertPlayer(player);
        this.touch("game");
        return { excluded: player.excluded };
      }
      case "players.togglePin": {
        const player = this.findPlayer(asString(payload.id, 120));
        if (!player) throw new CommandError("المشارك غير موجود");
        player.pinned = !player.pinned;
        this.db.upsertPlayer(player);
        this.touch("game");
        return { pinned: player.pinned };
      }
      case "players.activateAll": {
        this.players.forEach((player) => {
          player.active = true;
          player.excluded = false;
          this.db.upsertPlayer(player);
        });
        this.roundState.selectedThisRound = [];
        this.roundState.seenThisRound = [];
        this.roundState.lastWinnerId = null;
        this.saveRound();
        this.touch("game");
        return { ok: true };
      }
      case "players.clear": {
        const keepPinned = asBool(payload.keepPinned, false);
        const removed = this.players.filter((player) => !(keepPinned && player.pinned));
        this.players = this.players.filter((player) => keepPinned && player.pinned);
        this.db.deletePlayers(removed.map((player) => player.id));
        const keep = new Set(this.players.map((player) => player.id));
        this.roundState.selectedThisRound = this.roundState.selectedThisRound.filter((id) => keep.has(id));
        this.roundState.seenThisRound = [];
        this.roundState.lastWinnerId = null;
        if (!this.players.length) this.roundState.nextNumber = 1;
        this.saveRound();
        if (this.stage.phase !== "spinning") this.setStage({ ...DEFAULT_STAGE, rotation: this.stage.rotation });
        this.touch("game");
        return { removed: removed.length };
      }

      /* الجولات */
      case "round.markSelected": {
        const id = asString(payload.id, 120);
        if (!this.roundState.selectedThisRound.includes(id)) this.roundState.selectedThisRound.push(id);
        this.roundState.lastWinnerId = id;
        this.saveRound();
        this.touch("game");
        return { ok: true };
      }
      case "round.unmarkSelected": {
        const id = asString(payload.id, 120);
        this.roundState.selectedThisRound = this.roundState.selectedThisRound.filter((item) => item !== id);
        if (this.roundState.lastWinnerId === id) this.roundState.lastWinnerId = null;
        this.saveRound();
        this.touch("game");
        return { ok: true };
      }
      case "round.new": {
        this.roundState.round += 1;
        this.roundState.selectedThisRound = [];
        this.roundState.seenThisRound = [];
        this.roundState.lastWinnerId = null;
        this.saveRound();
        if (this.stage.phase !== "spinning") this.setStage({ ...DEFAULT_STAGE, rotation: this.stage.rotation });
        this.touch("game");
        return { round: this.roundState.round };
      }
      case "round.reset":
      case "game.reset": {
        this.roundState.round = 1;
        this.roundState.selectedThisRound = [];
        this.roundState.seenThisRound = [];
        this.roundState.lastWinnerId = null;
        if (name === "game.reset") {
          this.roundState.stats = { totalSpins: 0, answered: 0, skipped: 0 };
          this.history = [];
          this.db.clearHistory();
          this.touch("history");
        }
        this.saveRound();
        if (this.stage.phase !== "spinning") this.setStage({ ...DEFAULT_STAGE, rotation: this.stage.rotation });
        this.touch("game");
        return { ok: true };
      }
      case "seen.mark": {
        const id = asString(payload.id, 120);
        if (!this.roundState.seenThisRound.includes(id)) this.roundState.seenThisRound.push(id);
        this.saveRound();
        this.touch("game");
        return { ok: true };
      }
      case "seen.reset": {
        this.roundState.seenThisRound = [];
        this.saveRound();
        this.touch("game");
        return { ok: true };
      }

      /* السجل */
      case "history.record": {
        const result: QuestionResult =
          payload.result === "skipped" || payload.result === "bonus" ? payload.result : "answered";
        this.recordHistory({
          playerId: asString(payload.playerId ?? "", 120),
          playerName: asString(payload.playerName, 60, "اسم اللاعب"),
          question: asString(payload.question, 500, "السؤال"),
          category: payload.category === "random" ? "random" : asCategory(payload.category),
          level: asLevel(payload.level),
          result,
          penalty: typeof payload.penalty === "string" ? payload.penalty.slice(0, 200) : undefined,
        });
        return { ok: true };
      }
      case "history.clear": {
        this.history = [];
        this.db.clearHistory();
        this.roundState.stats = { ...this.roundState.stats, answered: 0, skipped: 0 };
        this.saveRound();
        this.touch("history", "game");
        return { ok: true };
      }

      /* بنك الأسئلة */
      case "bank.add": {
        const text = asString(payload.text, 500, "السؤال");
        if (text.length < 4) throw new CommandError("اكتب سؤالًا أطول قليلًا");
        const question: Question = {
          id: `custom-${randomUUID()}`,
          text,
          category: asCategory(payload.category),
          level: asLevel(payload.level),
          source: "custom",
        };
        this.bank.customQuestions = [question, ...this.bank.customQuestions];
        this.db.upsertCustomQuestion(question);
        this.touch("bank");
        return question;
      }
      case "bank.update": {
        const id = asString(payload.id, 120);
        const patchRaw = asObject(payload.patch);
        const patch: QuestionOverride = {};
        if (patchRaw.text !== undefined) patch.text = asString(patchRaw.text, 500, "السؤال");
        if (patchRaw.category !== undefined) patch.category = asCategory(patchRaw.category);
        if (patchRaw.level !== undefined) patch.level = asLevel(patchRaw.level);
        const custom = this.bank.customQuestions.find((question) => question.id === id);
        if (custom) {
          Object.assign(custom, patch);
          this.db.upsertCustomQuestion(custom);
        } else {
          this.bank.overrides = { ...this.bank.overrides, [id]: { ...this.bank.overrides[id], ...patch } };
          this.saveBankMeta();
        }
        this.touch("bank");
        return { ok: true };
      }
      case "bank.delete": {
        const id = asString(payload.id, 120);
        if (this.bank.customQuestions.some((question) => question.id === id)) {
          this.bank.customQuestions = this.bank.customQuestions.filter((question) => question.id !== id);
          this.db.deleteCustomQuestion(id);
        } else if (!this.bank.hiddenQuestions.includes(id)) {
          this.bank.hiddenQuestions = [...this.bank.hiddenQuestions, id];
          this.saveBankMeta();
        }
        this.touch("bank");
        return { ok: true };
      }
      case "bank.restore": {
        const id = asString(payload.id, 120);
        const overrides = { ...this.bank.overrides };
        delete overrides[id];
        this.bank.overrides = overrides;
        this.bank.hiddenQuestions = this.bank.hiddenQuestions.filter((item) => item !== id);
        this.saveBankMeta();
        this.touch("bank");
        return { ok: true };
      }
      case "bank.reset": {
        this.bank.overrides = {};
        this.bank.hiddenQuestions = [];
        this.saveBankMeta();
        this.touch("bank");
        return { ok: true };
      }
      case "categories.update": {
        const id = asCategory(payload.id);
        const patchRaw = asObject(payload.patch);
        const current: CategoryOverride = { enabled: true, ...this.bank.categories[id] };
        if (patchRaw.enabled !== undefined) current.enabled = asBool(patchRaw.enabled, true);
        if (patchRaw.name !== undefined) current.name = asString(patchRaw.name, 40);
        if (patchRaw.description !== undefined) current.description = asString(patchRaw.description, 120);
        if (patchRaw.emoji !== undefined) current.emoji = asString(patchRaw.emoji, 8);
        this.bank.categories = { ...this.bank.categories, [id]: current };
        this.saveBankMeta();
        this.touch("bank");
        return current;
      }
      case "categories.reset": {
        this.bank.categories = {};
        this.saveBankMeta();
        this.touch("bank");
        return { ok: true };
      }
      case "penalties.update": {
        const next: PenaltySettings = { ...this.bank.penalties };
        if (payload.enabled !== undefined) next.enabled = asBool(payload.enabled, true);
        if (payload.list !== undefined) {
          if (!Array.isArray(payload.list)) throw new CommandError("قائمة العقوبات غير صالحة");
          next.list = payload.list
            .filter((item): item is string => typeof item === "string")
            .map((item) => item.trim().slice(0, 200))
            .filter(Boolean)
            .slice(0, 100);
        }
        if (payload.reset === true) next.list = [...DEFAULT_PENALTIES];
        this.bank.penalties = next;
        this.saveBankMeta();
        this.touch("bank");
        return next;
      }

      /* إعدادات العجلة والتسجيل */
      case "branding.update": {
        const scale = (value: unknown, fallback: number) => {
          const number = Number(value);
          return Number.isFinite(number) ? Math.min(2.5, Math.max(0.4, Math.round(number * 100) / 100)) : fallback;
        };
        this.branding =
          payload.reset === true
            ? { ...DEFAULT_BRANDING, bannerVersion: this.branding.bannerVersion ?? 0 }
            : {
                logoScale: scale(payload.logoScale, this.branding.logoScale),
                titleScale: scale(payload.titleScale, this.branding.titleScale),
                wheelScale: Math.min(1.6, scale(payload.wheelScale, this.branding.wheelScale)),
                showLeaderboard: asBool(payload.showLeaderboard, this.branding.showLeaderboard),
                bannerFit: asBool(payload.bannerFit, this.branding.bannerFit),
                bannerZoom: asInt(payload.bannerZoom, 50, 400, this.branding.bannerZoom),
                bannerX: asInt(payload.bannerX, 0, 100, this.branding.bannerX),
                bannerY: asInt(payload.bannerY, 0, 100, this.branding.bannerY),
                bannerDim: asInt(payload.bannerDim, 0, 85, this.branding.bannerDim),
                bannerVersion: asInt(payload.bannerVersion, 0, Number.MAX_SAFE_INTEGER, this.branding.bannerVersion ?? 0),
              };
        this.db.setKV("branding", this.branding);
        this.touch("config");
        return this.branding;
      }
      /* أعضاء VIP */
      case "vips.save": {
        const cleanId = (value: unknown) => String(value ?? "").trim().replace(/^@/, "").toLowerCase();
        const uniqueIds = (Array.isArray(payload.uniqueIds) ? payload.uniqueIds : [])
          .map(cleanId)
          .filter((value) => /^[a-z0-9._]{1,40}$/.test(value))
          .slice(0, 5);
        const names = (Array.isArray(payload.names) ? payload.names : [])
          .map((value) => String(value ?? "").trim().slice(0, 40))
          .filter(Boolean)
          .slice(0, 3);
        if (!uniqueIds.length && !names.length) throw new CommandError("اكتب حساب تيك توك أو اسم على الأقل");
        const existing = typeof payload.id === "string" ? this.vips.find((vip) => vip.id === payload.id) : undefined;
        const member: VipMember = {
          id: existing?.id ?? `vip-${randomUUID().slice(0, 8)}`,
          uniqueIds,
          names,
          badge: String(payload.badge ?? existing?.badge ?? "VIP").trim().slice(0, 12) || "VIP",
          theme: payload.theme === "red" || payload.theme === "gold" ? payload.theme : existing?.theme ?? "gold",
          bannerVersion: existing?.bannerVersion ?? 0,
          bannerFit: asBool(payload.bannerFit, existing?.bannerFit ?? true),
          bannerZoom: asInt(payload.bannerZoom, 50, 400, existing?.bannerZoom ?? 100),
          bannerX: asInt(payload.bannerX, 0, 100, existing?.bannerX ?? 50),
          bannerY: asInt(payload.bannerY, 0, 100, existing?.bannerY ?? 50),
          bannerDim: asInt(payload.bannerDim, 0, 85, existing?.bannerDim ?? 45),
        };
        if (!existing && this.vips.length >= 50) throw new CommandError("وصلت الحد (50 عضو)");
        this.vips = existing ? this.vips.map((vip) => (vip.id === member.id ? member : vip)) : [...this.vips, member];
        this.saveVips();
        return member;
      }
      case "vips.remove": {
        const id = String(payload.id ?? "");
        this.vips = this.vips.filter((vip) => vip.id !== id);
        this.saveVips();
        return { ok: true };
      }
      case "vips.bannerVersion": {
        const id = String(payload.id ?? "");
        this.vips = this.vips.map((vip) => (vip.id === id ? { ...vip, bannerVersion: asInt(payload.version, 0, Number.MAX_SAFE_INTEGER, 0) } : vip));
        this.saveVips();
        return { ok: true };
      }
      case "wheel.update": {
        this.wheel = {
          removeAfterPick: asBool(payload.removeAfterPick, this.wheel.removeAfterPick),
          showAvatars: asBool(payload.showAvatars, this.wheel.showAvatars),
        };
        this.db.setKV("wheel", this.wheel);
        this.touch("config");
        return this.wheel;
      }
      case "registration.update": {
        const current = this.registration;
        const keyword =
          payload.keyword !== undefined ? asString(payload.keyword, 80, "كلمة التسجيل") : current.keyword;
        if (!normalizeText(keyword)) throw new CommandError("كلمة التسجيل لا يمكن أن تكون فارغة");
        const wasEnabled = current.enabled;
        this.registration = {
          keyword,
          enabled: asBool(payload.enabled, current.enabled),
          maxParticipants: asInt(payload.maxParticipants, 0, 5000, current.maxParticipants),
          oncePerSession: asBool(payload.oncePerSession, current.oncePerSession),
          allowReRegisterAfterDelete: asBool(payload.allowReRegisterAfterDelete, current.allowReRegisterAfterDelete),
          autoClose: asBool(payload.autoClose, current.autoClose),
          durationMinutes: asInt(payload.durationMinutes, 0, 600, current.durationMinutes),
          preventDuplicateNames: asBool(payload.preventDuplicateNames, current.preventDuplicateNames),
          matchMode: payload.matchMode === "exact" ? "exact" : payload.matchMode === "word" ? "word" : current.matchMode,
        };
        this.db.setKV("registration", this.registration);
        if (!wasEnabled && this.registration.enabled) {
          this.openRegistration();
        } else {
          if (!this.registration.enabled) this.session.open = false;
          // تحديث موعد الإغلاق حسب المدة الجديدة
          if (this.isRegistrationOpen()) {
            this.session.closesAt =
              this.registration.autoClose && this.registration.durationMinutes > 0
                ? (this.session.startedAt ?? Date.now()) + this.registration.durationMinutes * 60_000
                : null;
          }
          this.saveSession();
        }
        this.touch("config");
        return this.configSlice().registration;
      }
      case "registration.open": {
        this.openRegistration();
        return { ok: true };
      }
      case "registration.close": {
        this.closeRegistration("أُغلق يدويًا");
        return { ok: true };
      }
      case "registration.resetSession": {
        this.session = {
          open: this.isRegistrationOpen(),
          startedAt: this.isRegistrationOpen() ? Date.now() : null,
          closesAt: this.session.closesAt,
          everRegistered: [],
          removed: [],
          sessionRegistered: 0,
          rejected: 0,
        };
        this.saveSession();
        this.touch("config");
        return { ok: true };
      }

      /* المسرح */
      case "stage.spin": {
        this.spin(asInt(payload.speed, 1, 3, 2), typeof payload.avoidId === "string" ? payload.avoidId : undefined);
        return { ok: true };
      }
      case "stage.respin": {
        const id = typeof payload.winnerId === "string" ? payload.winnerId : this.roundState.lastWinnerId;
        if (id) {
          this.roundState.selectedThisRound = this.roundState.selectedThisRound.filter((item) => item !== id);
          if (this.roundState.lastWinnerId === id) this.roundState.lastWinnerId = null;
          const player = this.findPlayer(id);
          if (player && this.wheel.removeAfterPick && player.excluded) {
            player.excluded = false;
            this.db.upsertPlayer(player);
          }
        }
        this.spin(asInt(payload.speed, 1, 3, 2), id ?? undefined);
        return { ok: true };
      }
      case "stage.phase": {
        if (this.stage.phase === "spinning") throw new CommandError("انتظر حتى تتوقف العجلة");
        const phase = payload.phase;
        if (phase === "idle") {
          this.setStage({ phase: "idle", question: null, result: null, penalty: null, isBonus: false, spin: null });
        } else if (phase === "winner" || phase === "categories") {
          const winnerId =
            typeof payload.winnerId === "string" ? payload.winnerId : this.stage.winnerId ?? this.roundState.lastWinnerId;
          if (!winnerId || !this.findPlayer(winnerId)) throw new CommandError("لا يوجد لاعب مختار");
          this.setStage({ phase, winnerId, result: null, penalty: null, spin: null });
        } else {
          throw new CommandError("مرحلة غير معروفة");
        }
        return { ok: true };
      }
      case "stage.question": {
        if (!this.stage.winnerId) throw new CommandError("لا يوجد لاعب مختار");
        const q = asObject(payload.question);
        const question: StageQuestion = {
          id: asString(q.id, 120),
          text: asString(q.text, 500, "السؤال"),
          category: asCategory(q.category),
          level: asLevel(q.level),
        };
        const picked = payload.picked === "random" ? "random" : asCategory(payload.picked ?? question.category);
        if (!this.roundState.seenThisRound.includes(question.id)) this.roundState.seenThisRound.push(question.id);
        this.saveRound();
        this.setStage({
          phase: "question",
          question,
          pickedCategory: picked,
          isBonus: payload.isBonus === true,
          result: null,
          penalty: null,
        });
        this.touch("game");
        return { ok: true };
      }
      case "stage.result": {
        const winner = this.stage.winnerId ? this.findPlayer(this.stage.winnerId) : undefined;
        const question = this.stage.question;
        if (!winner || !question) throw new CommandError("لا يوجد سؤال حالي");
        const result = payload.result === "skipped" ? "skipped" : "answered";
        const penalty = result === "skipped" ? this.pickPenalty() : null;
        this.recordHistory({
          playerId: winner.id,
          playerName: winner.name,
          question: question.text,
          category: question.category,
          level: question.level,
          result: this.stage.isBonus && result === "answered" ? "bonus" : result,
          penalty: penalty ?? undefined,
        });
        this.setStage({ phase: "result", result, penalty });
        return { penalty };
      }
      case "stage.newPenalty": {
        if (this.stage.phase !== "result" || this.stage.result !== "skipped") throw new CommandError("لا توجد عقوبة حالية");
        this.setStage({ penalty: this.pickPenalty() });
        return { ok: true };
      }
      case "stage.excludeWinner": {
        const id = this.stage.winnerId ?? this.roundState.lastWinnerId;
        const player = id ? this.findPlayer(id) : undefined;
        if (!player) throw new CommandError("لا يوجد لاعب مختار");
        player.excluded = true;
        this.db.upsertPlayer(player);
        this.touch("game");
        return { ok: true };
      }

      /* البيانات */
      case "data.import": {
        this.importDoc(asObject(payload.doc));
        return { ok: true };
      }
      case "data.hardReset": {
        if (this.spinTimer) clearTimeout(this.spinTimer);
        this.db.wipe();
        this.players = [];
        this.history = [];
        this.roundState = {
          round: 1,
          selectedThisRound: [],
          seenThisRound: [],
          stats: { totalSpins: 0, answered: 0, skipped: 0 },
          lastWinnerId: null,
          nextNumber: 1,
        };
        this.bank = { customQuestions: [], overrides: {}, hiddenQuestions: [], categories: {}, penalties: { enabled: true, list: [...DEFAULT_PENALTIES] } };
        this.wheel = { ...DEFAULT_WHEEL };
        this.registration = { ...DEFAULT_REGISTRATION };
        this.session = { open: true, startedAt: null, closesAt: null, everRegistered: [], removed: [], sessionRegistered: 0, rejected: 0 };
        this.stage = { ...DEFAULT_STAGE };
        this.saveRound();
        this.touch("game", "history", "bank", "config", "stage");
        logger.warn("data", "تم حذف جميع البيانات");
        return { ok: true };
      }
      default:
        throw new CommandError(`أمر غير معروف: ${name}`);
    }
  }

  /** تصدير كامل بنفس صيغة النسخة الاحتياطية القديمة (متوافقة) */
  exportDoc() {
    const { round, selectedThisRound, seenThisRound, stats, lastWinnerId } = this.roundState;
    return {
      version: 2,
      exportedAt: new Date().toISOString(),
      players: this.players.map((player) => this.publicPlayer(player)),
      customQuestions: this.bank.customQuestions,
      overrides: this.bank.overrides,
      hiddenQuestions: this.bank.hiddenQuestions,
      categories: this.bank.categories,
      penalties: this.bank.penalties,
      history: this.history,
      round,
      selectedThisRound,
      seenThisRound,
      stats,
      lastWinnerId,
      wheel: this.wheel,
      registration: this.registration,
    };
  }

  /** استيراد نسخة احتياطية (v1 من المتصفح أو v2 من الخادم) */
  importDoc(doc: Record<string, unknown>) {
    const players: StoredPlayer[] = [];
    let number = 1;
    if (Array.isArray(doc.players)) {
      doc.players.forEach((raw) => {
        const item = asObject(raw);
        if (typeof item.name !== "string" || !item.name.trim()) return;
        const uniqueId = typeof item.uniqueId === "string" ? cleanUniqueId(item.uniqueId) ?? undefined : undefined;
        players.push({
          id: typeof item.id === "string" ? item.id.slice(0, 120) : `player-${randomUUID()}`,
          name: item.name.trim().slice(0, 40),
          uniqueId,
          source: item.source === "tiktok" ? "tiktok" : "manual",
          active: item.active !== false,
          excluded: item.excluded === true,
          pinned: item.pinned === true,
          createdAt: typeof item.createdAt === "number" ? item.createdAt : Date.now(),
          number: typeof item.number === "number" ? item.number : number,
        });
        number += 1;
      });
    }
    const customQuestions: Question[] = Array.isArray(doc.customQuestions)
      ? doc.customQuestions
          .map((raw) => asObject(raw))
          .filter((item) => typeof item.text === "string" && VALID_CATEGORIES.has(String(item.category)))
          .map((item) => ({
            id: typeof item.id === "string" ? item.id.slice(0, 120) : `custom-${randomUUID()}`,
            text: String(item.text).trim().slice(0, 500),
            category: item.category as CategoryId,
            level: asLevel(item.level),
            source: "custom" as const,
          }))
      : [];
    const history: HistoryEntry[] = Array.isArray(doc.history)
      ? doc.history
          .map((raw) => asObject(raw))
          .filter((item) => typeof item.question === "string" && typeof item.playerName === "string")
          .slice(0, 5000)
          .map((item) => ({
            id: typeof item.id === "string" ? item.id : `history-${randomUUID()}`,
            playerId: typeof item.playerId === "string" ? item.playerId : "",
            playerName: String(item.playerName).slice(0, 60),
            question: String(item.question).slice(0, 500),
            category: (item.category === "random" || VALID_CATEGORIES.has(String(item.category))
              ? item.category
              : "random") as HistoryEntry["category"],
            level: asLevel(item.level),
            round: typeof item.round === "number" ? item.round : 1,
            result: item.result === "skipped" || item.result === "bonus" ? item.result : "answered",
            penalty: typeof item.penalty === "string" ? item.penalty : undefined,
            at: typeof item.at === "number" ? item.at : Date.now(),
          }))
      : [];

    const stats = asObject(doc.stats);
    this.players = players;
    this.db.replacePlayers(players);
    this.history = history.slice(0, 500);
    this.db.replaceHistory(history);
    this.bank = {
      customQuestions,
      overrides: (asObject(doc.overrides) as Record<string, QuestionOverride>) ?? {},
      hiddenQuestions: Array.isArray(doc.hiddenQuestions)
        ? doc.hiddenQuestions.filter((id): id is string => typeof id === "string")
        : [],
      categories: (asObject(doc.categories) as BankSlice["categories"]) ?? {},
      penalties: doc.penalties ? { enabled: true, list: [...DEFAULT_PENALTIES], ...asObject(doc.penalties) } as PenaltySettings : this.bank.penalties,
    };
    this.db.replaceCustomQuestions(customQuestions);
    this.saveBankMeta();
    const ids = new Set(players.map((player) => player.id));
    this.roundState = {
      round: typeof doc.round === "number" && doc.round > 0 ? doc.round : 1,
      selectedThisRound: Array.isArray(doc.selectedThisRound)
        ? doc.selectedThisRound.filter((id): id is string => typeof id === "string" && ids.has(id))
        : [],
      seenThisRound: Array.isArray(doc.seenThisRound)
        ? doc.seenThisRound.filter((id): id is string => typeof id === "string")
        : [],
      stats: {
        totalSpins: typeof stats.totalSpins === "number" ? stats.totalSpins : 0,
        answered: typeof stats.answered === "number" ? stats.answered : 0,
        skipped: typeof stats.skipped === "number" ? stats.skipped : 0,
      },
      lastWinnerId: typeof doc.lastWinnerId === "string" && ids.has(doc.lastWinnerId) ? doc.lastWinnerId : null,
      nextNumber: players.reduce((max, player) => Math.max(max, player.number), 0) + 1,
    };
    this.saveRound();
    if (doc.wheel) {
      this.wheel = { ...DEFAULT_WHEEL, ...asObject(doc.wheel) } as WheelSettings;
      this.db.setKV("wheel", this.wheel);
    }
    if (doc.registration) {
      this.registration = { ...DEFAULT_REGISTRATION, ...asObject(doc.registration) } as RegistrationSettings;
      this.db.setKV("registration", this.registration);
    }
    this.stage = { ...DEFAULT_STAGE, rotation: this.stage.rotation };
    this.saveStage();
    this.touch("game", "history", "bank", "config", "stage");
    logger.info("data", `تم استيراد نسخة احتياطية: ${players.length} مشارك، ${customQuestions.length} سؤال خاص`);
  }
}
