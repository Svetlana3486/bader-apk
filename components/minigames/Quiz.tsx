"use client";

import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { Eye, Play } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { ChatHint, ChatScoreboard, GameShell, Panel, TimerRing } from "@/components/minigames/shared";
import { QUIZ } from "@/lib/minigames/content";
import { QUIZ_BANK, QUIZ_CATEGORIES, type QuizCategoryId } from "@/lib/minigames/quizBank";

/** كل الأسئلة مع قسمها (الأسئلة القديمة قسمها «منوعة») */
const QUIZ_ALL = [
  ...QUIZ_CATEGORIES.flatMap((category) => QUIZ_BANK[category.id].map((item) => ({ ...item, cat: category.id as QuizCategoryId | "mixed" }))),
  ...QUIZ.map((item) => ({ ...item, cat: "mixed" as const })),
];
const categoryMeta = (id: string | undefined) => QUIZ_CATEGORIES.find((category) => category.id === id);
import { addChatPoint, normalizeArabic, randomInt, shuffled, useChatComments, isRoundOwner, useCountdown, useMiniGame, useMiniGameView, type ChatScore } from "@/lib/minigames/core";
import { sound } from "@/lib/sound";
import { useGame } from "@/lib/store";
import type { LiveComment } from "@/lib/types";
import { cn } from "@/lib/utils";

const COLORS = ["#f59e0b", "#3b82f6", "#22c55e", "#ec4899"];

interface QuizState {
  question: string | null;
  options: string[];
  phase: "idle" | "voting" | "revealed";
  votes: [number, number, number, number];
  /** يُرسل لشاشة البث بعد الكشف فقط */
  answer: number | null;
  winners: Array<{ uniqueId: string; nickname: string; avatar?: string }>;
  /** أصوات المشاهدين محفوظة في الحالة نفسها حتى لا تضيع عند التحديث أو فتح اللعبة من جهاز آخر */
  ballots?: Record<string, { choice: number; nickname: string; avatar?: string }>;
  endsAt: number | null;
  duration: number;
  round: number;
  used: number[];
  /** الأسئلة اللي انسألت (بالنص) */
  usedKeys?: string[];
  /** القسم المختار ("all" = كل الأقسام) */
  category?: QuizCategoryId | "all";
  /** قسم السؤال الحالي (يطلع في شاشة البث) */
  currentCategory?: string;
  scores: ChatScore[];
  showAnswer?: boolean;
}

export const initial = (): QuizState => ({
  question: null,
  options: [],
  phase: "idle",
  votes: [0, 0, 0, 0],
  answer: null,
  winners: [],
  endsAt: null,
  duration: 20,
  round: 0,
  used: [],
  scores: [],
});

/** يحوّل التعليق إلى رقم خيار ٠–٣ (يقبل «2» و«٢» و«2️⃣» و«الجواب 2» و«2 أكيد») */
function parseChoice(text: string): number | null {
  const tokens = normalizeArabic(text).split(" ").filter(Boolean);
  if (!tokens.length || tokens.length > 4) return null;
  const numbers: Record<string, number> = { "1": 0, "2": 1, "3": 2, "4": 3 };
  const found = tokens.filter((token) => token in numbers);
  // رقم واحد فقط في التعليق؛ «1 2» أو «12» لا تُحتسب
  if (found.length !== 1 || tokens.some((token) => /^\d+$/.test(token) && !(token in numbers))) return null;
  return numbers[found[0]];
}

/** الإجابة الصحيحة من نص السؤال والخيارات المخلوطة */
function answerFor(question: string | null, options: string[]): number | null {
  const item = QUIZ_ALL.find((entry) => entry.q === question);
  if (!item) return null;
  const index = options.indexOf(item.options[item.answer]);
  return index >= 0 ? index : null;
}

