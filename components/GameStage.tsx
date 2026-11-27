"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Dices,
  Gavel,
  Hand,
  RotateCcw,
  Sparkles,
  Target,
  UserX,
  X,
  Zap,
} from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { CategoryIcon } from "@/components/CategoryIcon";
import { ShineName } from "@/components/ShineName";
import { CategoryGrid } from "@/components/CategoryGrid";
import { getCategory, LEVELS } from "@/lib/categories";
import { useGame } from "@/lib/store";
import type { CategoryId, Player } from "@/lib/types";
import { cn } from "@/lib/utils";
import { VipName, vipBox } from "@/components/VipName";
import { vipOf } from "@/lib/vip";

export interface GameStageHandlers {
  onClose: () => void;
  onShowCategories: () => void;
  onBackToWinner: () => void;
  onPickCategory: (category: CategoryId | "random") => void;
  onNextQuestion: () => void;
  onAnswer: () => void;
  onRefuse: () => void;
  onBonus: () => void;
  onNewPenalty: () => void;
  onRespin: () => void;
  onExclude: () => void;
  onNextPlayer: () => void;
}

/** نافذة اللعب للمشرف: اللاعب المختار ← نوع التحدي ← السؤال ← النتيجة */
export function GameStage({ open, winner, handlers, busy }: { open: boolean; winner: Player | null; handlers: GameStageHandlers; busy: boolean }) {
  const { stage, state, resolvedQuestions, activePlayers, eligiblePlayers, categories } = useGame();
  const { onClose } = handlers;

  useEffect(() => {
    if (!open) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handler);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", handler);
    };
  }, [open, onClose]);

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const question = stage.question;
  const categoryMeta = question ? getCategory(question.category) : null;
  const pickedMeta = stage.pickedCategory ? getCategory(stage.pickedCategory) : null;
  const selectedCount = activePlayers.filter((player) => state.selectedThisRound.includes(player.id)).length;
  const progress = activePlayers.length ? (selectedCount / activePlayers.length) * 100 : 0;

  // نعرض النافذة داخل body مباشرة: الشريط العلوي للموقع كان يغطي أعلاها (حيث اسم اللاعب)
  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && winner ? (
        <motion.div
          className="stage-overlay fixed inset-0 z-[90] overflow-y-auto"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          role="dialog"
          aria-modal="true"
          aria-label="شاشة اللعبة"
        >
          <div className="relative flex min-h-full items-start justify-center px-4 pb-10 pt-20 sm:px-8 sm:pb-8 sm:pt-20">
            <button
              type="button"
              onClick={onClose}
              className="icon-btn icon-btn-lg absolute left-4 top-4 z-30 sm:left-6 sm:top-6"
              aria-label="العودة إلى العجلة"
              title="العودة إلى العجلة (Esc)"
            >
              <X className="h-6 w-6" />
            </button>

            <AnimatePresence mode="wait">
              {stage.phase === "winner" ? (
                <motion.div
                  key="winner"
                  initial={{ opacity: 0, scale: 0.9, y: 24 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: -16 }}
                  transition={{ type: "spring", stiffness: 240, damping: 26 }}
                  className="relative my-auto w-full max-w-2xl"
                >
                  <div className="glass-card neon-frame relative overflow-hidden rounded-[2rem] px-5 py-9 text-center sm:px-12 sm:py-12">
                    <p className="text-2xl font-black text-white sm:text-3xl">🎉 تم اختيار اللاعب!</p>

                    <motion.div
                      initial={{ scale: 0, rotate: -18 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{ type: "spring", stiffness: 220, damping: 15, delay: 0.1 }}
                      className="relative mx-auto mt-7 h-36 w-36 sm:h-44 sm:w-44"
                    >
                      <span className="absolute -inset-3 animate-spin-slow rounded-full bg-[conic-gradient(from_0deg,#fff1bd,#d4af37,#6b4c16,#f6c453,#fff1bd)] opacity-80 blur-md" />
                      <Avatar id={winner.id} name={winner.name} src={winner.avatar} className="relative h-full w-full text-5xl ring-4 ring-white/80" />
                    </motion.div>

                    <motion.h1
                      initial={{ opacity: 0, y: 18, filter: "blur(8px)" }}
                      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                      transition={{ delay: 0.2, duration: 0.5 }}
                      className="winner-name font-display mt-6 break-words text-[clamp(2.6rem,10vw,5rem)] font-bold leading-[1.1]"
                    >
                      {vipOf(winner.uniqueId, winner.name) ? <VipName name={winner.name} ids={[winner.uniqueId]} /> : <ShineName name={winner.name} />}
                    </motion.h1>
                    {winner.uniqueId ? (
                      <p className="mt-2 text-lg font-bold text-cyan-200/80" dir="ltr">@{winner.uniqueId}</p>
                    ) : null}

                    <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                      <span className="chip chip-lg">#{winner.number}</span>
                      <span className="chip chip-lg">الجولة {state.round}</span>
                      <span className="chip chip-lg">متبقّي {eligiblePlayers.length} من {activePlayers.length}</span>
                    </div>

                    <div className="mt-8 grid gap-3 sm:grid-cols-2">
                      <button type="button" disabled={busy} onClick={handlers.onShowCategories} className="btn btn-gold btn-xl sm:col-span-2">
                        <Target className="h-6 w-6" />
                        اختر نوع التحدي
                        <ArrowLeft className="h-5 w-5" />
                      </button>
                      <button type="button" disabled={busy} onClick={handlers.onRespin} className="btn btn-ghost btn-lg">
                        <RotateCcw className="h-5 w-5" />
                        إعادة التدوير
                      </button>
                      <button
                        type="button"
                        disabled={busy || winner.excluded}
                        onClick={handlers.onExclude}
                        className="btn btn-ghost btn-lg hover:border-rose-400/40 hover:text-rose-200"
                      >
                        <UserX className="h-5 w-5" />
                        {winner.excluded ? "تم الاستبعاد" : "استبعاد من العجلة"}
                      </button>
                    </div>
                  </div>
                </motion.div>
              ) : null}

              {stage.phase === "categories" ? (
                <motion.div
                  key="categories"
                  initial={{ opacity: 0, y: 24, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -18, scale: 0.98 }}
                  transition={{ type: "spring", stiffness: 260, damping: 28 }}
                  className="relative my-auto w-full max-w-[1800px]"
                >
                  <div className="glass-card relative overflow-hidden rounded-[2rem] p-4 sm:p-8">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      {/* شريط اللاعب المختار — بارز وواضح */}
                      <div className="flex min-w-0 flex-1 items-center gap-4 rounded-[1.75rem] border-2 border-[#d4af37]/70 bg-gradient-to-l from-[#d4af37]/20 via-[#d4af37]/5 to-transparent px-4 py-3 shadow-[0_0_40px_-12px_rgba(212,175,55,0.6)] sm:px-6">
                        <Avatar id={winner.id} name={winner.name} src={winner.avatar} className="h-20 w-20 shrink-0 text-2xl sm:h-24 sm:w-24" ring />
                        <div className="min-w-0">
                          <p className="text-base font-bold text-[#d4af37] sm:text-lg">🎯 الدور على</p>
                          <p className="font-display truncate text-[clamp(2rem,4.5vw,3.4rem)] leading-tight text-white"><VipName name={winner.name} ids={[winner.uniqueId]} /></p>
                          {winner.uniqueId ? <p className="truncate text-base font-bold text-white/55" dir="ltr">@{winner.uniqueId}</p> : null}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <h2 className="font-display text-3xl font-bold text-white sm:text-4xl">اختر نوع التحدي</h2>
                          <p className="mt-1 text-base text-white/60">السؤال عشوائي ولن يتكرر في نفس الجولة.</p>
                        </div>
                        <button type="button" onClick={handlers.onBackToWinner} className="btn btn-ghost btn-md shrink-0">
                          <ArrowRight className="h-5 w-5" />
                          رجوع
                        </button>
                      </div>
                    </div>
                    <div className="mt-5">
                      <CategoryGrid
                        categories={categories}
                        questions={resolvedQuestions}
                        onPick={handlers.onPickCategory}
                        disabled={busy}
                        size="large"
                      />
                    </div>
                  </div>
                </motion.div>
              ) : null}

              {stage.phase === "question" && question && categoryMeta ? (
                <motion.div
                  key="question"
                  initial={{ opacity: 0, y: 24, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -18, scale: 0.98 }}
                  transition={{ type: "spring", stiffness: 260, damping: 28 }}
                  className="relative my-auto w-full max-w-4xl"
                >
                  <div className="glass-card relative overflow-hidden rounded-[2rem] p-4 sm:p-8">
                    <div
                      className="pointer-events-none absolute inset-x-0 top-0 h-56 opacity-70"
                      style={{ background: `radial-gradient(ellipse at top, ${categoryMeta.from}40, transparent 70%)` }}
                    />
                    <div className="relative flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-4">
                        <Avatar id={winner.id} name={winner.name} src={winner.avatar} className="h-24 w-24 text-3xl sm:h-28 sm:w-28" ring />
                        <div className="min-w-0">
                          <p className="text-lg font-bold text-[#d4af37]">الدور على</p>
                          <p className="font-display truncate text-4xl leading-tight text-white sm:text-5xl"><VipName name={winner.name} ids={[winner.uniqueId]} /></p>
                          {winner.uniqueId ? <p className="text-base font-bold text-white/55" dir="ltr">@{winner.uniqueId}</p> : null}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="chip chip-lg text-white"
                          style={{ background: `linear-gradient(135deg, ${categoryMeta.from}44, ${categoryMeta.to}33)`, borderColor: `${categoryMeta.from}77` }}
                        >
                          <CategoryIcon icon={categoryMeta.icon} emoji={categoryMeta.emoji} className="h-8 w-8 text-2xl" />
                          {categoryMeta.name}
                        </span>
                        <span
                          className="chip chip-lg"
                          style={{ borderColor: `${LEVELS[question.level].color}66`, color: LEVELS[question.level].color }}
                        >
                          <Zap className="h-4 w-4" />
                          {LEVELS[question.level].label}
                        </span>
                        {stage.isBonus ? (
                          <span className="chip chip-lg border-amber-300/50 text-amber-200">
                            <Sparkles className="h-4 w-4" /> تحدي إضافي
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <AnimatePresence mode="wait">
                      <motion.div
                        key={question.id}
                        initial={{ opacity: 0, y: 18, filter: "blur(6px)" }}
                        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                        exit={{ opacity: 0, y: -14, filter: "blur(4px)" }}
                        transition={{ duration: 0.3 }}
                        className="relative mt-6 grid min-h-[200px] place-items-center rounded-[1.6rem] border p-6 text-center sm:min-h-[240px] sm:p-10"
                        style={{
                          borderColor: `${categoryMeta.from}55`,
                          background: `linear-gradient(160deg, ${categoryMeta.from}18, rgba(255,255,255,0.02))`,
                          boxShadow: `0 30px 80px -50px ${categoryMeta.glow}, inset 0 0 60px -30px ${categoryMeta.glow}`,
                        }}
                      >
                        <p className="question-text text-white">{question.text}</p>
                      </motion.div>
                    </AnimatePresence>

                    <div className="relative mt-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
                      <button type="button" disabled={busy} onClick={handlers.onAnswer} className="btn btn-gold btn-lg col-span-2 lg:col-span-1">
                        <CheckCircle2 className="h-5 w-5" />
                        تمّت الإجابة
                      </button>
                      <button type="button" disabled={busy} onClick={handlers.onNextQuestion} className="btn btn-violet btn-lg">
                        <Dices className="h-5 w-5" />
                        سؤال جديد
                      </button>
                      <button type="button" disabled={busy} onClick={handlers.onRefuse} className="btn btn-crimson btn-lg">
                        <Hand className="h-5 w-5" />
                        رفض الإجابة
                      </button>
                      <button type="button" disabled={busy} onClick={handlers.onBonus} className="btn btn-cyan btn-lg">
                        <Zap className="h-5 w-5" />
                        تحدي إضافي
                      </button>
                      <button type="button" disabled={busy} onClick={handlers.onNextPlayer} className="btn btn-ghost btn-lg">
                        <ArrowLeft className="h-5 w-5" />
                        اللاعب التالي
                      </button>
                    </div>
                    {pickedMeta && pickedMeta.id === "random" ? (
                      <p className="mt-4 text-center text-sm text-white/50">🎲 سؤال عشوائي من جميع الأقسام</p>
                    ) : null}
                  </div>
                </motion.div>
              ) : null}

              {stage.phase === "result" ? (
                <motion.div
                  key="result"
                  initial={{ opacity: 0, y: 24, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -18, scale: 0.98 }}
                  transition={{ type: "spring", stiffness: 260, damping: 28 }}
                  className="relative my-auto w-full max-w-2xl"
                >
                  <div className="glass-card relative overflow-hidden rounded-[2rem] p-6 text-center sm:p-10">
                    <motion.div
                      initial={{ scale: 0, rotate: -12 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{ type: "spring", stiffness: 260, damping: 16 }}
                      className={cn(
                        "mx-auto grid h-20 w-20 place-items-center rounded-full border-2 text-4xl",
                        stage.result === "skipped"
                          ? "border-rose-400/50 bg-rose-500/15"
                          : "border-emerald-400/50 bg-emerald-500/15",
                      )}
                    >
                      {stage.result === "skipped" ? "🙅" : "🏆"}
                    </motion.div>
                    <h2 className="font-display mt-4 text-3xl font-bold text-white sm:text-4xl">
                      {stage.result === "skipped" ? `${winner.name} رفض الإجابة` : `أحسنت يا ${winner.name}!`}
                    </h2>

                    {stage.result === "skipped" && stage.penalty ? (
                      <div className="mt-6 rounded-3xl border border-rose-400/40 bg-gradient-to-b from-rose-500/15 to-transparent p-5">
                        <p className="flex items-center justify-center gap-2 text-lg font-black text-rose-200">
                          <Gavel className="h-5 w-5" /> العقوبة
                        </p>
                        <p className="mt-3 text-2xl font-black leading-relaxed text-white sm:text-3xl">{stage.penalty}</p>
                        <button type="button" disabled={busy} onClick={handlers.onNewPenalty} className="btn btn-ghost btn-md mt-4">
                          <Dices className="h-5 w-5" />
                          عقوبة أخرى
                        </button>
                      </div>
                    ) : stage.result === "skipped" ? (
                      <p className="mt-3 text-lg text-white/60">لا بأس… بعض الأسئلة تحتاج جرأة أكبر 😅</p>
                    ) : (
                      <p className="mt-3 text-lg text-white/60">تم تسجيل الإجابة في سجل الجولات ✅</p>
                    )}

                    {question ? (
                      <p className="mt-6 rounded-2xl border border-white/10 bg-black/25 p-4 text-right text-base leading-8 text-white/70">
                        {question.text}
                      </p>
                    ) : null}

                    <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                      <div className="flex items-center justify-between text-base font-bold">
                        <span className="text-white/70">تقدّم الجولة {state.round}</span>
                        <span className="text-cyan-200">{selectedCount} / {activePlayers.length}</span>
                      </div>
                      <div className="mt-3 h-3 overflow-hidden rounded-full bg-white/10">
                        <motion.div
                          className="h-full rounded-full bg-gradient-to-l from-amber-200 via-amber-400 to-amber-700"
                          initial={{ width: 0 }}
                          animate={{ width: `${progress}%` }}
                          transition={{ duration: 0.6 }}
                        />
                      </div>
                    </div>

                    <div className="mt-6 grid gap-3 sm:grid-cols-2">
                      <button type="button" disabled={busy} onClick={handlers.onNextPlayer} className="btn btn-gold btn-xl sm:col-span-2">
                        <Dices className="h-6 w-6" />
                        اللاعب التالي
                        <ArrowLeft className="h-5 w-5" />
                      </button>
                      <button type="button" disabled={busy} onClick={handlers.onBonus} className="btn btn-cyan btn-lg">
                        <Zap className="h-5 w-5" />
                        تحدي إضافي
                      </button>
                      <button type="button" onClick={onClose} className="btn btn-ghost btn-lg">
                        العودة للعجلة
                      </button>
                    </div>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
