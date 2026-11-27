"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Dices, Play, Square, X } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { VipName } from "@/components/VipName";
import { ChatHint, ChatScoreboard, GameShell, Panel, TimerRing } from "@/components/minigames/shared";
import { fireMiniBurst } from "@/lib/confetti";
import { EASY_LETTERS, NAME_CATEGORIES, NAME_LETTERS, NAME_PRESETS, emojiForCategory, letterName } from "@/lib/minigames/nameGame";
import { addChatPoint, isRoundOwner, normalizeArabic, randomInt, useChatComments, useCountdown, useMiniGame, useMiniGameView, type ChatScore } from "@/lib/minigames/core";
import { sound } from "@/lib/sound";
import { useGame } from "@/lib/store";
import { cn } from "@/lib/utils";

interface NameAnswer {
  uniqueId: string;
  nickname: string;
  avatar?: string;
  word: string;
  points: number;
  rejected?: boolean;
}

interface NameGameState {
  phase: "idle" | "running" | "done";
  letter: string;
  category: string;
  duration: number;
  startedAt: number | null;
  endsAt: number | null;
  round: number;
  answers: NameAnswer[];
  scores: ChatScore[];
  /** التحديات الجاهزة اللي انلعبت (حتى ما تتكرر) */
  usedPresets: string[];
}

export const initial = (): NameGameState => ({
  phase: "idle",
  letter: "م",
  category: "حيوان",
  duration: 45,
  startedAt: null,
  endsAt: null,
  round: 0,
  answers: [],
  scores: [],
  usedPresets: [],
});

/** نقاط حسب الترتيب: الأول 3، الثاني والثالث 2، الباقي 1 */
const pointsFor = (order: number) => (order === 0 ? 3 : order < 3 ? 2 : 1);

/** هل الكلمة تبدأ بالحرف؟ (نتجاهل «ال» التعريف) */
function startsWithLetter(word: string, letter: string): boolean {
  const target = normalizeArabic(letter);
  if (!target || !word) return false;
  if (word.startsWith(target)) return true;
  return word.startsWith("ال") && word.slice(2).startsWith(target);
}

