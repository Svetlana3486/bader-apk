"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import {
  CheckCheck,
  Dices,
  Gauge,
  History,
  LibraryBig,
  MonitorPlay,
  Play,
  Radio,
  RotateCcw,
  Target,
  Trophy,
  Users,
  Zap,
} from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { CategoryGrid } from "@/components/CategoryGrid";
import { GameStage, type GameStageHandlers } from "@/components/GameStage";
import { PlayersPanel } from "@/components/PlayersPanel";
import { Wheel } from "@/components/Wheel";
import { LiveStatusBadge } from "@/components/live/LiveStatusBadge";
import { RecentJoins } from "@/components/live/LiveFeeds";
import { Leaderboard } from "@/components/Leaderboard";
import { MusicPlayer } from "@/components/MusicPlayer";
import { sound } from "@/lib/sound";
import { useGame } from "@/lib/store";
import type { CategoryId } from "@/lib/types";
import { useStageEffects } from "@/lib/useStageEffects";
import { cn, pickQuestion } from "@/lib/utils";
import { keywordLabel } from "@/lib/constants";

const SPEED_OPTIONS = [
  { value: 1, label: "هادئ" },
  { value: 2, label: "عادي" },
  { value: 3, label: "سريع" },
];

export default function GamePage() {
  const {
    state,
    stage,
    config,
    live,
    categories,
    resolvedQuestions,
    activePlayers,
    eligiblePlayers,
    updateSettings,
    command,
    toast,
    serverNow,
  } = useGame();
  const [busy, setBusy] = useState(false);

  useStageEffects(stage, true);

  const spinning = stage.phase === "spinning";
  const stageOpen = ["winner", "categories", "question", "result"].includes(stage.phase);
  const winner = stage.winnerId ? state.players.find((player) => player.id === stage.winnerId) ?? null : null;
  const lastWinner = state.lastWinnerId ? state.players.find((player) => player.id === state.lastWinnerId) ?? null : null;
  const selectedCount = activePlayers.filter((player) => state.selectedThisRound.includes(player.id)).length;
  const roundComplete = activePlayers.length > 0 && eligiblePlayers.length === 0;
  const canSpin = activePlayers.length > 0 && !spinning && !busy;
  const keyword = keywordLabel(config.registration.settings.keyword);

  const run = useCallback(
    async (name: string, payload?: unknown) => {
      setBusy(true);
      const result = await command(name, payload);
      setBusy(false);
      return result;
    },
    [command],
  );

  const spin = () => {
    sound.unlock();
    if (!activePlayers.length) {
      sound.error();
      toast("أضف مشاركًا واحدًا على الأقل قبل التدوير", "error");
      return;
    }
    sound.click();
    void run("stage.spin", { speed: state.settings.speed });
  };

  const enabledIds = new Set(categories.filter((category) => category.enabled).map((category) => category.id));

  const showQuestion = (target: CategoryId | "random", bonus = false) => {
    const { question, recycled } = pickQuestion(
      resolvedQuestions,
      target,
      enabledIds,
      state.seenThisRound,
      bonus ? stage.question?.id : undefined,
    );
    if (!question) {
      sound.error();
      toast("لا توجد أسئلة متاحة في هذا القسم", "error");
      return;
    }
    if (recycled && !bonus) toast("استُخدمت كل أسئلة هذا القسم في الجولة — أعدنا السحب", "info");
    void run("stage.question", {
      question: { id: question.id, text: question.text, category: question.category, level: question.level },
      picked: target,
      isBonus: bonus,
    });
  };

  const handlers: GameStageHandlers = {
    onClose: () => {
      sound.click();
      void command("stage.phase", { phase: "idle" });
    },
    onShowCategories: () => {
      sound.click();
      void run("stage.phase", { phase: "categories" });
    },
    onBackToWinner: () => void run("stage.phase", { phase: "winner" }),
    onPickCategory: (target) => showQuestion(target),
    onNextQuestion: () => showQuestion(stage.pickedCategory ?? "random"),
    onAnswer: () => void run("stage.result", { result: "answered" }),
    onRefuse: () => void run("stage.result", { result: "skipped" }),
    onBonus: () => showQuestion(enabledIds.has("challenges") ? "challenges" : "random", true),
    onNewPenalty: () => void run("stage.newPenalty"),
    onRespin: () => void run("stage.respin", { speed: state.settings.speed, winnerId: winner?.id }),
    onExclude: () => {
      void run("stage.excludeWinner").then((ok) => {
        if (ok) toast(`تم استبعاد ${winner?.name ?? "اللاعب"} من العجلة`, "info");
      });
    },
    onNextPlayer: () => {
      sound.click();
      void run("stage.spin", { speed: state.settings.speed });
    },
  };

  return (
    <div className="mx-auto w-full max-w-[1720px] px-3 pb-6 pt-5 sm:px-6 lg:px-8">
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)_380px] 2xl:grid-cols-[360px_minmax(0,1fr)_430px]">
        {/* العمود الأيمن: البث والإحصائيات */}
        <aside className="order-2 space-y-4 xl:sticky xl:top-[calc(var(--header-h)+1.25rem)] xl:order-1">
          <div className="glass-card space-y-3 rounded-[1.5rem] p-4">
            <div className="flex flex-wrap items-center gap-2">
              <LiveStatusBadge live={live} large />
              {live.username ? <span className="truncate text-lg font-black text-white" dir="ltr">@{live.username}</span> : null}
            </div>
            <div className={cn("rounded-2xl border px-4 py-3 text-center", config.registration.open ? "border-[#d4af37]/50 bg-[#d4af37]/10" : "border-white/10 bg-white/[0.03]")}>
              {config.registration.open ? (
                <>
                  <p className="text-sm font-bold text-white/65">للمشاركة اكتب في التعليقات</p>
                  <p className="font-display gold-text mt-1 text-4xl">{keyword}</p>
                </>
              ) : (
                <p className="text-lg font-bold text-white/70">🔒 التسجيل مغلق</p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Link href="/live" className="btn btn-violet btn-md">
                <Radio className="h-5 w-5" />
                التحكم
              </Link>
              <a href="/broadcast" target="_blank" rel="noopener" className="btn btn-live btn-md">
                <MonitorPlay className="h-5 w-5" />
                وضع البث
              </a>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {[
              { icon: Trophy, label: "الجولة", value: state.round },
              { icon: Users, label: "المشاركون", value: state.players.length },
              { icon: CheckCheck, label: "لعبوا", value: `${selectedCount}/${activePlayers.length}` },
              { icon: LibraryBig, label: "الأسئلة", value: resolvedQuestions.length },
            ].map((stat) => (
              <div key={stat.label} className="stat-tile">
                <p className="flex items-center gap-1.5 text-sm font-bold text-white/60">
                  <stat.icon className="h-4 w-4 text-[#d4af37]" />
                  {stat.label}
                </p>
                <p className="mt-1 text-3xl font-black leading-tight text-white">{stat.value}</p>
              </div>
            ))}
          </div>

          {lastWinner && !stageOpen && !spinning ? (
            <div className="glass-card rounded-[1.5rem] p-4">
              <p className="text-sm font-bold text-white/60">آخر اختيار</p>
              <div className="mt-2 flex items-center gap-3">
                <Avatar id={lastWinner.id} name={lastWinner.name} src={lastWinner.avatar} className="h-14 w-14 text-lg" ring />
                <p className="min-w-0 truncate text-xl font-black text-white">{lastWinner.name}</p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  sound.click();
                  void run("stage.phase", { phase: "winner", winnerId: lastWinner.id });
                }}
                className="btn btn-gold btn-md mt-3 w-full"
              >
                <Play className="h-5 w-5" />
                متابعة الدور
              </button>
            </div>
          ) : null}

          <div className="glass-card rounded-[1.5rem] p-4">
            <p className="mb-2 text-base font-bold text-white/70">✨ انضموا الآن</p>
            <RecentJoins />
          </div>

          <MusicPlayer playHere={false} />
          <Leaderboard limit={5} />

          <div className="glass-card hidden rounded-[1.5rem] p-4 xl:block">
            <p className="font-display mb-3 text-2xl text-white">كيف تلعب؟</p>
            <ol className="space-y-2.5">
              {[
                { icon: Radio, text: `اربط البث، والمشاهدون يكتبون «${keyword}»` },
                { icon: Dices, text: "اضغط SPIN والعجلة تختار بعدالة" },
                { icon: Target, text: "اختر نوع التحدي" },
                { icon: Zap, text: "جاوب، ارفض وخذ عقوبة، أو تحدي إضافي" },
              ].map((item, index) => (
                <li key={index} className="flex items-start gap-3 text-base leading-7 text-white/75">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[#d4af37]/40 bg-[#d4af37]/10 font-black text-[#f5dc9a]">
                    {index + 1}
                  </span>
                  <span className="flex-1">{item.text}</span>
                </li>
              ))}
            </ol>
            <Link href="/history" className="btn btn-ghost btn-sm mt-3 w-full">
              <History className="h-4 w-4" />
              سجل الجولات
            </Link>
          </div>
        </aside>

        {/* العمود الأوسط: العجلة */}
        <section className="glass-card neon-frame relative order-1 overflow-hidden rounded-[2rem] px-3 pb-5 pt-5 sm:px-6 sm:pb-7 lg:col-span-2 xl:order-2 xl:col-span-1">
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="status-pill status-ready text-base">
              <span className={cn("h-2.5 w-2.5 rounded-full bg-emerald-400", spinning && "animate-ping")} />
              {spinning ? "العجلة تدور…" : roundComplete ? "الجولة مكتملة" : "جاهزة للتدوير"}
            </span>
            <span className="font-display gold-text text-2xl">عجلة الحظ</span>
          </div>

          <div className="mx-auto mt-5 w-full max-w-[calc(680px*var(--wheel-scale))]">
            <Wheel
              players={activePlayers}
              selectedIds={state.selectedThisRound}
              stage={stage}
              serverNow={serverNow}
              showAvatars={config.wheel.showAvatars}
              sounds
            />
          </div>

          <div className="mt-5 space-y-3">
            <button
              type="button"
              onClick={spin}
              disabled={!canSpin}
              className="btn btn-spin w-full"
            >
              {spinning ? (
                <>
                  <span className="h-6 w-6 animate-spin rounded-full border-[3px] border-black/25 border-t-black" />
                  جاري التدوير…
                </>
              ) : activePlayers.length === 0 ? (
                <>
                  <Users className="h-7 w-7" />
                  بانتظار المشاركين
                </>
              ) : roundComplete ? (
                <>
                  <RotateCcw className="h-7 w-7" />
                  SPIN — جولة جديدة
                </>
              ) : (
                <>
                  <Target className="h-7 w-7" />
                  SPIN THE WHEEL
                </>
              )}
            </button>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-2xl border border-white/10 bg-white/[0.04] p-1" role="group" aria-label="سرعة الدوران">
                <span className="flex items-center gap-1 px-2 text-sm font-bold text-white/55">
                  <Gauge className="h-4 w-4" />
                  السرعة
                </span>
                {SPEED_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => {
                      updateSettings({ speed: option.value });
                      sound.click();
                    }}
                    className={cn(
                      "rounded-xl px-3 py-2 text-sm font-bold transition",
                      state.settings.speed === option.value ? "bg-[#d4af37]/20 text-[#fff1bd] ring-1 ring-[#d4af37]/50" : "text-white/55",
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void run("stage.respin", { speed: state.settings.speed })}
                  disabled={!canSpin || !lastWinner}
                  className="btn btn-ghost btn-sm"
                >
                  <RotateCcw className="h-4 w-4" />
                  إعادة تدوير
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void run("round.new").then((ok) => {
                      if (ok) {
                        sound.success();
                        toast("جولة جديدة — العجلة جاهزة 🎡");
                      }
                    });
                  }}
                  disabled={spinning || busy}
                  className="btn btn-ghost btn-sm"
                >
                  <Zap className="h-4 w-4" />
                  جولة جديدة
                </button>
              </div>
            </div>
            <p className="text-center text-base text-white/55">
              {activePlayers.length === 0
                ? `اكتبوا «${keyword}» في تعليقات البث للمشاركة`
                : roundComplete
                  ? "كل المشاركين لعبوا أدوارهم — الدوران القادم يبدأ جولة جديدة."
                  : `العجلة تختار من ${eligiblePlayers.length} مشاركًا لم يلعبوا بعد.`}
            </p>
          </div>
        </section>

        {/* العمود الأيسر: المشاركون */}
        <div className="order-3 xl:sticky xl:top-[calc(var(--header-h)+1.25rem)]">
          <PlayersPanel locked={spinning} maxHeight="calc(100dvh - 330px)" />
        </div>
      </div>

      {/* التصنيفات */}
      <section className="mt-8">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-display gold-text text-4xl">تصنيفات الأسئلة</h2>
            <p className="mt-1 text-base text-white/60">بعد اختيار اللاعب يختار نوع التحدي من هذه التصنيفات</p>
          </div>
          <Link href="/questions" className="btn btn-ghost btn-md">
            <LibraryBig className="h-5 w-5" />
            إدارة الأسئلة
          </Link>
        </div>
        <CategoryGrid categories={categories} questions={resolvedQuestions} />
      </section>

      <GameStage open={stageOpen} winner={winner} handlers={handlers} busy={busy} />
    </div>
  );
}
