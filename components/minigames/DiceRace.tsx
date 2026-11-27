"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Dices, Flag, ListOrdered, Undo2 } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { GameShell, Panel, PlayerEditor } from "@/components/minigames/shared";
import { fireWinnerConfetti } from "@/lib/confetti";
import { randomInt, useMiniGame, useMiniGameView, type GamePlayer } from "@/lib/minigames/core";
import { sound } from "@/lib/sound";
import { cn } from "@/lib/utils";

/* ───── قواعد النقاط (خاصة بتحديات بدر) ───── */

export interface DiceResult {
  points: number;
  label: string;
}

export function dicePoints(roll: number): DiceResult {
  const n = Math.max(0, Math.min(99, Math.round(roll)));
  const tens = Math.floor(n / 10);
  const units = n % 10;
  if (n === 0) return { points: -10, label: "صفر… خسارة كبيرة 💥" };
  if (n === 99) return { points: 20, label: "الرقم الذهبي 👑" };
  if (n === 50) return { points: 12, label: "نص الطريق 🎯" };
  if (n === 13) return { points: -3, label: "13 المشؤوم 😬" };
  if (tens === units) return { points: 10, label: "رقم مكرر 🔥" };
  if (units === 0) return { points: -5, label: "رقم مدوّر… خصم ❄️" };
  if (units === 7) return { points: 7, label: "الحظ السابع 🍀" };
  return { points: Math.ceil((tens + units) / 3), label: "نقاط عادية ✨" };
}

export const DICE_RULES: Array<{ when: string; points: string }> = [
  { when: "99", points: "+20 👑" },
  { when: "50", points: "+12 🎯" },
  { when: "11، 22، 33 … 88", points: "+10 🔥" },
  { when: "ينتهي بـ 7", points: "+7 🍀" },
  { when: "باقي الأرقام", points: "مجموع الخانتين ÷ 3 (1 إلى 6)" },
  { when: "13", points: "−3 😬" },
  { when: "10، 20 … 90", points: "−5 ❄️" },
  { when: "0", points: "−10 💥" },
];

/* ───── الحالة ───── */

interface DicePlayer extends GamePlayer {
  score: number;
}

interface DiceRoll {
  id: number;
  playerId: string;
  name: string;
  roll: number;
  points: number;
  label: string;
}

export interface DiceState {
  players: DicePlayer[];
  turn: number;
  target: number;
  winnerId: string | null;
  last: DiceRoll | null;
  history: DiceRoll[];
  view: "race" | "scores";
  rolling: boolean;
}

const initial = (): DiceState => ({
  players: [],
  turn: 0,
  target: 50,
  winnerId: null,
  last: null,
  history: [],
  view: "race",
  rolling: false,
});

/* ───── التحكم ───── */

