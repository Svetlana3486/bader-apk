"use client";

import { useEffect } from "react";
import { motion } from "framer-motion";
import { Eye, Lightbulb, Play } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { ChatHint, ChatScoreboard, GameShell, Panel, TimerRing } from "@/components/minigames/shared";
import { fireMiniBurst } from "@/lib/confetti";
import { CAPITALS, EMOJI_PUZZLES, FLAGS, SCRAMBLE_WORDS, type AnswerItem } from "@/lib/minigames/content2";
import { addChatPoint, firstNumber, normalizeArabic, randomInt, shuffled, useChatComments, isRoundOwner, useCountdown, useMiniGame, useMiniGameView, type ChatScore } from "@/lib/minigames/core";
import { sound } from "@/lib/sound";
import { useGame } from "@/lib/store";
import type { MiniGameId } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * محرك مشترك لألعاب «أول من يجاوب صح في التعليقات يفوز»:
 * فك الكلمة، خمّن الدولة، حزّر من الإيموجي، أسرع حسبة، العواصم.
 */

export interface RaceState {
  key: string | null;
  prompt: string | null;
  /** الإجابات المقبولة (لا تُعرض قبل الكشف) */
  answers: string[];
  hint: string | null;
  hintShown: boolean;
  phase: "idle" | "running" | "won" | "timeout";
  startedAt: number | null;
  endsAt: number | null;
  duration: number;
  winner: { uniqueId: string; nickname: string; avatar?: string; ms: number } | null;
  scores: ChatScore[];
  used: string[];
  round: number;
  showAnswer?: boolean;
}

export const raceInitial = (duration = 30) => (): RaceState => ({
  key: null,
  prompt: null,
  answers: [],
  hint: null,
  hintShown: false,
  phase: "idle",
  startedAt: null,
  endsAt: null,
  duration,
  winner: null,
  scores: [],
  used: [],
  round: 0,
});

interface Round {
  key: string;
  prompt: string;
  answers: string[];
  hint: string | null;
}

interface RaceConfig {
  id: MiniGameId;
  chatHint: string;
  question: string;
  promptStyle: "emoji" | "letters" | "text";
  duration: number;
  next: (used: string[]) => Round;
  /** مطابقة مخصصة (افتراضيًا: الإجابة ككلمات داخل التعليق) */
  matches?: (comment: string, answers: string[]) => boolean;
}

function stripAl(value: string) {
  return value.replace(/(^|\s)ال/g, "$1");
}

/** هل التعليق يحتوي إحدى الإجابات (مع تجاهل «ال» والتشكيل والهمزات) */
export function defaultMatch(comment: string, answers: string[]): boolean {
  const text = ` ${stripAl(normalizeArabic(comment))} `;
  return answers.some((answer) => {
    const target = stripAl(normalizeArabic(answer)).trim();
    return target.length > 0 && text.includes(` ${target} `);
  });
}

function pickFrom(items: AnswerItem[], used: string[]): Round {
  const pool = items.filter((item) => !used.includes(item.prompt));
  const list = pool.length ? pool : items;
  const item = list[randomInt(0, list.length - 1)];
  const first = item.answers[0];
  return { key: item.prompt, prompt: item.prompt, answers: item.answers, hint: `${Array.from(first)[0]}… (${Array.from(first.replace(/\s/g, "")).length} حروف)` };
}

function scramble(word: string): string {
  const letters = Array.from(word);
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const mixed = shuffled(letters).join("");
    if (mixed !== word) return mixed;
  }
  return letters.reverse().join("");
}

