"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Dices, Hand, Lock, Play, SkipForward } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { ChatHint, ChatScoreboard, GameShell, Panel, PlayerEditor, TimerRing } from "@/components/minigames/shared";
import { fireWinnerConfetti } from "@/lib/confetti";
import { LETTERS } from "@/lib/minigames/content";
import { addChatPoint, firstNumber, normalizeArabic, randomInt, useChatComments, isRoundOwner, useCountdown, useMiniGame, useMiniGameView, type ChatScore, type GamePlayer } from "@/lib/minigames/core";
import { sound } from "@/lib/sound";
import { useGame } from "@/lib/store";
import { cn } from "@/lib/utils";

/* ═════════ أوقف عند 10 ═════════ */

interface StopPlayer extends GamePlayer {
  /** آخر زمن بالمللي ثانية */
  time: number | null;
}

export interface StopwatchState {
  players: StopPlayer[];
  turn: number;
  phase: "idle" | "running" | "stopped";
  startedAt: number | null;
  last: { playerId: string; name: string; time: number } | null;
  target: number;
  visibleSeconds: number;
  round: number;
}

export const stopwatchInitial = (): StopwatchState => ({
  players: [],
  turn: 0,
  phase: "idle",
  startedAt: null,
  last: null,
  target: 10,
  visibleSeconds: 3,
  round: 0,
});

export function StopwatchControl() {
  const { serverNow } = useGame();
  const [game, setGame, reset] = useMiniGame<StopwatchState>("stopwatch", stopwatchInitial);
  const startRef = useRef<number | null>(null);
  const current = game.players[game.turn % Math.max(1, game.players.length)];

  const start = () => {
    if (!current) return;
    startRef.current = performance.now();
    setGame((state) => ({ ...state, phase: "running", startedAt: serverNow(), round: state.round + 1 }));
    sound.click();
  };

  const stop = () => {
    if (game.phase !== "running" || !current) return;
    const elapsed = startRef.current !== null ? performance.now() - startRef.current : serverNow() - (game.startedAt ?? serverNow());
    startRef.current = null;
    setGame((state) => ({
      ...state,
      phase: "stopped",
      last: { playerId: current.id, name: current.name, time: Math.round(elapsed) },
      players: state.players.map((player) => (player.id === current.id ? { ...player, time: Math.round(elapsed) } : player)),
    }));
    const diff = Math.abs(elapsed - game.target * 1000);
    if (diff < 150) sound.win();
    else if (diff < 600) sound.success();
    else sound.skip();
  };

  const nextPlayer = () => {
    if (!game.players.length) return;
    setGame((state) => ({ ...state, turn: (state.turn + 1) % state.players.length, phase: "idle", last: null }));
  };

  // مسافة للإيقاف من الكيبورد
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.code !== "Space" || (event.target as HTMLElement)?.tagName === "INPUT") return;
      event.preventDefault();
      if (game.phase === "running") stop();
      else if (game.phase === "idle") start();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });

  return (
    <GameShell
      id="stopwatch"
      onReset={() => setGame((state) => ({ ...stopwatchInitial(), players: state.players.map((player) => ({ ...player, time: null })), target: state.target, visibleSeconds: state.visibleSeconds }))}
      controls={
        <>
          <Panel title="الدور الآن">
            {current ? (
              <>
                <div className="flex items-center justify-center gap-3 rounded-2xl border border-[#d4af37]/40 bg-[#d4af37]/10 p-3">
                  <Avatar id={current.id} name={current.name} src={current.avatar} className="h-14 w-14 text-lg" />
                  <p className="font-display text-3xl text-white">{current.name}</p>
                </div>
                <p className="mt-2 text-center text-sm text-white/55">اللاعب يقول «وقف» وأنت تضغط الزر (أو زر المسافة في الكيبورد)</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {game.phase === "running" ? (
                    <button type="button" onClick={stop} className="btn btn-crimson btn-xl col-span-2 min-h-[6rem] text-3xl">
                      <Hand className="h-8 w-8" />
                      وقّف!
                    </button>
                  ) : (
                    <>
                      <button type="button" onClick={start} disabled={game.phase === "stopped"} className="btn btn-gold btn-xl">
                        <Play className="h-6 w-6" />
                        ابدأ العداد
                      </button>
                      <button type="button" onClick={nextPlayer} className="btn btn-violet btn-xl">
                        <SkipForward className="h-6 w-6" />
                        اللاعب التالي
                      </button>
                    </>
                  )}
                </div>
              </>
            ) : (
              <p className="py-4 text-center text-base text-white/60">أضف لاعبين تحت للبدء</p>
            )}
          </Panel>
          <PlayerEditor<StopPlayer>
            players={game.players}
            make={(player) => ({ ...player, time: null })}
            onChange={(players) => setGame((state) => ({ ...state, players, turn: Math.min(state.turn, Math.max(0, players.length - 1)) }))}
          />
        </>
      }
      display={<StopwatchDisplay state={game} />}
    />
  );
}