export function DiceRaceControl() {
  const [game, setGame, reset] = useMiniGame<DiceState>("dice", initial);
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);
  const current = game.players[game.turn % Math.max(1, game.players.length)];

  const move = (step: number) => {
    if (!game.players.length) return;
    setGame((state) => ({ ...state, turn: (state.turn + step + state.players.length) % state.players.length, rolling: false }));
    setValue("");
    sound.click();
    inputRef.current?.focus();
  };

  const apply = (roll: number, advance = true) => {
    if (!current || game.winnerId) return;
    const result = dicePoints(roll);
    setGame((state) => {
      const players = state.players.map((player) =>
        player.id === current.id ? { ...player, score: player.score + result.points } : player,
      );
      const updated = players.find((player) => player.id === current.id)!;
      const entry: DiceRoll = { id: Date.now(), playerId: current.id, name: current.name, roll, ...result };
      const winnerId = updated.score >= state.target ? updated.id : null;
      return {
        ...state,
        players,
        last: entry,
        history: [entry, ...state.history].slice(0, 40),
        winnerId,
        rolling: false,
        turn: advance && !winnerId && state.players.length ? (state.turn + 1) % state.players.length : state.turn,
      };
    });
    if (result.points >= 10) sound.win();
    else if (result.points < 0) sound.challenge();
    else sound.success();
    setValue("");
  };

  const randomRoll = () => {
    if (!current || game.winnerId) return;
    setGame((state) => ({ ...state, rolling: true }));
    sound.spinStart();
    window.setTimeout(() => apply(randomInt(0, 99)), 1100);
  };

  const undo = () => {
    const [last, ...rest] = game.history;
    if (!last) return;
    setGame((state) => ({
      ...state,
      players: state.players.map((player) => (player.id === last.playerId ? { ...player, score: player.score - last.points } : player)),
      history: rest,
      last: rest[0] ?? null,
      winnerId: null,
      turn: Math.max(0, state.players.findIndex((player) => player.id === last.playerId)),
    }));
  };

  const submit = () => {
    const roll = Number(value);
    if (value.trim() === "" || !Number.isInteger(roll) || roll < 0 || roll > 99) {
      sound.error();
      return;
    }
    apply(roll);
  };

  return (
    <GameShell
      id="dice"
      onReset={() => setGame((state) => ({ ...initial(), players: state.players.map((player) => ({ ...player, score: 0 })), target: state.target }))}
      controls={
        <>
          <Panel title="الدور الآن" icon={<Dices className="h-6 w-6 text-[#d4af37]" />}>
            {current ? (
              <>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => move(1)} className="btn btn-gold btn-xl w-16 shrink-0 px-0" aria-label="اللاعب التالي">
                    <ChevronRight className="h-8 w-8" />
                  </button>
                  <div className="flex min-w-0 flex-1 items-center justify-center gap-3 rounded-2xl border border-[#d4af37]/40 bg-[#d4af37]/10 px-3 py-3">
                    <Avatar id={current.id} name={current.name} src={current.avatar} className="h-14 w-14 text-lg" />
                    <div className="min-w-0 text-center">
                      <p className="truncate font-display text-3xl text-white">{current.name}</p>
                      <p className="text-base font-bold text-[#f5dc9a]">الرصيد: {current.score}</p>
                    </div>
                  </div>
                  <button type="button" onClick={() => move(-1)} className="btn btn-gold btn-xl w-16 shrink-0 px-0" aria-label="اللاعب السابق">
                    <ChevronLeft className="h-8 w-8" />
                  </button>
                </div>
                {game.winnerId ? (
                  <button
                    type="button"
                    onClick={() => setGame((state) => ({ ...state, players: state.players.map((player) => ({ ...player, score: 0 })), winnerId: null, last: null, history: [], turn: 0 }))}
                    className="btn btn-gold btn-xl mt-4 w-full"
                  >
                    🏆 فاز {game.players.find((player) => player.id === game.winnerId)?.name} — ابدأ سباق جديد
                  </button>
                ) : null}
                <label htmlFor="dice-roll" className="mt-4 block text-base font-bold text-white/75">
                  رقم الحظ (0 – 99) ثم Enter
                </label>
                <div className="mt-2 flex gap-2">
                  <input
                    id="dice-roll"
                    ref={inputRef}
                    value={value}
                    inputMode="numeric"
                    maxLength={2}
                    disabled={Boolean(game.winnerId)}
                    onChange={(event) => setValue(event.target.value.replace(/[^\d٠-٩]/g, "").replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).slice(0, 2))}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") submit();
                    }}
                    className="field field-lg text-center text-4xl font-black"
                    placeholder="--"
                  />
                  <button type="button" onClick={submit} disabled={!value || Boolean(game.winnerId)} className="btn btn-gold btn-xl shrink-0">
                    Enter
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button type="button" onClick={randomRoll} disabled={game.rolling || Boolean(game.winnerId)} className="btn btn-violet btn-lg">
                    <Dices className="h-5 w-5" />
                    رقم عشوائي
                  </button>
                  <button type="button" onClick={undo} disabled={!game.history.length} className="btn btn-ghost btn-lg">
                    <Undo2 className="h-5 w-5" />
                    تراجع
                  </button>
                </div>
                {game.last ? (
                  <p className="mt-3 rounded-xl bg-white/[0.04] px-3 py-2 text-center text-base text-white/80">
                    آخر رمية: <b>{game.last.name}</b> ← {game.last.roll} ={" "}
                    <b dir="ltr" className={game.last.points < 0 ? "text-rose-300" : "text-emerald-300"}>
                      {game.last.points > 0 ? "+" : ""}
                      {game.last.points}
                    </b>{" "}
                    ({game.last.label})
                  </p>
                ) : null}
              </>
            ) : (
              <p className="py-4 text-center text-base text-white/60">أضف لاعبين من «اللاعبون» تحت للبدء</p>
            )}
          </Panel>

          <Panel title="الإعدادات والعرض" icon={<Flag className="h-6 w-6 text-[#d4af37]" />}>
            <div className="toggle-row">
              <span className="text-base font-bold text-white">نقاط الفوز (خط النهاية)</span>
              <input
                type="number"
                min={10}
                max={500}
                value={game.target}
                onChange={(event) => setGame((state) => ({ ...state, target: Math.max(10, Math.min(500, Number(event.target.value) || 50)) }))}
                className="field w-28 text-center text-lg font-bold"
                aria-label="نقاط الفوز"
              />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setGame((state) => ({ ...state, view: "race" }))} className={cn("filter-pill justify-center", game.view === "race" && "filter-pill-active")}>
                🏁 عرض السباق
              </button>
              <button type="button" onClick={() => setGame((state) => ({ ...state, view: "scores" }))} className={cn("filter-pill justify-center", game.view === "scores" && "filter-pill-active")}>
                <ListOrdered className="h-4 w-4" /> عرض الـ Score
              </button>
            </div>
            <details className="mt-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
              <summary className="cursor-pointer text-base font-bold text-white/80">جدول النقاط</summary>
              <ul className="mt-2 space-y-1 text-base">
                {DICE_RULES.map((rule) => (
                  <li key={rule.when} className="flex justify-between gap-2 text-white/80">
                    <span>{rule.when}</span>
                    <b className="text-[#f5dc9a]">{rule.points}</b>
                  </li>
                ))}
              </ul>
            </details>
          </Panel>

          <PlayerEditor<DicePlayer>
            players={game.players}
            make={(player) => ({ ...player, score: 0 })}
            onChange={(players) => setGame((state) => ({ ...state, players, turn: Math.min(state.turn, Math.max(0, players.length - 1)) }))}
          />
        </>
      }
      display={<DiceRaceDisplay state={game} />}
    />
  );
}

