"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Toggle } from "@/components/live/RegistrationSettingsPanel";
import { initial as typerInitial } from "@/components/minigames/FastestTyper";
import { initial as lettersInitial } from "@/components/minigames/LettersGame";
import { initial as proverbInitial } from "@/components/minigames/Proverb";
import { initial as quizInitial } from "@/components/minigames/Quiz";
import { initial as rpsInitial } from "@/components/minigames/RockPaperScissors";
import { initial as bombInitial } from "@/components/minigames/TimeBomb";
import { initial as trueFalseInitial } from "@/components/minigames/TrueFalse";
import { initial as versusInitial } from "@/components/minigames/Versus";
import { MINI_GAME_MAP, useMiniGame } from "@/lib/minigames/core";
import { RACE_INITIALS } from "@/components/minigames/RaceGames";
import { higherLowerInitial, neverInitial } from "@/components/minigames/VoteGames";
import { lotteryInitial, wordChainInitial } from "@/components/minigames/MoreGames";
import type { MiniGameId } from "@/lib/types";

interface TimedState {
  duration: number;
  showAnswer?: boolean;
}

function NumberField({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void }) {
  const [text, setText] = useState(String(value));
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!editing) setText(String(value));
  }, [value, editing]);
  // نطبّق القيمة عند الخروج من الحقل أو Enter حتى لا تتغير أثناء الكتابة
  const commit = () => {
    const next = Number(text.replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660)));
    if (!Number.isFinite(next) || text.trim() === "") {
      setText(String(value));
      return;
    }
    const clamped = Math.max(min, Math.min(max, Math.round(next)));
    setText(String(clamped));
    if (clamped !== value) onChange(clamped);
  };

  // حفظ تلقائي بعد ثانية من آخر كتابة (حتى لو ما طلع المؤشر من الحقل)
  useEffect(() => {
    if (!editing) return;
    const timer = setTimeout(() => {
      commit();
      setEditing(false);
    }, 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, editing]);
  return (
    <label className="flex items-center justify-between gap-3">
      <span className="text-base font-bold text-white/80">{label}</span>
      <input
        inputMode="numeric"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setEditing(true);
        }}
        onBlur={() => {
          commit();
          setEditing(false);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") (event.target as HTMLInputElement).blur();
        }}
        className="field w-24 text-center text-lg font-bold"
        aria-label={label}
      />
    </label>
  );
}

function GameCard({ id, children }: { id: MiniGameId; children: React.ReactNode }) {
  const meta = MINI_GAME_MAP[id];
  return (
    <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-lg font-black text-white">
          <span className="text-2xl">{meta.emoji}</span>
          {meta.name}
        </span>
        <Link href={`/games/${id}`} className="btn btn-ghost btn-sm">
          فتح اللعبة
        </Link>
      </div>
      {children}
    </div>
  );
}

/** لعبة لها مدة جولة (وخيار إظهار الإجابة اختياريًا) */
function TimedGame<T extends TimedState>({
  id,
  initial,
  min,
  max,
  answerToggle,
  answerDefault = true,
}: {
  id: MiniGameId;
  initial: () => T;
  min: number;
  max: number;
  answerToggle?: boolean;
  answerDefault?: boolean;
}) {
  const [game, setGame] = useMiniGame<T>(id, initial);
  const shown = game.showAnswer ?? answerDefault;
  return (
    <GameCard id={id}>
      <NumberField label="وقت الجولة (ثانية)" value={game.duration} min={min} max={max} onChange={(duration) => setGame((state) => ({ ...state, duration }))} />
      {answerToggle ? (
        <Toggle
          checked={shown}
          onChange={(value) => setGame((state) => ({ ...state, showAnswer: value }))}
          label="إظهار الإجابة لك أثناء الجولة"
          hint="عند الإخفاء تنكشف الإجابة فقط بعد انتهاء الوقت أو بزر «اكشف». لا تظهر للمشاهدين أبدًا."
        />
      ) : null}
    </GameCard>
  );
}

function BombSettings() {
  const [game, setGame] = useMiniGame("bomb", bombInitial);
  return (
    <GameCard id="bomb">
      <NumberField label="أقل وقت للانفجار (ثانية)" value={game.minSeconds} min={3} max={120} onChange={(minSeconds) => setGame((state) => ({ ...state, minSeconds, maxSeconds: Math.max(minSeconds, state.maxSeconds) }))} />
      <NumberField label="أكثر وقت للانفجار (ثانية)" value={game.maxSeconds} min={5} max={180} onChange={(maxSeconds) => setGame((state) => ({ ...state, maxSeconds, minSeconds: Math.min(maxSeconds, state.minSeconds) }))} />
    </GameCard>
  );
}

/** إعدادات الألعاب في لوحة الإدارة: الوقت وإظهار الإجابة */
export function GamesSettings() {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <TimedGame id="proverb" initial={proverbInitial} min={10} max={180} answerToggle answerDefault={false} />
      <TimedGame id="poetry" initial={proverbInitial} min={10} max={180} answerToggle answerDefault={false} />
      <TimedGame id="truefalse" initial={trueFalseInitial} min={5} max={120} answerToggle />
      <TimedGame id="quiz" initial={quizInitial} min={5} max={120} answerToggle />
      <TimedGame id="typer" initial={typerInitial} min={5} max={120} />
      <TimedGame id="versus" initial={versusInitial} min={5} max={300} />
      <TimedGame id="rps" initial={rpsInitial} min={5} max={120} />
      <TimedGame id="letters" initial={lettersInitial} min={10} max={300} />
      <BombSettings />
      <TimedGame id="scramble" initial={RACE_INITIALS.scramble} min={5} max={180} answerToggle answerDefault={false} />
      <TimedGame id="flags" initial={RACE_INITIALS.flags} min={5} max={120} answerToggle answerDefault={false} />
      <TimedGame id="emoji" initial={RACE_INITIALS.emoji} min={5} max={180} answerToggle answerDefault={false} />
      <TimedGame id="math" initial={RACE_INITIALS.math} min={5} max={120} answerToggle answerDefault={false} />
      <TimedGame id="capitals" initial={RACE_INITIALS.capitals} min={5} max={120} answerToggle answerDefault={false} />
      <TimedGame id="neverhave" initial={neverInitial} min={5} max={120} />
      <TimedGame id="higherlower" initial={higherLowerInitial} min={5} max={120} />
      <TimedGame id="wordchain" initial={wordChainInitial} min={10} max={180} />
      <TimedGame id="lottery" initial={lotteryInitial} min={10} max={600} />
    </div>
  );
}
