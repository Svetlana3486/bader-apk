"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { applyCategoryOverrides, type CategoryMeta } from "./categories";
import { DEFAULT_KEYWORD } from "./constants";
import { BUILTIN_QUESTIONS } from "./questions";
import { realtime, type ConnectionState, type ServerMessage } from "./realtime";
import { sound } from "./sound";
import {
  defaultSettings,
  loadSettings,
  markLegacyMigrated,
  readLegacyData,
  saveSettings,
} from "./storage";
import type {
  BankSlice,
  BoldnessLevel,
  CategoryId,
  ConfigSlice,
  GameSlice,
  HistoryEntry,
  LeaderboardState,
  MiniGamesState,
  MusicState,
  MusicTrack,
  LiveComment,
  LiveEngagement,
  LiveStatus,
  LogLine,
  PersistedState,
  Player,
  Question,
  QuestionResult,
  Settings,
  StageState,
} from "./types";
import { resolveQuestions, uid } from "./utils";
import { setVipList } from "@/lib/vip";

export interface Toast {
  id: string;
  message: string;
  tone: "success" | "error" | "info";
}

interface AddPlayersResult {
  added: number;
  duplicates: number;
}

interface QuestionInput {
  text: string;
  category: CategoryId;
  level: BoldnessLevel;
}

interface HistoryInput {
  playerId: string;
  playerName: string;
  question: string;
  category: CategoryId | "random";
  level: BoldnessLevel;
  result: QuestionResult;
}

const EMPTY_GAME: GameSlice = {
  players: [],
  round: 1,
  selectedThisRound: [],
  seenThisRound: [],
  stats: { totalSpins: 0, answered: 0, skipped: 0 },
  lastWinnerId: null,
};

const EMPTY_BANK: BankSlice = {
  customQuestions: [],
  overrides: {},
  hiddenQuestions: [],
  categories: {},
  penalties: { enabled: true, list: [] },
};

const EMPTY_CONFIG: ConfigSlice = {
  wheel: { removeAfterPick: false, showAvatars: true },
  branding: { logoScale: 1, titleScale: 1, wheelScale: 1, showLeaderboard: true, bannerFit: true, bannerZoom: 100, bannerX: 50, bannerY: 50, bannerDim: 45, bannerVersion: 0 },
  vips: [],
  registration: {
    settings: {
      keyword: DEFAULT_KEYWORD,
      enabled: true,
      maxParticipants: 0,
      oncePerSession: false,
      allowReRegisterAfterDelete: true,
      autoClose: false,
      durationMinutes: 0,
      preventDuplicateNames: false,
      matchMode: "word",
    },
    open: false,
    sessionStartedAt: null,
    closesAt: null,
    sessionRegistered: 0,
    rejected: 0,
  },
};

