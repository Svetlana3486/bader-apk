"use client";

import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { Eye, Play } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { ChatHint, ChatScoreboard, GameShell, Panel, TimerRing } from "@/components/minigames/shared";
import { TRUE_FALSE } from "@/lib/minigames/content";
import { addChatPoint, normalizeArabic, randomInt, useChatComments, isRoundOwner, useCountdown, useMiniGame, useMiniGameView, type ChatScore } from "@/lib/minigames/core";
import { sound } from "@/lib/sound";
import { useGame } from "@/lib/store";
import type { LiveComment } from "@/lib/types";
import { cn } from "@/lib/utils";

interface TFState {
  index: number | null;
  phase: "idle" | "voting" | "revealed";
  yes: number;
  no: number;
  endsAt: number | null;
  duration: number;
  /** تُكشف بعد انتهاء التصويت */
  answer: boolean | null;
  note: string | null;
  winners: Array<{ uniqueId: string; nickname: string; avatar?: string }>;
  round: number;
  used: number[];
  scores: ChatScore[];
  showAnswer?: boolean;
}

export const initial = (): TFState => ({
  index: null,
  phase: "idle",
  yes: 0,
  no: 0,
  endsAt: null,
  duration: 20,
  answer: null,
  note: null,
  winners: [],
  round: 0,
  used: [],
  scores: [],
});

function parseVote(text: string): boolean | null {
  // ملاحظة: \b في JavaScript لا يعمل مع الحروف العربية، لذلك نقارن أول كلمة
  const first = normalizeArabic(text).split(" ")[0] ?? "";
  if (["صح", "صحيح", "صحيحه", "true", "yes", "نعم", "ايه", "اي", "1"].includes(first)) return true;
  if (["خطا", "غلط", "خاطي", "خاطيه", "false", "no", "لا", "2"].includes(first)) return false;
  return null;
}

export function TrueFalseControl() {
  const { serverNow } = useGame();
  const [game, setGame, reset] = useMiniGame<TFState>("truefalse", initial);
  const votes = useRef(new Map<string, { vote: boolean; comment: LiveComment }>());
  const remaining = useCountdown(game.phase === "voting" ? game.endsAt : null);

  const next = () => {
    const pool = TRUE_FALSE.map((_, index) => index).filter((index) => !game.used.includes(index));
    const list = pool.length ? pool : TRUE_FALSE.map((_, index) => index);
    const index = list[randomInt(0, list.length - 1)];
    votes.current.clear();
    setGame((state) => ({
      ...state,
      index,
      phase: "voting",
      yes: 0,
      no: 0,
      answer: null,
      note: null,
      winners: [],
      endsAt: serverNow() + state.duration * 1000,
      round: state.round + 1,
      used: pool.length ? [...state.used, index] : [index],
    }));
    sound.reveal();
  };

  const reveal = () => {
    if (game.index === null) return;
    const statement = TRUE_FALSE[game.index];
    const correct = [...votes.current.values()].filter((item) => item.vote === statement.answer);
    setGame((state) => {
      let scores = state.scores;
      correct.forEach((item) => {
        scores = addChatPoint(scores, item.comment);
      });
      return {
        ...state,
        phase: "revealed",
        answer: statement.answer,
        note: statement.note ?? null,
        winners: correct.slice(0, 12).map((item) => ({ uniqueId: item.comment.uniqueId, nickname: item.comment.nickname, avatar: item.comment.avatar })),
        scores,
      };
    });
    sound.win();
  };

  // كشف تلقائي عند انتهاء الوقت
  useEffect(() => {
    if (game.phase === "voting" && game.endsAt && remaining === 0 && serverNow() >= game.endsAt && isRoundOwner(game)) reveal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining, game.phase]);

  useChatComments(game.phase === "voting" && isRoundOwner(game), (comment) => {
    const vote = parseVote(comment.comment);
    if (vote === null || votes.current.has(comment.uniqueId)) return;
    votes.current.set(comment.uniqueId, { vote, comment });
    setGame((state) => (state.phase === "voting" ? { ...state, yes: state.yes + (vote ? 1 : 0), no: state.no + (vote ? 0 : 1) } : state));
  });

  return (
    <GameShell
      id="truefalse"
      onReset={() => {
        votes.current.clear();
        reset();
      }}
      controls={
        <>
          <ChatHint text="المشاهدون يكتبون «صح» أو «خطأ» (صوت واحد لكل حساب). كل من أصاب يأخذ نقطة." />
          <Panel title="التحكم">
            <div className="toggle-row">
              <span className="text-base font-bold text-white">مدة التصويت (ثانية)</span>
              <input
                type="number"
                min={5}
                max={120}
                value={game.duration}
                onChange={(event) => setGame((state) => ({ ...state, duration: Math.max(5, Math.min(120, Number(event.target.value) || 20)) }))}
                className="field w-24 text-center text-lg font-bold"
                aria-label="مدة التصويت"
              />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" onClick={next} className="btn btn-gold btn-xl">
                <Play className="h-6 w-6" />
                {game.round ? "عبارة جديدة" : "ابدأ"}
              </button>
              <button type="button" onClick={reveal} disabled={game.phase !== "voting"} className="btn btn-violet btn-xl">
                <Eye className="h-6 w-6" />
                اكشف الإجابة
              </button>
            </div>
            {game.index !== null && game.showAnswer !== false && game.phase === "voting" ? (
              <p className="mt-3 rounded-xl bg-white/[0.04] px-3 py-2 text-base text-white/75">
                الإجابة (لك فقط): <b className={TRUE_FALSE[game.index].answer ? "text-emerald-300" : "text-rose-300"}>{TRUE_FALSE[game.index].answer ? "صح" : "خطأ"}</b>
              </p>
            ) : null}
          </Panel>
          <ChatScoreboard scores={game.scores} />
        </>
      }
      display={<TrueFalseDisplay state={game} />}
    />
  );
}

