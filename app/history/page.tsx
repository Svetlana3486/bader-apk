"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  CheckCircle2,
  CheckCheck,
  Clock,
  Dices,
  History,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
  Trash2,
  Trophy,
  UserX,
  Users,
  Zap,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { getCategory, LEVELS } from "@/lib/categories";
import { sound } from "@/lib/sound";
import { useGame } from "@/lib/store";
import type { HistoryEntry } from "@/lib/types";
import { avatarGradient, cn, formatDate, formatTime, initials } from "@/lib/utils";

const PAGE_SIZE = 25;

const RESULT_META = {
  answered: {
    label: "تمت الإجابة",
    icon: CheckCircle2,
    className: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300",
  },
  skipped: {
    label: "رفض الإجابة",
    icon: SkipForward,
    className: "border-rose-400/25 bg-rose-400/10 text-rose-300",
  },
  bonus: {
    label: "تحدي إضافي",
    icon: Zap,
    className: "border-gold/25 bg-gold/10 text-gold",
  },
} as const;

export default function HistoryPage() {
  const {
    state,
    activePlayers,
    eligiblePlayers,
    startNewRound,
    resetRounds,
    resetGame,
    clearHistory,
    activateAll,
    toast,
  } = useGame();

  const [roundFilter, setRoundFilter] = useState<number | "all">("all");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const rounds = useMemo(() => {
    const values = new Set<number>(state.history.map((entry) => entry.round));
    values.add(state.round);
    return Array.from(values).sort((a, b) => b - a);
  }, [state.history, state.round]);

  const filtered = useMemo(
    () =>
      roundFilter === "all"
        ? state.history
        : state.history.filter((entry) => entry.round === roundFilter),
    [state.history, roundFilter],
  );

  const selectedCount = activePlayers.filter((player) =>
    state.selectedThisRound.includes(player.id),
  ).length;
  const progress = activePlayers.length ? (selectedCount / activePlayers.length) * 100 : 0;
  const roundComplete = activePlayers.length > 0 && eligiblePlayers.length === 0;

  const topPlayers = useMemo(() => {
    const counts = new Map<string, { name: string; id: string; count: number }>();
    state.history.forEach((entry) => {
      const current = counts.get(entry.playerName);
      if (current) current.count += 1;
      else counts.set(entry.playerName, { name: entry.playerName, id: entry.playerId, count: 1 });
    });
    return Array.from(counts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);
  }, [state.history]);

  return (
    <div className="mx-auto w-full max-w-[1360px] px-4 pb-8 pt-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-gold/20 bg-gold/[0.06] px-3 py-1 text-sm font-bold tracking-widest text-gold/80">
            <History className="h-4 w-4" />
            متابعة اللعبة
          </div>
          <h1 className="font-display mt-3 text-3xl font-bold text-white sm:text-4xl">السجل والجولات</h1>
          <p className="mt-1.5 max-w-xl text-base leading-6 text-white/40">
            شوف من أخذ دوره، مين باقي، وكل الأسئلة اللي انسألت — كل شيء محفوظ على جهازك.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/" className="btn btn-ghost">
            <Play className="h-4 w-4" />
            العودة للعجلة
          </Link>
          <button
            type="button"
            onClick={() => {
              startNewRound();
              sound.success();
              toast("بدأت جولة جديدة — بالتوفيق 🎡");
            }}
            className="btn btn-gold"
          >
            <RotateCcw className="h-4 w-4" />
            جولة جديدة
          </button>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[
          { label: "الجولة الحالية", value: state.round, icon: Trophy, color: "text-gold" },
          { label: "إجابات مسجلة", value: state.stats.answered, icon: CheckCircle2, color: "text-emerald-300" },
          { label: "مرات رفض الإجابة", value: state.stats.skipped, icon: SkipForward, color: "text-rose-300" },
          { label: "دورات العجلة", value: state.stats.totalSpins, icon: Dices, color: "text-violet-300" },
        ].map((stat) => (
          <div key={stat.label} className="panel panel-tight flex items-center gap-3 px-4 py-3.5">
            <span className={cn("grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/[0.03]", stat.color)}>
              <stat.icon className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-white/35">{stat.label}</p>
              <p className="font-display text-xl font-semibold leading-tight text-white">{stat.value}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)]">
        <div className="space-y-5">
          {/* الجولة الحالية */}
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="panel p-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-lg font-semibold text-white">
                    الجولة {state.round}
                  </h2>
                  <span
                    className={cn(
                      "chip",
                      roundComplete
                        ? "border-gold/25 bg-gold/10 text-gold"
                        : "border-emerald-400/20 bg-emerald-400/10 text-emerald-300",
                    )}
                  >
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        roundComplete ? "bg-gold" : "animate-pulse bg-emerald-400",
                      )}
                    />
                    {activePlayers.length === 0
                      ? "لا يوجد لاعبون"
                      : roundComplete
                        ? "مكتملة"
                        : "جارية"}
                  </span>
                </div>
                <p className="mt-1 text-sm font-semibold text-white/35">
                  {selectedCount} أخذوا دورهم • {eligiblePlayers.length} بانتظار الدور
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    resetRounds();
                    sound.click();
                    toast("تمت إعادة بدء الجولة", "info");
                  }}
                  className="btn btn-ghost btn-sm"
                  title="إعادة الجولة الحالية من الصفر"
                >
                  <RotateCcw className="h-4 w-4" />
                  إعادة الجولة
                </button>
                <button
                  type="button"
                  onClick={() => {
                    activateAll();
                    sound.success();
                    toast("تمت إعادة تفعيل جميع اللاعبين");
                  }}
                  className="btn btn-ghost btn-sm"
                >
                  <Users className="h-4 w-4" />
                  تفعيل الجميع
                </button>
              </div>
            </div>

            <div className="mt-4">
              <div className="h-2.5 overflow-hidden rounded-full bg-white/[0.06]">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-l from-[#f6c453] via-[#ff8a4c] to-[#ef233c]"
                  initial={{ width: 0 }}
                  animate={{ width: `${progress}%` }}
                  transition={{ duration: 0.7, ease: "easeOut" }}
                />
              </div>
              <div className="mt-1.5 flex justify-between text-xs font-bold text-white/25">
                <span>{Math.round(progress)}%</span>
                <span>{selectedCount} / {activePlayers.length}</span>
              </div>
            </div>

            {activePlayers.length > 0 ? (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {activePlayers.map((player) => {
                  const done = state.selectedThisRound.includes(player.id);
                  return (
                    <span
                      key={player.id}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm font-bold",
                        done
                          ? "border-gold/25 bg-gold/[0.08] text-gold/90"
                          : "border-white/[0.07] bg-white/[0.025] text-white/45",
                      )}
                    >
                      <span
                        className={cn(
                          "grid h-4 w-4 place-items-center rounded-full bg-gradient-to-br text-[7px] font-black text-white",
                          avatarGradient(player.id),
                        )}
                      >
                        {initials(player.name)}
                      </span>
                      {player.name}
                      {done ? <CheckCheck className="h-2.5 w-2.5" /> : null}
                    </span>
                  );
                })}
              </div>
            ) : (
              <div className="mt-4 rounded-2xl border border-dashed border-white/10 px-4 py-5 text-center">
                <p className="text-xs font-bold text-white/55">ما فيه لاعبون مسجّلون بعد</p>
                <Link href="/" className="mt-2 inline-flex text-sm font-bold text-gold/70 hover:text-gold">
                  أضف أسماء المشاركين
                  <ArrowLeft className="mr-1 h-3 w-3" />
                </Link>
              </div>
            )}
          </motion.section>

          {/* سجل الأسئلة */}
          <section className="panel overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
              <h2 className="flex items-center gap-2 font-display text-base font-semibold text-white">
                <Sparkles className="h-4 w-4 text-gold/70" />
                سجل الأسئلة
                <span className="text-sm font-bold text-white/30">({filtered.length})</span>
              </h2>
              {state.history.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClear(true);
                    sound.click();
                  }}
                  className="flex items-center gap-1 text-sm font-bold text-rose-300/55 transition hover:text-rose-300"
                >
                  <Trash2 className="h-4 w-4" />
                  مسح السجل
                </button>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 border-b border-white/[0.05] px-4 py-3">
              <button
                type="button"
                onClick={() => {
                  setRoundFilter("all");
                  setVisibleCount(PAGE_SIZE);
                }}
                className={cn(
                  "rounded-lg border px-2.5 py-1 text-sm font-bold transition",
                  roundFilter === "all"
                    ? "border-gold/30 bg-gold/10 text-gold"
                    : "border-white/[0.06] bg-white/[0.02] text-white/35 hover:text-white/65",
                )}
              >
                الكل ({state.history.length})
              </button>
              {rounds.map((round) => {
                const count = state.history.filter((entry) => entry.round === round).length;
                return (
                  <button
                    key={round}
                    type="button"
                    onClick={() => {
                      setRoundFilter(round);
                      setVisibleCount(PAGE_SIZE);
                    }}
                    className={cn(
                      "rounded-lg border px-2.5 py-1 text-sm font-bold transition",
                      roundFilter === round
                        ? "border-gold/30 bg-gold/10 text-gold"
                        : "border-white/[0.06] bg-white/[0.02] text-white/35 hover:text-white/65",
                    )}
                  >
                    جولة {round}
                    {count > 0 ? ` (${count})` : ""}
                  </button>
                );
              })}
            </div>

            {filtered.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-white/10 bg-white/[0.03] text-white/20">
                  <Dices className="h-6 w-6" />
                </div>
                <p className="mt-4 text-sm font-bold text-white/60">السجل فاضي</p>
                <p className="mt-1 text-sm text-white/30">
                  ابدأ أول جولة، وأجب على سؤال — وسيظهر هنا مباشرة.
                </p>
                <Link href="/" className="btn btn-gold btn-sm mt-5">
                  <Play className="h-4 w-4" />
                  ابدأ اللعب
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.04]">
                {filtered.slice(0, visibleCount).map((entry) => (
                  <HistoryRow key={entry.id} entry={entry} />
                ))}
              </div>
            )}

            {visibleCount < filtered.length ? (
              <div className="border-t border-white/[0.05] p-4 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setVisibleCount((count) => count + PAGE_SIZE);
                    sound.click();
                  }}
                  className="btn btn-ghost btn-sm"
                >
                  عرض المزيد ({filtered.length - visibleCount})
                </button>
              </div>
            ) : null}
          </section>
        </div>

        <div className="space-y-5">
          {/* حالة اللاعبين */}
          <section className="panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3.5">
              <h2 className="flex items-center gap-2 text-xs font-bold text-white/70">
                <Users className="h-4 w-4 text-violet-300/70" />
                حالة اللاعبين
              </h2>
              <span className="text-sm font-bold text-white/30">{state.players.length}</span>
            </div>
            <div className="no-scrollbar max-h-[330px] space-y-1 overflow-y-auto p-3">
              {state.players.length === 0 ? (
                <p className="px-2 py-8 text-center text-sm text-white/30">لا يوجد لاعبون بعد</p>
              ) : (
                state.players.map((player) => {
                  const done = state.selectedThisRound.includes(player.id);
                  const excluded = player.excluded || !player.active;
                  return (
                    <div
                      key={player.id}
                      className="flex items-center gap-2.5 rounded-xl border border-white/[0.04] bg-white/[0.02] px-2.5 py-2"
                    >
                      <span
                        className={cn(
                          "grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br text-sm font-black text-white",
                          avatarGradient(player.id),
                          excluded && "opacity-40",
                        )}
                      >
                        {initials(player.name)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-base font-bold text-white/75">
                        {player.name}
                      </span>
                      {done ? (
                        <span className="flex items-center gap-1 text-xs font-bold text-gold/75">
                          <CheckCheck className="h-4 w-4" />
                          أخذ دوره
                        </span>
                      ) : excluded ? (
                        <span className="flex items-center gap-1 text-xs font-bold text-rose-300/60">
                          <UserX className="h-4 w-4" />
                          مستبعد
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-xs font-bold text-emerald-300/70">
                          <Clock className="h-4 w-4" />
                          بانتظار
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* الأكثر مشاركة */}
          {topPlayers.length > 0 ? (
            <section className="panel p-4">
              <h2 className="flex items-center gap-2 text-xs font-bold text-white/70">
                <Trophy className="h-4 w-4 text-gold/70" />
                الأكثر مشاركة
              </h2>
              <div className="mt-3 space-y-2">
                {topPlayers.map((player, index) => (
                  <div key={player.name + index} className="flex items-center gap-2.5">
                    <span className="w-4 text-center text-sm font-black text-gold/50">
                      {index + 1}
                    </span>
                    <span
                      className={cn(
                        "grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br text-xs font-black text-white",
                        avatarGradient(player.id || player.name),
                      )}
                    >
                      {initials(player.name)}
                    </span>
                    <span className="flex-1 truncate text-sm font-bold text-white/65">{player.name}</span>
                    <span className="text-sm font-bold text-white/30">{player.count} سؤال</span>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {/* إعادة الضبط */}
          <section className="panel border-rose-500/10 p-4">
            <h2 className="text-xs font-bold text-white/60">إعادة ضبط اللعبة</h2>
            <p className="mt-1 text-sm leading-5 text-white/30">
              يمسح الجولات والسجل والإحصائيات، ويُبقي اللاعبين والأسئلة.
            </p>
            <button
              type="button"
              onClick={() => {
                setConfirmReset(true);
                sound.click();
              }}
              className="btn btn-sm mt-3 w-full border border-rose-500/25 bg-rose-500/10 text-rose-200 hover:bg-rose-500/15"
            >
              <RotateCcw className="h-4 w-4" />
              إعادة ضبط كل شيء
            </button>
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={confirmClear}
        title="مسح سجل الأسئلة؟"
        description="سيتم حذف كل الأسئلة المسجلة وإحصائيات الإجابات، مع الاحتفاظ بتقدّم الجولة الحالية واللاعبين."
        confirmLabel="نعم، امسح السجل"
        onConfirm={() => {
          clearHistory();
          sound.error();
          toast("تم مسح السجل", "info");
        }}
        onClose={() => setConfirmClear(false)}
      />

      <ConfirmDialog
        open={confirmReset}
        title="إعادة ضبط اللعبة بالكامل؟"
        description="سيتم مسح الجولات والسجل والإحصائيات والاختيارات الحالية. اللاعبون والأسئلة ستبقى محفوظة."
        confirmLabel="إعادة الضبط"
        onConfirm={() => {
          resetGame();
          sound.error();
          toast("تمت إعادة ضبط اللعبة", "info");
        }}
        onClose={() => setConfirmReset(false)}
      />
    </div>
  );
}

function HistoryRow({ entry }: { entry: HistoryEntry }) {
  const meta = getCategory(entry.category);
  const level = LEVELS[entry.level];
  const result = RESULT_META[entry.result] ?? RESULT_META.answered;
  const ResultIcon = result.icon;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex gap-3 px-4 py-3.5 transition hover:bg-white/[0.015] sm:px-5"
    >
      <div
        className={cn(
          "mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br text-sm font-black text-white ring-1 ring-white/10",
          avatarGradient(entry.playerId || entry.playerName),
        )}
      >
        {initials(entry.playerName)}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm font-bold text-white/85">{entry.playerName}</span>
          <span
            className="rounded-full border px-1.5 py-0.5 text-xs font-bold"
            style={{
              borderColor: `${meta.from}44`,
              background: `${meta.from}14`,
              color: meta.from,
            }}
          >
            {meta.emoji} {meta.short}
          </span>
          <span
            className="rounded-full border px-1.5 py-0.5 text-xs font-bold"
            style={{
              borderColor: `${level.color}33`,
              color: level.color,
            }}
          >
            {level.short}
          </span>
          <span className={cn("inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-xs font-bold", result.className)}>
            <ResultIcon className="h-2.5 w-2.5" />
            {result.label}
          </span>
          <span className="mr-auto text-xs font-semibold text-white/25">
            جولة {entry.round}
          </span>
        </div>
        <p className="mt-1.5 text-base leading-6 text-white/60">{entry.question}</p>
        <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-white/22">
          <Clock className="h-2.5 w-2.5" />
          {formatDate(entry.at)} • {formatTime(entry.at)}
        </p>
      </div>
    </motion.div>
  );
}
