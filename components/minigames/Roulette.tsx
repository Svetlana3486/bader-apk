"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Check, Disc3, Lock, Radio, Trash2, Unlock, UserMinus } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { Wheel } from "@/components/Wheel";
import { Toggle } from "@/components/live/RegistrationSettingsPanel";
import { ChatHint, GameShell, Panel } from "@/components/minigames/shared";
import { fireWinnerConfetti } from "@/lib/confetti";
import { isRoundOwner, normalizeArabic, useChatComments, useMiniGame, useMiniGameView } from "@/lib/minigames/core";
import { sound } from "@/lib/sound";
import { useGame } from "@/lib/store";
import type { Player, SpinEntry, SpinPlan, StageState } from "@/lib/types";
import { cn } from "@/lib/utils";
import { VipName, vipBox } from "@/components/VipName";
import { vipOf } from "@/lib/vip";

interface RouletteState {
  players: SpinEntry[];
  /** التسجيل من التعليقات مفتوح */
  open: boolean;
  keyword: string;
  phase: "idle" | "spinning" | "result";
  spin: SpinPlan | null;
  rotation: number;
  winnerId: string | null;
  /** يُحذف الفائز من العجلة بعد اختياره */
  removeWinner: boolean;
  winners: SpinEntry[];
  round: number;
  /** حساب تيك توك اللي تتصل عليه الروليت تلقائيًا */
  account?: string;
}

const DEFAULT_ACCOUNT = "ba.d90";
const liveUrlFor = (account: string) => `https://www.tiktok.com/@${account.replace(/^@/, "")}/live`;

export const rouletteInitial = (): RouletteState => ({
  players: [],
  open: true,
  keyword: "5",
  phase: "idle",
  spin: null,
  rotation: 0,
  winnerId: null,
  removeWinner: false,
  winners: [],
  round: 0,
  account: DEFAULT_ACCOUNT,
});

/** هل التعليق هو كلمة الدخول؟ («5» أو «٥» أو «5 5» …) */
function isJoin(text: string, keyword: string): boolean {
  const target = normalizeArabic(keyword);
  const tokens = normalizeArabic(text).split(" ").filter(Boolean);
  return tokens.length > 0 && tokens.length <= 3 && tokens.every((token) => token === target);
}

/** العجلة تحتاج «حالة مسرح» — نبنيها من حالة اللعبة */
function toStage(state: RouletteState, now: number): StageState {
  const finished = state.phase === "spinning" && state.spin !== null && now >= state.spin.startedAt + state.spin.duration;
  const phase = state.phase === "spinning" && !finished ? "spinning" : state.phase === "idle" ? "idle" : "result";
  return {
    phase,
    spin: state.spin,
    winnerId: phase === "result" ? state.winnerId ?? state.spin?.targetId ?? null : null,
    pickedCategory: null,
    question: null,
    isBonus: false,
    result: null,
    penalty: null,
    rotation: state.rotation,
    updatedAt: state.spin?.startedAt ?? 0,
  };
}

function toPlayers(entries: SpinEntry[]): Player[] {
  return entries.map((entry, index) => ({
    id: entry.id,
    name: entry.name,
    avatar: entry.avatar,
    uniqueId: entry.id,
    active: true,
    excluded: false,
    pinned: false,
    createdAt: index,
    number: index + 1,
    source: "tiktok",
  }));
}

