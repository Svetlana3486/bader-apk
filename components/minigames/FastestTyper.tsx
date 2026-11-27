"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Play, SkipForward, Timer } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { ChatHint, ChatScoreboard, GameShell, Panel, TimerRing } from "@/components/minigames/shared";
import { fireMiniBurst } from "@/lib/confetti";
import { TYPER_WORDS } from "@/lib/minigames/content";
import { addChatPoint, normalizeArabic, randomInt, useChatComments, isRoundOwner, useCountdown, useMiniGame, useMiniGameView, type ChatScore } from "@/lib/minigames/core";
import { sound } from "@/lib/sound";
import { useGame } from "@/lib/store";
import { cn } from "@/lib/utils";

interface Winner {
  uniqueId: string;
  nickname: string;
  avatar?: string;
  ms: number;
}

interface TyperState {
  word: string | null;
  phase: "idle" | "running" | "won" | "timeout";
  startedAt: number | null;
  endsAt: number | null;
  duration: number;
  winner: Winner | null;
  round: number;
  scores: ChatScore[];
  used: string[];
}

export const initial = (): TyperState => ({
  word: null,
  phase: "idle",
  startedAt: null,
  endsAt: null,
  duration: 30,
  winner: null,
  round: 0,
  scores: [],
  used: [],
});

export function FastestTyperControl() {
  const { serverNow } = useGame();
  const [game, setGame, reset] = useMiniGame<TyperState>("typer", initial);
  const [custom, setCustom] = useState("");
  const remaining = useCountdown(game.phase === "running" ? game.endsAt : null);

  const start = (word?: string) => {
    const pool = TYPER_WORDS.filter((item) => !game.used.includes(item));
    const pick = word?.trim() || (pool.length ? pool : TYPER_WORDS)[randomInt(0, (pool.length ? pool : TYPER_WORDS).length - 1)];
    const now = serverNow();
    setGame((state) => ({
      ...state,
      word: pick,
      phase: "running",
      startedAt: now,
      endsAt: now + state.duration * 1000,
      winner: null,
      round: state.round + 1,
      used: [...state.used, pick].slice(-60),
    }));
    setCustom("");
    sound.reveal();
  };

  // انتهاء الوقت بدون فائز
  useEffect(() => {
    if (game.phase === "running" && game.endsAt && remaining === 0 && serverNow() >= game.endsAt) {
      setGame((state) => (state.phase === "running" ? { ...state, phase: "timeout" } : state));
      sound.skip();
    }
  }, [remaining, game.phase, game.endsAt, serverNow, setGame]);

  useChatComments(game.phase === "running" && isRoundOwner(game), (comment) => {
    if (!game.word) return;
    if (normalizeArabic(comment.comment) !== normalizeArabic(game.word)) return;
    setGame((state) => {
      if (state.phase !== "running") return state;
      return {
        ...state,
        phase: "won",
        winner: { uniqueId: comment.uniqueId, nickname: comment.nickname, avatar: comment.avatar, ms: Math.max(0, comment.at - (state.startedAt ?? comment.at)) },
        scores: addChatPoint(state.scores, comment),
      };
    });
    sound.win();
  });

  return (
    <GameShell
      id="typer"
      onReset={reset}
      controls={
        <>
          <ChatHint text="تظهر كلمة، وأول مشاهد يكتبها صح في التعليقات يأخذ نقطة." />
          <Panel title="التحكم" icon={<Timer className="h-6 w-6 text-[#d4af37]" />}>
            <div className="toggle-row">
              <span className="text-base font-bold text-white">مدة الجولة (ثانية)</span>
              <input
                type="number"
                min={5}
                max={120}
                value={game.duration}
                onChange={(event) => setGame((state) => ({ ...state, duration: Math.max(5, Math.min(120, Number(event.target.value) || 30)) }))}
                className="field w-24 text-center text-lg font-bold"
                aria-label="مدة الجولة"
              />
            </div>
            <button type="button" onClick={() => start()} className="btn btn-gold btn-xl mt-3 w-full">
              {game.phase === "running" ? <SkipForward className="h-6 w-6" /> : <Play className="h-6 w-6" />}
              {game.phase === "running" ? "كلمة أخرى" : "كلمة عشوائية"}
            </button>
            <div className="mt-3 flex gap-2">
              <input
                value={custom}
                onChange={(event) => setCustom(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && custom.trim()) start(custom);
                }}
                placeholder="أو اكتب كلمة من عندك…"
                className="field field-lg"
                aria-label="كلمة مخصصة"
              />
              <button type="button" disabled={!custom.trim()} onClick={() => start(custom)} className="btn btn-violet btn-lg shrink-0">
                ابدأ
              </button>
            </div>
          </Panel>
          <ChatScoreboard scores={game.scores} title="أسرع الكتّاب" />
        </>
      }
      display={<FastestTyperDisplay state={game} />}
    />
  );
}

export function FastestTyperView() {
  const state = useMiniGameView<TyperState>("typer");
  return state ? <FastestTyperDisplay state={state} big /> : null;
}

export function FastestTyperDisplay({ state, big = false }: { state: TyperState; big?: boolean }) {
  const remaining = useCountdown(state.phase === "running" ? state.endsAt : null);
  useEffect(() => {
    if (state.phase === "won") void fireMiniBurst();
  }, [state.phase, state.round]);

  return (
    <div className="space-y-5 text-center">
      {state.phase === "idle" ? <p className="py-10 text-2xl font-bold text-white/60">⚡ أسرع كاتب — استعدوا!</p> : null}
      {state.word && state.phase !== "idle" ? (
        <>
          <p className={cn("font-bold text-white/70", big ? "text-2xl" : "text-lg")}>
            {state.phase === "running" ? "أول واحد يكتب هالكلمة في التعليقات يفوز:" : state.phase === "timeout" ? "⏰ انتهى الوقت! الكلمة كانت:" : "🏆 الكلمة:"}
          </p>
          <motion.p
            key={state.round}
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="font-display gold-text mx-auto max-w-full break-words text-[clamp(3rem,13vw,7.5rem)] leading-tight"
          >
            {state.word}
          </motion.p>
          {state.phase === "running" && state.endsAt ? (
            <div className="flex justify-center">
              <TimerRing remaining={remaining} total={(state.endsAt - (state.startedAt ?? state.endsAt)) || 1} size={big ? 150 : 110} />
            </div>
          ) : null}
          {state.phase === "won" && state.winner ? (
            <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mx-auto flex w-fit items-center gap-3 rounded-full border-2 border-[#d4af37] bg-[#d4af37]/15 py-2 pl-6 pr-2">
              <Avatar id={state.winner.uniqueId} name={state.winner.nickname} src={state.winner.avatar} className="h-16 w-16 text-xl" />
              <div className="text-right">
                <p className="text-[clamp(1.4rem,4vw,2.2rem)] font-black text-white">{state.winner.nickname}</p>
                <p className="text-base font-bold text-[#f5dc9a]">في {(state.winner.ms / 1000).toFixed(1)} ثانية ⚡</p>
              </div>
            </motion.div>
          ) : null}
        </>
      ) : null}
      <ChatScoreboard scores={state.scores} title="المتصدرون" limit={5} big={big} />
    </div>
  );
}