const CONFIGS: Record<string, RaceConfig> = {
  scramble: {
    id: "scramble",
    chatHint: "تظهر حروف مخلوطة، وأول مشاهد يكتب الكلمة صح في التعليقات يأخذ نقطة.",
    question: "رتّب الحروف واكتب الكلمة:",
    promptStyle: "letters",
    duration: 40,
    next: (used) => {
      const pool = SCRAMBLE_WORDS.filter((word) => !used.includes(word));
      const list = pool.length ? pool : SCRAMBLE_WORDS;
      const word = list[randomInt(0, list.length - 1)];
      return { key: word, prompt: Array.from(scramble(word)).join(" "), answers: [word], hint: `تبدأ بـ «${Array.from(word)[0]}»` };
    },
  },
  flags: {
    id: "flags",
    chatHint: "يظهر علم، وأول مشاهد يكتب اسم الدولة صح في التعليقات يأخذ نقطة.",
    question: "علم أي دولة؟",
    promptStyle: "emoji",
    duration: 25,
    next: (used) => pickFrom(FLAGS, used),
  },
  emoji: {
    id: "emoji",
    chatHint: "إيموجي ترمز لشي معروف (فيلم، مناسبة، شي…)، وأول من يعرفه في التعليقات يأخذ نقطة.",
    question: "وش يقصد الإيموجي؟",
    promptStyle: "emoji",
    duration: 40,
    next: (used) => pickFrom(EMOJI_PUZZLES, used),
  },
  math: {
    id: "math",
    chatHint: "عملية حسابية، وأول من يكتب الناتج الصحيح في التعليقات يأخذ نقطة.",
    question: "كم الناتج؟",
    promptStyle: "text",
    duration: 25,
    next: () => {
      const kind = randomInt(0, 3);
      let a = randomInt(2, 50);
      let b = randomInt(2, 50);
      let result = 0;
      let symbol = "+";
      if (kind === 0) {
        result = a + b;
      } else if (kind === 1) {
        if (b > a) [a, b] = [b, a];
        result = a - b;
        symbol = "−";
      } else if (kind === 2) {
        a = randomInt(2, 12);
        b = randomInt(2, 12);
        result = a * b;
        symbol = "×";
      } else {
        b = randomInt(2, 12);
        result = randomInt(2, 12);
        a = b * result;
        symbol = "÷";
      }
      const prompt = `${a} ${symbol} ${b}`;
      return { key: `${prompt}-${Date.now()}`, prompt, answers: [String(result)], hint: null };
    },
    matches: (comment, answers) => firstNumber(comment) === Number(answers[0]),
  },
  capitals: {
    id: "capitals",
    chatHint: "يظهر اسم دولة، وأول مشاهد يكتب عاصمتها صح في التعليقات يأخذ نقطة.",
    question: "وش عاصمة:",
    promptStyle: "text",
    duration: 25,
    next: (used) => pickFrom(CAPITALS, used),
  },
};

function makeControl(config: RaceConfig) {
  const initial = raceInitial(config.duration);
  return function RaceControl() {
    const { serverNow } = useGame();
    const [game, setGame, reset] = useMiniGame<RaceState>(config.id, initial);
    const remaining = useCountdown(game.phase === "running" ? game.endsAt : null);

    const start = () => {
      const round = config.next(game.used);
      const now = serverNow();
      setGame((state) => ({
        ...state,
        key: round.key,
        prompt: round.prompt,
        answers: round.answers,
        hint: round.hint,
        hintShown: false,
        phase: "running",
        startedAt: now,
        endsAt: now + state.duration * 1000,
        winner: null,
        round: state.round + 1,
        used: [...state.used, round.key].slice(-80),
      }));
      sound.reveal();
    };

    useEffect(() => {
      if (game.phase === "running" && game.endsAt && remaining === 0 && serverNow() >= game.endsAt && isRoundOwner(game)) {
        setGame((state) => (state.phase === "running" ? { ...state, phase: "timeout" } : state));
        sound.skip();
      }
    }, [remaining, game.phase, game.endsAt, serverNow, setGame]);

    useChatComments(game.phase === "running" && isRoundOwner(game), (comment) => {
      const ok = (config.matches ?? defaultMatch)(comment.comment, game.answers);
      if (!ok) return;
      setGame((state) =>
        state.phase === "running"
          ? {
              ...state,
              phase: "won",
              winner: { uniqueId: comment.uniqueId, nickname: comment.nickname, avatar: comment.avatar, ms: Math.max(0, comment.at - (state.startedAt ?? comment.at)) },
              scores: addChatPoint(state.scores, comment),
            }
          : state,
      );
      sound.win();
    });

    return (
      <GameShell
        id={config.id}
        onReset={reset}
        controls={
          <>
            <ChatHint text={config.chatHint} />
            <Panel title="التحكم">
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={start} className="btn btn-gold btn-xl">
                  <Play className="h-6 w-6" />
                  {game.round ? "جولة جديدة" : "ابدأ"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGame((state) => ({ ...state, phase: "timeout" }));
                    sound.skip();
                  }}
                  disabled={game.phase !== "running"}
                  className="btn btn-violet btn-xl"
                >
                  <Eye className="h-6 w-6" />
                  اكشف
                </button>
              </div>
              {game.hint ? (
                <button
                  type="button"
                  disabled={game.phase !== "running" || game.hintShown}
                  onClick={() => setGame((state) => ({ ...state, hintShown: true }))}
                  className="btn btn-ghost btn-md mt-2 w-full"
                >
                  <Lightbulb className="h-5 w-5" />
                  {game.hintShown ? "التلميح معروض" : "اعرض تلميح للجمهور"}
                </button>
              ) : null}
              {game.phase === "running" && game.showAnswer ? (
                <p className="mt-3 rounded-xl bg-white/[0.04] px-3 py-2 text-base text-white/75">
                  الإجابة (لك فقط): <b className="text-[#f5dc9a]">{game.answers[0]}</b>
                </p>
              ) : null}
            </Panel>
            <ChatScoreboard scores={game.scores} />
          </>
        }
        display={<RaceDisplay state={game} config={config} />}
      />
    );
  };
}

