"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Eye, EyeOff, Play } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { VipName } from "@/components/VipName";
import { ChatHint, ChatScoreboard, GameShell, Panel, TimerRing } from "@/components/minigames/shared";
import { ISLAMIC_BANK, ISLAMIC_CATEGORIES, type IslamicCategoryId } from "@/lib/minigames/islamicBank";
import { addChatPoint, isRoundOwner, normalizeArabic, randomInt, shuffled, useChatComments, useCountdown, useMiniGame, useMiniGameView, type ChatScore } from "@/lib/minigames/core";
import { sound } from "@/lib/sound";
import { useGame } from "@/lib/store";
import type { LiveComment } from "@/lib/types";
import { cn } from "@/lib/utils";

/** كل الأسئلة مع قسمها */
const ISLAMIC_ALL = ISLAMIC_CATEGORIES.flatMap((category) => ISLAMIC_BANK[category.id].map((item) => ({ ...item, cat: category.id })));
const categoryMeta = (id: string | undefined) => ISLAMIC_CATEGORIES.find((category) => category.id === id);

const COLORS = ["#d4af37", "#a78bfa", "#f472b6"];

interface IslamicState {
  question: string | null;
  options: string[];
  phase: "idle" | "voting" | "revealed";
  votes: number[];
  /** يُرسل لشاشة البث بعد الكشف فقط */
  answer: number | null;
  winners: Array<{ uniqueId: string; nickname: string; avatar?: string }>;
  ballots: Record<string, { choice: number; nickname: string; avatar?: string }>;
  endsAt: number | null;
  duration: number;
  round: number;
  usedKeys: string[];
  category: IslamicCategoryId | "all";
  currentCategory?: IslamicCategoryId;
  scores: ChatScore[];
}

export const initial = (): IslamicState => ({
  question: null,
  options: [],
  phase: "idle",
  votes: [0, 0, 0],
  answer: null,
  winners: [],
  ballots: {},
  endsAt: null,
  duration: 20,
  round: 0,
  usedKeys: [],
  category: "all",
  scores: [],
});

/** يحوّل التعليق إلى رقم خيار: يقبل «2» و«٢» و«ب» و«الجواب 2» */
function parseChoice(text: string): number | null {
  const tokens = normalizeArabic(text).split(" ").filter(Boolean);
  if (!tokens.length || tokens.length > 4) return null;
  const choices: Record<string, number> = { "1": 0, "2": 1, "3": 2, ا: 0, ب: 1, ج: 2 };
  const found = tokens.filter((token) => token in choices);
  if (found.length !== 1 || tokens.some((token) => /^\d+$/.test(token) && !(token in choices))) return null;
  return choices[found[0]];
}

/** الإجابة الصحيحة من نص السؤال والخيارات المخلوطة */
function answerFor(question: string | null, options: string[]): number | null {
  const item = ISLAMIC_ALL.find((entry) => entry.q === question);
  if (!item) return null;
  const index = options.indexOf(item.options[item.answer]);
  return index >= 0 ? index : null;
}

