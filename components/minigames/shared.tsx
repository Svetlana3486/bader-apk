"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Eye, EyeOff, MonitorPlay, Plus, RotateCcw, Trash2, UserPlus, Users, X } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { MINI_GAME_MAP, uid, type ChatScore, type GamePlayer } from "@/lib/minigames/core";
import { sound } from "@/lib/sound";
import { useGame } from "@/lib/store";
import type { MiniGameId } from "@/lib/types";
import { cn } from "@/lib/utils";
import { VipName, vipBox } from "@/components/VipName";

/** إطار صفحة اللعبة للمشرف: العنوان + عرض في البث + إعادة ضبط + المعاينة */
export function GameShell({
  id,
  onReset,
  controls,
  display,
  afterDisplay,
  displayFirst = false,
}: {
  id: MiniGameId;
  onReset: () => void;
  controls: ReactNode;
  display: ReactNode;
  /** محتوى يطلع تحت العرض في الجوال، وفي آخر عمود التحكم في الكمبيوتر */
  afterDisplay?: ReactNode;
  /** في الجوال: العرض أول شي ثم afterDisplay ثم التحكم */
  displayFirst?: boolean;
}) {
  const { minigames, command, toast } = useGame();
  const meta = MINI_GAME_MAP[id];
  const onAir = minigames.active === id;
  const [confirm, setConfirm] = useState(false);

  return (
    <div className="mx-auto w-full max-w-[1600px] px-3 pb-8 pt-5 sm:px-6 lg:px-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/games" className="icon-btn icon-btn-lg shrink-0" aria-label="رجوع للألعاب">
            <ArrowRight className="h-6 w-6" />
          </Link>
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl text-4xl" style={{ background: `linear-gradient(135deg, ${meta.from}, ${meta.to})` }}>
            {meta.emoji}
          </span>
          <div className="min-w-0">
            <h1 className="font-display gold-text truncate text-[clamp(1.8rem,6vw,3rem)] leading-tight">{meta.name}</h1>
            <p className="truncate text-base text-white/60">{meta.tagline}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              void command("games.activate", { id: onAir ? null : id }).then((ok) => {
                if (ok) toast(onAir ? "رجعت شاشة البث للعجلة" : "اللعبة الآن على شاشة البث 📺", "info");
              });
              sound.click();
            }}
            className={cn("btn btn-lg", onAir ? "btn-crimson" : "btn-gold")}
          >
            {onAir ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            {onAir ? "إخفاء من البث" : "اعرض في البث"}
          </button>
          <a href="/broadcast" target="_blank" rel="noopener" className="btn btn-live btn-lg">
            <MonitorPlay className="h-5 w-5" />
            شاشة البث
          </a>
          <button type="button" onClick={() => setConfirm(true)} className="btn btn-ghost btn-lg">
            <RotateCcw className="h-5 w-5" />
            لعبة جديدة
          </button>
        </div>
      </div>

      {onAir ? (
        <p className="mb-4 rounded-2xl border border-emerald-400/40 bg-emerald-500/10 px-4 py-2 text-center text-base font-bold text-emerald-200">
          📺 هذه اللعبة معروضة الآن في شاشة البث للمشاهدين
        </p>
      ) : null}

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <div className={cn("space-y-4", displayFirst && "order-3 xl:order-none")}>
          {controls}
          {afterDisplay ? <div className="hidden xl:block">{afterDisplay}</div> : null}
        </div>
        {afterDisplay ? <div className="order-2 xl:hidden">{afterDisplay}</div> : null}
        <div className={cn("glass-card neon-frame overflow-hidden rounded-[2rem] p-3 sm:p-5", displayFirst && "order-1 xl:order-none")}>
          <p className="mb-3 text-sm font-bold text-white/50">معاينة شاشة البث</p>
          {display}
        </div>
      </div>

      <ConfirmDialog
        open={confirm}
        title="بدء لعبة جديدة؟"
        description="سيتم تصفير النقاط والجولة الحالية لهذه اللعبة."
        confirmLabel="لعبة جديدة"
        tone="gold"
        onConfirm={() => {
          onReset();
          sound.success();
        }}
        onClose={() => setConfirm(false)}
      />
    </div>
  );
}

