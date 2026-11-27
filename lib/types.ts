export type CategoryId =
  | "love"
  | "friends"
  | "truth"
  | "funny"
  | "embarrassment"
  | "mind"
  | "challenges"
  | "exes"
  | "wyr"
  | "relations";

export type BoldnessLevel = 1 | 2 | 3;

export interface Question {
  id: string;
  text: string;
  category: CategoryId;
  level: BoldnessLevel;
  source: "builtin" | "custom";
  edited?: boolean;
  /** سؤال من الدفعة الجديدة (ينسأل أول) */
  fresh?: boolean;
}

export type PlayerSource = "manual" | "tiktok";

export interface Player {
  id: string;
  name: string;
  active: boolean;
  excluded: boolean;
  createdAt: number;
  /** رقم الترتيب حسب وقت التسجيل */
  number: number;
  source: PlayerSource;
  /** اسم المستخدم في TikTok (بدون @) */
  uniqueId?: string;
  /** رابط محلي آمن للصورة (/api/avatar/...) — لا يحتوي على رابط TikTok الأصلي */
  avatar?: string;
  pinned: boolean;
}

/** answered = أجاب، skipped = رفض الإجابة، bonus = تحدي إضافي */
export type QuestionResult = "answered" | "skipped" | "bonus";

export interface HistoryEntry {
  id: string;
  playerId: string;
  playerName: string;
  question: string;
  category: CategoryId | "random";
  level: BoldnessLevel;
  round: number;
  result: QuestionResult;
  penalty?: string;
  at: number;
}

/** إعدادات خاصة بكل جهاز (تُحفظ محليًا) */
export interface Settings {
  muted: boolean;
  volume: number;
  speed: number; // 1 = هادئ، 2 = عادي، 3 = سريع
  sfx: Record<SoundEffectId, boolean>;
}

export type SoundEffectId =
  | "register"
  | "spin"
  | "stop"
  | "select"
  | "question"
  | "win"
  | "challenge";

export interface GameStats {
  totalSpins: number;
  answered: number;
  skipped: number;
}

export interface Winner {
  playerId: string;
  playerName: string;
  category: CategoryId | "random";
  at: number;
  spinToken: number;
}

export type QuestionOverride = Partial<Pick<Question, "text" | "category" | "level">>;

export interface CategoryOverride {
  enabled: boolean;
  name?: string;
  description?: string;
  emoji?: string;
}

export interface PenaltySettings {
  enabled: boolean;
  list: string[];
}

export interface WheelSettings {
  /** استبعاد اللاعب تلقائيًا من العجلة بعد اختياره */
  removeAfterPick: boolean;
  /** عرض صور المشاركين على العجلة */
  showAvatars: boolean;
}

export interface RegistrationSettings {
  keyword: string;
  enabled: boolean;
  /** 0 = بلا حد */
  maxParticipants: number;
  /** كل حساب يسجّل مرة واحدة فقط في جلسة التسجيل حتى لو حُذف */
  oncePerSession: boolean;
  /** السماح للمحذوف بالتسجيل من جديد */
  allowReRegisterAfterDelete: boolean;
  /** إغلاق التسجيل تلقائيًا عند الامتلاء أو انتهاء المدة */
  autoClose: boolean;
  /** مدة التسجيل بالدقائق (0 = مفتوح) */
  durationMinutes: number;
  /** منع الحسابات التي تحمل نفس الاسم الظاهر */
  preventDuplicateNames: boolean;
  /** word = الكلمة ضمن التعليق، exact = التعليق مطابق تمامًا */
  matchMode: "word" | "exact";
}

export interface RegistrationState {
  settings: RegistrationSettings;
  /** هل التسجيل مفتوح فعليًا الآن */
  open: boolean;
  sessionStartedAt: number | null;
  closesAt: number | null;
  sessionRegistered: number;
  rejected: number;
}

/** الحالة المشتركة القادمة من الخادم */
export interface GameSlice {
  players: Player[];
  round: number;
  selectedThisRound: string[];
  seenThisRound: string[];
  stats: GameStats;
  lastWinnerId: string | null;
}

export interface BankSlice {
  customQuestions: Question[];
  overrides: Record<string, QuestionOverride>;
  hiddenQuestions: string[];
  categories: Partial<Record<CategoryId, CategoryOverride>>;
  penalties: PenaltySettings;
}

/** مقاسات الشعار والعجلة (1 = الحجم الافتراضي) */
export interface BrandingSettings {
  logoScale: number;
  titleScale: number;
  wheelScale: number;
  /** عرض لوحة المتصدرين في شاشة البث */
  showLeaderboard: boolean;
  /** بنر المطوّر: ملء تلقائي، أو تكبير يدوي (٪ من عرض المربع) */
  bannerFit: boolean;
  bannerZoom: number;
  /** مكان الصورة (0 - 100) */
  bannerX: number;
  bannerY: number;
  /** تغميق الصورة عشان الاسم يبين (0 - 85) */
  bannerDim: number;
  /** رقم نسخة صورة البنر (0 = ما فيه بنر) */
  bannerVersion: number;
}

/** عضو VIP: يطلع بتاج واسم ذهبي وشارة وبنر خاص فيه */
export interface VipMember {
  id: string;
  /** حسابات تيك توك (بدون @) */
  uniqueIds: string[];
  /** أسماء ظاهرة (اختياري — أي أحد يقدر يسمي نفسه بنفس الاسم) */
  names: string[];
  badge: string;
  /** لون العضو: ذهبي أو أحمر */
  theme?: "gold" | "red";
  /** رقم نسخة صورة البنر (0 = ما فيه بنر) */
  bannerVersion: number;
  bannerFit: boolean;
  bannerZoom: number;
  bannerX: number;
  bannerY: number;
  bannerDim: number;
}

