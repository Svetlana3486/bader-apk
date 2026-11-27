"use client";

import { useEffect } from "react";
import { motion } from "framer-motion";
import { Eye, Play } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { ChatHint, ChatScoreboard, GameShell, Panel, TimerRing } from "@/components/minigames/shared";
import { fireMiniBurst } from "@/lib/confetti";
import { POEMS, PROVERBS, type Proverb } from "@/lib/minigames/content";
import { addChatPoint, normalizeArabic, randomInt, useChatComments, isRoundOwner, useCountdown, useMiniGame, useMiniGameView, type ChatScore } from "@/lib/minigames/core";
import { sound } from "@/lib/sound";
import { useGame } from "@/lib/store";
import { cn } from "@/lib/utils";

interface ProverbState {
  index: number | null;
  start: string | null;
  /** بداية الشطر الثاني (لعبة الشعر) — تظهر قبل الفراغ */
  mid?: string | null;
  /** تُرسل للشاشة فقط بعد الفوز أو الكشف */
  end: string | null;
  phase: "idle" | "running" | "won" | "revealed";
  endsAt: number | null;
  duration: number;
  winner: { uniqueId: string; nickname: string; avatar?: string } | null;
  scores: ChatScore[];
  used: number[];
  round: number;
  /** إظهار الإجابة للمشرف أثناء الجولة */
  showAnswer?: boolean;
}

export const initial = (): ProverbState => ({
  index: null,
  start: null,
  end: null,
  phase: "idle",
  endsAt: null,
  duration: 45,
  winner: null,
  scores: [],
  used: [],
  round: 0,
});

/** هل التعليق يكمل المثل؟ (يقبل اختلافات بسيطة في الكتابة) */
export function matchesProverbEnd(comment: string, end: string): boolean {
  // نتجاهل «ال» فقط (حذف «و» يجعل «من جد» تطابق «وجد»)
  const text = ` ${normalizeArabic(comment).replace(/(^|\s)ال/g, "$1")} `;
  const target = normalizeArabic(end).replace(/(^|\s)ال/g, "$1");
  if (!target.trim()) return false;
  if (text.includes(` ${target.trim()} `)) return true;
  const targetTokens = target.split(" ").filter((token) => token.length > 1);
  if (!targetTokens.length) return false;
  const words = new Set(text.split(" "));
  const hits = targetTokens.filter((token) => words.has(token)).length;
  return hits / targetTokens.length >= 0.75;
}

/** إعدادات لعبتي الإكمال: «كمّل المثل» و«كمّل البيت» */
interface CompletionConfig {
  id: "proverb" | "poetry";
  items: Proverb[];
  emoji: string;
  title: string;
  hint: string;
  nextLabel: string;
  callToAction: string;
}

const PROVERB_CONFIG: CompletionConfig = {
  id: "proverb",
  items: PROVERBS,
  emoji: "📜",
  title: "كمّل المثل",
  hint: "يظهر بداية المثل، وأول مشاهد يكتب بقيته صح في التعليقات يأخذ نقطة.",
  nextLabel: "مثل جديد",
  callToAction: "كمّلوا المثل في التعليقات",
};

const POETRY_CONFIG: CompletionConfig = {
  id: "poetry",
  items: POEMS,
  emoji: "🪶",
  title: "كمّل البيت",
  hint: "يظهر بيت شعر ناقص آخر كلمة أو كلمتين، وأول مشاهد يكمله صح في التعليقات يأخذ نقطة.",
  nextLabel: "بيت جديد",
  callToAction: "كمّلوا البيت في التعليقات",
};

export function ProverbControl() {
  return <CompletionControl config={PROVERB_CONFIG} />;
}

export function PoetryControl() {
  return <CompletionControl config={POETRY_CONFIG} />;
}

