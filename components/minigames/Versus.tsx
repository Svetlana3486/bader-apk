"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Lock, Play, Shuffle } from "lucide-react";
import { ChatHint, GameShell, Panel, TimerRing } from "@/components/minigames/shared";
import { fireMiniBurst } from "@/lib/confetti";
import { VERSUS_PRESETS } from "@/lib/minigames/content";
import { normalizeArabic, randomInt, useChatComments, isRoundOwner, useCountdown, useMiniGame, useMiniGameView } from "@/lib/minigames/core";
import { sound } from "@/lib/sound";
import { useGame } from "@/lib/store";
import { cn } from "@/lib/utils";

interface VersusState {
  a: string;
  b: string;
  votesA: number;
  votesB: number;
  phase: "idle" | "voting" | "closed";
  endsAt: number | null;
  duration: number;
  round: number;
}

export const initial = (): VersusState => ({ a: "شاي ☕", b: "قهوة ☕", votesA: 0, votesB: 0, phase: "idle", endsAt: null, duration: 30, round: 0 });

function votesLabel(count: number) {
  if (count === 0) return "لا أصوات";
  if (count === 1) return "صوت واحد";
  if (count === 2) return "صوتان";
  if (count <= 10) return `${count} أصوات`;
  return `${count} صوت`;
}

function stripEmoji(value: string) {
  return normalizeArabic(value.replace(/\p{Extended_Pictographic}/gu, ""));
}

export function VersusControl() {
  const { serverNow } = useGame();
  const [game, setGame, reset] = useMiniGame<VersusState>("versus", initial);
  const [a, setA] = useState(game.a);
  const [b, setB] = useState(game.b);
  const voters = useRef(new Set<string>());
  const remaining = useCountdown(game.phase === "voting" ? game.endsAt : null);

  useEffect(() => {
    if (game.phase === "voting" && game.endsAt && remaining === 0 && serverNow() >= game.endsAt) {
      setGame((state) => ({ ...state, phase: "closed" }));
      sound.win();
    }
  }, [remaining, game.phase, game.endsAt, serverNow, setGame]);

  const start = (left = a, right = b) => {
    voters.current.clear();
    setGame((state) => ({ ...state, a: left.trim() || "1", b: right.trim() || "2", votesA: 0, votesB: 0, phase: "voting", endsAt: serverNow() + state.duration * 1000, round: state.round + 1 }));
    sound.reveal();
  };

  useChatComments(game.phase === "voting" && isRoundOwner(game), (comment) => {
    if (voters.current.has(comment.uniqueId)) return;
    const text = normalizeArabic(comment.comment);
    const first = text.split(" ")[0];
    let side: "a" | "b" | null = null;
    if (first === "1") side = "a";
    else if (first === "2") side = "b";
    else if (stripEmoji(game.a) && text.includes(stripEmoji(game.a))) side = "a";
    else if (stripEmoji(game.b) && text.includes(stripEmoji(game.b))) side = "b";
    if (!side) return;
    voters.current.add(comment.uniqueId);
    setGame((state) => (state.phase === "voting" ? { ...state, votesA: state.votesA + (side === "a" ? 1 : 0), votesB: state.votesB + (side === "b" ? 1 : 0) } : state));
  });

  return (
    <GameShell
      id="versus"
      onReset={() => {
        voters.current.clear();
        reset();
      }}
      controls={
        <>
          <ChatHint text="المشاهدون يكتبون 1 أو 2 (أو اسم الخيار) — صوت واحد لكل حساب." />
          <Panel title="الخيارات">
            <div className="grid gap-2 sm:grid-cols-2">
              <input value={a} onChange={(event) => setA(event.target.value)} className="field field-lg text-center font-bold" aria-label="الخيار الأول" placeholder="الخيار 1" />
              <input value={b} onChange={(event) => setB(event.target.value)} className="field field-lg text-center font-bold" aria-label="الخيار الثاني" placeholder="الخيار 2" />
            </div>
            <button
              type="button"
              onClick={() => {
                const [left, right] = VERSUS_PRESETS[randomInt(0, VERSUS_PRESETS.length - 1)];
                setA(left);
                setB(right);
              }}
              className="btn btn-ghost btn-md mt-2 w-full"
            >
              <Shuffle className="h-5 w-5" />
              مواجهة عشوائية
            </button>
            <div className="toggle-row mt-3">
              <span className="text-base font-bold text-white">مدة التصويت (ثانية)</span>
              <input
                type="number"
                min={5}
                max={300}
                value={game.duration}
                onChange={(event) => setGame((state) => ({ ...state, duration: Math.max(5, Math.min(300, Number(event.target.value) || 30)) }))}
                className="field w-24 text-center text-lg font-bold"
                aria-label="مدة التصويت"
              />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => start()} className="btn btn-gold btn-xl">
                <Play className="h-6 w-6" />
                ابدأ التصويت
              </button>
              <button type="button" disabled={game.phase !== "voting"} onClick={() => setGame((state) => ({ ...state, phase: "closed" }))} className="btn btn-violet btn-xl">
                <Lock className="h-6 w-6" />
                أغلق التصويت
              </button>
            </div>
          </Panel>
        </>
      }
      display={<VersusDisplay state={game} />}
    />
  );
}

