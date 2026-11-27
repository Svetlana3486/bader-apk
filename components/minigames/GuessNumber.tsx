"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Eye, EyeOff, Play, Send } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { ChatHint, ChatScoreboard, GameShell, Panel } from "@/components/minigames/shared";
import { fireWinnerConfetti } from "@/lib/confetti";
import { addChatPoint, firstNumber, randomInt, useChatComments, isRoundOwner, useMiniGame, useMiniGameView, type ChatScore } from "@/lib/minigames/core";
import { sound } from "@/lib/sound";
import type { LiveComment } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Guess {
  id: string;
  nickname: string;
  uniqueId: string;
  avatar?: string;
  value: number;
  hint: "higher" | "lower" | "correct";
}

interface GuessState {
  running: boolean;
  max: number;
  low: number;
  high: number;
  attempts: number;
  guesses: Guess[];
  winner: Guess | null;
  revealed: number | null;
  round: number;
  scores: ChatScore[];
}

const initial = (): GuessState => ({
  running: false,
  max: 100,
  low: 1,
  high: 100,
  attempts: 0,
  guesses: [],
  winner: null,
  revealed: null,
  round: 0,
  scores: [],
});

/* الرقم السري يبقى في جهاز المشرف فقط (لا يُرسل لشاشة البث) */
const SECRET_KEY = "bader-guess-secret";
function readSecret(): number | null {
  try {
    const value = Number(window.localStorage.getItem(SECRET_KEY));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}
function writeSecret(value: number | null) {
  try {
    if (value === null) window.localStorage.removeItem(SECRET_KEY);
    else window.localStorage.setItem(SECRET_KEY, String(value));
  } catch {
    /* ignore */
  }
}

export function GuessNumberControl() {
  const [game, setGame, reset] = useMiniGame<GuessState>("guess", initial);
  const [secret, setSecret] = useState<number | null>(null);
  const [showSecret, setShowSecret] = useState(false);
  const [manual, setManual] = useState("");

  useEffect(() => setSecret(readSecret()), []);

  const start = () => {
    const value = randomInt(1, game.max);
    writeSecret(value);
    setSecret(value);
    setGame((state) => ({ ...state, running: true, low: 1, high: state.max, attempts: 0, guesses: [], winner: null, revealed: null, round: state.round + 1 }));
    sound.reveal();
  };

  const evaluate = (guess: Omit<Guess, "hint" | "id">) => {
    if (!game.running || secret === null) return;
    if (guess.value < game.low || guess.value > game.high) return;
    const hint: Guess["hint"] = guess.value === secret ? "correct" : guess.value < secret ? "higher" : "lower";
    const entry: Guess = { ...guess, hint, id: `${guess.uniqueId}-${Date.now()}-${Math.random()}` };
    setGame((state) => {
      if (!state.running) return state;
      const next: GuessState = {
        ...state,
        attempts: state.attempts + 1,
        guesses: [entry, ...state.guesses].slice(0, 10),
        low: hint === "higher" ? Math.max(state.low, guess.value + 1) : state.low,
        high: hint === "lower" ? Math.min(state.high, guess.value - 1) : state.high,
      };
      if (hint === "correct") {
        next.running = false;
        next.winner = entry;
        next.revealed = secret;
        next.scores = addChatPoint(state.scores, { uniqueId: guess.uniqueId, nickname: guess.nickname, avatar: guess.avatar } as LiveComment, 3);
      }
      return next;
    });
    if (hint === "correct") {
      sound.win();
      writeSecret(null);
    } else sound.tick(0.8);
  };

  useChatComments(game.running && isRoundOwner(game), (comment) => {
    const value = firstNumber(comment.comment);
    if (value === null) return;
    evaluate({ nickname: comment.nickname, uniqueId: comment.uniqueId, avatar: comment.avatar, value });
  });

  return (
    <GameShell
      id="guess"
      onReset={() => {
        writeSecret(null);
        setSecret(null);
        reset();
      }}
      controls={
        <>
          <ChatHint text="المشاهدون يكتبون أي رقم في التعليقات، والبوت يرد: أكبر ⬆️ أو أصغر ⬇️. الفائز يأخذ 3 نقاط." />
          <Panel title="التحكم">
            <div className="toggle-row">
              <span className="text-base font-bold text-white">الرقم بين 1 و</span>
              <select
                value={game.max}
                disabled={game.running}
                onChange={(event) => setGame((state) => ({ ...state, max: Number(event.target.value), high: Number(event.target.value) }))}
                className="field w-28 text-center text-lg font-bold"
                aria-label="أعلى رقم"
              >
                {[50, 100, 500, 1000].map((value) => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
            </div>
            <button type="button" onClick={start} className="btn btn-gold btn-xl mt-3 w-full">
              <Play className="h-6 w-6" />
              {game.running ? "رقم جديد" : game.round ? "جولة جديدة" : "ابدأ"}
            </button>
            {secret !== null && game.running ? (
              <button type="button" onClick={() => setShowSecret((value) => !value)} className="btn btn-ghost btn-md mt-2 w-full">
                {showSecret ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                {showSecret ? `الرقم السري: ${secret}` : "إظهار الرقم السري (لك فقط)"}
              </button>
            ) : null}
            {game.running ? (
              <>
                <p className="mt-3 text-base font-bold text-white/70">تخمين يدوي (للاعب في الاستوديو):</p>
                <div className="mt-2 flex gap-2">
                  <input
                    value={manual}
                    inputMode="numeric"
                    onChange={(event) => setManual(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        const value = firstNumber(manual);
                        if (value !== null) evaluate({ nickname: "الاستوديو", uniqueId: "studio", value });
                        setManual("");
                      }
                    }}
                    className="field field-lg text-center text-2xl font-black"
                    aria-label="تخمين يدوي"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const value = firstNumber(manual);
                      if (value !== null) evaluate({ nickname: "الاستوديو", uniqueId: "studio", value });
                      setManual("");
                    }}
                    className="btn btn-violet btn-lg shrink-0"
                  >
                    <Send className="h-5 w-5" />
                  </button>
                </div>
              </>
            ) : null}
          </Panel>
          <ChatScoreboard scores={game.scores} title="نقاط المخمنين" />
        </>
      }
      display={<GuessNumberDisplay state={game} />}
    />
  );
}

export function GuessNumberView() {
  const state = useMiniGameView<GuessState>("guess");
  return state ? <GuessNumberDisplay state={state} big /> : null;
}

export function GuessNumberDisplay({ state, big = false }: { state: GuessState; big?: boolean }) {
  useEffect(() => {
    if (state.winner) void fireWinnerConfetti();
  }, [state.winner]);
  const span = Math.max(1, state.max - 1);
  const left = ((state.low - 1) / span) * 100;
  const width = Math.max(1.5, ((state.high - state.low) / span) * 100);

  return (
    <div className="space-y-5 text-center">
      {!state.round ? (
        <p className="py-10 text-2xl font-bold text-white/60">🔢 خمّن الرقم — بانتظار البداية</p>
      ) : state.winner ? (
        <motion.div initial={{ scale: 0.7 }} animate={{ scale: 1 }} className="rounded-[2rem] border-2 border-[#d4af37] bg-[#d4af37]/15 p-6">
          <p className="text-2xl font-black text-white">🎉 الرقم السري هو</p>
          <p className="font-display gold-text text-[clamp(4rem,14vw,8rem)] leading-none">{state.revealed}</p>
          <div className="mt-3 flex items-center justify-center gap-3">
            <Avatar id={state.winner.uniqueId} name={state.winner.nickname} src={state.winner.avatar} className="h-16 w-16 text-xl" ring />
            <p className="text-[clamp(1.6rem,5vw,2.6rem)] font-black text-white">{state.winner.nickname}</p>
          </div>
          <p className="mt-2 text-lg text-white/70">{state.attempts === 1 ? "من أول محاولة! 🔥" : `بعد ${state.attempts} ${state.attempts <= 10 ? "محاولات" : "محاولة"}`}</p>
        </motion.div>
      ) : (
        <>
          <p className={cn("font-black text-white", big ? "text-[clamp(1.6rem,5vw,2.8rem)]" : "text-2xl")}>
            اكتب رقم بين <span className="text-[#f5dc9a]">{state.low}</span> و <span className="text-[#f5dc9a]">{state.high}</span>
          </p>
          <div className="relative mx-auto h-6 max-w-2xl rounded-full bg-white/10" dir="ltr">
            <motion.div className="absolute inset-y-0 rounded-full bg-gradient-to-r from-[#8a6420] to-[#f6c453]" animate={{ left: `${left}%`, width: `${width}%` }} />
          </div>
          <p className="text-lg text-white/60">المحاولات: {state.attempts}</p>
        </>
      )}

      <ul className="mx-auto grid max-w-3xl gap-2 sm:grid-cols-2">
        <AnimatePresence initial={false}>
          {state.guesses.slice(0, big ? 8 : 6).map((guess) => (
            <motion.li
              key={guess.id}
              layout
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn(
                "flex items-center gap-2 rounded-2xl border px-3 py-2",
                guess.hint === "correct" ? "border-emerald-400 bg-emerald-500/15" : "border-white/10 bg-white/[0.04]",
              )}
            >
              <Avatar id={guess.uniqueId} name={guess.nickname} src={guess.avatar} className="h-9 w-9 text-xs" />
              <span className="min-w-0 flex-1 truncate text-right text-base font-bold text-white">{guess.nickname}</span>
              <span className="text-2xl font-black text-white">{guess.value}</span>
              <span className="text-2xl">{guess.hint === "higher" ? "⬆️" : guess.hint === "lower" ? "⬇️" : "✅"}</span>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <ChatScoreboard scores={state.scores} title="المتصدرون" limit={5} big={big} />
    </div>
  );
}
