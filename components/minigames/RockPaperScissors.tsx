"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Eye, Play, Shuffle } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { ChatHint, ChatScoreboard, GameShell, Panel, TimerRing } from "@/components/minigames/shared";
import { addChatPoint, normalizeArabic, randomInt, useChatComments, isRoundOwner, useCountdown, useMiniGame, useMiniGameView, type ChatScore } from "@/lib/minigames/core";
import { sound } from "@/lib/sound";
import { useGame } from "@/lib/store";
import type { LiveComment } from "@/lib/types";
import { cn } from "@/lib/utils";

type Move = "rock" | "paper" | "scissors";

const MOVES: Record<Move, { label: string; emoji: string }> = {
  rock: { label: "حجرة", emoji: "🪨" },
  paper: { label: "ورقة", emoji: "📄" },
  scissors: { label: "مقص", emoji: "✂️" },
};
const ORDER: Move[] = ["rock", "paper", "scissors"];

/** هل a يغلب b؟ */
function beats(a: Move, b: Move) {
  return (a === "rock" && b === "scissors") || (a === "paper" && b === "rock") || (a === "scissors" && b === "paper");
}

export function parseMove(text: string): Move | null {
  if (/🪨|✊|👊/u.test(text)) return "rock";
  if (/📄|✋|🖐|📃/u.test(text)) return "paper";
  if (/✂|✌/u.test(text)) return "scissors";
  const first = normalizeArabic(text).split(" ")[0] ?? "";
  if (["حجره", "حجر", "صخره", "rock"].includes(first)) return "rock";
  if (["ورقه", "ورق", "paper"].includes(first)) return "paper";
  if (["مقص", "مقصه", "scissors"].includes(first)) return "scissors";
  return null;
}

interface RpsState {
  phase: "idle" | "voting" | "revealed";
  counts: Record<Move, number>;
  /** اختيار المذيع — يظهر في الشاشة بعد الكشف فقط */
  host: Move | null;
  winners: Array<{ uniqueId: string; nickname: string; avatar?: string }>;
  winCount: number;
  tieCount: number;
  loseCount: number;
  endsAt: number | null;
  duration: number;
  round: number;
  scores: ChatScore[];
}

export const initial = (): RpsState => ({
  phase: "idle",
  counts: { rock: 0, paper: 0, scissors: 0 },
  host: null,
  winners: [],
  winCount: 0,
  tieCount: 0,
  loseCount: 0,
  endsAt: null,
  duration: 15,
  round: 0,
  scores: [],
});

export function RockPaperScissorsControl() {
  const { serverNow } = useGame();
  const [game, setGame, reset] = useMiniGame<RpsState>("rps", initial);
  const [hostMove, setHostMove] = useState<Move | null>(null);
  const hostRef = useRef<Move | null>(null);
  const votes = useRef(new Map<string, { move: Move; comment: LiveComment }>());
  const remaining = useCountdown(game.phase === "voting" ? game.endsAt : null);

  const chooseHost = (move: Move) => {
    hostRef.current = move;
    setHostMove(move);
    sound.click();
  };

  const start = () => {
    if (!hostRef.current) chooseHost(ORDER[randomInt(0, 2)]);
    votes.current.clear();
    setGame((state) => ({
      ...state,
      phase: "voting",
      counts: { rock: 0, paper: 0, scissors: 0 },
      host: null,
      winners: [],
      winCount: 0,
      tieCount: 0,
      loseCount: 0,
      endsAt: serverNow() + state.duration * 1000,
      round: state.round + 1,
    }));
    sound.reveal();
  };

  const reveal = () => {
    const host = hostRef.current;
    if (!host) return;
    const all = [...votes.current.values()];
    const winners = all.filter((item) => beats(item.move, host));
    const ties = all.filter((item) => item.move === host).length;
    setGame((state) => {
      let scores = state.scores;
      winners.forEach((item) => {
        scores = addChatPoint(scores, item.comment);
      });
      return {
        ...state,
        phase: "revealed",
        host,
        winners: winners.slice(0, 12).map((item) => ({ uniqueId: item.comment.uniqueId, nickname: item.comment.nickname, avatar: item.comment.avatar })),
        winCount: winners.length,
        tieCount: ties,
        loseCount: all.length - winners.length - ties,
        scores,
      };
    });
    // جولة جديدة تحتاج اختيارًا جديدًا من المذيع
    hostRef.current = null;
    setHostMove(null);
    sound.win();
  };

  useEffect(() => {
    if (game.phase === "voting" && game.endsAt && remaining === 0 && serverNow() >= game.endsAt && isRoundOwner(game)) reveal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining, game.phase]);

  useChatComments(game.phase === "voting" && isRoundOwner(game), (comment) => {
    const move = parseMove(comment.comment);
    if (!move || votes.current.has(comment.uniqueId)) return;
    votes.current.set(comment.uniqueId, { move, comment });
    setGame((state) => (state.phase === "voting" ? { ...state, counts: { ...state.counts, [move]: state.counts[move] + 1 } } : state));
  });

  return (
    <GameShell
      id="rps"
      onReset={() => {
        votes.current.clear();
        hostRef.current = null;
        setHostMove(null);
        reset();
      }}
      controls={
        <>
          <ChatHint text="المشاهدون يكتبون: حجرة أو ورقة أو مقص — من يغلب اختيارك يأخذ نقطة." />
          <Panel title="اختيارك (سري)">
            <div className="grid grid-cols-3 gap-2">
              {ORDER.map((move) => (
                <button
                  key={move}
                  type="button"
                  onClick={() => chooseHost(move)}
                  disabled={game.phase === "voting"}
                  className={cn("btn btn-lg flex-col gap-1 py-3", hostMove === move ? "btn-gold" : "btn-ghost")}
                >
                  <span className="text-4xl">{MOVES[move].emoji}</span>
                  {MOVES[move].label}
                </button>
              ))}
            </div>
            <button type="button" disabled={game.phase === "voting"} onClick={() => chooseHost(ORDER[randomInt(0, 2)])} className="btn btn-ghost btn-md mt-2 w-full">
              <Shuffle className="h-5 w-5" />
              اختيار عشوائي
            </button>
            <p className="mt-2 text-sm text-white/55">{hostMove ? `اخترت: ${MOVES[hostMove].emoji} ${MOVES[hostMove].label} — لا يظهر للمشاهدين قبل الكشف` : "إذا ما اخترت، يختار البوت عشوائيًا عند البدء"}</p>
            <div className="toggle-row mt-3">
              <span className="text-base font-bold text-white">مدة الجولة (ثانية)</span>
              <input
                type="number"
                min={5}
                max={120}
                value={game.duration}
                onChange={(event) => setGame((state) => ({ ...state, duration: Math.max(5, Math.min(120, Number(event.target.value) || 15)) }))}
                className="field w-24 text-center text-lg font-bold"
                aria-label="مدة الجولة"
              />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" onClick={start} disabled={game.phase === "voting"} className="btn btn-gold btn-xl">
                <Play className="h-6 w-6" />
                {game.round ? "جولة جديدة" : "ابدأ"}
              </button>
              <button type="button" onClick={reveal} disabled={game.phase !== "voting"} className="btn btn-violet btn-xl">
                <Eye className="h-6 w-6" />
                اكشف
              </button>
            </div>
          </Panel>
          <ChatScoreboard scores={game.scores} />
        </>
      }
      display={<RockPaperScissorsDisplay state={game} />}
    />
  );
}