export function VersusView() {
  const state = useMiniGameView<VersusState>("versus");
  return state ? <VersusDisplay state={state} big /> : null;
}

export function VersusDisplay({ state, big = false }: { state: VersusState; big?: boolean }) {
  const remaining = useCountdown(state.phase === "voting" ? state.endsAt : null);
  const total = Math.max(1, state.votesA + state.votesB);
  const percentA = Math.round((state.votesA / total) * 100);
  const percentB = state.votesA + state.votesB ? 100 - percentA : 0;
  const winner = state.phase === "closed" ? (state.votesA === state.votesB ? null : state.votesA > state.votesB ? "a" : "b") : null;

  useEffect(() => {
    if (state.phase === "closed") void fireMiniBurst();
  }, [state.phase, state.round]);

  if (state.phase === "idle") return <p className="py-10 text-center text-2xl font-bold text-white/60">⚔️ المواجهة — بانتظار البداية</p>;

  const side = (label: string, votes: number, percent: number, number: string, key: "a" | "b", color: string) => (
    <motion.div
      animate={winner === key ? { scale: [1, 1.05, 1] } : {}}
      transition={{ repeat: winner === key ? Infinity : 0, duration: 1.2 }}
      className={cn("rounded-[1.75rem] border-2 p-4 text-center", winner === key ? "border-[#d4af37] bg-[#d4af37]/15" : "border-white/10 bg-white/[0.04]")}
    >
      <span className="inline-grid h-12 w-12 place-items-center rounded-full text-2xl font-black text-black" style={{ background: color }}>{number}</span>
      <p className={cn("mt-2 break-words font-display text-white", big ? "text-[clamp(2rem,6vw,3.6rem)]" : "text-3xl")}>{label}</p>
      <p className="mt-1 text-[clamp(2rem,6vw,3.5rem)] font-black" style={{ color }}>{percent}%</p>
      <p className="text-lg font-bold text-white/60">{votesLabel(votes)}</p>
      {winner === key ? <p className="mt-1 text-2xl font-black text-[#f5dc9a]">🏆 الفائز</p> : null}
    </motion.div>
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 items-stretch gap-3">
        {side(state.a, state.votesA, percentA, "1", "a", "#f472b6")}
        {side(state.b, state.votesB, percentB, "2", "b", "#38bdf8")}
      </div>
      <div className="flex h-6 overflow-hidden rounded-full bg-white/10" dir="rtl">
        <motion.div className="h-full bg-[#f472b6]" animate={{ width: `${state.votesA + state.votesB ? percentA : 50}%` }} />
        <motion.div className="h-full flex-1 bg-[#38bdf8]" />
      </div>
      {state.phase === "voting" ? (
        <div className="flex flex-col items-center gap-2">
          <p className="text-xl font-bold text-white/75">اكتبوا 1 أو 2 في التعليقات</p>
          <TimerRing remaining={remaining} total={state.duration * 1000} size={big ? 130 : 96} />
        </div>
      ) : winner === null ? (
        <p className="text-center text-3xl font-black text-white">🤝 تعادل!</p>
      ) : null}
    </div>
  );
}