export function IslamicQuizControl() {
  const { serverNow } = useGame();
  const [game, setGame] = useMiniGame<IslamicState>("islamic", initial);
  // الإجابة الصحيحة تبقى في جهاز المذيع أثناء التصويت
  const secret = useRef<number | null>(null);
  const remaining = useCountdown(game.phase === "voting" ? game.endsAt : null);

  const next = () => {
    const inCategory = ISLAMIC_ALL.filter((entry) => game.category === "all" || entry.cat === game.category);
    const pool = inCategory.filter((entry) => !game.usedKeys.includes(entry.q));
    const list = pool.length ? pool : inCategory;
    const item = list[randomInt(0, list.length - 1)];
    // نخلط الخيارات كل مرة حتى ما ينحفظ مكان الإجابة
    const order = shuffled(item.options.map((_, index) => index));
    secret.current = order.indexOf(item.answer);
    setGame((state) => ({
      ...state,
      question: item.q,
      options: order.map((position) => item.options[position]),
      phase: "voting",
      votes: item.options.map(() => 0),
      ballots: {},
      answer: null,
      winners: [],
      endsAt: serverNow() + state.duration * 1000,
      round: state.round + 1,
      currentCategory: item.cat,
      usedKeys: pool.length ? [...state.usedKeys, item.q].slice(-500) : [item.q],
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
      const correct = Object.entries(state.ballots)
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
    if (game.phase === "voting" && game.endsAt && remaining === 0 && serverNow() >= game.endsAt && isRoundOwner(game)) reveal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining, game.phase]);

  // لو انفتحت الصفحة من جديد أثناء التصويت نرجع الإجابة من نص الخيارات
  useEffect(() => {
    if (game.phase !== "voting" || secret.current !== null || !game.question) return;
    secret.current = answerFor(game.question, game.options);
  }, [game.phase, game.question, game.options]);

  useChatComments(game.phase === "voting" && isRoundOwner(game), (comment) => {
    const choice = parseChoice(comment.comment);
    if (choice === null) return;
    setGame((state) => {
      if (state.phase !== "voting" || state.ballots[comment.uniqueId] || choice >= state.options.length) return state;
      const votes = [...state.votes];
      votes[choice] = (votes[choice] ?? 0) + 1;
      return { ...state, votes, ballots: { ...state.ballots, [comment.uniqueId]: { choice, nickname: comment.nickname, avatar: comment.avatar } } };
    });
  });

  return (
    <GameShell
      id="islamic"
      onReset={() => {
        secret.current = null;
        setGame((state) => ({ ...initial(), category: state.category, duration: state.duration }));
      }}
      controls={
        <>
          <ChatHint text="المشاهدين يكتبون رقم الإجابة 1 أو 2 أو 3 (أو أ / ب / ج). صوت واحد لكل حساب، وكل اللي جاوبوا صح ياخذون نقطة." />
          <Panel title="القسم">
            <div className="grid grid-cols-2 gap-2">
              {[{ id: "all" as const, name: "كل الأقسام", emoji: "🎲", count: ISLAMIC_ALL.length }, ...ISLAMIC_CATEGORIES.map((category) => ({ ...category, count: ISLAMIC_BANK[category.id].length }))].map((category) => (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => setGame((state) => ({ ...state, category: category.id }))}
                  className={cn("btn btn-md justify-start", game.category === category.id ? "btn-gold" : "btn-ghost")}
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
            {game.phase === "voting" && secret.current !== null ? <SecretAnswer text={`${secret.current + 1} — ${game.options[secret.current]}`} round={game.round} /> : null}
            <p className="mt-2 text-sm text-white/50">
              انسأل {Math.min(game.usedKeys.length, ISLAMIC_ALL.length)} من {ISLAMIC_ALL.length} سؤال، وما يتكرر السؤال لين تخلص أسئلة القسم.
            </p>
          </Panel>
          <ChatScoreboard scores={game.scores} />
        </>
      }
      display={<IslamicQuizDisplay state={game} />}
    />
  );
}

/** الإجابة مخفية حتى عن المذيع لين يضغط «أظهرها لي» */
function SecretAnswer({ text, round }: { text: string; round: number }) {
  return <SecretAnswerInner key={round} text={text} />;
}

function SecretAnswerInner({ text }: { text: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-white/[0.04] px-3 py-2 text-base text-white/75">
      <span>
        الإجابة (لك بس): <b className={visible ? "text-[#f5dc9a]" : "text-white/30"}>{visible ? text : "• • •"}</b>
      </span>
      <button type="button" onClick={() => setVisible((value) => !value)} className="btn btn-ghost btn-sm shrink-0">
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        {visible ? "أخفها" : "أظهرها لي"}
      </button>
    </div>
  );
}

export function IslamicQuizView() {
  const state = useMiniGameView<IslamicState>("islamic");
  return state ? <IslamicQuizDisplay state={state} big /> : null;
}

export function IslamicQuizDisplay({ state, big = false }: { state: IslamicState; big?: boolean }) {
  const remaining = useCountdown(state.phase === "voting" ? state.endsAt : null);
  const total = Math.max(1, state.votes.reduce((sum, value) => sum + value, 0));
  const meta = categoryMeta(state.currentCategory);

  if (state.phase === "idle" || !state.question) {
    return (
      <div className="space-y-3 py-10 text-center">
        <p className="text-5xl">🕌</p>
        <p className={cn("font-display gold-text", big ? "text-5xl" : "text-3xl")}>تحدي الأسئلة الدينية</p>
        <p className="text-xl font-bold text-white/60">بانتظار السؤال…</p>
        <ChatScoreboard scores={state.scores} title="المتصدرون" limit={5} big={big} />
      </div>
    );
  }

  return (
    <div className="space-y-5 text-center">
      {meta ? (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d4af37]/40 bg-[#d4af37]/10 px-4 py-1 text-base font-bold text-[#f5dc9a]">
          {meta.emoji} {meta.name}
        </span>
      ) : null}
      <motion.p key={state.round} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className={cn("font-black leading-snug text-white", big ? "text-[clamp(2rem,6vw,3.6rem)]" : "text-3xl")}>
        {state.question}
      </motion.p>
      <div className="grid gap-3">
        {state.options.map((option, index) => {
          const correct = state.phase === "revealed" && state.answer === index;
          const wrong = state.phase === "revealed" && state.answer !== index;
          const percent = Math.round(((state.votes[index] ?? 0) / total) * 100);
          return (
            <motion.div
              key={`${state.round}-${index}`}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: wrong ? 0.45 : 1, scale: correct ? 1.03 : 1 }}
              className={cn("relative overflow-hidden rounded-2xl border-2 p-3 text-right", correct ? "border-emerald-400 bg-emerald-500/15" : "border-white/15 bg-white/[0.04]")}
            >
              <motion.div className="absolute inset-y-0 right-0 opacity-25" style={{ background: COLORS[index] }} animate={{ width: `${percent}%` }} />
              <div className="relative flex items-center gap-3">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl text-2xl font-black text-[#1a1205]" style={{ background: COLORS[index] }}>
                  {index + 1}
                </span>
                <span className={cn("min-w-0 flex-1 font-black text-white", big ? "text-2xl" : "text-xl")}>{option}</span>
                <span className="text-lg font-bold text-white/70">{state.votes[index] ?? 0}</span>
                {correct ? <span className="text-3xl">✅</span> : null}
              </div>
            </motion.div>
          );
        })}
      </div>
      {state.phase === "voting" ? (
        <div className="flex flex-col items-center gap-2">
          <p className="text-xl font-bold text-white/70">اكتبوا رقم الإجابة 1 أو 2 أو 3 في التعليقات</p>
          {state.endsAt ? <TimerRing remaining={remaining} total={state.duration * 1000} size={big ? 130 : 96} /> : null}
        </div>
      ) : state.winners.length ? (
        <div className="flex flex-wrap justify-center gap-2">
          {state.winners.map((winner) => (
            <span key={winner.uniqueId} className="join-chip join-chip-lg">
              <Avatar id={winner.uniqueId} name={winner.nickname} src={winner.avatar} className="h-9 w-9 text-xs" />
              <VipName name={winner.nickname} ids={[winner.uniqueId]} />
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