export function QuizControl() {
  const { serverNow } = useGame();
  const [game, setGame, reset] = useMiniGame<QuizState>("quiz", initial);
  // الإجابة الصحيحة تبقى في جهاز المشرف أثناء التصويت
  const secret = useRef<number | null>(null);
  const remaining = useCountdown(game.phase === "voting" ? game.endsAt : null);

  const next = () => {
    const category = game.category ?? "all";
    const inCategory = QUIZ_ALL.filter((entry) => category === "all" || entry.cat === category);
    const usedKeys = game.usedKeys ?? [];
    const pool = inCategory.filter((entry) => !usedKeys.includes(entry.q));
    const list = pool.length ? pool : inCategory;
    const item = list[randomInt(0, list.length - 1)];
    // نخلط الخيارات في كل جولة حتى لا يُحفظ مكان الإجابة
    const order = shuffled([0, 1, 2, 3]);
    secret.current = order.indexOf(item.answer);
    setGame((state) => ({
      ...state,
      question: item.q,
      options: order.map((position) => item.options[position]),
      phase: "voting",
      votes: [0, 0, 0, 0],
      ballots: {},
      answer: null,
      winners: [],
      endsAt: serverNow() + state.duration * 1000,
      round: state.round + 1,
      currentCategory: item.cat,
      // لما يخلص القسم نبدأ من جديد
      usedKeys: pool.length ? [...(state.usedKeys ?? []), item.q].slice(-3000) : [item.q],
    }));
    sound.reveal();
  };

  const reveal = () => {
    let revealed = false;
    setGame((state) => {
      if (state.phase !== "voting") return state;
      const answer = answerFor(state.question, state.options) ?? secret.current;
      if (answer === null) return state;
      revealed = true;
      const correct = Object.entries(state.ballots ?? {})
        .filter(([, ballot]) => ballot.choice === answer)
        .map(([uniqueId, ballot]) => ({ uniqueId, nickname: ballot.nickname, avatar: ballot.avatar }));
      let scores = state.scores;
      correct.forEach((player) => {
        scores = addChatPoint(scores, player as LiveComment);
      });
      return { ...state, phase: "revealed", answer, winners: correct.slice(0, 12), scores };
    });
    if (revealed) sound.win();
  };

  useEffect(() => {
    // الكشف التلقائي من الصفحة اللي بدأت السؤال فقط
    if (game.phase === "voting" && game.endsAt && remaining === 0 && serverNow() >= game.endsAt && isRoundOwner(game)) reveal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining, game.phase]);

  // إذا أُعيد تحميل الصفحة أثناء التصويت نستعيد الإجابة من نص الخيارات
  useEffect(() => {
    if (game.phase !== "voting" || secret.current !== null || !game.question) return;
    const item = QUIZ_ALL.find((entry) => entry.q === game.question);
    if (item) secret.current = game.options.indexOf(item.options[item.answer]);
  }, [game.phase, game.question, game.options]);

  useChatComments(game.phase === "voting" && isRoundOwner(game), (comment) => {
    const choice = parseChoice(comment.comment);
    if (choice === null) return;
    setGame((state) => {
      if (state.phase !== "voting" || state.ballots?.[comment.uniqueId]) return state;
      const next = [...state.votes] as QuizState["votes"];
      next[choice] += 1;
      return {
        ...state,
        votes: next,
        ballots: { ...state.ballots, [comment.uniqueId]: { choice, nickname: comment.nickname, avatar: comment.avatar } },
      };
    });
  });

  return (
    <GameShell
      id="quiz"
      onReset={() => {
        secret.current = null;
        reset();
      }}
      controls={
        <>
          <ChatHint text="المشاهدون يكتبون رقم الإجابة 1 أو 2 أو 3 أو 4 — صوت واحد لكل حساب، وكل من أصاب يأخذ نقطة." />
          <Panel title="القسم">
            <div className="grid grid-cols-2 gap-2">
              {[{ id: "all" as const, name: "كل الأقسام", emoji: "🎲", count: QUIZ_ALL.length }, ...QUIZ_CATEGORIES.map((category) => ({ ...category, count: QUIZ_BANK[category.id].length }))].map((category) => (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => setGame((state) => ({ ...state, category: category.id }))}
                  className={cn("btn btn-md justify-start", (game.category ?? "all") === category.id ? "btn-gold" : "btn-ghost")}
                >
                  <span className="text-xl">{category.emoji}</span>
                  <span className="min-w-0 flex-1 truncate text-right">{category.name}</span>
                  <span className="text-xs opacity-70">{category.count}</span>
                </button>
              ))}
            </div>
          </Panel>
          <Panel title="التحكم">
            <div className="toggle-row">
              <span className="text-base font-bold text-white">مدة السؤال (ثانية)</span>
              <input
                type="number"
                min={5}
                max={120}
                value={game.duration}
                onChange={(event) => setGame((state) => ({ ...state, duration: Math.max(5, Math.min(120, Number(event.target.value) || 20)) }))}
                className="field w-24 text-center text-lg font-bold"
                aria-label="مدة السؤال"
              />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" onClick={next} className="btn btn-gold btn-xl">
                <Play className="h-6 w-6" />
                {game.round ? "سؤال جديد" : "ابدأ"}
              </button>
              <button type="button" onClick={reveal} disabled={game.phase !== "voting"} className="btn btn-violet btn-xl">
                <Eye className="h-6 w-6" />
                اكشف الإجابة
              </button>
            </div>
            {game.phase === "voting" && secret.current !== null && game.showAnswer !== false ? (
              <p className="mt-3 rounded-xl bg-white/[0.04] px-3 py-2 text-base text-white/75">
                الإجابة (لك فقط): <b className="text-[#f5dc9a]">{secret.current + 1} — {game.options[secret.current]}</b>
              </p>
            ) : null}
          </Panel>
          <ChatScoreboard scores={game.scores} />
        </>
      }
      display={<QuizDisplay state={game} />}
    />
  );
}