function makeView(config: RaceConfig) {
  return function RaceView() {
    const state = useMiniGameView<RaceState>(config.id);
    return state ? <RaceDisplay state={state} config={config} big /> : null;
  };
}

function RaceDisplay({ state, config, big = false }: { state: RaceState; config: RaceConfig; big?: boolean }) {
  const remaining = useCountdown(state.phase === "running" ? state.endsAt : null);
  useEffect(() => {
    if (state.phase === "won") void fireMiniBurst();
  }, [state.phase, state.round]);

  if (state.phase === "idle" || !state.prompt) {
    return <p className="py-10 text-center text-2xl font-bold text-white/60">بانتظار البداية…</p>;
  }

  const promptClass =
    config.promptStyle === "emoji"
      ? "text-[clamp(5rem,16vw,9rem)] leading-tight"
      : config.promptStyle === "letters"
        ? "font-display gold-text text-[clamp(3rem,11vw,6rem)] tracking-wider"
        : "font-display gold-text text-[clamp(3rem,11vw,6.5rem)]";

  return (
    <div className="space-y-5 text-center">
      <p className={cn("font-bold text-white/75", big ? "text-2xl" : "text-lg")}>{config.question}</p>
      <motion.p key={state.round} initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className={cn("break-words", promptClass)} dir={config.id === "math" ? "ltr" : undefined}>
        {state.prompt}
      </motion.p>
      {state.phase === "running" ? (
        <>
          {state.hintShown && state.hint ? <p className="text-2xl font-black text-[#f5dc9a]">💡 {state.hint}</p> : null}
          <p className="text-xl font-bold text-white/70">اكتبوا الإجابة في التعليقات</p>
          {state.endsAt ? (
            <div className="flex justify-center">
              <TimerRing remaining={remaining} total={state.duration * 1000} size={big ? 140 : 100} />
            </div>
          ) : null}
        </>
      ) : (
        <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="text-[clamp(1.8rem,6vw,3rem)] font-black text-white">
          {state.phase === "timeout" ? "⏰ الإجابة: " : "✅ "}
          <span className="text-[#f5dc9a]">{state.answers[0]}</span>
        </motion.p>
      )}
      {state.phase === "won" && state.winner ? (
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mx-auto flex w-fit items-center gap-3 rounded-full border-2 border-[#d4af37] bg-[#d4af37]/15 py-2 pl-6 pr-2">
          <Avatar id={state.winner.uniqueId} name={state.winner.nickname} src={state.winner.avatar} className="h-16 w-16 text-xl" />
          <div className="text-right">
            <p className="text-[clamp(1.4rem,4vw,2.2rem)] font-black text-white">🏆 {state.winner.nickname}</p>
            <p className="text-base font-bold text-[#f5dc9a]">في {(state.winner.ms / 1000).toFixed(1)} ثانية</p>
          </div>
        </motion.div>
      ) : null}
      {state.phase === "timeout" ? <p className="text-xl font-bold text-white/60">ما أحد عرفها 😅</p> : null}
      <ChatScoreboard scores={state.scores} title="المتصدرون" limit={5} big={big} />
    </div>
  );
}

export const ScrambleControl = makeControl(CONFIGS.scramble);
export const ScrambleView = makeView(CONFIGS.scramble);
export const FlagsControl = makeControl(CONFIGS.flags);
export const FlagsView = makeView(CONFIGS.flags);
export const EmojiControl = makeControl(CONFIGS.emoji);
export const EmojiView = makeView(CONFIGS.emoji);
export const MathControl = makeControl(CONFIGS.math);
export const MathView = makeView(CONFIGS.math);
export const CapitalsControl = makeControl(CONFIGS.capitals);
export const CapitalsView = makeView(CONFIGS.capitals);

export const RACE_INITIALS: Record<string, () => RaceState> = Object.fromEntries(
  Object.values(CONFIGS).map((config) => [config.id, raceInitial(config.duration)]),
);
