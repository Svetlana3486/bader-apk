"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bomb, Play, Send } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { GameShell, Panel, PlayerEditor } from "@/components/minigames/shared";
import { fireWinnerConfetti } from "@/lib/confetti";
import { randomInt, useMiniGame, useMiniGameView, type GamePlayer } from "@/lib/minigames/core";
import { sound } from "@/lib/sound";
import { cn } from "@/lib/utils";

interface BombPlayer extends GamePlayer {
  alive: boolean;
}

interface BombState {
  players: BombPlayer[];
  holderId: string | null;
  phase: "idle" | "running" | "exploded" | "winner";
  explodedId: string | null;
  passes: number;
  round: number;
  minSeconds: number;
  maxSeconds: number;
}

export const initial = (): BombState => ({
  players: [],
  holderId: null,
  phase: "idle",
  explodedId: null,
  passes: 0,
  round: 0,
  minSeconds: 10,
  maxSeconds: 35,
});

export function TimeBombControl() {
  const [game, setGame, reset] = useMiniGame<BombState>("bomb", initial);
  // وقت الانفجار سري — في جهاز المشرف فقط
  const fuse = useRef<number | null>(null);
  const alive = game.players.filter((player) => player.alive);
  const holder = game.players.find((player) => player.id === game.holderId) ?? null;

  const startRound = () => {
    const pool = game.players.filter((player) => player.alive);
    if (pool.length < 2) {
      sound.error();
      return;
    }
    const first = pool[randomInt(0, pool.length - 1)];
    fuse.current = Date.now() + randomInt(game.minSeconds, Math.max(game.minSeconds, game.maxSeconds)) * 1000;
    setGame((state) => ({ ...state, holderId: first.id, phase: "running", explodedId: null, passes: 0, round: state.round + 1 }));
    sound.challenge();
  };

  const passTo = (targetId?: string) => {
    if (game.phase !== "running") return;
    const others = alive.filter((player) => player.id !== game.holderId);
    if (!others.length) return;
    const target = targetId ? others.find((player) => player.id === targetId) : others[randomInt(0, others.length - 1)];
    if (!target) return;
    setGame((state) => ({ ...state, holderId: target.id, passes: state.passes + 1 }));
    sound.click();
  };

  // تكتكة + الانفجار
  useEffect(() => {
    if (game.phase !== "running") return;
    // إذا أُعيد تحميل الصفحة أثناء الجولة نولّد وقت انفجار جديد
    if (!fuse.current) fuse.current = Date.now() + randomInt(game.minSeconds, Math.max(game.minSeconds, game.maxSeconds)) * 1000;
    const timer = setInterval(() => {
      if (!fuse.current) return;
      const left = fuse.current - Date.now();
      if (left <= 0) {
        fuse.current = null;
        setGame((state) => {
          const players = state.players.map((player) => (player.id === state.holderId ? { ...player, alive: false } : player));
          const remaining = players.filter((player) => player.alive);
          return {
            ...state,
            players,
            explodedId: state.holderId,
            phase: remaining.length <= 1 ? "winner" : "exploded",
            holderId: remaining.length <= 1 ? remaining[0]?.id ?? null : null,
          };
        });
        sound.challenge();
        sound.spinEnd();
        return;
      }
      sound.tick(left < 5000 ? 1.4 : 0.5);
    }, 500);
    return () => clearInterval(timer);
  }, [game.phase, setGame]);

  return (
    <GameShell
      id="bomb"
      onReset={() => {
        fuse.current = null;
        setGame((state) => ({ ...initial(), players: state.players.map((player) => ({ ...player, alive: true })), minSeconds: state.minSeconds, maxSeconds: state.maxSeconds }));
      }}
      controls={
        <>
          <Panel title="التحكم" icon={<Bomb className="h-6 w-6 text-[#d4af37]" />}>
            {game.phase === "running" && holder ? (
              <p className="mb-3 text-center text-xl font-black text-white">💣 القنبلة عند: <span className="text-[#f5dc9a]">{holder.name}</span></p>
            ) : null}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={startRound} disabled={game.phase === "running" || game.phase === "winner" || alive.length < 2} className="btn btn-gold btn-xl">
                <Play className="h-6 w-6" />
                {game.round ? "جولة جديدة" : "ابدأ"}
              </button>
              <button type="button" onClick={() => passTo()} disabled={game.phase !== "running"} className="btn btn-crimson btn-xl">
                <Send className="h-6 w-6" />
                مرّرها!
              </button>
            </div>
            {game.phase === "running" ? (
              <>
                <p className="mt-3 text-base font-bold text-white/70">أو اختر لمن تمررها:</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {alive
                    .filter((player) => player.id !== game.holderId)
                    .map((player) => (
                      <button key={player.id} type="button" onClick={() => passTo(player.id)} className="btn btn-ghost btn-sm">
                        {player.name}
                      </button>
                    ))}
                </div>
              </>
            ) : null}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <label className="toggle-row flex-col items-start gap-1">
                <span className="text-sm font-bold text-white/70">أقل وقت (ث)</span>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={game.minSeconds}
                  onChange={(event) => setGame((state) => ({ ...state, minSeconds: Math.max(3, Math.min(120, Number(event.target.value) || 10)) }))}
                  className="field text-center text-lg font-bold"
                />
              </label>
              <label className="toggle-row flex-col items-start gap-1">
                <span className="text-sm font-bold text-white/70">أكثر وقت (ث)</span>
                <input
                  type="number"
                  min={5}
                  max={180}
                  value={game.maxSeconds}
                  onChange={(event) => setGame((state) => ({ ...state, maxSeconds: Math.max(5, Math.min(180, Number(event.target.value) || 35)) }))}
                  className="field text-center text-lg font-bold"
                />
              </label>
            </div>
            <p className="mt-2 text-sm text-white/50">وقت الانفجار عشوائي وسري بين القيمتين — حتى أنت ما تعرفه 😈</p>
          </Panel>
          <PlayerEditor<BombPlayer>
            players={game.players}
            make={(player) => ({ ...player, alive: true })}
            onChange={(players) => setGame((state) => ({ ...state, players }))}
          />
        </>
      }
      display={<TimeBombDisplay state={game} />}
    />
  );
}

