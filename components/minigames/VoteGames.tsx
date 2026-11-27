"use client";

import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { Lock, Play } from "lucide-react";
import { ChatHint, ChatScoreboard, GameShell, Panel, TimerRing } from "@/components/minigames/shared";
import { fireMiniBurst } from "@/lib/confetti";
import { NEVER_HAVE_I } from "@/lib/minigames/content2";
import { addChatPoint, normalizeArabic, randomInt, useChatComments, isRoundOwner, useCountdown, useMiniGame, useMiniGameView, type ChatScore } from "@/lib/minigames/core";
import { sound } from "@/lib/sound";
import { useGame } from "@/lib/store";
import type { LiveComment } from "@/lib/types";
import { cn } from "@/lib/utils";

function firstWord(text: string) {
  return normalizeArabic(text).split(" ")[0] ?? "";
}

/* ═════════ ما عمري… ═════════ */

export interface NeverState {
  statement: string | null;
  did: number;
  never: number;
  phase: "idle" | "voting" | "closed";
  endsAt: number | null;
  duration: number;
  round: number;
  used: number[];
}

export const neverInitial = (): NeverState => ({ statement: null, did: 0, never: 0, phase: "idle", endsAt: null, duration: 20, round: 0, used: [] });

function parseNever(text: string): "did" | "never" | null {
  const first = firstWord(text);
  if (["1", "سويتها", "سويت", "نعم", "ايه", "اي", "صح"].includes(first)) return "did";
  if (["2", "لا", "ابد", "ابدا", "ماسويتها", "ما"].includes(first)) return "never";
  return null;
}

export function NeverHaveControl() {
  const { serverNow } = useGame();
  const [game, setGame, reset] = useMiniGame<NeverState>("neverhave", neverInitial);
  const voters = useRef(new Set<string>());
  const remaining = useCountdown(game.phase === "voting" ? game.endsAt : null);

  useEffect(() => {
    if (game.phase === "voting" && game.endsAt && remaining === 0 && serverNow() >= game.endsAt && isRoundOwner(game)) {
      setGame((state) => ({ ...state, phase: "closed" }));
      sound.win();
    }
  }, [remaining, game.phase, game.endsAt, serverNow, setGame]);

  const next = () => {
    const pool = NEVER_HAVE_I.map((_, index) => index).filter((index) => !game.used.includes(index));
    const list = pool.length ? pool : NEVER_HAVE_I.map((_, index) => index);
    const index = list[randomInt(0, list.length - 1)];
    voters.current.clear();
    setGame((state) => ({
      ...state,
      statement: NEVER_HAVE_I[index],
      did: 0,
      never: 0,
      phase: "voting",
      endsAt: serverNow() + state.duration * 1000,
      round: state.round + 1,
      used: pool.length ? [...state.used, index] : [index],
    }));
    sound.reveal();
  };

  useChatComments(game.phase === "voting" && isRoundOwner(game), (comment) => {
    if (voters.current.has(comment.uniqueId)) return;
    const vote = parseNever(comment.comment);
    if (!vote) return;
    voters.current.add(comment.uniqueId);
    setGame((state) => (state.phase === "voting" ? { ...state, did: state.did + (vote === "did" ? 1 : 0), never: state.never + (vote === "never" ? 1 : 0) } : state));
  });

  return (
    <GameShell
      id="neverhave"
      onReset={() => {
        voters.current.clear();
        reset();
      }}
      controls={
        <>
          <ChatHint text="المشاهدون يكتبون 1 (سويتها) أو 2 (ما سويتها) — صوت لكل حساب." />
          <Panel title="التحكم">
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={next} className="btn btn-gold btn-xl">
                <Play className="h-6 w-6" />
                {game.round ? "عبارة جديدة" : "ابدأ"}
              </button>
              <button type="button" disabled={game.phase !== "voting"} onClick={() => setGame((state) => ({ ...state, phase: "closed" }))} className="btn btn-violet btn-xl">
                <Lock className="h-6 w-6" />
                أغلق التصويت
              </button>
            </div>
          </Panel>
        </>
      }
      display={<NeverHaveDisplay state={game} />}
    />
  );
}

export function NeverHaveView() {
  const state = useMiniGameView<NeverState>("neverhave");
  return state ? <NeverHaveDisplay state={state} big /> : null;
}