export function RouletteControl() {
  const { serverNow, live, command, role, toast } = useGame();
  const [game, setGame, reset] = useMiniGame<RouletteState>("roulette", rouletteInitial);
  // كلمة الدخول تنكتب براحتك (حتى لو مسحتها كلها) وتنحفظ لما تطلع من الخانة أو تضغط ✓
  const [keywordDraft, setKeywordDraft] = useState(game.keyword);
  useEffect(() => setKeywordDraft(game.keyword), [game.keyword]);
  const saveKeyword = () => {
    const keyword = keywordDraft.trim().slice(0, 20);
    if (!keyword) return setKeywordDraft(game.keyword);
    if (keyword !== game.keyword) setGame((state) => ({ ...state, keyword }));
  };
  const finishTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const account = (game.account || DEFAULT_ACCOUNT).replace(/^@/, "");
  const sameAccount = (live.username ?? "").toLowerCase() === account.toLowerCase();

  // اتصال تلقائي بحساب الروليت أول ما تنفتح اللعبة (ولو كان متصل بحساب ثاني نحوّل عليه)
  const autoConnected = useRef(false);
  useEffect(() => {
    if (autoConnected.current || role !== "admin") return;
    if (live.status === "connecting" || live.status === "reconnecting") return;
    if (live.status === "connected" && sameAccount) return;
    autoConnected.current = true;
    void command("live.connect", { url: liveUrlFor(account), simulate: false }, { silent: true }).then((result) => {
      if (result) toast("تم الاتصال بالبث تلقائيًا 🔴");
      else toast("ما قدرنا نتصل بالبث — تأكد إن البث شغال ثم اضغط «اتصل بالبث»", "error");
    });
  }, [role, live.status, sameAccount, account, command, toast]);

  // تسجيل المشاهدين برقم الدخول
  useChatComments(game.open && game.phase !== "spinning" && isRoundOwner(game), (comment) => {
    if (!isJoin(comment.comment, game.keyword)) return;
    setGame((state) => {
      if (!state.open || state.players.some((player) => player.id === comment.uniqueId)) return state;
      return { ...state, players: [...state.players, { id: comment.uniqueId, name: comment.nickname || comment.uniqueId, avatar: comment.avatar }] };
    });
    sound.register();
  });

  const finish = () => {
    finishTimer.current = null;
    let won: SpinEntry | null = null;
    setGame((state) => {
      if (state.phase !== "spinning" || !state.spin) return state;
      const winner = state.spin.entries.find((entry) => entry.id === state.spin?.targetId) ?? null;
      won = winner;
      return {
        ...state,
        phase: "result",
        rotation: ((state.spin.endRotation % 360) + 360) % 360,
        winnerId: winner?.id ?? null,
        winners: winner ? [winner, ...state.winners].slice(0, 12) : state.winners,
      };
    });
    if (won) {
      sound.fanfare();
      void fireWinnerConfetti();
    }
  };

  // إذا أُعيد تحميل الصفحة أثناء الدوران نكمل الإنهاء
  useEffect(() => {
    if (game.phase !== "spinning" || !game.spin || !isRoundOwner(game) || finishTimer.current) return;
    const wait = Math.max(0, game.spin.startedAt + game.spin.duration - serverNow()) + 200;
    finishTimer.current = setTimeout(finish, wait);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.phase, game.spin?.id]);

  useEffect(() => () => {
    if (finishTimer.current) clearTimeout(finishTimer.current);
  }, []);

  const spin = () => {
    if (game.phase === "spinning") return;
    // نحذف الفائز السابق قبل الدوران الجديد إذا كان الخيار مفعّل
    const entries = game.removeWinner && game.winnerId ? game.players.filter((player) => player.id !== game.winnerId) : game.players;
    if (entries.length < 2) {
      sound.error();
      toast("لازم مشاركين اثنين على الأقل — خلهم يكتبون " + game.keyword + " في التعليقات", "error");
      return;
    }
    const count = entries.length;
    const targetIndex = Math.floor(Math.random() * count);
    const seg = 360 / count;
    const centerAngle = targetIndex * seg + seg / 2;
    const jitter = (Math.random() - 0.5) * seg * 0.6;
    const finalMod = (((360 - centerAngle - jitter) % 360) + 360) % 360;
    const startRotation = ((game.rotation % 360) + 360) % 360;
    const delta = (((finalMod - startRotation) % 360) + 360) % 360;
    const turns = 7 + Math.floor(Math.random() * 3);
    const duration = Math.round(6200 + Math.min(1400, count * 20) + Math.random() * 400);
    const plan: SpinPlan = {
      id: Math.random().toString(36).slice(2),
      entries,
      targetIndex,
      targetId: entries[targetIndex].id,
      startRotation,
      endRotation: startRotation + turns * 360 + delta,
      duration,
      startedAt: serverNow() + 150,
    };
    if (finishTimer.current) clearTimeout(finishTimer.current);
    finishTimer.current = setTimeout(finish, duration + 350);
    setGame((state) => ({ ...state, players: entries, phase: "spinning", spin: plan, rotation: startRotation, winnerId: null, round: state.round + 1 }));
  };

  const removePlayer = (id: string) => {
    if (game.phase === "spinning") return;
    setGame((state) => ({ ...state, players: state.players.filter((player) => player.id !== id), winnerId: state.winnerId === id ? null : state.winnerId }));
  };

  const connected = live.status === "connected";

  // قائمة المشاركين: تحت العجلة في الجوال، وفي عمود التحكم في الكمبيوتر
  const participants = (
        <Panel title={`المشاركون (${game.players.length})`}>
          {game.players.length ? (
            <ul className="max-h-[22rem] space-y-1.5 overflow-y-auto pl-1">
              {game.players.map((player, index) => (
                <li key={player.id} className={cn("flex items-center gap-2 rounded-xl bg-white/[0.04] px-2 py-1.5", player.id === game.winnerId && "bg-[#d4af37]/15 ring-1 ring-[#d4af37]/50", vipBox(vipOf(player.id, player.name)).className)} style={vipBox(vipOf(player.id, player.name)).style}>
                  <span className="w-7 text-center text-sm font-bold text-white/45">{index + 1}</span>
                  <Avatar id={player.id} name={player.name} src={player.avatar} className="h-9 w-9 text-xs" />
                  <VipName name={player.name} ids={[player.id]} className="min-w-0 flex-1 truncate text-base font-bold text-white" />
                  <button type="button" onClick={() => removePlayer(player.id)} className="icon-btn" aria-label={`حذف ${player.name}`} disabled={game.phase === "spinning"}>
                    <UserMinus className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-base text-white/55">ما فيه أحد للحين — خلهم يكتبون «{game.keyword}» في التعليقات</p>
          )}
        </Panel>
  );

  return (
    <GameShell
      id="roulette"
      onReset={reset}
      controls={
        <>
          <ChatHint text={`المشاهدون يكتبون «${game.keyword}» في التعليقات ويدخلون العجلة تلقائيًا بصورتهم واسمهم.`} />
          <Panel title="البث">
            <div className="flex items-center justify-between gap-3">
              <span className={cn("flex items-center gap-2 text-base font-bold", connected ? "text-emerald-300" : "text-white/60")}>
                <Radio className="h-5 w-5" />
                {connected ? `متصل بـ @${live.username ?? account}` : live.status === "connecting" || live.status === "reconnecting" ? "جاري الاتصال…" : "غير متصل"}
              </span>
              {!connected || !sameAccount ? (
                <button
                  type="button"
                  onClick={() => void command("live.connect", { url: liveUrlFor(account), simulate: false })}
                  className="btn btn-gold btn-md"
                  disabled={live.status === "connecting"}
                >
                  اتصل بـ @{account}
                </button>
              ) : null}
            </div>
            <div className="toggle-row mt-3">
              <span className="text-base font-bold text-white">حساب البث</span>
              <input
                value={game.account ?? DEFAULT_ACCOUNT}
                onChange={(event) => setGame((state) => ({ ...state, account: event.target.value.trim().replace(/^@/, "").replace(/^https?:\/\/(www\.)?tiktok\.com\/@/i, "").split(/[/?#]/)[0] }))}
                dir="ltr"
                className="field w-40 text-center text-lg font-bold"
                aria-label="حساب البث"
              />
            </div>
          </Panel>
          <Panel title="التحكم">
            {/* في الجوال زر الدوران تحت العجلة على طول */}
            <button type="button" onClick={spin} disabled={game.phase === "spinning"} className="btn btn-gold btn-xl hidden w-full xl:flex">
              <Disc3 className={cn("h-7 w-7", game.phase === "spinning" && "animate-spin")} />
              {game.phase === "spinning" ? "تدور…" : "SPIN — دوّر العجلة"}
            </button>
            <div className="grid grid-cols-2 gap-2 xl:mt-3">
              <button type="button" onClick={() => setGame((state) => ({ ...state, open: !state.open }))} className={cn("btn btn-lg", game.open ? "btn-violet" : "btn-ghost")}>
                {game.open ? <Unlock className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
                {game.open ? "التسجيل مفتوح" : "التسجيل مقفل"}
              </button>
              <button
                type="button"
                onClick={() => setGame((state) => ({ ...state, players: [], winnerId: null, phase: state.phase === "spinning" ? state.phase : "idle" }))}
                disabled={game.phase === "spinning" || !game.players.length}
                className="btn btn-ghost btn-lg"
              >
                <Trash2 className="h-5 w-5" />
                إفراغ العجلة
              </button>
            </div>
            <div className="toggle-row mt-3">
              <span className="text-base font-bold text-white">كلمة الدخول</span>
              <span className="flex items-center gap-2">
                <input
                  value={keywordDraft}
                  onChange={(event) => setKeywordDraft(event.target.value)}
                  onFocus={(event) => event.target.select()}
                  onBlur={saveKeyword}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") event.currentTarget.blur();
                  }}
                  enterKeyHint="done"
                  autoComplete="off"
                  className="field w-32 text-center text-xl font-bold"
                  aria-label="كلمة الدخول"
                />
                {keywordDraft.trim() && keywordDraft.trim() !== game.keyword ? (
                  <button type="button" onClick={saveKeyword} className="btn btn-gold btn-sm w-11 px-0" aria-label="احفظ كلمة الدخول">
                    <Check className="h-5 w-5" />
                  </button>
                ) : null}
              </span>
            </div>
            <div className="mt-3">
              <Toggle
                checked={game.removeWinner}
                onChange={(value) => setGame((state) => ({ ...state, removeWinner: value }))}
                label="احذف الفائز من العجلة"
                hint="بعد ما يطلع اسمه، ينشال من العجلة في الدورة الجاية"
              />
            </div>
          </Panel>
        </>
      }
      display={
        <>
          <RouletteDisplay state={game} />
          <button type="button" onClick={spin} disabled={game.phase === "spinning"} className="btn btn-gold btn-xl mt-4 w-full xl:hidden">
            <Disc3 className={cn("h-7 w-7", game.phase === "spinning" && "animate-spin")} />
            {game.phase === "spinning" ? "تدور…" : "SPIN — دوّر العجلة"}
          </button>
        </>
      }
      afterDisplay={participants}
      displayFirst
    />
  );
}

export function RouletteView() {
  const state = useMiniGameView<RouletteState>("roulette");
  return state ? <RouletteDisplay state={state} big /> : null;
}

function RouletteDisplay({ state, big = false }: { state: RouletteState; big?: boolean }) {
  const { serverNow } = useGame();
  const now = serverNow();
  const stage = toStage(state, now);
  const players = useMemo(() => toPlayers(state.players), [state.players]);
  const winner = stage.phase === "result" ? state.spin?.entries.find((entry) => entry.id === stage.winnerId) ?? null : null;

  useEffect(() => {
    if (winner && big) void fireWinnerConfetti();
  }, [winner?.id, big, state.round]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-4 text-center">
      {state.players.length || state.spin ? (
        <div className={cn("mx-auto w-full", big ? "max-w-[min(78vh,640px)]" : "max-w-[520px]")}>
          <Wheel players={players} selectedIds={[]} stage={stage} serverNow={serverNow} showAvatars={players.length <= 30} sounds={!big} />
        </div>
      ) : (
        <p className="py-10 text-2xl font-bold text-white/60">🎡 اكتب «{state.keyword}» في التعليقات وادخل العجلة!</p>
      )}
      {winner ? (
        <motion.div
          key={`${winner.id}-${state.round}`}
          initial={{ scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="mx-auto flex w-fit items-center gap-4 rounded-full border-2 border-[#d4af37] bg-[#d4af37]/15 py-2 pl-8 pr-2"
        >
          <Avatar id={winner.id} name={winner.name} src={winner.avatar} className={big ? "h-20 w-20 text-2xl" : "h-16 w-16 text-xl"} />
          <div className="text-right">
            <p className="text-base font-bold text-[#f5dc9a]">🎉 تم اختيار اللاعب!</p>
            <p className={cn("font-display text-white", big ? "text-[clamp(2rem,5vw,3.2rem)]" : "text-3xl")}><VipName name={winner.name} ids={[winner.id]} /></p>
          </div>
        </motion.div>
      ) : state.phase !== "spinning" && state.players.length ? (
        <p className="text-xl font-bold text-white/70">
          {state.open ? `اكتبوا «${state.keyword}» للدخول — ` : ""}
          {state.players.length} مشارك
        </p>
      ) : null}
    </div>
  );
}