export function StopwatchView() {
  const state = useMiniGameView<StopwatchState>("stopwatch");
  return state ? <StopwatchDisplay state={state} big /> : null;
}

function StopwatchDisplay({ state, big = false }: { state: StopwatchState; big?: boolean }) {
  const { serverNow } = useGame();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (state.phase !== "running") return;
    const timer = setInterval(() => setNow(serverNow()), 47);
    return () => clearInterval(timer);
  }, [state.phase, serverNow]);
  useEffect(() => {
    if (state.phase === "stopped" && state.last && Math.abs(state.last.time - state.target * 1000) < 150) void fireWinnerConfetti();
  }, [state.phase, state.last, state.target]);

  const current = state.players[state.turn % Math.max(1, state.players.length)];
  const elapsed = state.phase === "running" && state.startedAt ? Math.max(0, now - state.startedAt) : state.last?.time ?? 0;
  const hidden = state.phase === "running" && elapsed > state.visibleSeconds * 1000;
  const ranked = state.players.filter((player) => player.time !== null).sort((a, b) => Math.abs(a.time! - state.target * 1000) - Math.abs(b.time! - state.target * 1000));
  const diff = state.last ? (state.last.time - state.target * 1000) / 1000 : 0;

  return (
    <div className="space-y-5 text-center">
      {current ? <p className={cn("font-bold text-white/75", big ? "text-2xl" : "text-lg")}>الدور على <span className="font-display text-[#f5dc9a]">{current.name}</span> — وقّف العداد عند {state.target} ثواني بالضبط!</p> : null}
      <div className="mx-auto grid w-fit min-w-[16rem] place-items-center rounded-[2rem] border-4 border-[#d4af37] bg-black/50 px-8 py-6" dir="ltr">
        <span className="font-mono text-[clamp(3.5rem,13vw,7rem)] font-black text-white">
          {hidden ? "??.??" : (elapsed / 1000).toFixed(2)}
        </span>
      </div>
      {hidden ? <p className="text-xl font-bold text-orange-300">🙈 العداد مخفي… حس بالوقت!</p> : null}
      {state.phase === "stopped" && state.last ? (
        <p className={cn("text-[clamp(1.6rem,5vw,2.6rem)] font-black", Math.abs(diff) < 0.15 ? "text-emerald-300" : "text-white")}>
          {Math.abs(diff) < 0.05 ? "🎯 بالضبط!! أسطورة" : `${diff > 0 ? "زاد" : "نقص"} ${Math.abs(diff).toFixed(2)} ثانية`}
        </p>
      ) : null}
      {ranked.length ? (
        <ol className="mx-auto max-w-2xl space-y-1.5">
          {ranked.map((player, index) => (
            <li key={player.id} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2">
              <span className="w-8 text-xl font-black text-[#d4af37]">{["🥇", "🥈", "🥉"][index] ?? index + 1}</span>
              <Avatar id={player.id} name={player.name} src={player.avatar} className="h-10 w-10 text-sm" />
              <span className="min-w-0 flex-1 truncate text-right text-xl font-bold text-white">{player.name}</span>
              <span className="font-mono text-xl font-black text-[#f5dc9a]" dir="ltr">{(player.time! / 1000).toFixed(2)}</span>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}

/* ═════════ سلسلة الكلمات ═════════ */

export interface WordChainState {
  letter: string | null;
  chain: Array<{ word: string; nickname: string; uniqueId: string; avatar?: string }>;
  used: string[];
  phase: "idle" | "running" | "ended";
  endsAt: number | null;
  /** مهلة كل كلمة بالثواني */
  duration: number;
  scores: ChatScore[];
  round: number;
}

export const wordChainInitial = (): WordChainState => ({ letter: null, chain: [], used: [], phase: "idle", endsAt: null, duration: 30, scores: [], round: 0 });

/** آخر حرف معتبر في الكلمة */
function lastLetter(word: string): string {
  const letters = Array.from(normalizeArabic(word).replace(/\s/g, ""));
  let last = letters[letters.length - 1] ?? "";
  if (last === "ء" && letters.length > 1) last = letters[letters.length - 2];
  if (last === "ة") last = "ه";
  if (last === "ى") last = "ي";
  return last;
}

function normalizeLetter(letter: string) {
  return normalizeArabic(letter.replace("ـ", ""));
}

export function WordChainControl() {
  const { serverNow } = useGame();
  const [game, setGame, reset] = useMiniGame<WordChainState>("wordchain", wordChainInitial);
  const remaining = useCountdown(game.phase === "running" ? game.endsAt : null);

  const start = () => {
    const letter = LETTERS[randomInt(0, LETTERS.length - 1)];
    setGame((state) => ({ ...state, letter, chain: [], used: [], phase: "running", endsAt: serverNow() + state.duration * 1000, round: state.round + 1 }));
    sound.reveal();
  };

  useEffect(() => {
    if (game.phase === "running" && game.endsAt && remaining === 0 && serverNow() >= game.endsAt && isRoundOwner(game)) {
      setGame((state) => (state.phase === "running" ? { ...state, phase: "ended" } : state));
      sound.spinEnd();
    }
  }, [remaining, game.phase, game.endsAt, serverNow, setGame]);

  useChatComments(game.phase === "running" && isRoundOwner(game), (comment) => {
    if (!game.letter) return;
    const word = normalizeArabic(comment.comment).split(" ")[0] ?? "";
    if (Array.from(word).length < 2 || !/^\p{Script=Arabic}+$/u.test(word)) return;
    const stripped = word.startsWith("ال") && Array.from(word).length > 3 ? word.slice(2) : word;
    const required = normalizeLetter(game.letter);
    if (!(word.startsWith(required) || stripped.startsWith(required))) return;
    if (game.used.includes(word)) return;
    const original = comment.comment.trim().split(/\s+/)[0] ?? word;
    setGame((state) => {
      if (state.phase !== "running" || state.used.includes(word)) return state;
      const next = lastLetter(word);
      return {
        ...state,
        letter: next,
        chain: [...state.chain, { word: original, nickname: comment.nickname, uniqueId: comment.uniqueId, avatar: comment.avatar }].slice(-40),
        used: [...state.used, word].slice(-300),
        endsAt: serverNow() + state.duration * 1000,
        scores: addChatPoint(state.scores, comment),
      };
    });
    sound.success();
  });

  return (
    <GameShell
      id="wordchain"
      onReset={reset}
      controls={
        <>
          <ChatHint text="المشاهدون يكتبون كلمة تبدأ بالحرف المطلوب — كل كلمة صحيحة تعطي نقطة وتحدد الحرف التالي (آخر حرف فيها). الكلمة ما تتكرر." />
          <Panel title="التحكم">
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={start} className="btn btn-gold btn-xl">
                <Play className="h-6 w-6" />
                {game.round ? "سلسلة جديدة" : "ابدأ"}
              </button>
              <button
                type="button"
                disabled={game.phase !== "running"}
                onClick={() => setGame((state) => ({ ...state, letter: LETTERS[randomInt(0, LETTERS.length - 1)], endsAt: serverNow() + state.duration * 1000 }))}
                className="btn btn-violet btn-xl"
              >
                <Dices className="h-6 w-6" />
                غيّر الحرف
              </button>
            </div>
            <button type="button" disabled={game.phase !== "running"} onClick={() => setGame((state) => ({ ...state, phase: "ended" }))} className="btn btn-ghost btn-md mt-2 w-full">
              <Lock className="h-5 w-5" />
              أنهِ السلسلة
            </button>
          </Panel>
          <ChatScoreboard scores={game.scores} />
        </>
      }
      display={<WordChainDisplay state={game} />}
    />
  );
}

export function WordChainView() {
  const state = useMiniGameView<WordChainState>("wordchain");
  return state ? <WordChainDisplay state={state} big /> : null;
}

function WordChainDisplay({ state, big = false }: { state: WordChainState; big?: boolean }) {
  const remaining = useCountdown(state.phase === "running" ? state.endsAt : null);
  if (state.phase === "idle" || !state.letter) return <p className="py-10 text-center text-2xl font-bold text-white/60">🔗 سلسلة الكلمات — بانتظار البداية</p>;
  return (
    <div className="space-y-5 text-center">
      <div className="flex flex-wrap items-center justify-center gap-5">
        <div>
          <p className="text-xl font-bold text-white/70">{state.phase === "running" ? "الكلمة الجاية تبدأ بـ" : "انتهت السلسلة!"}</p>
          <motion.p key={state.letter + state.chain.length} initial={{ scale: 0.4 }} animate={{ scale: 1 }} className="font-display gold-text text-[clamp(5rem,16vw,9rem)] leading-none">
            {state.letter}
          </motion.p>
        </div>
        {state.phase === "running" && state.endsAt ? <TimerRing remaining={remaining} total={state.duration * 1000} size={big ? 130 : 96} /> : null}
      </div>
      <p className="text-2xl font-black text-[#f5dc9a]">🔗 طول السلسلة: {state.chain.length}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <AnimatePresence initial={false}>
          {state.chain.slice(-12).map((item, index) => (
            <motion.span key={`${item.word}-${index}`} initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1 }} className="join-chip join-chip-lg">
              <Avatar id={item.uniqueId} name={item.nickname} src={item.avatar} className="h-8 w-8 text-xs" />
              <b className="text-white">{item.word}</b>
            </motion.span>
          ))}
        </AnimatePresence>
      </div>
      <ChatScoreboard scores={state.scores} title="المتصدرون" limit={5} big={big} />
    </div>
  );
}

/* ═════════ سحب الحظ ═════════ */

export interface LotteryState {
  phase: "idle" | "collecting" | "drawing" | "drawn";
  entries: number;
  /** أحدث المشاركين للعرض */
  recent: Array<{ uniqueId: string; nickname: string; avatar?: string; number: number }>;
  drawn: number | null;
  winners: Array<{ uniqueId: string; nickname: string; avatar?: string; number: number }>;
  endsAt: number | null;
  duration: number;
  round: number;
  scores: ChatScore[];
}

export const lotteryInitial = (): LotteryState => ({ phase: "idle", entries: 0, recent: [], drawn: null, winners: [], endsAt: null, duration: 45, round: 0, scores: [] });

export function LotteryControl() {
  const { serverNow } = useGame();
  const [game, setGame, reset] = useMiniGame<LotteryState>("lottery", lotteryInitial);
  const picks = useRef(new Map<string, { uniqueId: string; nickname: string; avatar?: string; number: number; at: number }>());
  const remaining = useCountdown(game.phase === "collecting" ? game.endsAt : null);

  const open = () => {
    picks.current.clear();
    setGame((state) => ({ ...state, phase: "collecting", entries: 0, recent: [], drawn: null, winners: [], endsAt: serverNow() + state.duration * 1000, round: state.round + 1 }));
    sound.reveal();
  };

  const draw = () => {
    const drawn = randomInt(1, 100);
    setGame((state) => ({ ...state, phase: "drawing", endsAt: null }));
    sound.spinStart();
    window.setTimeout(() => {
      const all = [...picks.current.values()];
      const best = all.length ? Math.min(...all.map((pick) => Math.abs(pick.number - drawn))) : null;
      const winners = best === null ? [] : all.filter((pick) => Math.abs(pick.number - drawn) === best).sort((a, b) => a.at - b.at);
      setGame((state) => {
        let scores = state.scores;
        winners.forEach((winner) => {
          scores = addChatPoint(scores, { uniqueId: winner.uniqueId, nickname: winner.nickname, avatar: winner.avatar } as never, 3);
        });
        return { ...state, phase: "drawn", drawn, winners: winners.slice(0, 8).map(({ at: _at, ...rest }) => rest), scores };
      });
      sound.fanfare();
    }, 2500);
  };

  useEffect(() => {
    if (game.phase === "collecting" && game.endsAt && remaining === 0 && serverNow() >= game.endsAt && isRoundOwner(game)) draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining, game.phase]);

  useChatComments(game.phase === "collecting" && isRoundOwner(game), (comment) => {
    const number = firstNumber(comment.comment);
    if (number === null || number < 1 || number > 100 || picks.current.has(comment.uniqueId)) return;
    const pick = { uniqueId: comment.uniqueId, nickname: comment.nickname, avatar: comment.avatar, number, at: comment.at };
    picks.current.set(comment.uniqueId, pick);
    setGame((state) =>
      state.phase === "collecting"
        ? { ...state, entries: state.entries + 1, recent: [{ uniqueId: pick.uniqueId, nickname: pick.nickname, avatar: pick.avatar, number }, ...state.recent].slice(0, 12) }
        : state,
    );
  });

  return (
    <GameShell
      id="lottery"
      onReset={() => {
        picks.current.clear();
        reset();
      }}
      controls={
        <>
          <ChatHint text="كل مشاهد يكتب رقم واحد من 1 إلى 100 (أول رقم فقط يُحسب). بعد انتهاء الوقت يُسحب رقم عشوائي، والأقرب له يفوز بـ 3 نقاط." />
          <Panel title="التحكم">
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={open} disabled={game.phase === "collecting" || game.phase === "drawing"} className="btn btn-gold btn-xl">
                <Play className="h-6 w-6" />
                {game.round ? "سحب جديد" : "افتح المشاركة"}
              </button>
              <button type="button" onClick={draw} disabled={game.phase !== "collecting"} className="btn btn-violet btn-xl">
                <Dices className="h-6 w-6" />
                اسحب الآن
              </button>
            </div>
            <p className="mt-2 text-center text-base text-white/60">المشاركون: {game.entries}</p>
          </Panel>
          <ChatScoreboard scores={game.scores} />
        </>
      }
      display={<LotteryDisplay state={game} />}
    />
  );
}

export function LotteryView() {
  const state = useMiniGameView<LotteryState>("lottery");
  return state ? <LotteryDisplay state={state} big /> : null;
}

function RollingNumber() {
  const [value, setValue] = useState(50);
  useEffect(() => {
    const timer = setInterval(() => setValue(randomInt(1, 100)), 60);
    return () => clearInterval(timer);
  }, []);
  return <>{value}</>;
}

function LotteryDisplay({ state, big = false }: { state: LotteryState; big?: boolean }) {
  const remaining = useCountdown(state.phase === "collecting" ? state.endsAt : null);
  useEffect(() => {
    if (state.phase === "drawn" && state.winners.length) void fireWinnerConfetti();
  }, [state.phase, state.round, state.winners.length]);

  if (state.phase === "idle") return <p className="py-10 text-center text-2xl font-bold text-white/60">🎟️ سحب الحظ — بانتظار البداية</p>;
  return (
    <div className="space-y-5 text-center">
      {state.phase === "collecting" ? (
        <>
          <p className={cn("font-black text-white", big ? "text-[clamp(1.8rem,5vw,3rem)]" : "text-2xl")}>اكتب رقمك من 1 إلى 100 🎟️</p>
          <div className="flex items-center justify-center gap-5">
            {state.endsAt ? <TimerRing remaining={remaining} total={state.duration * 1000} size={big ? 140 : 100} /> : null}
            <div>
              <p className="text-[clamp(3rem,10vw,5rem)] font-black text-[#f5dc9a]">{state.entries}</p>
              <p className="text-lg font-bold text-white/60">مشارك</p>
            </div>
          </div>
        </>
      ) : (
        <>
          <p className="text-2xl font-black text-white">{state.phase === "drawing" ? "🎰 جاري السحب…" : "🎉 الرقم المسحوب"}</p>
          <div className="mx-auto grid h-[clamp(9rem,26vw,13rem)] w-[clamp(9rem,26vw,13rem)] place-items-center rounded-full border-4 border-[#f5dc9a] bg-gradient-to-br from-[#fff7dc] to-[#d4af37] text-[clamp(4rem,12vw,6.5rem)] font-black text-[#1a1206] shadow-[0_0_60px_rgba(212,175,55,0.6)]">
            {state.phase === "drawing" ? <RollingNumber /> : state.drawn}
          </div>
          {state.phase === "drawn" ? (
            state.winners.length ? (
              <div className="flex flex-wrap justify-center gap-3">
                {state.winners.map((winner) => (
                  <motion.span key={winner.uniqueId} initial={{ scale: 0.5 }} animate={{ scale: 1 }} className="flex items-center gap-3 rounded-full border-2 border-[#d4af37] bg-[#d4af37]/15 py-2 pl-5 pr-2">
                    <Avatar id={winner.uniqueId} name={winner.nickname} src={winner.avatar} className="h-14 w-14 text-lg" />
                    <span className="text-right">
                      <span className="block text-2xl font-black text-white">🏆 {winner.nickname}</span>
                      <span className="block text-base font-bold text-[#f5dc9a]">اختار {winner.number}</span>
                    </span>
                  </motion.span>
                ))}
              </div>
            ) : (
              <p className="text-2xl font-bold text-white/60">ما أحد شارك 😅</p>
            )
          ) : null}
        </>
      )}
      {state.phase === "collecting" && state.recent.length ? (
        <div className="flex flex-wrap justify-center gap-2">
          {state.recent.slice(0, big ? 10 : 6).map((pick) => (
            <span key={pick.uniqueId} className="join-chip">
              <Avatar id={pick.uniqueId} name={pick.nickname} src={pick.avatar} className="h-8 w-8 text-xs" />
              {pick.nickname}
              <b className="text-[#f5dc9a]">🎟️</b>
            </span>
          ))}
        </div>
      ) : null}
      <ChatScoreboard scores={state.scores} title="المتصدرون" limit={5} big={big} />
    </div>
  );
}