function NeverHaveDisplay({ state, big = false }: { state: NeverState; big?: boolean }) {
  const remaining = useCountdown(state.phase === "voting" ? state.endsAt : null);
  if (state.phase === "idle" || !state.statement) return <p className="py-10 text-center text-2xl font-bold text-white/60">🙋 ما عمري… — بانتظار البداية</p>;
  const total = Math.max(1, state.did + state.never);
  const didPercent = state.did + state.never ? Math.round((state.did / total) * 100) : 0;
  const neverPercent = state.did + state.never ? 100 - didPercent : 0;
  return (
    <div className="space-y-5 text-center">
      <motion.p key={state.round} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className={cn("font-display gold-text leading-snug", big ? "text-[clamp(2.4rem,7vw,4.4rem)]" : "text-4xl")}>
        {state.statement}
      </motion.p>
      <div className="mx-auto grid max-w-3xl grid-cols-2 gap-3">
        {[
          { label: "1 سويتها 🙋", percent: didPercent, count: state.did, color: "#22c55e" },
          { label: "2 ما سويتها 🙅", percent: neverPercent, count: state.never, color: "#ef4444" },
        ].map((side) => (
          <div key={side.label} className="rounded-3xl border-2 border-white/10 bg-white/[0.04] p-4">
            <p className="text-2xl font-black text-white">{side.label}</p>
            <p className="mt-1 text-[clamp(2.5rem,8vw,4rem)] font-black" style={{ color: side.color }}>{side.percent}%</p>
            <p className="text-lg text-white/60">{side.count}</p>
          </div>
        ))}
      </div>
      {state.phase === "voting" && state.endsAt ? (
        <div className="flex flex-col items-center gap-2">
          <p className="text-xl font-bold text-white/70">اكتبوا 1 أو 2 في التعليقات</p>
          <TimerRing remaining={remaining} total={state.duration * 1000} size={big ? 130 : 96} />
        </div>
      ) : (
        <p className="text-2xl font-black text-[#f5dc9a]">{didPercent >= 50 ? "أغلبكم سواها! 😂" : "أغلبكم ما سواها 😇"}</p>
      )}
    </div>
  );
}

/* ═════════ أعلى أو أقل ═════════ */

export interface HigherLowerState {
  current: number | null;
  previous: number | null;
  higher: number;
  lower: number;
  phase: "idle" | "voting" | "revealed";
  /** هل كانت إجابة الأغلبية صحيحة في الكشف الأخير */
  majorityRight: boolean | null;
  streak: number;
  best: number;
  endsAt: number | null;
  duration: number;
  round: number;
  scores: ChatScore[];
}

export const higherLowerInitial = (): HigherLowerState => ({
  current: null,
  previous: null,
  higher: 0,
  lower: 0,
  phase: "idle",
  majorityRight: null,
  streak: 0,
  best: 0,
  endsAt: null,
  duration: 15,
  round: 0,
  scores: [],
});

function parseHigherLower(text: string): "higher" | "lower" | null {
  if (/⬆|☝|👆|🔼/u.test(text)) return "higher";
  if (/⬇|👇|🔽/u.test(text)) return "lower";
  const first = firstWord(text);
  if (["اعلي", "اعلى", "فوق", "اكبر", "اكثر", "1", "higher", "up"].includes(first)) return "higher";
  if (["اقل", "تحت", "اصغر", "انزل", "2", "lower", "down"].includes(first)) return "lower";
  return null;
}

export function HigherLowerControl() {
  const { serverNow } = useGame();
  const [game, setGame, reset] = useMiniGame<HigherLowerState>("higherlower", higherLowerInitial);
  const votes = useRef(new Map<string, { vote: "higher" | "lower"; comment: LiveComment }>());
  const remaining = useCountdown(game.phase === "voting" ? game.endsAt : null);

  const openVoting = (current: number) => {
    votes.current.clear();
    setGame((state) => ({ ...state, current, higher: 0, lower: 0, phase: "voting", endsAt: serverNow() + state.duration * 1000, round: state.round + 1 }));
    sound.reveal();
  };

  const start = () => {
    setGame((state) => ({ ...state, streak: 0, previous: null, majorityRight: null }));
    openVoting(randomInt(2, 99));
  };

  const reveal = () => {
    if (game.current === null) return;
    let next = randomInt(1, 100);
    while (next === game.current) next = randomInt(1, 100);
    const answer: "higher" | "lower" = next > game.current ? "higher" : "lower";
    const correct = [...votes.current.values()].filter((item) => item.vote === answer);
    const majority: "higher" | "lower" | null = game.higher === game.lower ? null : game.higher > game.lower ? "higher" : "lower";
    const right = majority === answer;
    setGame((state) => {
      let scores = state.scores;
      correct.forEach((item) => {
        scores = addChatPoint(scores, item.comment);
      });
      const streak = right ? state.streak + 1 : 0;
      return { ...state, previous: state.current, current: next, phase: "revealed", majorityRight: right, streak, best: Math.max(state.best, streak), scores };
    });
    if (right) {
      sound.win();
      void fireMiniBurst();
    } else sound.challenge();
  };

  useEffect(() => {
    if (game.phase === "voting" && game.endsAt && remaining === 0 && serverNow() >= game.endsAt && isRoundOwner(game)) reveal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining, game.phase]);

  useChatComments(game.phase === "voting" && isRoundOwner(game), (comment) => {
    if (votes.current.has(comment.uniqueId)) return;
    const vote = parseHigherLower(comment.comment);
    if (!vote) return;
    votes.current.set(comment.uniqueId, { vote, comment });
    setGame((state) => (state.phase === "voting" ? { ...state, higher: state.higher + (vote === "higher" ? 1 : 0), lower: state.lower + (vote === "lower" ? 1 : 0) } : state));
  });

  return (
    <GameShell
      id="higherlower"
      onReset={() => {
        votes.current.clear();
        reset();
      }}
      controls={
        <>
          <ChatHint text="المشاهدون يكتبون «أعلى» أو «أقل» (أو 1 / 2) — إذا أصابت الأغلبية تكبر السلسلة 🔥، وكل من أصاب يأخذ نقطة." />
          <Panel title="التحكم">
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={game.phase === "revealed" && game.current !== null ? () => openVoting(game.current!) : start} disabled={game.phase === "voting"} className="btn btn-gold btn-xl">
                <Play className="h-6 w-6" />
                {game.phase === "revealed" ? "الجولة التالية" : "ابدأ"}
              </button>
              <button type="button" onClick={reveal} disabled={game.phase !== "voting"} className="btn btn-violet btn-xl">
                اكشف الرقم
              </button>
            </div>
            {game.phase === "revealed" ? (
              <button type="button" onClick={start} className="btn btn-ghost btn-md mt-2 w-full">
                ابدأ سلسلة جديدة من الصفر
              </button>
            ) : null}
          </Panel>
          <ChatScoreboard scores={game.scores} />
        </>
      }
      display={<HigherLowerDisplay state={game} />}
    />
  );
}

