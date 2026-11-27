"use client";

import type { ComponentType } from "react";
import dynamic from "next/dynamic";
import type { MiniGameId } from "@/lib/types";
import { DiceRaceControl, DiceRaceView } from "@/components/minigames/DiceRace";
import { FastestTyperControl, FastestTyperView } from "@/components/minigames/FastestTyper";
import { NameGameControl, NameGameView } from "@/components/minigames/NameGame";
import { GuessWordControl, GuessWordView } from "@/components/minigames/GuessWord";
import { IslamicQuizControl, IslamicQuizView } from "@/components/minigames/IslamicQuiz";
import { GuessNumberControl, GuessNumberView } from "@/components/minigames/GuessNumber";
import { LettersControl, LettersView } from "@/components/minigames/LettersGame";
import { RouletteControl, RouletteView } from "@/components/minigames/Roulette";
import { PoetryControl, PoetryView, ProverbControl, ProverbView } from "@/components/minigames/Proverb";
import { QuizControl, QuizView } from "@/components/minigames/Quiz";
import { RockPaperScissorsControl, RockPaperScissorsView } from "@/components/minigames/RockPaperScissors";
import { CapitalsControl, CapitalsView, EmojiControl, EmojiView, FlagsControl, FlagsView, MathControl, MathView, ScrambleControl, ScrambleView } from "@/components/minigames/RaceGames";
import { HigherLowerControl, HigherLowerView, NeverHaveControl, NeverHaveView } from "@/components/minigames/VoteGames";
import { LotteryControl, LotteryView, StopwatchControl, StopwatchView, WordChainControl, WordChainView } from "@/components/minigames/MoreGames";
import { TimeBombControl, TimeBombView } from "@/components/minigames/TimeBomb";
import { TrueFalseControl, TrueFalseView } from "@/components/minigames/TrueFalse";
import { VersusControl, VersusView } from "@/components/minigames/Versus";

/* الألعاب الثلاثية الأبعاد تتحمل عند الحاجة فقط (مكتبة three كبيرة) */
const load3d = (loader: () => Promise<ComponentType>) => dynamic(loader, { ssr: false, loading: () => <p className="py-16 text-center text-xl font-bold text-white/60">⏳ نجهز اللعبة…</p> });
const Race3DControl = load3d(() => import("@/components/games3d/Race3D").then((m) => m.Race3DControl));
const Race3DView = load3d(() => import("@/components/games3d/Race3D").then((m) => m.Race3DView));
const IslandControl = load3d(() => import("@/components/games3d/Survival3D").then((m) => m.IslandControl));
const IslandView = load3d(() => import("@/components/games3d/Survival3D").then((m) => m.IslandView));
const TilesControl = load3d(() => import("@/components/games3d/Survival3D").then((m) => m.TilesControl));
const TilesView = load3d(() => import("@/components/games3d/Survival3D").then((m) => m.TilesView));
const ArenaControl = load3d(() => import("@/components/games3d/Battle3D").then((m) => m.ArenaControl));
const ArenaView = load3d(() => import("@/components/games3d/Battle3D").then((m) => m.ArenaView));
const MonsterControl = load3d(() => import("@/components/games3d/Battle3D").then((m) => m.MonsterControl));
const MonsterView = load3d(() => import("@/components/games3d/Battle3D").then((m) => m.MonsterView));
const CastleControl = load3d(() => import("@/components/games3d/Battle3D").then((m) => m.CastleControl));
const CastleView = load3d(() => import("@/components/games3d/Battle3D").then((m) => m.CastleView));
const CannonControl = load3d(() => import("@/components/games3d/Skill3D").then((m) => m.CannonControl));
const CannonView = load3d(() => import("@/components/games3d/Skill3D").then((m) => m.CannonView));
const BowlingControl = load3d(() => import("@/components/games3d/Skill3D").then((m) => m.BowlingControl));
const BowlingView = load3d(() => import("@/components/games3d/Skill3D").then((m) => m.BowlingView));
const TowerControl = load3d(() => import("@/components/games3d/Skill3D").then((m) => m.TowerControl));
const TowerView = load3d(() => import("@/components/games3d/Skill3D").then((m) => m.TowerView));
const MysteryControl = load3d(() => import("@/components/games3d/Story3D").then((m) => m.MysteryControl));
const MysteryView = load3d(() => import("@/components/games3d/Story3D").then((m) => m.MysteryView));
const HorrorControl = load3d(() => import("@/components/games3d/Story3D").then((m) => m.HorrorControl));
const HorrorView = load3d(() => import("@/components/games3d/Story3D").then((m) => m.HorrorView));
const SpaceshipControl = load3d(() => import("@/components/games3d/Story3D").then((m) => m.SpaceshipControl));
const SpaceshipView = load3d(() => import("@/components/games3d/Story3D").then((m) => m.SpaceshipView));
const PetControl = load3d(() => import("@/components/games3d/Fun3D").then((m) => m.PetControl));
const PetView = load3d(() => import("@/components/games3d/Fun3D").then((m) => m.PetView));
const PartyControl = load3d(() => import("@/components/games3d/Fun3D").then((m) => m.PartyControl));
const PartyView = load3d(() => import("@/components/games3d/Fun3D").then((m) => m.PartyView));

