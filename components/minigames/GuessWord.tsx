"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Dices, Eye, EyeOff, Play, Plus, Trash2 } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { VipName } from "@/components/VipName";
import { ChatHint, ChatScoreboard, GameShell, Panel, TimerRing } from "@/components/minigames/shared";
import { fireMiniBurst } from "@/lib/confetti";
import { emojiForCategory, letterName } from "@/lib/minigames/nameGame";
import { NAME_WORDS, WORD_CATEGORIES, type NameWord } from "@/lib/minigames/nameWords";
import { addChatPoint, isRoundOwner, normalizeArabic, randomInt, useChatComments, useCountdown, useMiniGame, useMiniGameView, type ChatScore } from "@/lib/minigames/core";
import { sound } from "@/lib/sound";
import { useGame } from "@/lib/store";
import { cn } from "@/lib/utils";

interface GuessWinner {
  uniqueId: string;
  nickname: string;
  avatar?: string;
  ms: number;
}

interface GuessWordState {
  phase: "idle" | "running" | "won" | "done";
  /** الكلمة المخفية */
  word: string | null;
  letter: string;
  category: string;
  winner: GuessWinner | null;
  duration: number;
  startedAt: number | null;
  endsAt: number | null;
  round: number;
  scores: ChatScore[];
  usedWords: string[];
  /** كلمات المذيع الخاصة */
  customWords: NameWord[];
  /** النوع المختار للكلمة العشوائية */
  pool: string;
}

export const initial = (): GuessWordState => ({
  phase: "idle",
  word: null,
  letter: "",
  category: "",
  winner: null,
  duration: 45,
  startedAt: null,
  endsAt: null,
  round: 0,
  scores: [],
  usedWords: [],
  customWords: [],
  pool: "all",
});

const POINTS = 3;

const stripAl = (value: string) => (value.startsWith("ال") && value.length > 3 ? value.slice(2) : value);
const sameWord = (a: string, b: string) => {
  const x = normalizeArabic(a).replace(/\s+/g, "");
  const y = normalizeArabic(b).replace(/\s+/g, "");
  return !!x && (x === y || stripAl(x) === stripAl(y));
};

/** أول حرف من الكلمة (نتخطى «ال») */
function firstLetter(word: string): string {
  const letters = Array.from(word.replace(/\s+/g, ""));
  const start = word.startsWith("ال") && letters.length > 3 ? 2 : 0;
  return letters[start] ?? letters[0] ?? "";
}