export function RockPaperScissorsView() {
  const state = useMiniGameView<RpsState>("rps");
  return state ? <RockPaperScissorsDisplay state={state} big /> : null;
}

export function RockPaperScissorsDisplay({ state, big = false }: { state: RpsState; big?: boolean }) {
  const remaining = useCountdown(state.phase === "voting" ? state.endsAt : null);
  const total = Math.max(1, state.counts.rock + state.counts.paper + state.counts.scissors);

  if (state.phase === "idle") return <p className="py-10 text-center text-2xl font-bold text-white/60">✂️ حجرة ورقة مقص — بانتظار البداية</p>;

  return (
    <div className="space-y-5 text-center">
      {state.phase === "voting" ? (
        <>
          <p className={cn("font-black text-white", big ? "text-[clamp(1.8rem,5vw,3rem)]" : "text-2xl")}>المذيع اختار… وأنتم؟ 🤔</p>
          <motion.p animate={{ rotate: [-10, 10, -10] }} transition={{ repeat: Infinity, duration: 0.6 }} className="text-[clamp(4rem,12vw,7rem)] leading-none">
            ✊
          </motion.p>
          <p className="text-xl font-bold text-white/70">اكتبوا: حجرة أو ورقة أو مقص</p>
          {state.endsAt ? (
            <div className="flex justify-center">
              <TimerRing remaining={remaining} total={state.duration * 1000} size={big ? 130 : 96} />
            </div>
          ) : null}
        </>
      ) : state.host ? (
        <>
          <p className={cn("font-black text-white", big ? "text-[clamp(1.8rem,5vw,3rem)]" : "text-2xl")}>المذيع اختار</p>
          <motion.p initial={{ scale: 0.3, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} className="text-[clamp(5rem,15vw,8rem)] leading-none">
            {MOVES[state.host].emoji}
          </motion.p>
          <p className="font-display gold-text text-[clamp(2.4rem,7vw,4rem)]">{MOVES[state.host].label}</p>
          <div className="mx-auto grid max-w-2xl grid-cols-3 gap-2 text-lg font-black">
            <span className="rounded-2xl bg-emerald-500/15 py-2 text-emerald-200">فازوا {state.winCount}</span>
            <span className="rounded-2xl bg-white/[0.06] py-2 text-white/80">تعادل {state.tieCount}</span>
            <span className="rounded-2xl bg-rose-500/15 py-2 text-rose-200">خسروا {state.loseCount}</span>
          </div>
        </>
      ) : null}

      <div className="mx-auto grid max-w-2xl grid-cols-3 gap-3">
        {ORDER.map((move) => (
          <div key={move} className={cn("rounded-2xl border p-3", state.phase === "revealed" && state.host && beats(move, state.host) ? "border-emerald-400 bg-emerald-500/10" : "border-white/10 bg-white/[0.04]")}>
            <p className="text-4xl">{MOVES[move].emoji}</p>
            <p className="text-lg font-black text-white">{MOVES[move].label}</p>
            <p className="text-2xl font-black text-[#f5dc9a]">{state.counts[move]}</p>
            <p className="text-sm text-white/50">{Math.round((state.counts[move] / total) * 100)}%</p>
          </div>
        ))}
      </div>

      {state.phase === "revealed" && state.winners.length ? (
        <div className="flex flex-wrap justify-center gap-2">
          {state.winners.map((winner) => (
            <span key={winner.uniqueId} className="join-chip join-chip-lg">
              <Avatar id={winner.uniqueId} name={winner.nickname} src={winner.avatar} className="h-9 w-9 text-xs" />
              {winner.nickname}
            </span>
          ))}
        </div>
      ) : null}
      <ChatScoreboard scores={state.scores} title="المتصدرون" limit={5} big={big} />
    </div>
  );
}