export function Panel({ title, icon, children, action }: { title: string; icon?: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="glass-card rounded-[1.75rem] p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-2xl text-white">
          {icon}
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** تعديل لاعبي اللعبة: إضافة بالاسم، حذف بالضغط، أو استيراد مشاركي العجلة */
export function PlayerEditor<T extends GamePlayer>({
  players,
  onChange,
  make,
}: {
  players: T[];
  onChange: (players: T[]) => void;
  make: (player: GamePlayer) => T;
}) {
  const { state, toast } = useGame();
  const [name, setName] = useState("");

  const add = () => {
    const names = name
      .split(/[\n,،]+/)
      .map((item) => item.trim().slice(0, 30))
      .filter(Boolean);
    if (!names.length) return;
    const existing = new Set(players.map((player) => player.name));
    const fresh = names.filter((item) => !existing.has(item)).map((item) => make({ id: uid(), name: item }));
    onChange([...players, ...fresh]);
    setName("");
    sound.click();
  };

  const importParticipants = () => {
    const existing = new Set(players.map((player) => player.uniqueId ?? player.name));
    const fresh = state.players
      .filter((player) => !player.excluded && !existing.has(player.uniqueId ?? player.name))
      .map((player) => make({ id: uid(), name: player.name, avatar: player.avatar, uniqueId: player.uniqueId }));
    if (!fresh.length) {
      toast("لا يوجد مشاركون جدد للاستيراد", "info");
      return;
    }
    onChange([...players, ...fresh]);
    toast(`تم استيراد ${fresh.length} لاعب`);
  };

  return (
    <Panel
      title={`اللاعبون (${players.length})`}
      icon={<Users className="h-6 w-6 text-[#d4af37]" />}
      action={
        <button type="button" onClick={importParticipants} className="btn btn-ghost btn-sm">
          <UserPlus className="h-4 w-4" />
          استيراد المشاركين
        </button>
      }
    >
      <div className="flex gap-2">
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") add();
          }}
          placeholder="اسم اللاعب (أو عدة أسماء بفاصلة)"
          className="field field-lg"
          aria-label="اسم اللاعب"
        />
        <button type="button" onClick={add} disabled={!name.trim()} className="btn btn-gold btn-lg shrink-0">
          <Plus className="h-5 w-5" />
          إضافة
        </button>
      </div>
      <ul className="mt-3 flex flex-wrap gap-2">
        {players.length === 0 ? <li className="text-sm text-white/50">أضف لاعبين للبدء</li> : null}
        {players.map((player) => (
          <li key={player.id}>
            <button
              type="button"
              onClick={() => onChange(players.filter((item) => item.id !== player.id))}
              className="group inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.05] py-1 pl-3 pr-1 text-base font-bold text-white transition hover:border-rose-400/50 hover:bg-rose-500/10"
              title="اضغط للحذف"
            >
              <Avatar id={player.id} name={player.name} src={player.avatar} className="h-8 w-8 text-xs" />
              {player.name}
              <X className="h-4 w-4 text-white/40 group-hover:text-rose-300" />
            </button>
          </li>
        ))}
      </ul>
      {players.length ? (
        <button type="button" onClick={() => onChange([])} className="btn btn-ghost btn-sm mt-3 text-rose-200">
          <Trash2 className="h-4 w-4" />
          حذف الكل
        </button>
      ) : null}
    </Panel>
  );
}

/** أفضل لاعبي التعليقات */
export function ChatScoreboard({ scores, title = "النقاط", limit = 8, big = false }: { scores: ChatScore[]; title?: string; limit?: number; big?: boolean }) {
  if (!scores.length) return null;
  return (
    <div className="rounded-3xl border border-[#d4af37]/30 bg-black/35 p-3">
      <p className={cn("mb-2 font-display text-[#f5dc9a]", big ? "text-2xl" : "text-xl")}>🏆 {title}</p>
      <ol className="space-y-1.5">
        {scores.slice(0, limit).map((score, index) => (
          <li key={score.uniqueId} className="flex items-center gap-2.5">
            <span className="w-7 text-center text-lg font-black text-[#d4af37]">{["🥇", "🥈", "🥉"][index] ?? index + 1}</span>
            <Avatar id={score.uniqueId} name={score.nickname} src={score.avatar} className={big ? "h-11 w-11 text-sm" : "h-9 w-9 text-xs"} />
            <VipName name={score.nickname} ids={[score.uniqueId]} className={cn("min-w-0 flex-1 truncate font-bold text-white", big ? "text-xl" : "text-base")} />
            <span className={cn("font-black text-[#f5dc9a]", big ? "text-2xl" : "text-lg")}>{score.points}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** مؤقت دائري كبير */
export function TimerRing({ remaining, total, size = 140 }: { remaining: number; total: number; size?: number }) {
  const seconds = Math.ceil(remaining / 1000);
  const ratio = total > 0 ? Math.max(0, Math.min(1, remaining / total)) : 0;
  const radius = size / 2 - 8;
  const circumference = 2 * Math.PI * radius;
  const danger = seconds <= 5;
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="8" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={danger ? "#ef4444" : "#d4af37"}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - ratio)}
          style={{ transition: "stroke-dashoffset 0.2s linear" }}
        />
      </svg>
      <span className={cn("absolute font-black", danger ? "text-rose-300" : "text-white")} style={{ fontSize: size * 0.32 }}>
        {seconds}
      </span>
    </div>
  );
}

/** تنبيه: اللعبة تعتمد على تعليقات البث */
export function ChatHint({ text }: { text: string }) {
  const { live } = useGame();
  return (
    <div className={cn("rounded-2xl border px-4 py-3 text-base leading-7", live.status === "connected" ? "border-emerald-400/40 bg-emerald-500/10 text-emerald-100" : "border-amber-300/40 bg-amber-300/10 text-amber-100")}>
      {live.status === "connected" ? "✅ متصل بالبث — " : "⚠️ غير متصل بالبث (يمكنك التجربة بالتعليق التجريبي من صفحة LIVE) — "}
      {text}
    </div>
  );
}
