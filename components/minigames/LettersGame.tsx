"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Play, Square } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { GameShell, Panel, PlayerEditor, TimerRing } from "@/components/minigames/shared";
import { LETTERS, LETTER_CATEGORIES } from "@/lib/minigames/content";
import { randomInt, useCountdown, useMiniGame, useMiniGameView, type GamePlayer } from "@/lib/minigames/core";
import { sound } from "@/lib/sound";
import { useGame } from "@/lib/store";
import { cn } from "@/lib/utils";

interface LetterPlayer extends GamePlayer {
  score: number;
}

interface LettersState {
  letter: string | null;
  phase: "idle" | "rolling" | "running" | "done";
  categories: string[];
  duration: number;
  endsAt: number | null;
  used: string[];
  players: LetterPlayer[];
  round: number;
}

export const initial = (): LettersState => ({
  letter: null,
  phase: "idle",
  categories: [...LETTER_CATEGORIES],
  duration: 60,
  endsAt: null,
  used: [],
  players: [],
  round: 0,
});

export function LettersControl() {
  const { serverNow } = useGame();
  const [game, setGame, reset] = useMiniGame<LettersState>("letters", initial);
  const [categoriesText, setCategoriesText] = useState(game.categories.join("، "));
  const remaining = useCountdown(game.phase === "running" ? game.endsAt : null);

  useEffect(() => {
    if (game.phase === "running" && game.endsAt && remaining === 0 && serverNow() >= game.endsAt) {
      setGame((state) => ({ ...state, phase: "done" }));
      sound.spinEnd();
    }
  }, [remaining, game.phase, game.endsAt, serverNow, setGame]);

  const roll = () => {
    const pool = LETTERS.filter((letter) => !game.used.includes(letter));
    const list = pool.length ? pool : LETTERS;
    const letter = list[randomInt(0, list.length - 1)];
    setGame((state) => ({ ...state, phase: "rolling", letter: null }));
    sound.spinStart();
    window.setTimeout(() => {
      setGame((state) => ({
        ...state,
        letter,
        phase: "running",
        endsAt: serverNow() + state.duration * 1000,
        used: pool.length ? [...state.used, letter] : [letter],
        round: state.round + 1,
      }));
      sound.reveal();
    }, 1400);
  };

  const addPoints = (id: string, points: number) => {
    setGame((state) => ({ ...state, players: state.players.map((player) => (player.id === id ? { ...player, score: player.score + points } : player)) }));
    if (points > 0) sound.success();
    else sound.skip();
  };

  return (
    <GameShell
      id="letters"
      onReset={() => setGame((state) => ({ ...initial(), players: state.players.map((player) => ({ ...player, score: 0 })), categories: state.categories, duration: state.duration }))}
      controls={
        <>
          <Panel title="التحكم">
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={roll} disabled={game.phase === "rolling"} className="btn btn-gold btn-xl">
                <Play className="h-6 w-6" />
                حرف عشوائي
              </button>
              <button type="button" onClick={() => setGame((state) => ({ ...state, phase: "done" }))} disabled={game.phase !== "running"} className="btn btn-crimson btn-xl">
                <Square className="h-6 w-6" />
                وقّف الوقت
              </button>
            </div>
            <div className="toggle-row mt-3">
              <span className="text-base font-bold text-white">المدة (ثانية)</span>
              <input
                type="number"
                min={10}
                max={300}
                value={game.duration}
                onChange={(event) => setGame((state) => ({ ...state, duration: Math.max(10, Math.min(300, Number(event.target.value) || 60)) }))}
                className="field w-24 text-center text-lg font-bold"
                aria-label="المدة"
              />
            </div>
            <label className="mt-3 block text-base font-bold text-white/80" htmlFor="letter-categories">
              الفئات (مفصولة بفاصلة)
            </label>
            <input
              id="letter-categories"
              value={categoriesText}
              onChange={(event) => setCategoriesText(event.target.value)}
              onBlur={() =>
                setGame((state) => ({
                  ...state,
                  categories: categoriesText
                    .split(/[,،]+/)
                    .map((item) => item.trim())
                    .filter(Boolean)
                    .slice(0, 8),
                }))
              }
              className="field field-lg mt-2"
            />
          </Panel>

          <Panel title="توزيع النقاط">
            {game.players.length === 0 ? (
              <p className="text-base text-white/55">أضف لاعبين تحت</p>
            ) : (
              <ul className="space-y-2">
                {game.players.map((player) => (
                  <li key={player.id} className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-2">
                    <Avatar id={player.id} name={player.name} src={player.avatar} className="h-10 w-10 text-sm" />
                    <span className="min-w-0 flex-1 truncate text-lg font-bold text-white">{player.name}</span>
                    <span className="w-12 text-center text-xl font-black text-[#f5dc9a]">{player.score}</span>
                    {[10, 5].map((points) => (
                      <button key={points} type="button" onClick={() => addPoints(player.id, points)} className="btn btn-gold btn-sm w-14">
                        +{points}
                      </button>
                    ))}
                    <button type="button" onClick={() => addPoints(player.id, -5)} className="btn btn-ghost btn-sm w-14">
                      −5
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-sm text-white/50">اقتراح: 10 لكلمة لم يكتبها غيره، 5 لكلمة مكررة.</p>
          </Panel>

          <PlayerEditor<LetterPlayer>
            players={game.players}
            make={(player) => ({ ...player, score: 0 })}
            onChange={(players) => setGame((state) => ({ ...state, players }))}
          />
        </>
      }
      display={<LettersDisplay state={game} />}
    />
  );
}

export function LettersView() {
  const state = useMiniGameView<LettersState>("letters");
  return state ? <LettersDisplay state={state} big /> : null;
}

function RollingLetter() {
  const [letter, setLetter] = useState(LETTERS[0]);
  useEffect(() => {
    const timer = setInterval(() => setLetter(LETTERS[randomInt(0, LETTERS.length - 1)]), 80);
    return () => clearInterval(timer);
  }, []);
  return <>{letter}</>;
}

export function LettersDisplay({ state, big = false }: { state: LettersState; big?: boolean }) {
  const remaining = useCountdown(state.phase === "running" ? state.endsAt : null);
  const ranked = [...state.players].sort((a, b) => b.score - a.score);

  return (
    <div className="space-y-5 text-center">
      {state.phase === "idle" ? (
        <p className="py-6 text-2xl font-bold text-white/60">🔤 حروف وكلمات — بانتظار الحرف</p>
      ) : (
        <div className="flex flex-wrap items-center justify-center gap-6">
          <motion.div
            key={state.round + state.phase}
            initial={{ scale: 0.6, rotate: -10 }}
            animate={{ scale: 1, rotate: 0 }}
            className="grid h-[clamp(9rem,26vw,14rem)] w-[clamp(9rem,26vw,14rem)] place-items-center rounded-[2rem] border-4 border-[#d4af37] bg-black/50 font-display text-[clamp(6rem,18vw,10rem)] leading-none text-[#f5dc9a] shadow-[0_0_50px_rgba(212,175,55,0.5)]"
          >
            {state.phase === "rolling" ? <RollingLetter /> : state.letter}
          </motion.div>
          {state.phase === "running" && state.endsAt ? <TimerRing remaining={remaining} total={state.duration * 1000} size={big ? 150 : 110} /> : null}
          {state.phase === "done" ? <p className="text-3xl font-black text-rose-300">⏰ انتهى الوقت!</p> : null}
        </div>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        {state.categories.map((category) => (
          <span key={category} className={cn("rounded-full border border-[#d4af37]/40 bg-[#d4af37]/10 px-4 py-2 font-black text-white", big ? "text-2xl" : "text-lg")}>
            {category}
          </span>
        ))}
      </div>
      {ranked.length ? (
        <ol className="mx-auto max-w-2xl space-y-1.5">
          {ranked.map((player, index) => (
            <li key={player.id} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2">
              <span className="w-8 text-xl font-black text-[#d4af37]">{["🥇", "🥈", "🥉"][index] ?? index + 1}</span>
              <Avatar id={player.id} name={player.name} src={player.avatar} className="h-10 w-10 text-sm" />
              <span className="min-w-0 flex-1 truncate text-right text-xl font-bold text-white">{player.name}</span>
              <span className="text-2xl font-black text-[#f5dc9a]">{player.score}</span>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