function CompletionControl({ config }: { config: CompletionConfig }) {
  const { serverNow } = useGame();
  const items = config.items;
  const [game, setGame, reset] = useMiniGame<ProverbState>(config.id, initial);
  const remaining = useCountdown(game.phase === "running" ? game.endsAt : null);
  const proverb = game.index !== null ? items[game.index] ?? null : null;

  const next = () => {
    const pool = items.map((_, index) => index).filter((index) => !game.used.includes(index));
    const list = pool.length ? pool : items.map((_, index) => index);
    const index = list[randomInt(0, list.length - 1)];
    setGame((state) => ({
      ...state,
      index,
      start: items[index].start,
      mid: items[index].mid ?? null,
      end: null,
      phase: "running",
      winner: null,
      endsAt: serverNow() + state.duration * 1000,
      used: pool.length ? [...state.used, index] : [index],
      round: state.round + 1,
    }));
    sound.reveal();
  };

  const reveal = () => {
    if (!proverb) return;
    setGame((state) => ({ ...state, phase: state.phase === "won" ? "won" : "revealed", end: proverb.end }));
    sound.skip();
  };

  useEffect(() => {
    if (game.phase === "running" && game.endsAt && remaining === 0 && serverNow() >= game.endsAt && isRoundOwner(game)) reveal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining, game.phase]);

  useChatComments(game.phase === "running" && isRoundOwner(game), (comment) => {
    if (!proverb || ![proverb.end, ...(proverb.alts ?? [])].some((end) => matchesProverbEnd(comment.comment, end))) return;
    setGame((state) =>
      state.phase === "running"
        ? {
            ...state,
            phase: "won",
            end: proverb.end,
            winner: { uniqueId: comment.uniqueId, nickname: comment.nickname, avatar: comment.avatar },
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
          <ChatHint text={config.hint} />
          <Panel title="التحكم">
            <div className="toggle-row">
              <span className="text-base font-bold text-white">المدة (ثانية)</span>
              <input
                type="number"
                min={10}
                max={180}
                value={game.duration}
                onChange={(event) => setGame((state) => ({ ...state, duration: Math.max(10, Math.min(180, Number(event.target.value) || 45)) }))}
                className="field w-24 text-center text-lg font-bold"
                aria-label="المدة"
              />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" onClick={next} className="btn btn-gold btn-xl">
                <Play className="h-6 w-6" />
                {game.round ? config.nextLabel : "ابدأ"}
              </button>
              <button type="button" onClick={reveal} disabled={game.phase !== "running"} className="btn btn-violet btn-xl">
                <Eye className="h-6 w-6" />
                اكشف
              </button>
            </div>
            {proverb && game.showAnswer && game.phase === "running" ? (
              <p className="mt-3 rounded-xl bg-white/[0.04] px-3 py-2 text-base text-white/75">
                الإجابة (لك فقط): <b className="text-[#f5dc9a]">{proverb.end}</b>
              </p>
            ) : null}
          </Panel>
          <ChatScoreboard scores={game.scores} />
        </>
      }
      display={<ProverbDisplay state={game} config={config} />}
    />
  );
}

export function ProverbView() {
  const state = useMiniGameView<ProverbState>("proverb");
  return state ? <ProverbDisplay state={state} config={PROVERB_CONFIG} big /> : null;
}

export function PoetryView() {
  const state = useMiniGameView<ProverbState>("poetry");
  return state ? <ProverbDisplay state={state} config={POETRY_CONFIG} big /> : null;
}

function ProverbDisplay({ state, config, big = false }: { state: ProverbState; config: CompletionConfig; big?: boolean }) {
  const remaining = useCountdown(state.phase === "running" ? state.endsAt : null);
  useEffect(() => {
    if (state.phase === "won") void fireMiniBurst();
  }, [state.phase, state.round]);

  if (state.phase === "idle" || !state.start) return <p className="py-10 text-center text-2xl font-bold text-white/60">{config.emoji} {config.title} — بانتظار البداية</p>;

  return (
    <div className="space-y-5 text-center">
      <motion.p key={state.round} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className={cn("font-display leading-snug text-white", state.mid != null ? (big ? "text-[clamp(1.9rem,5vw,3.4rem)] leading-[1.6]" : "text-3xl leading-[1.6]") : big ? "text-[clamp(2.4rem,7vw,4.5rem)]" : "text-4xl")}>
        {state.start}
        {state.mid !== undefined && state.mid !== null ? (
          <>
            {/* البيت: الصدر في سطر والعجز في سطر */}
            <span className="my-1 block text-[0.6em] text-[#d4af37]/70">✦</span>
            {state.mid}
          </>
        ) : null}{" "}
        {state.end ? (
          <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="gold-text">
            {state.end}
          </motion.span>
        ) : (
          <span className="text-[#d4af37]">…؟</span>
        )}
      </motion.p>
      {state.phase === "running" ? (
        <div className="flex flex-col items-center gap-2">
          <p className="text-xl font-bold text-white/70">{config.callToAction}</p>
          {state.endsAt ? <TimerRing remaining={remaining} total={state.duration * 1000} size={big ? 140 : 100} /> : null}
        </div>
      ) : null}
      {state.phase === "won" && state.winner ? (
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mx-auto flex w-fit items-center gap-3 rounded-full border-2 border-[#d4af37] bg-[#d4af37]/15 py-2 pl-6 pr-2">
          <Avatar id={state.winner.uniqueId} name={state.winner.nickname} src={state.winner.avatar} className="h-16 w-16 text-xl" />
          <p className="text-[clamp(1.4rem,4vw,2.2rem)] font-black text-white">🏆 {state.winner.nickname}</p>
        </motion.div>
      ) : null}
      {state.phase === "revealed" ? <p className="text-2xl font-black text-white/70">⏰ ما أحد عرفها!</p> : null}
      <ChatScoreboard scores={state.scores} title="المتصدرون" limit={5} big={big} />
    </div>
  );
}