export function TimeBombView() {
  const state = useMiniGameView<BombState>("bomb");
  return state ? <TimeBombDisplay state={state} big /> : null;
}

export function TimeBombDisplay({ state, big = false }: { state: BombState; big?: boolean }) {
  const holder = state.players.find((player) => player.id === state.holderId) ?? null;
  const exploded = state.players.find((player) => player.id === state.explodedId) ?? null;

  useEffect(() => {
    if (state.phase === "winner") void fireWinnerConfetti();
  }, [state.phase]);

  return (
    <div className="space-y-5 text-center">
      {state.phase === "idle" ? <p className="py-6 text-2xl font-bold text-white/60">💣 القنبلة الموقوتة — بانتظار البداية</p> : null}

      {state.phase === "running" && holder ? (
        <div className="flex flex-col items-center gap-3">
          <motion.span
            animate={{ rotate: [-8, 8, -8], scale: [1, 1.12, 1] }}
            transition={{ duration: 0.45, repeat: Infinity }}
            className="text-[clamp(5rem,16vw,9rem)] leading-none drop-shadow-[0_0_30px_rgba(249,115,22,0.8)]"
          >
            💣
          </motion.span>
          <AnimatePresence mode="wait">
            <motion.div key={holder.id + state.passes} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex items-center gap-3">
              <Avatar id={holder.id} name={holder.name} src={holder.avatar} className={big ? "h-20 w-20 text-2xl" : "h-16 w-16 text-xl"} ring />
              <p className="font-display text-[clamp(2.2rem,7vw,4rem)] text-white">{holder.name}</p>
            </motion.div>
          </AnimatePresence>
          <p className="text-xl font-bold text-orange-300">مرّرها بسرعة!! 🔥</p>
        </div>
      ) : null}

      {state.phase === "exploded" && exploded ? (
        <motion.div initial={{ scale: 0.3 }} animate={{ scale: 1 }} className="rounded-[2rem] border-2 border-rose-500 bg-rose-500/15 p-6">
          <p className="text-[clamp(4rem,12vw,7rem)] leading-none">💥</p>
          <p className="mt-2 text-[clamp(1.8rem,6vw,3.2rem)] font-black text-white">انفجرت عند {exploded.name}!</p>
          <p className="text-lg text-white/70">خرج من اللعبة — باقي {state.players.filter((player) => player.alive).length} لاعبين</p>
        </motion.div>
      ) : null}

      {state.phase === "winner" && holder ? (
        <motion.div initial={{ scale: 0.6 }} animate={{ scale: 1 }} className="rounded-[2rem] border-2 border-[#d4af37] bg-[#d4af37]/15 p-6">
          <p className="text-2xl font-black text-white">🏆 آخر الناجين</p>
          <div className="mt-3 flex items-center justify-center gap-3">
            <Avatar id={holder.id} name={holder.name} src={holder.avatar} className="h-20 w-20 text-2xl" ring />
            <p className="font-display gold-text text-[clamp(2.5rem,8vw,4.5rem)]">{holder.name}</p>
          </div>
        </motion.div>
      ) : null}

      <ul className="flex flex-wrap justify-center gap-2">
        {state.players.map((player) => (
          <li
            key={player.id}
            className={cn(
              "flex items-center gap-2 rounded-full border px-3 py-1.5 text-lg font-bold",
              !player.alive ? "border-white/5 text-white/30 line-through" : player.id === state.holderId && state.phase === "running" ? "border-orange-400 bg-orange-500/20 text-white" : "border-white/15 bg-white/[0.05] text-white",
            )}
          >
            <Avatar id={player.id} name={player.name} src={player.avatar} className="h-8 w-8 text-xs" />
            {player.alive ? "" : "💀 "}
            {player.name}
          </li>
        ))}
      </ul>
    </div>
  );
}