export function NameGameControl() {
  const { serverNow } = useGame();
  const [game, setGame] = useMiniGame<NameGameState>("namegame", initial);
  const [categoryText, setCategoryText] = useState(game.category);
  const remaining = useCountdown(game.phase === "running" ? game.endsAt : null);

  useEffect(() => {
    if (game.phase === "running" && game.endsAt && remaining === 0 && serverNow() >= game.endsAt) {
      setGame((state) => (state.phase === "running" ? { ...state, phase: "done" } : state));
      sound.spinEnd();
    }
  }, [remaining, game.phase, game.endsAt, serverNow, setGame]);

  const start = (letter: string, category: string) => {
    const cleanCategory = category.trim().slice(0, 40);
    if (!cleanCategory || !letter) return;
    const now = serverNow();
    setCategoryText(cleanCategory);
    setGame((state) => ({
      ...state,
      phase: "running",
      letter,
      category: cleanCategory,
      startedAt: now,
      endsAt: now + state.duration * 1000,
      round: state.round + 1,
      answers: [],
      usedPresets: [...state.usedPresets, `${cleanCategory}|${letter}`].slice(-1500),
    }));
    sound.reveal();
  };

  const randomPreset = () => {
    const pool = NAME_PRESETS.filter((preset) => !game.usedPresets.includes(`${preset.category}|${preset.letter}`));
    const list = pool.length ? pool : NAME_PRESETS;
    const preset = list[randomInt(0, list.length - 1)];
    start(preset.letter, preset.category);
  };

  // تعليقات البث: كل مشاهد له جواب واحد بالجولة، والكلمة المكررة ما تنحسب
  useChatComments(game.phase === "running" && isRoundOwner(game), (comment) => {
    const word = normalizeArabic(comment.comment);
    if (word.length < 2 || word.length > 40) return;
    setGame((state) => {
      if (state.phase !== "running") return state;
      if (!startsWithLetter(word, state.letter)) return state;
      if (state.answers.some((answer) => answer.uniqueId === comment.uniqueId)) return state;
      if (state.answers.some((answer) => normalizeArabic(answer.word) === word)) return state;
      const order = state.answers.filter((answer) => !answer.rejected).length;
      const points = pointsFor(order);
      const answer: NameAnswer = { uniqueId: comment.uniqueId, nickname: comment.nickname, avatar: comment.avatar, word: comment.comment.trim().slice(0, 40), points };
      return { ...state, answers: [...state.answers, answer].slice(-300), scores: addChatPoint(state.scores, comment, points) };
    });
    sound.success();
  });

  /** المذيع يرفض جواب غلط (يرجع نقاطه) أو يرجعه */
  const toggleReject = (uniqueId: string) => {
    setGame((state) => {
      const target = state.answers.find((answer) => answer.uniqueId === uniqueId);
      if (!target) return state;
      const delta = target.rejected ? target.points : -target.points;
      const scores = state.scores
        .map((score) => (score.uniqueId === uniqueId ? { ...score, points: Math.max(0, score.points + delta) } : score))
        .sort((a, b) => b.points - a.points);
      return { ...state, scores, answers: state.answers.map((answer) => (answer.uniqueId === uniqueId ? { ...answer, rejected: !answer.rejected } : answer)) };
    });
    sound.click();
  };

  return (
    <GameShell
      id="namegame"
      onReset={() => setGame((state) => ({ ...initial(), duration: state.duration, letter: state.letter, category: state.category }))}
      controls={
        <>
          <ChatHint text="اختار الحرف والنوع والوقت، والمشاهدين يكتبون كلمة تبدأ بالحرف. الأسرع ياخذ نقاط أكثر، والكلمة المكررة ما تنحسب." />

          <Panel title="التحدي">
            <label className="block text-base font-bold text-white/80" htmlFor="name-category">
              النوع (اكتب أي شي أو اختار من تحت)
            </label>
            <input
              id="name-category"
              value={categoryText}
              onChange={(event) => setCategoryText(event.target.value)}
              onBlur={() => setGame((state) => ({ ...state, category: categoryText.trim().slice(0, 40) || state.category }))}
              placeholder="مثال: حيوان، دولة، اسم بنت…"
              className="field field-lg mt-2"
            />
            <div className="mt-2 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
              {NAME_CATEGORIES.map((category) => (
                <button
                  key={category.name}
                  type="button"
                  onClick={() => {
                    setCategoryText(category.name);
                    setGame((state) => ({ ...state, category: category.name }));
                  }}
                  className={cn("btn btn-sm", game.category === category.name ? "btn-gold" : "btn-ghost")}
                >
                  {category.emoji} {category.name}
                </button>
              ))}
            </div>

            <p className="mt-4 text-base font-bold text-white/80">الحرف</p>
            <div className="mt-2 grid grid-cols-7 gap-1.5 sm:grid-cols-9">
              {NAME_LETTERS.map((letter) => (
                <button
                  key={letter}
                  type="button"
                  onClick={() => setGame((state) => ({ ...state, letter }))}
                  className={cn("btn btn-sm px-0 font-display text-xl", game.letter === letter ? "btn-gold" : "btn-ghost")}
                >
                  {letter}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setGame((state) => ({ ...state, letter: EASY_LETTERS[randomInt(0, EASY_LETTERS.length - 1)] }))}
              className="btn btn-ghost btn-sm mt-2"
            >
              <Dices className="h-4 w-4" />
              حرف عشوائي
            </button>

            <div className="toggle-row mt-4">
              <span className="text-base font-bold text-white">الوقت (ثانية)</span>
              <input
                type="number"
                min={10}
                max={300}
                value={game.duration}
                onChange={(event) => setGame((state) => ({ ...state, duration: Math.max(10, Math.min(300, Number(event.target.value) || 45)) }))}
                className="field w-24 text-center text-lg font-bold"
                aria-label="الوقت"
              />
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[20, 30, 45, 60, 90, 120].map((seconds) => (
                <button key={seconds} type="button" onClick={() => setGame((state) => ({ ...state, duration: seconds }))} className={cn("btn btn-sm", game.duration === seconds ? "btn-violet" : "btn-ghost")}>
                  {seconds}ث
                </button>
              ))}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              {game.phase === "running" ? (
                <button type="button" onClick={() => setGame((state) => ({ ...state, phase: "done" }))} className="btn btn-crimson btn-xl col-span-2">
                  <Square className="h-6 w-6" />
                  وقّف الجولة
                </button>
              ) : (
                <>
                  <button type="button" onClick={() => start(game.letter, categoryText || game.category)} disabled={!(categoryText || game.category).trim()} className="btn btn-gold btn-xl">
                    <Play className="h-6 w-6" />
                    ابدأ
                  </button>
                  <button type="button" onClick={randomPreset} className="btn btn-violet btn-xl">
                    <Dices className="h-6 w-6" />
                    تحدي جاهز
                  </button>
                </>
              )}
            </div>
            <p className="mt-2 text-sm text-white/50">
              «تحدي جاهز» يختار نوع وحرف عشوائي من {NAME_PRESETS.length.toLocaleString("ar")} تحدي وما يكررها.
            </p>
          </Panel>

          <Panel title={`الأجوبة (${game.answers.length})`}>
            {game.answers.length === 0 ? (
              <p className="text-base text-white/55">لسا ما فيه أجوبة. اضغط ✕ على أي جواب غلط عشان تشيل نقاطه.</p>
            ) : (
              <ul className="max-h-[26rem] space-y-1.5 overflow-y-auto">
                {game.answers.map((answer, index) => (
                  <li key={answer.uniqueId} className={cn("flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-2", answer.rejected && "opacity-45")}>
                    <span className="w-6 text-center text-sm font-black text-white/50">{index + 1}</span>
                    <Avatar id={answer.uniqueId} name={answer.nickname} src={answer.avatar} className="h-9 w-9 text-xs" />
                    <div className="min-w-0 flex-1">
                      <VipName name={answer.nickname} ids={[answer.uniqueId]} className="block truncate text-sm font-bold text-white/70" />
                      <p className={cn("truncate text-lg font-black text-white", answer.rejected && "line-through")}>{answer.word}</p>
                    </div>
                    <span className="text-lg font-black text-[#f5dc9a]">+{answer.points}</span>
                    <button
                      type="button"
                      onClick={() => toggleReject(answer.uniqueId)}
                      className={cn("btn btn-sm w-11 px-0", answer.rejected ? "btn-ghost" : "btn-crimson")}
                      aria-label={answer.rejected ? "رجّع الجواب" : "ارفض الجواب"}
                      title={answer.rejected ? "رجّع" : "غلط"}
                    >
                      {answer.rejected ? "↩" : <X className="h-4 w-4" />}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <ChatScoreboard scores={game.scores} title="المتصدرون" />
        </>
      }
      display={<NameGameDisplay state={game} />}
    />
  );
}

export function NameGameView() {
  const state = useMiniGameView<NameGameState>("namegame");
  return state ? <NameGameDisplay state={state} big /> : null;
}

export function NameGameDisplay({ state, big = false }: { state: NameGameState; big?: boolean }) {
  const remaining = useCountdown(state.phase === "running" ? state.endsAt : null);
  const accepted = useMemo(() => state.answers.filter((answer) => !answer.rejected), [state.answers]);
  const latest = accepted.slice(-8).reverse();

  useEffect(() => {
    if (state.phase === "done" && accepted.length) void fireMiniBurst();
  }, [state.phase, state.round, accepted.length]);

  if (state.phase === "idle") {
    return (
      <div className="space-y-4 py-8 text-center">
        <p className="text-5xl">🔤🦁🌿🪨</p>
        <p className={cn("font-display gold-text", big ? "text-5xl" : "text-3xl")}>اسم، حيوان، نبات، جماد</p>
        <p className="text-xl font-bold text-white/60">استعدوا… التحدي بيبدأ</p>
        <ChatScoreboard scores={state.scores} title="المتصدرون" limit={5} big={big} />
      </div>
    );
  }

  return (
    <div className="space-y-5 text-center">
      <div className="flex flex-wrap items-center justify-center gap-5">
        <motion.div
          key={`l${state.round}`}
          initial={{ scale: 0.5, rotate: -12, opacity: 0 }}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          className="grid h-[clamp(8rem,24vw,13rem)] w-[clamp(8rem,24vw,13rem)] place-items-center rounded-[2rem] border-4 border-[#d4af37] bg-black/50 font-display text-[clamp(5.5rem,16vw,9rem)] leading-none text-[#f5dc9a] shadow-[0_0_50px_rgba(212,175,55,0.45)]"
        >
          <span className="flex flex-col items-center">
            {state.letter}
            <span className="mt-1 font-sans text-[0.17em] font-black text-white/85">{letterName(state.letter)}</span>
          </span>
        </motion.div>
        <div className="space-y-3">
          <motion.p
            key={`c${state.round}`}
            initial={{ y: 16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            className={cn("rounded-full border-2 border-[#a78bfa]/60 bg-[#7c3aed]/20 px-6 py-2 font-black text-white", big ? "text-4xl" : "text-2xl")}
          >
            {emojiForCategory(state.category)} {state.category}
          </motion.p>
          <p className={cn("font-bold text-white/70", big ? "text-2xl" : "text-lg")}>
            {state.phase === "running" ? `اكتب ${state.category} يبدأ بحرف ${letterName(state.letter)}` : `⏰ انتهى الوقت! ${accepted.length} جواب صح`}
          </p>
        </div>
        {state.phase === "running" && state.endsAt ? <TimerRing remaining={remaining} total={state.duration * 1000} size={big ? 150 : 110} /> : null}
      </div>

      {latest.length ? (
        <ul className="mx-auto grid max-w-3xl gap-2 sm:grid-cols-2">
          <AnimatePresence initial={false}>
            {latest.map((answer) => (
              <motion.li
                key={answer.uniqueId}
                layout
                initial={{ scale: 0.85, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="flex items-center gap-2.5 rounded-2xl border border-[#d4af37]/25 bg-[#d4af37]/[0.06] px-3 py-2"
              >
                <Avatar id={answer.uniqueId} name={answer.nickname} src={answer.avatar} className={big ? "h-11 w-11 text-sm" : "h-9 w-9 text-xs"} />
                <div className="min-w-0 flex-1 text-right">
                  <VipName name={answer.nickname} ids={[answer.uniqueId]} className="block truncate text-sm font-bold text-white/65" />
                  <p className={cn("truncate font-black text-white", big ? "text-2xl" : "text-lg")}>{answer.word}</p>
                </div>
                <span className={cn("font-black text-[#f5dc9a]", big ? "text-2xl" : "text-lg")}>+{answer.points}</span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      ) : state.phase === "running" ? (
        <p className="text-xl font-bold text-white/50">⏳ بانتظار أول جواب…</p>
      ) : null}

      <ChatScoreboard scores={state.scores} title="المتصدرون" limit={5} big={big} />
    </div>
  );
}
