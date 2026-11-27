"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Play, RotateCcw, Users } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { Panel } from "@/components/minigames/shared";
import { Stage3D, type StageOptions } from "@/lib/three/engine";
import { normalizeArabic } from "@/lib/minigames/core";
import type { LiveComment } from "@/lib/types";
import { cn } from "@/lib/utils";
import { VipName, vipBox } from "@/components/VipName";

/** مرجع يحمل آخر قيمة — حلقة الرسم تقرأ منه بدون إعادة بناء المشهد */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  ref.current = value;
  return ref;
}

/** لوحة الرسم الثلاثي الأبعاد: setup تُستدعى مرة وحدة وترجّع دالة تنظيف اختيارية */
export function ThreeView({ setup, options }: { setup: (stage: Stage3D) => (() => void) | void; options?: StageOptions }) {
  const host = useRef<HTMLDivElement | null>(null);
  const setupRef = useLatest(setup);
  useEffect(() => {
    if (!host.current) return;
    let stage: Stage3D;
    try {
      stage = new Stage3D(host.current, options);
    } catch {
      host.current.innerHTML = '<p style="padding:2rem;color:#fff;text-align:center">المتصفح ما يدعم الرسم الثلاثي الأبعاد (WebGL)</p>';
      return;
    }
    const cleanup = setupRef.current(stage);
    return () => {
      cleanup?.();
      stage.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div ref={host} className="absolute inset-0" />;
}

/** إطار العرض: لوحة 3D وفوقها طبقة معلومات (HUD) */
export function Frame3D({ big, hud, children }: { big?: boolean; hud?: ReactNode; children: ReactNode }) {
  return (
    <div className={cn("relative w-full overflow-hidden rounded-[1.5rem] border border-[#d4af37]/25 bg-black", big ? "h-[min(78vh,56vw)] min-h-[320px]" : "aspect-video")}>
      {children}
      <div className="pointer-events-none absolute inset-0 flex flex-col p-3 sm:p-4">{hud}</div>
    </div>
  );
}

export function HudPill({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("rounded-full bg-black/65 px-3 py-1.5 text-sm font-black text-white backdrop-blur-sm sm:text-base", className)}>{children}</span>;
}

export function HudBanner({ children, big }: { children: ReactNode; big?: boolean }) {
  return (
    <div className="mx-auto mt-auto max-w-[92%] rounded-2xl border border-[#d4af37]/40 bg-black/70 px-4 py-2 text-center">
      <p className={cn("font-black text-white", big ? "text-[clamp(1.2rem,3vw,2rem)]" : "text-base sm:text-lg")}>{children}</p>
    </div>
  );
}

export function HudBar({ value, max, color, label }: { value: number; max: number; color: string; label?: string }) {
  const percent = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  return (
    <div className="w-full">
      {label ? <p dir="rtl" className="mb-1 text-xs font-bold text-white/80 sm:text-sm">{label}</p> : null}
      <div className="h-3 overflow-hidden rounded-full border border-white/20 bg-black/60 sm:h-4">
        <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${percent}%`, background: color }} />
      </div>
    </div>
  );
}

/** لاعب مسجل في لعبة */
export interface Joiner {
  id: string;
  name: string;
  avatar?: string;
}

export function joinerFrom(comment: { uniqueId: string; nickname: string; avatar?: string }): Joiner {
  return { id: comment.uniqueId, name: comment.nickname || comment.uniqueId, avatar: comment.avatar };
}

/** هل التعليق رقم الدخول؟ («5» أو «٥» أو «5 5») */
export function isJoinComment(text: string, keyword = "5"): boolean {
  const target = normalizeArabic(keyword);
  const tokens = normalizeArabic(text).split(" ").filter(Boolean);
  return tokens.length > 0 && tokens.length <= 3 && tokens.every((token) => token === target);
}

/** يطابق التعليق مع خيارات (كل خيار له كلمات) — يرجّع رقم الخيار أو null */
export function matchChoice(text: string, choices: string[][]): number | null {
  const tokens = normalizeArabic(text).split(" ").filter(Boolean).slice(0, 4);
  if (!tokens.length) return null;
  for (let index = 0; index < choices.length; index += 1) {
    const words = choices[index].map((word) => normalizeArabic(word));
    if (tokens.some((token) => words.includes(token) || words.includes(token.replace(/^ال/, "")))) return index;
  }
  return null;
}

/** مؤقت يشتغل فقط في الصفحة المالكة للجولة */
export function useOwnerTick(active: boolean, ms: number, tick: () => void) {
  const tickRef = useLatest(tick);
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => tickRef.current(), ms);
    return () => clearInterval(timer);
  }, [active, ms, tickRef]);
}

/** لوحة المشاركين + أزرار البدء وإعادة التعيين */
export function LobbyPanel({
  players,
  keyword = "5",
  joinOpen,
  onStart,
  startLabel,
  startDisabled,
  onClear,
  extra,
}: {
  players: Joiner[];
  keyword?: string;
  joinOpen: boolean;
  onStart: () => void;
  startLabel: string;
  startDisabled?: boolean;
  onClear?: () => void;
  extra?: ReactNode;
}) {
  return (
    <Panel title="التحكم">
      <button type="button" onClick={onStart} disabled={startDisabled} className="btn btn-gold btn-xl w-full">
        <Play className="h-6 w-6" />
        {startLabel}
      </button>
      {extra}
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-base font-bold text-white/80">
          <Users className="h-5 w-5 text-[#d4af37]" />
          {players.length} مشارك {joinOpen ? `— اكتبوا «${keyword}» للدخول` : ""}
        </span>
        {onClear ? (
          <button type="button" onClick={onClear} className="btn btn-ghost btn-md" disabled={!players.length}>
            <RotateCcw className="h-4 w-4" />
            إفراغ
          </button>
        ) : null}
      </div>
      {players.length ? (
        <div className="mt-2 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
          {players.slice(0, 80).map((player) => (
            <span key={player.id} className="join-chip">
              <Avatar id={player.id} name={player.name} src={player.avatar} className="h-6 w-6 text-[9px]" />
              {player.name}
            </span>
          ))}
        </div>
      ) : null}
    </Panel>
  );
}

/** لوحة نتائج بسيطة */
export function ScoreList({ title, rows }: { title: string; rows: Array<Joiner & { value: string | number }> }) {
  if (!rows.length) return null;
  return (
    <Panel title={title}>
      <ol className="space-y-1.5">
        {rows.slice(0, 10).map((row, index) => (
          <li key={row.id} className="flex items-center gap-2 rounded-xl bg-white/[0.04] px-2 py-1.5">
            <span className="w-6 text-center font-black text-[#f5dc9a]">{index + 1}</span>
            <Avatar id={row.id} name={row.name} src={row.avatar} className="h-8 w-8 text-xs" />
            <VipName name={row.name} ids={[row.id]} className="min-w-0 flex-1 truncate font-bold text-white" />
            <span className="font-black text-white/80">{row.value}</span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

export type { LiveComment };