export function HigherLowerView() {
  const state = useMiniGameView<HigherLowerState>("higherlower");
  return state ? <HigherLowerDisplay state={state} big /> : null;
}

function Card({ value, dim = false }: { value: number | null; dim?: boolean }) {
  return (
    <motion.div
      key={value ?? "x"}
      initial={{ rotateY: 90 }}
      animate={{ rotateY: 0 }}
      className={cn(
        "grid h-[clamp(9rem,26vw,13rem)] w-[clamp(6.5rem,19vw,9.5rem)] place-items-center rounded-3xl border-4 bg-gradient-to-br text-[clamp(3rem,10vw,5rem)] font-black",
        dim ? "border-white/20 from-white/10 to-white/5 text-white/50" : "border-[#f5dc9a] from-[#fff7dc] to-[#d4af37] text-[#1a1206]",
      )}
    >
      {value ?? "?"}
    </motion.div>
  );
}

function HigherLowerDisplay({ state, big = false }: { state: HigherLowerState; big?: boolean }) {
  const remaining = useCountdown(state.phase === "voting" ? state.endsAt : null);
  if (state.phase === "idle") return <p className="py-10 text-center text-2xl font-bold text-white/60">🃏 أعلى أو أقل — بانتظار البداية</p>;
  const total = Math.max(1, state.higher + state.lower);
  return (
    <div className="space-y-5 text-center">
      <p className="text-2xl font-black text-[#f5dc9a]">🔥 السلسلة: {state.streak} <span className="text-base text-white/50">(أفضل: {state.best})</span></p>
      <div className="flex items-center justify-center gap-4" dir="ltr">
        {state.phase === "revealed" && state.previous !== null ? <Card value={state.previous} dim /> : null}
        <Card value={state.current} />
        {state.phase === "voting" ? <Card value={null} dim /> : null}
      </div>
      {state.phase === "voting" ? (
        <>
          <p className="text-xl font-bold text-white/75">الرقم الجاي أعلى ولا أقل من {state.current}؟</p>
          <div className="mx-auto grid max-w-2xl grid-cols-2 gap-3">
            <div className="rounded-2xl bg-emerald-500/15 p-3 text-xl font-black text-emerald-200">⬆️ أعلى — {state.higher} ({Math.round((state.higher / total) * 100)}%)</div>
            <div className="rounded-2xl bg-rose-500/15 p-3 text-xl font-black text-rose-200">⬇️ أقل — {state.lower} ({Math.round((state.lower / total) * 100)}%)</div>
          </div>
          {state.endsAt ? (
            <div className="flex justify-center">
              <TimerRing remaining={remaining} total={state.duration * 1000} size={big ? 130 : 96} />
            </div>
          ) : null}
        </>
      ) : (
        <p className={cn("text-[clamp(1.8rem,6vw,3rem)] font-black", state.majorityRight ? "text-emerald-300" : "text-rose-300")}>
          {state.majorityRight ? "✅ الأغلبية صح! السلسلة مستمرة" : "❌ خسرتوا السلسلة!"}
        </p>
      )}
      <ChatScoreboard scores={state.scores} title="المتصدرون" limit={5} big={big} />
    </div>
  );
}
