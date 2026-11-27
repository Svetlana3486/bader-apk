"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { MessageCircle, ScrollText, Sparkles } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { useGame } from "@/lib/store";
import { cn, formatTime } from "@/lib/utils";
import { VipName, vipBox } from "@/components/VipName";

/** آخر التعليقات الواردة من البث مع نتيجة فحص التسجيل */
export function CommentFeed() {
  const { comments } = useGame();
  const [onlyMatched, setOnlyMatched] = useState(false);
  const list = (onlyMatched ? comments.filter((comment) => comment.matched) : comments).slice(-50).reverse();

  return (
    <section className="glass-card rounded-[1.75rem] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-xl font-bold text-white">
          <MessageCircle className="h-6 w-6 text-cyan-300" />
          التعليقات المباشرة
        </h2>
        <button type="button" onClick={() => setOnlyMatched((value) => !value)} className={cn("filter-pill", onlyMatched && "filter-pill-active")}>
          طلبات التسجيل فقط
        </button>
      </div>
      <ul className="no-scrollbar mt-4 max-h-[420px] space-y-2 overflow-y-auto">
        {list.length === 0 ? (
          <li className="py-8 text-center text-base text-white/50">لا توجد تعليقات بعد</li>
        ) : (
          list.map((comment) => (
            <li
              key={comment.id}
              className={cn(
                "flex items-start gap-3 rounded-2xl border px-3 py-2.5",
                comment.outcome === "تم التسجيل ✅"
                  ? "border-emerald-400/35 bg-emerald-500/10"
                  : comment.matched
                    ? "border-amber-300/25 bg-amber-300/[0.06]"
                    : "border-white/[0.06] bg-white/[0.02]",
              )}
            >
              <Avatar id={comment.uniqueId} name={comment.nickname} src={comment.avatar} className="h-10 w-10 text-sm" />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                  <VipName name={comment.nickname} ids={[comment.uniqueId]} className="font-black text-white" />
                  <span className="text-white/45" dir="ltr">@{comment.uniqueId}</span>
                  <span className="text-xs text-white/35">{formatTime(comment.at)}</span>
                </p>
                <p className="mt-0.5 break-words text-base text-white/85">{comment.comment}</p>
              </div>
              {comment.outcome ? (
                <span className="shrink-0 rounded-full bg-black/30 px-2.5 py-1 text-xs font-bold text-white/85">{comment.outcome}</span>
              ) : null}
            </li>
          ))
        )}
      </ul>
    </section>
  );
}

/** أحدث المنضمين — يظهر بشكل حي */
export function RecentJoins({ big = false }: { big?: boolean }) {
  const { recentJoins } = useGame();
  return (
    <div className="flex min-h-[3.5rem] flex-wrap items-center gap-2">
      <AnimatePresence initial={false}>
        {recentJoins.slice(0, big ? 6 : 8).map((player) => (
          <motion.span
            key={player.id}
            layout
            initial={{ opacity: 0, scale: 0.6, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.6 }}
            className={cn("join-chip", big && "join-chip-lg")}
          >
            <Avatar id={player.id} name={player.name} src={player.avatar} className={big ? "h-10 w-10 text-sm" : "h-8 w-8 text-xs"} />
            <VipName name={player.name} ids={[player.uniqueId]} badge={false} className="max-w-[10rem] truncate" />
            <Sparkles className="h-4 w-4 text-amber-300" />
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  );
}

/** سجل الاتصال (Logging) */
export function LogPanel() {
  const { logs } = useGame();
  const ref = useRef<HTMLDivElement | null>(null);
  const [scope, setScope] = useState<"all" | "live">("live");
  const list = (scope === "live" ? logs.filter((line) => ["live", "registration", "avatar"].includes(line.scope)) : logs).slice(-150);

  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [list.length]);

  return (
    <section className="glass-card rounded-[1.75rem] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-xl font-bold text-white">
          <ScrollText className="h-6 w-6 text-violet-300" />
          سجل الاتصال
        </h2>
        <div className="flex gap-2">
          <button type="button" onClick={() => setScope("live")} className={cn("filter-pill", scope === "live" && "filter-pill-active")}>البث</button>
          <button type="button" onClick={() => setScope("all")} className={cn("filter-pill", scope === "all" && "filter-pill-active")}>الكل</button>
        </div>
      </div>
      <div ref={ref} className="log-box mt-4 max-h-[320px] overflow-y-auto" dir="rtl">
        {list.length === 0 ? (
          <p className="py-6 text-center text-white/45">لا توجد سجلات</p>
        ) : (
          list.map((line) => (
            <p key={line.id} className={cn("log-line", line.level === "error" && "text-rose-300", line.level === "warn" && "text-amber-200")}>
              <span className="text-white/35" dir="ltr">{new Date(line.at).toLocaleTimeString("en-GB")}</span>{" "}
              <span className="text-cyan-300/70">[{line.scope}]</span> {line.message}
            </p>
          ))
        )}
      </div>
    </section>
  );
}