export function GuessWordControl() {
  const { serverNow, toast } = useGame();
  const [game, setGame] = useMiniGame<GuessWordState>("guessword", initial);
  const [wordText, setWordText] = useState("");
  const [wordCategory, setWordCategory] = useState("");
  // الكلمة مخفية حتى عن المذيع، وتبان بس لو ضغط «أظهرها لي» أو خلصت الجولة
  const [showWord, setShowWord] = useState(false);
  const remaining = useCountdown(game.phase === "running" ? game.endsAt : null);

  const bank = useMemo(() => [...game.customWords, ...NAME_WORDS], [game.customWords]);
  const bankCategories = useMemo(() => Array.from(new Set([...game.customWords.map((item) => item.category), ...WORD_CATEGORIES])), [game.customWords]);

  useEffect(() => {
    if (game.phase === "running" && game.endsAt && remaining === 0 && serverNow() >= game.endsAt) {
      setGame((state) => (state.phase === "running" ? { ...state, phase: "done" } : state));
      sound.spinEnd();
    }
  }, [remaining, game.phase, game.endsAt, serverNow, setGame]);

  const startWord = (word: string, category: string) => {
    const cleanWord = word.trim().slice(0, 30);
    const cleanCategory = category.trim().slice(0, 40) || "كلمة";
    if (!cleanWord) return;
    setShowWord(false);
    const now = serverNow();
    setGame((state) => ({
      ...state,
      phase: "running",
      word: cleanWord,
      letter: firstLetter(cleanWord),
      category: cleanCategory,
      winner: null,
      startedAt: now,
      endsAt: now + state.duration * 1000,
      round: state.round + 1,
      usedWords: [...state.usedWords, cleanWord].slice(-1500),
    }));
    sound.reveal();
  };

  const randomWord = () => {
    const inPool = bank.filter((item) => game.pool === "all" || item.category === game.pool);
    const fresh = inPool.filter((item) => !game.usedWords.includes(item.word));
    const list = fresh.length ? fresh : inPool;
    if (!list.length) return toast("ما فيه كلمات بهالنوع", "error");
    const pick = list[randomInt(0, list.length - 1)];
    startWord(pick.word, pick.category);
  };

  const addCustom = (andStart: boolean) => {
    const word = wordText.trim().slice(0, 30);
    const category = wordCategory.trim().slice(0, 40) || "كلمة";
    if (!word) return;
    if (!game.customWords.some((item) => item.word === word && item.category === category)) {
      setGame((state) => ({ ...state, customWords: [{ word, category }, ...state.customWords].slice(0, 500) }));
    }
    setWordText("");
    if (andStart) startWord(word, category);
    else toast(`انضافت «${word}» لكلماتك`);
  };

  // أول واحد يكتب الكلمة صح يفوز
  useChatComments(game.phase === "running" && isRoundOwner(game), (comment) => {
    if (!game.word || !sameWord(comment.comment, game.word)) return;
    setGame((state) => {
      if (state.phase !== "running") return state;
      return {
        ...state,
        phase: "won",
        winner: { uniqueId: comment.uniqueId, nickname: comment.nickname, avatar: comment.avatar, ms: Math.max(0, comment.at - (state.startedAt ?? comment.at)) },
        scores: addChatPoint(state.scores, comment, POINTS),
      };
    });
    sound.win();
  });

  const running = game.phase === "running";

  return (
    <GameShell
      id="guessword"
      onReset={() => setGame((state) => ({ ...initial(), duration: state.duration, customWords: state.customWords, usedWords: state.usedWords, pool: state.pool }))}
      controls={
        <>
          <ChatHint text="كلمة مخفية: يطلع للمشاهدين نوعها وأول حرف منها بس، وأول واحد يكتبها صح في التعليقات ياخذ 3 نقاط." />

          {running && game.word ? (
            <Panel title="الجولة شغالة">
              <div className="rounded-2xl border border-[#d4af37]/30 bg-black/40 p-3 text-center">
                <span className="block text-sm font-bold text-white/50">الكلمة (لك بس)</span>
                <span className={cn("font-display text-4xl", showWord ? "text-[#f5dc9a]" : "select-none text-white/30")}>{showWord ? game.word : "• • • •"}</span>
                <button type="button" onClick={() => setShowWord((value) => !value)} className="btn btn-ghost btn-sm mx-auto mt-2 flex">
                  {showWord ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  {showWord ? "أخفها" : "أظهرها لي"}
                </button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setGame((state) => ({ ...state, phase: "done" }))} className="btn btn-ghost btn-lg">
                  <Eye className="h-5 w-5" />
                  اكشفها
                </button>
                <button type="button" onClick={randomWord} className="btn btn-gold btn-lg">
                  <Dices className="h-5 w-5" />
                  التالية
                </button>
              </div>
            </Panel>
          ) : null}

          <Panel title={`كلماتي (${game.customWords.length})`}>
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                value={wordText}
                onChange={(event) => setWordText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") addCustom(false);
                }}
                placeholder="الكلمة (مثال: فيصل)"
                className="field field-lg"
                aria-label="الكلمة"
              />
              <input
                value={wordCategory}
                onChange={(event) => setWordCategory(event.target.value)}
                list="guess-word-categories"
                placeholder="نوعها (مثال: اسم ولد)"
                className="field field-lg"
                aria-label="نوع الكلمة"
              />
              <datalist id="guess-word-categories">
                {bankCategories.map((category) => (
                  <option key={category} value={category} />
                ))}
              </datalist>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button type="button" disabled={!wordText.trim()} onClick={() => addCustom(true)} className="btn btn-gold btn-lg">
                <Play className="h-5 w-5" />
                ابدأ فيها الحين
              </button>
              <button type="button" disabled={!wordText.trim()} onClick={() => addCustom(false)} className="btn btn-ghost btn-lg">
                <Plus className="h-5 w-5" />
                احفظها بالبنك
              </button>
            </div>
            {game.customWords.length ? (
              <ul className="mt-3 flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
                {game.customWords.map((item) => (
                  <li key={`${item.category}|${item.word}`} className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.05] py-1 pl-1 pr-3 text-sm font-bold text-white">
                    <button type="button" onClick={() => startWord(item.word, item.category)} title="ابدأ فيها">
                      {item.word} <span className="text-white/45">· {item.category}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setGame((state) => ({ ...state, customWords: state.customWords.filter((entry) => !(entry.word === item.word && entry.category === item.category)) }))}
                      className="grid h-6 w-6 place-items-center rounded-full text-white/40 hover:bg-rose-500/20 hover:text-rose-200"
                      aria-label={`احذف ${item.word}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-white/50">اضغط على أي كلمة محفوظة عشان تبدأ فيها. كلماتك تدخل بعد مع الكلمات العشوائية.</p>
            )}
          </Panel>

          <Panel title="كلمة عشوائية من البنك">
            <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
              {["all", ...bankCategories].map((category) => (
                <button key={category} type="button" onClick={() => setGame((state) => ({ ...state, pool: category }))} className={cn("btn btn-sm", game.pool === category ? "btn-gold" : "btn-ghost")}>
                  {category === "all" ? "🎲 كل الأنواع" : `${emojiForCategory(category)} ${category}`}
                  <span className="text-xs opacity-60">{category === "all" ? bank.length : bank.filter((item) => item.category === category).length}</span>
                </button>
              ))}
            </div>
            <div className="toggle-row mt-3">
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
            <button type="button" onClick={randomWord} className="btn btn-gold btn-xl mt-3 w-full">
              <Play className="h-6 w-6" />
              ابدأ بكلمة عشوائية
            </button>
            <p className="mt-2 text-sm text-white/50">البنك فيه {bank.length.toLocaleString("ar")} كلمة، وما تتكرر الكلمة لين تخلص كلمات النوع.</p>
          </Panel>

          <ChatScoreboard scores={game.scores} title="المتصدرون" />
        </>
      }
      display={<GuessWordDisplay state={game} />}
    />
  );
}

export function GuessWordView() {
  const state = useMiniGameView<GuessWordState>("guessword");
  return state ? <GuessWordDisplay state={state} big /> : null;
}

export function GuessWordDisplay({ state, big = false }: { state: GuessWordState; big?: boolean }) {
  const remaining = useCountdown(state.phase === "running" ? state.endsAt : null);

  useEffect(() => {
    if (state.phase === "won") void fireMiniBurst();
  }, [state.phase, state.round]);

  if (state.phase === "idle" || !state.word) {
    return (
      <div className="space-y-4 py-8 text-center">
        <p className="text-5xl">🕵️</p>
        <p className={cn("font-display gold-text", big ? "text-5xl" : "text-3xl")}>خمّن الكلمة</p>
        <p className="text-xl font-bold text-white/60">استعدوا… أول واحد يعرفها يفوز</p>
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
          className="grid h-[clamp(7rem,22vw,12rem)] w-[clamp(7rem,22vw,12rem)] place-items-center rounded-[2rem] border-4 border-[#d4af37] bg-black/50 font-display text-[clamp(5rem,15vw,8.5rem)] leading-none text-[#f5dc9a] shadow-[0_0_50px_rgba(212,175,55,0.45)]"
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
            {state.phase === "running" ? `${state.category} يبدأ بحرف ${letterName(state.letter)} — مين يعرفه؟` : state.phase === "won" ? "🏆 عرفها!" : "⏰ انتهى الوقت! الكلمة كانت:"}
          </p>
        </div>
        {state.phase === "running" && state.endsAt ? <TimerRing remaining={remaining} total={state.duration * 1000} size={big ? 150 : 110} /> : null}
      </div>

      {state.phase !== "running" ? (
        <motion.p key={`w${state.round}`} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="font-display gold-text text-[clamp(3rem,12vw,6.5rem)] leading-tight">
          {state.word}
        </motion.p>
      ) : null}

      {state.phase === "won" && state.winner ? (
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mx-auto flex w-fit items-center gap-3 rounded-full border-2 border-[#d4af37] bg-[#d4af37]/15 py-2 pl-6 pr-2">
          <Avatar id={state.winner.uniqueId} name={state.winner.nickname} src={state.winner.avatar} className="h-16 w-16 text-xl" />
          <div className="text-right">
            <VipName name={state.winner.nickname} ids={[state.winner.uniqueId]} className="block text-[clamp(1.4rem,4vw,2.2rem)] font-black text-white" />
            <p className="text-base font-bold text-[#f5dc9a]">
              +{POINTS} نقاط · في {(state.winner.ms / 1000).toFixed(1)} ثانية ⚡
            </p>
          </div>
        </motion.div>
      ) : null}

      <ChatScoreboard scores={state.scores} title="المتصدرون" limit={5} big={big} />
    </div>
  );
}