/* ───── العرض ───── */

export function DiceRaceView() {
  const state = useMiniGameView<DiceState>("dice");
  return state ? <DiceRaceDisplay state={state} big /> : null;
}

function DiceFace({ value, rolling }: { value: number | null; rolling: boolean }) {
  const [shown, setShown] = useState<number | null>(value);
  useEffect(() => {
    if (!rolling) {
      setShown(value);
      return;
    }
    const timer = setInterval(() => setShown(randomInt(0, 99)), 70);
    return () => clearInterval(timer);
  }, [rolling, value]);
  return (
    <motion.div
      animate={rolling ? { rotate: [0, 15, -15, 10, -10, 0], scale: [1, 1.08, 1] } : { rotate: 0, scale: 1 }}
      transition={{ duration: 0.5, repeat: rolling ? Infinity : 0 }}
      className="grid h-[clamp(6rem,18vw,9rem)] w-[clamp(6rem,18vw,9rem)] place-items-center rounded-[1.6rem] border-4 border-[#f5dc9a] bg-gradient-to-br from-[#fff7dc] to-[#d4af37] text-[clamp(3rem,10vw,5rem)] font-black text-[#1a1206] shadow-[0_0_40px_rgba(212,175,55,0.6)]"
    >
      {shown ?? "🎲"}
    </motion.div>
  );
}