export const GAME_CONTROLS: Record<MiniGameId, ComponentType> = {
  dice: DiceRaceControl,
  guess: GuessNumberControl,
  typer: FastestTyperControl,
  truefalse: TrueFalseControl,
  versus: VersusControl,
  bomb: TimeBombControl,
  letters: LettersControl,
  proverb: ProverbControl,
  poetry: PoetryControl,
  quiz: QuizControl,
  rps: RockPaperScissorsControl,
  scramble: ScrambleControl,
  flags: FlagsControl,
  emoji: EmojiControl,
  math: MathControl,
  capitals: CapitalsControl,
  neverhave: NeverHaveControl,
  higherlower: HigherLowerControl,
  stopwatch: StopwatchControl,
  wordchain: WordChainControl,
  lottery: LotteryControl,
  namegame: NameGameControl,
  guessword: GuessWordControl,
  islamic: IslamicQuizControl,
  roulette: RouletteControl,
  race3d: Race3DControl,
  island: IslandControl,
  tiles: TilesControl,
  arena: ArenaControl,
  monster: MonsterControl,
  castle: CastleControl,
  cannon: CannonControl,
  bowling: BowlingControl,
  tower: TowerControl,
  mystery: MysteryControl,
  horror: HorrorControl,
  spaceship: SpaceshipControl,
  pet: PetControl,
  party: PartyControl,
};

export const GAME_VIEWS: Record<MiniGameId, ComponentType> = {
  dice: DiceRaceView,
  guess: GuessNumberView,
  typer: FastestTyperView,
  truefalse: TrueFalseView,
  versus: VersusView,
  bomb: TimeBombView,
  letters: LettersView,
  proverb: ProverbView,
  poetry: PoetryView,
  quiz: QuizView,
  rps: RockPaperScissorsView,
  scramble: ScrambleView,
  flags: FlagsView,
  emoji: EmojiView,
  math: MathView,
  capitals: CapitalsView,
  neverhave: NeverHaveView,
  higherlower: HigherLowerView,
  stopwatch: StopwatchView,
  wordchain: WordChainView,
  lottery: LotteryView,
  namegame: NameGameView,
  guessword: GuessWordView,
  islamic: IslamicQuizView,
  roulette: RouletteView,
  race3d: Race3DView,
  island: IslandView,
  tiles: TilesView,
  arena: ArenaView,
  monster: MonsterView,
  castle: CastleView,
  cannon: CannonView,
  bowling: BowlingView,
  tower: TowerView,
  mystery: MysteryView,
  horror: HorrorView,
  spaceship: SpaceshipView,
  pet: PetView,
  party: PartyView,
};