const EMPTY_STAGE: StageState = {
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

const EMPTY_LIVE: LiveStatus = {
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

const EMPTY_MUSIC: MusicState = {
  settings: { enabled: true, command: "اغنية", mode: "allowed", allowed: [], maxQueue: 30, perUserLimit: 2, maxMinutes: 8, volume: 70 },
  provider: "itunes",
  keysActive: 0,
  keysTotal: 0,
  current: null,
  startedAt: null,
  paused: false,
  pausedAt: null,
  queue: [],
};

export interface SongNotice {
  id: string;
  kind: "queued" | "notFound";
  title: string;
  nickname: string;
  avatar?: string;
  uniqueId: string;
}

interface GameContextValue {
  state: PersistedState;
  leaderboard: LeaderboardState;
  music: MusicState;
  minigames: MiniGamesState;
  songNotice: SongNotice | null;
  hydrated: boolean;
  connection: ConnectionState;
  role: "admin" | "viewer" | null;
  stage: StageState;
  config: ConfigSlice;
  live: LiveStatus;
  comments: LiveComment[];
  /** آخر اللايكات والهدايا (للألعاب) */
  engagements: LiveEngagement[];
  logs: LogLine[];
  recentJoins: Player[];
  categories: Array<CategoryMeta & { enabled: boolean }>;
  resolvedQuestions: Question[];
  activePlayers: Player[];
  eligiblePlayers: Player[];
  toasts: Toast[];
  /** إرسال أمر للخادم — يعرض رسالة خطأ تلقائيًا عند الفشل */
  command: <T = unknown>(name: string, payload?: unknown, options?: { silent?: boolean }) => Promise<T | null>;
  serverNow: () => number;
  addPlayers: (raw: string, uniqueId?: string) => Promise<AddPlayersResult>;
  removePlayer: (id: string) => void;
  toggleExcluded: (id: string) => void;
  togglePin: (id: string) => void;
  activateAll: () => void;
  clearPlayers: (keepPinned?: boolean) => void;
  markSelected: (id: string) => void;
  unmarkSelected: (id: string) => void;
  startNewRound: () => void;
  resetRounds: () => void;
  resetGame: () => void;
  markSeen: (questionId: string) => void;
  resetSeen: () => void;
  recordHistory: (entry: HistoryInput) => void;
  clearHistory: () => void;
  addQuestion: (input: QuestionInput) => void;
  updateQuestion: (id: string, patch: Partial<Pick<Question, "text" | "category" | "level">>) => void;
  deleteQuestion: (id: string) => void;
  restoreQuestion: (id: string) => void;
  resetQuestionBank: () => void;
  updateSettings: (patch: Partial<Settings>) => void;
  dismissToast: (id: string) => void;
  toast: (message: string, tone?: Toast["tone"]) => void;
  exportData: () => string;
  importData: (raw: string) => Promise<boolean>;
  hardReset: () => void;
}

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [game, setGame] = useState<GameSlice>(EMPTY_GAME);
  const [bank, setBank] = useState<BankSlice>(EMPTY_BANK);
  const [config, setConfig] = useState<ConfigSlice>(EMPTY_CONFIG);
  const [stage, setStage] = useState<StageState>(EMPTY_STAGE);
  const [live, setLive] = useState<LiveStatus>(EMPTY_LIVE);
  const [leaderboard, setLeaderboard] = useState<LeaderboardState>({ startedAt: 0, totalViewers: 0, entries: [] });
  const [music, setMusic] = useState<MusicState>(EMPTY_MUSIC);
  const [minigames, setMinigames] = useState<MiniGamesState>({ active: null, games: {} });
  const [songNotice, setSongNotice] = useState<SongNotice | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [comments, setComments] = useState<LiveComment[]>([]);
  const [engagements, setEngagements] = useState<LiveEngagement[]>([]);
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [recentJoins, setRecentJoins] = useState<Player[]>([]);
  const [connection, setConnection] = useState<ConnectionState>("connecting");
  const [role, setRole] = useState<"admin" | "viewer" | null>(null);
  const [received, setReceived] = useState(false);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const migrationChecked = useRef(false);
  const roleRef = useRef<"admin" | "viewer" | null>(null);

  const dismissToast = useCallback((id: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
    if (timers.current[id]) {
      clearTimeout(timers.current[id]);
      delete timers.current[id];
    }
  }, []);

  const toast = useCallback((message: string, tone: Toast["tone"] = "success") => {
    const id = uid("toast");
    setToasts((current) => [...current.slice(-2), { id, message, tone }]);
    timers.current[id] = setTimeout(() => {
      setToasts((current) => current.filter((item) => item.id !== id));
      delete timers.current[id];
    }, 3600);
  }, []);

  const command = useCallback(
    async <T,>(name: string, payload?: unknown, options?: { silent?: boolean }): Promise<T | null> => {
      try {
        return await realtime.command<T>(name, payload);
      } catch (error) {
        if (!options?.silent) {
          sound.error();
          toast(error instanceof Error ? error.message : "تعذر تنفيذ الطلب", "error");
        }
        return null;
      }
    },
    [toast],
  );

  /* إعدادات الجهاز */
  useEffect(() => {
    setSettings(loadSettings());
    setSettingsLoaded(true);
  }, []);

  useEffect(() => {
    if (!settingsLoaded) return;
    saveSettings(settings);
  }, [settings, settingsLoaded]);

  useEffect(() => {
    sound.setMuted(settings.muted);
    sound.setVolume(settings.volume);
    sound.setEffects(settings.sfx);
  }, [settings.muted, settings.volume, settings.sfx]);

  /* الاتصال المباشر بالخادم */
  useEffect(() => {
    const offState = realtime.onState(setConnection);
    const offMessages = realtime.subscribe((message: ServerMessage) => {
      if (message.type === "hello") {
        roleRef.current = message.role ?? "viewer";
        setRole(message.role ?? "viewer");
        return;
      }
      if (message.type === "state") {
        switch (message.channel) {
          case "game":
            setGame(message.data as GameSlice);
            setReceived(true);
            break;
          case "bank":
            setBank(message.data as BankSlice);
            break;
          case "config":
            setConfig(message.data as ConfigSlice);
            break;
          case "stage":
            setStage(message.data as StageState);
            break;
          case "live":
            setLive(message.data as LiveStatus);
            break;
          case "history":
            setHistory(message.data as HistoryEntry[]);
            break;
          case "leaderboard":
            setLeaderboard(message.data as LeaderboardState);
            break;
          case "music":
            setMusic(message.data as MusicState);
            break;
          case "minigames":
            setMinigames(message.data as MiniGamesState);
            break;
        }
        return;
      }
      if (message.type === "event") {
        switch (message.name) {
          case "registered": {
            const player = message.data as Player;
            setRecentJoins((current) => [player, ...current].slice(0, 12));
            sound.register();
            break;
          }
          case "comment":
            setComments((current) => [...current.slice(-79), message.data as LiveComment]);
            break;
          case "engage":
            setEngagements((current) => [...current.slice(-79), message.data as LiveEngagement]);
            break;
          case "songQueued": {
            const { track } = message.data as { track: MusicTrack };
            setSongNotice({
              id: track.id,
              kind: "queued",
              title: track.title,
              nickname: track.requestedBy.nickname,
              avatar: track.requestedBy.avatar,
              uniqueId: track.requestedBy.uniqueId,
            });
            break;
          }
          case "songNotFound": {
            const data = message.data as { query: string; requester: { uniqueId: string; nickname: string; avatar?: string } };
            setSongNotice({
              id: `nf-${Date.now()}`,
              kind: "notFound",
              title: data.query,
              nickname: data.requester.nickname,
              avatar: data.requester.avatar,
              uniqueId: data.requester.uniqueId,
            });
            break;
          }
          case "commentsInit":
            setComments(message.data as LiveComment[]);
            break;
          case "log":
            setLogs((current) => [...current.slice(-299), message.data as LogLine]);
            break;
          case "logsInit":
            setLogs(message.data as LogLine[]);
            break;
          case "toast": {
            const data = message.data as { message: string; tone?: Toast["tone"] };
            toast(data.message, data.tone ?? "info");
            break;
          }
          case "registrationClosed": {
            const data = message.data as { reason: string };
            if (roleRef.current === "admin") toast(`تم إغلاق التسجيل — ${data.reason}`, "info");
            break;
          }
        }
      }
    });
    realtime.connect();
    return () => {
      offState();
      offMessages();
    };
  }, [toast]);

  /* ترحيل بيانات الإصدار الأول (localStorage) إلى قاعدة البيانات */
  useEffect(() => {
    if (migrationChecked.current || role !== "admin" || !received) return;
    migrationChecked.current = true;
    const legacy = readLegacyData();
    if (!legacy) return;
    const serverEmpty = game.players.length === 0 && bank.customQuestions.length === 0 && history.length === 0;
    if (!serverEmpty) {
      markLegacyMigrated();
      return;
    }
    void realtime
      .command("data.import", { doc: legacy })
      .then(() => {
        markLegacyMigrated();
        toast("تم نقل بياناتك القديمة من المتصفح إلى قاعدة البيانات ✅", "info");
      })
      .catch(() => undefined);
  }, [role, received, game.players.length, bank.customQuestions.length, history.length, toast]);

  useEffect(() => {
    const current = timers.current;
    return () => Object.values(current).forEach(clearTimeout);
  }, []);

  /* مقاسات الشعار تُطبّق كمتغيرات CSS على كل الصفحات */
  const logoScale = config.branding?.logoScale ?? 1;
  const titleScale = config.branding?.titleScale ?? 1;
  const wheelScale = config.branding?.wheelScale ?? 1;
  useEffect(() => {
    document.documentElement.style.setProperty("--logo-scale", String(logoScale));
    document.documentElement.style.setProperty("--title-scale", String(titleScale));
    document.documentElement.style.setProperty("--wheel-scale", String(wheelScale));
  }, [logoScale, titleScale, wheelScale]);

  /* أعضاء VIP */
  setVipList(config.vips);

  /* ───── الإجراءات ───── */

  const fire = useCallback(
    (name: string, payload?: unknown) => {
      void command(name, payload);
    },
    [command],
  );

  const addPlayers = useCallback(
    async (raw: string, uniqueId?: string): Promise<AddPlayersResult> => {
      const result = await command<AddPlayersResult>("players.add", { raw, uniqueId: uniqueId || undefined });
      return result ?? { added: 0, duplicates: 0 };
    },
    [command],
  );

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((current) => ({ ...current, ...patch }));
  }, []);

  const exportState = useMemo<PersistedState>(
    () => ({
      version: 2,
      ...game,
      ...bank,
      history,
      settings,
    }),
    [game, bank, history, settings],
  );

  const exportData = useCallback(
    () =>
      JSON.stringify(
        {
          ...exportState,
          wheel: config.wheel,
          registration: config.registration.settings,
          exportedAt: new Date().toISOString(),
        },
        null,
        2,
      ),
    [exportState, config],
  );

  const importData = useCallback(
    async (raw: string): Promise<boolean> => {
      try {
        const doc: unknown = JSON.parse(raw);
        if (typeof doc !== "object" || doc === null) return false;
        const result = await command("data.import", { doc });
        if (result && typeof (doc as Record<string, unknown>).settings === "object") {
          const imported = (doc as { settings: Partial<Settings> }).settings;
          setSettings((current) => ({
            ...current,
            muted: typeof imported.muted === "boolean" ? imported.muted : current.muted,
            volume: typeof imported.volume === "number" ? imported.volume : current.volume,
            speed: imported.speed === 1 || imported.speed === 3 ? imported.speed : current.speed,
          }));
        }
        return Boolean(result);
      } catch {
        return false;
      }
    },
    [command],
  );

  const hardReset = useCallback(() => {
    fire("data.hardReset");
    setSettings(defaultSettings());
    markLegacyMigrated();
  }, [fire]);

  /* ───── القيم المشتقة ───── */

  const categories = useMemo(() => applyCategoryOverrides(bank.categories), [bank.categories]);

  const resolvedQuestions = useMemo(
    () => resolveQuestions(BUILTIN_QUESTIONS, bank.customQuestions, bank.overrides, bank.hiddenQuestions),
    [bank.customQuestions, bank.overrides, bank.hiddenQuestions],
  );

  const activePlayers = useMemo(
    () => game.players.filter((player) => player.active && !player.excluded),
    [game.players],
  );

  const eligiblePlayers = useMemo(
    () => activePlayers.filter((player) => !game.selectedThisRound.includes(player.id)),
    [activePlayers, game.selectedThisRound],
  );

  const serverNow = useCallback(() => realtime.now(), []);

  const value: GameContextValue = {
    state: exportState,
    leaderboard,
    music,
    minigames,
    songNotice,
    hydrated: received && settingsLoaded,
    connection,
    role,
    stage,
    config,
    live,
    comments,
    engagements,
    logs,
    recentJoins,
    categories,
    resolvedQuestions,
    activePlayers,
    eligiblePlayers,
    toasts,
    command,
    serverNow,
    addPlayers,
    removePlayer: (id) => fire("players.remove", { id }),
    toggleExcluded: (id) => fire("players.toggleExcluded", { id }),
    togglePin: (id) => fire("players.togglePin", { id }),
    activateAll: () => fire("players.activateAll"),
    clearPlayers: (keepPinned = false) => fire("players.clear", { keepPinned }),
    markSelected: (id) => fire("round.markSelected", { id }),
    unmarkSelected: (id) => fire("round.unmarkSelected", { id }),
    startNewRound: () => fire("round.new"),
    resetRounds: () => fire("round.reset"),
    resetGame: () => fire("game.reset"),
    markSeen: (id) => fire("seen.mark", { id }),
    resetSeen: () => fire("seen.reset"),
    recordHistory: (entry) => fire("history.record", entry),
    clearHistory: () => fire("history.clear"),
    addQuestion: (input) => fire("bank.add", input),
    updateQuestion: (id, patch) => fire("bank.update", { id, patch }),
    deleteQuestion: (id) => fire("bank.delete", { id }),
    restoreQuestion: (id) => fire("bank.restore", { id }),
    resetQuestionBank: () => fire("bank.reset"),
    updateSettings,
    dismissToast,
    toast,
    exportData,
    importData,
    hardReset,
  };

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame(): GameContextValue {
  const context = useContext(GameContext);
  if (!context) throw new Error("useGame must be used inside GameProvider");
  return context;
}