export function QuizView() {
  const state = useMiniGameView<QuizState>("quiz");
  return state ? <QuizDisplay state={state} big /> : null;
}

export function QuizDisplay({ state, big = false }: { state: QuizState; big?: boolean }) {
  const remaining = useCountdown(state.phase === "voting" ? state.endsAt : null);
  const total = Math.max(1, state.votes.reduce((sum, value) => sum + value, 0));

  if (state.phase === "idle" || !state.question) return <p className="py-10 text-center text-2xl font-bold text-white/60">🧠 مسابقة الأسئلة — بانتظار السؤال</p>;

  return (
    <div className="space-y-5 text-center">
      {categoryMeta(state.currentCategory) ? (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d4af37]/40 bg-[#d4af37]/10 px-4 py-1 text-base font-bold text-[#f5dc9a]">
          {categoryMeta(state.currentCategory)?.emoji} {categoryMeta(state.currentCategory)?.name}
        </span>
      ) : null}
      <motion.p key={state.round} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className={cn("font-black leading-snug text-white", big ? "text-[clamp(2rem,6vw,3.6rem)]" : "text-3xl")}>
        {state.question}
      </motion.p>
      <div className="grid gap-3 sm:grid-cols-2">
        {state.options.map((option, index) => {
          const correct = state.phase === "revealed" && state.answer === index;
          const wrong = state.phase === "revealed" && state.answer !== index;
          const percent = Math.round((state.votes[index] / total) * 100);
          return (
            <motion.div
              key={`${state.round}-${index}`}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: wrong ? 0.45 : 1, scale: correct ? 1.04 : 1 }}
              className={cn("relative overflow-hidden rounded-2xl border-2 p-3 text-right", correct ? "border-emerald-400 bg-emerald-500/15" : "border-white/15 bg-white/[0.04]")}
            >
              <motion.div className="absolute inset-y-0 right-0 opacity-25" style={{ background: COLORS[index] }} animate={{ width: `${percent}%` }} />
              <div className="relative flex items-center gap-3">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl text-2xl font-black text-black" style={{ background: COLORS[index] }}>
                  {index + 1}
                </span>
                <span className={cn("min-w-0 flex-1 font-black text-white", big ? "text-2xl" : "text-xl")}>
                  {option}
                </span>
                <span className="text-lg font-bold text-white/70">{state.votes[index]}</span>
                {correct ? <span className="text-3xl">✅</span> : null}
              </div>
            </motion.div>
          );
        })}
      </div>
      {state.phase === "voting" ? (
        <div className="flex flex-col items-center gap-2">
          <p className="text-xl font-bold text-white/70">اكتبوا رقم الإجابة 1 أو 2 أو 3 أو 4 في التعليقات</p>
          {state.endsAt ? <TimerRing remaining={remaining} total={state.duration * 1000} size={big ? 130 : 96} /> : null}
        </div>
      ) : state.winners.length ? (
        <div className="flex flex-wrap justify-center gap-2">
          {state.winners.map((winner) => (
            <span key={winner.uniqueId} className="join-chip join-chip-lg">
              <Avatar id={winner.uniqueId} name={winner.nickname} src={winner.avatar} className="h-9 w-9 text-xs" />
              {winner.nickname}
            </span>
          ))}
        </div>
      ) : (
        <p className="text-2xl font-black text-white/70">ما أحد عرفها 😅</p>
      )}
      <ChatScoreboard scores={state.scores} title="المتصدرون" limit={5} big={big} />
    </div>
  );
}