export interface ConfigSlice {
  wheel: WheelSettings;
  branding: BrandingSettings;
  vips: VipMember[];
  registration: RegistrationState;
}

export interface PersistedState extends GameSlice, BankSlice {
  version: number;
  history: HistoryEntry[];
  settings: Settings;
}

/* ───────── المسرح (الحالة الحية للعبة) ───────── */

export type StagePhase = "idle" | "spinning" | "winner" | "categories" | "question" | "result";

export interface SpinEntry {
  id: string;
  name: string;
  avatar?: string;
}

export interface SpinPlan {
  id: string;
  entries: SpinEntry[];
  targetIndex: number;
  targetId: string;
  startRotation: number;
  endRotation: number;
  duration: number;
  startedAt: number;
}

export interface StageQuestion {
  id: string;
  text: string;
  category: CategoryId;
  level: BoldnessLevel;
}

export interface StageState {
  phase: StagePhase;
  spin: SpinPlan | null;
  winnerId: string | null;
  pickedCategory: CategoryId | "random" | null;
  question: StageQuestion | null;
  isBonus: boolean;
  result: "answered" | "skipped" | null;
  penalty: string | null;
  rotation: number;
  updatedAt: number;
}

/* ───────── البث المباشر ───────── */

export type LiveStatusCode =
  | "idle"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "error"
  | "ended";

export interface LiveStatus {
  status: LiveStatusCode;
  provider: string;
  username: string | null;
  roomId: string | null;
  error: string | null;
  connectedAt: number | null;
  commentCount: number;
  registeredCount: number;
  viewerCount: number | null;
  reconnectAttempt: number;
  nextRetryAt: number | null;
  simulated: boolean;
}

/** لايك أو هدية من البث (للألعاب) */
export interface LiveEngagement {
  id: string;
  kind: "like" | "gift";
  uniqueId: string;
  nickname: string;
  avatar?: string;
  /** عدد اللايكات أو قيمة الهدية بالماس */
  amount: number;
  at: number;
}

export interface LiveComment {
  id: string;
  uniqueId: string;
  nickname: string;
  avatar?: string;
  comment: string;
  matched: boolean;
  outcome?: string;
  at: number;
}

export interface LogLine {
  id: string;
  level: "info" | "warn" | "error";
  scope: string;
  message: string;
  at: number;
}

/* ───────── المتصدرون ───────── */

export interface LeaderboardEntry {
  uniqueId: string;
  nickname: string;
  avatar?: string;
  comments: number;
  likes: number;
  diamonds: number;
  gifts: number;
  shares: number;
  follows: number;
  score: number;
  lastSeen: number;
}

export interface LeaderboardState {
  startedAt: number;
  totalViewers: number;
  entries: LeaderboardEntry[];
}

/* ───────── الأغاني ───────── */

export type MusicSource = "youtube" | "itunes";

export interface MusicTrack {
  id: string;
  source: MusicSource;
  /** معرف فيديو يوتيوب أو رابط مقطع iTunes */
  ref: string;
  title: string;
  artist: string;
  thumbnail?: string;
  durationMs: number;
  query: string;
  requestedBy: { uniqueId: string; nickname: string; avatar?: string };
  requestedAt: number;
}

export interface MusicSettings {
  enabled: boolean;
  /** الكلمة التي يبدأ بها طلب الأغنية */
  command: string;
  /** من يحق له الطلب */
  mode: "allowed" | "participants" | "everyone";
  allowed: string[];
  maxQueue: number;
  perUserLimit: number;
  /** أقصى مدة للأغنية بالدقائق */
  maxMinutes: number;
  volume: number;
}

export interface YouTubeKeyStatus {
  id: number;
  masked: string;
  source: "env" | "panel";
  status: "active" | "exhausted" | "invalid";
  resetAt: number | null;
}

export interface MusicState {
  settings: MusicSettings;
  provider: MusicSource;
  /** عدد مفاتيح يوتيوب الصالحة الآن / الكل */
  keysActive: number;
  keysTotal: number;
  current: MusicTrack | null;
  /** بداية التشغيل بتوقيت الخادم (مع احتساب الإيقاف المؤقت) */
  startedAt: number | null;
  paused: boolean;
  pausedAt: number | null;
  queue: MusicTrack[];
}

/* ───────── الألعاب والتحديات ───────── */

export type MiniGameId = "race3d" | "island" | "tiles" | "arena" | "monster" | "castle" | "cannon" | "bowling" | "tower" | "mystery" | "pet" | "spaceship" | "horror" | "party" | "roulette" | "dice" | "guess" | "typer" | "truefalse" | "versus" | "bomb" | "letters" | "proverb" | "poetry" | "quiz" | "rps" | "scramble" | "flags" | "emoji" | "math" | "capitals" | "neverhave" | "higherlower" | "stopwatch" | "wordchain" | "lottery" | "namegame" | "guessword" | "islamic";

export interface MiniGameSnapshot {
  rev: number;
  data: unknown;
  updatedAt: number;
}

export interface MiniGamesState {
  active: MiniGameId | null;
  games: Partial<Record<MiniGameId, MiniGameSnapshot>>;
}