export function DiceRaceDisplay({ state, big = false }: { state: DiceState; big?: boolean }) {
  const current = state.players[state.turn % Math.max(1, state.players.length)];
  const winner = state.players.find((player) => player.id === state.winnerId) ?? null;
  const ranked = [...state.players].sort((a, b) => b.score - a.score);
  const lastKey = state.last?.id;

  useEffect(() => {
    if (winner) void fireWinnerConfetti();
  }, [winner]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-center gap-4 text-center">
        <DiceFace value={state.last?.roll ?? null} rolling={state.rolling} />
        <div className="min-w-0">
          {current && !winner ? (
            <p className={cn("font-bold text-white/70", big ? "text-2xl" : "text-lg")}>
              الدور على <span className="font-display text-[#f5dc9a]">{current.name}</span>
            </p>
          ) : null}
          <AnimatePresence mode="wait">
            {state.last && !state.rolling ? (
              <motion.div key={lastKey} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}>
                <p dir="ltr" className={cn("font-black", state.last.points < 0 ? "text-rose-300" : "text-emerald-300", big ? "text-[clamp(2.5rem,7vw,4.5rem)]" : "text-5xl")}>
                  {state.last.points > 0 ? "+" : ""}
                  {state.last.points}
                </p>
                <p className={cn("font-bold text-white", big ? "text-2xl" : "text-lg")}>
                  {state.last.name} — {state.last.label}
                </p>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </div>

      {winner ? (
        <motion.div initial={{ scale: 0.7 }} animate={{ scale: 1 }} className="rounded-[2rem] border-2 border-[#d4af37] bg-[#d4af37]/15 p-5 text-center">
          <p className="text-2xl font-black text-white">🏆 الفائز في سباق النردات</p>
          <div className="mt-3 flex items-center justify-center gap-3">
            <Avatar id={winner.id} name={winner.name} src={winner.avatar} className="h-20 w-20 text-2xl" ring />
            <p className="font-display gold-text text-[clamp(2.5rem,8vw,4.5rem)]">{winner.name}</p>
          </div>
        </motion.div>
      ) : null}

      {state.view === "race" ? (
        <ul className="space-y-2.5">
          {state.players.length === 0 ? <li className="py-8 text-center text-xl text-white/55">بانتظار اللاعبين…</li> : null}
          {state.players.map((player) => {
            const percent = Math.max(0, Math.min(100, (player.score / state.target) * 100));
            const isTurn = current?.id === player.id && !winner;
            return (
              <li key={player.id} className={cn("rounded-2xl border px-3 py-2", isTurn ? "border-[#d4af37] bg-[#d4af37]/10" : "border-white/10 bg-white/[0.03]")}>
                <div className="flex items-center justify-between gap-2">
                  <span className={cn("truncate font-black text-white", big ? "text-xl" : "text-base")}>
                    {isTurn ? "▶ " : ""}
                    {player.name}
                  </span>
                  <span className={cn("font-black", player.score < 0 ? "text-rose-300" : "text-[#f5dc9a]", big ? "text-2xl" : "text-lg")}>{player.score}</span>
                </div>
                <div className="relative mt-2 h-10 rounded-full border border-white/10 bg-gradient-to-l from-white/[0.06] to-transparent">
                  <span className="absolute inset-y-0 left-1 grid w-7 place-items-center text-xl">🏁</span>
                  <motion.span
                    className="absolute top-1/2 -translate-y-1/2"
                    animate={{ right: `calc(${percent}% - ${(percent / 100) * 40}px)` }}
                    transition={{ type: "spring", stiffness: 120, damping: 16 }}
                  >
                    <Avatar id={player.id} name={player.name} src={player.avatar} className="h-9 w-9 text-xs ring-2 ring-[#d4af37]" />
                  </motion.span>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <ol className="space-y-2">
          {ranked.map((player, index) => (
            <li key={player.id} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
              <span className="w-9 text-center text-2xl font-black text-[#d4af37]">{["🥇", "🥈", "🥉"][index] ?? index + 1}</span>
              <Avatar id={player.id} name={player.name} src={player.avatar} className={big ? "h-14 w-14 text-base" : "h-11 w-11 text-sm"} />
              <span className={cn("min-w-0 flex-1 truncate font-black text-white", big ? "text-2xl" : "text-lg")}>{player.name}</span>
              <span className={cn("font-black", player.score < 0 ? "text-rose-300" : "text-[#f5dc9a]", big ? "text-3xl" : "text-2xl")}>{player.score}</span>
            </li>
          ))}
        </ol>
      )}
      <p className="text-center text-sm font-bold text-white/45">خط النهاية: {state.target} نقطة</p>
    </div>
  );
}