export function TrueFalseView() {
  const state = useMiniGameView<TFState>("truefalse");
  return state ? <TrueFalseDisplay state={state} big /> : null;
}

export function TrueFalseDisplay({ state, big = false }: { state: TFState; big?: boolean }) {
  const remaining = useCountdown(state.phase === "voting" ? state.endsAt : null);
  const total = Math.max(1, state.yes + state.no);
  const statement = state.index !== null ? TRUE_FALSE[state.index] : null;

  if (!statement || state.phase === "idle") return <p className="py-10 text-center text-2xl font-bold text-white/60">✅ صح أو خطأ — بانتظار العبارة</p>;

  const bar = (label: string, count: number, color: string, highlight: boolean) => (
    <div className={cn("rounded-2xl border p-3", highlight ? "border-[#d4af37] bg-[#d4af37]/10" : "border-white/10 bg-white/[0.03]")}>
      <div className="flex justify-between text-xl font-black text-white">
        <span>{label}</span>
        <span>{count} ({Math.round((count / total) * 100)}%)</span>
      </div>
      <div className="mt-2 h-5 overflow-hidden rounded-full bg-white/10">
        <motion.div className="h-full rounded-full" style={{ background: color }} animate={{ width: `${(count / total) * 100}%` }} />
      </div>
    </div>
  );

  return (
    <div className="space-y-5 text-center">
      <motion.p key={state.round} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className={cn("font-black leading-snug text-white", big ? "text-[clamp(2rem,6vw,3.8rem)]" : "text-3xl")}>
        {statement.text}
      </motion.p>
      {state.phase === "voting" ? (
        <div className="flex flex-col items-center gap-3">
          <p className="text-xl font-bold text-white/70">اكتبوا «صح» أو «خطأ» في التعليقات</p>
          {state.endsAt ? <TimerRing remaining={remaining} total={state.duration * 1000} size={big ? 140 : 100} /> : null}
        </div>
      ) : (
        <motion.p initial={{ scale: 0.5 }} animate={{ scale: 1 }} className={cn("font-display text-[clamp(3rem,10vw,6rem)]", state.answer ? "text-emerald-300" : "text-rose-300")}>
          {state.answer ? "✅ صح" : "❌ خطأ"}
        </motion.p>
      )}
      {state.phase === "revealed" && state.note ? <p className="text-xl text-white/75">{state.note}</p> : null}
      <div className="mx-auto grid max-w-3xl gap-3 sm:grid-cols-2">
        {bar("✅ صح", state.yes, "#22c55e", state.phase === "revealed" && state.answer === true)}
        {bar("❌ خطأ", state.no, "#ef4444", state.phase === "revealed" && state.answer === false)}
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
