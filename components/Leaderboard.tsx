"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Crown, Gift, Heart, MessageCircle, RotateCcw, Share2, Trophy } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useGame } from "@/lib/store";
import type { LeaderboardEntry } from "@/lib/types";
import { cn } from "@/lib/utils";
import { VipName, vipBox } from "@/components/VipName";

type Sort = "score" | "comments" | "likes" | "diamonds";

const SORTS: Array<{ id: Sort; label: string }> = [
  { id: "score", label: "الأكثر تفاعلًا" },
  { id: "comments", label: "التعليقات" },
  { id: "likes", label: "اللايكات" },
  { id: "diamonds", label: "الداعمين" },
];

const MEDALS = ["🥇", "🥈", "🥉"];

function compact(value: number) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}K`;
  return String(value);
}

function Stat({ icon, value, className }: { icon: React.ReactNode; value: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      {icon}
      {compact(value)}
    </span>
  );
}

/** لوحة المتصدرين — أكثر المشاهدين تفاعلًا مع البث */
export function Leaderboard({ variant = "panel", limit = 10 }: { variant?: "panel" | "broadcast"; limit?: number }) {
  const { leaderboard, command, toast, role } = useGame();
  const [sort, setSort] = useState<Sort>("score");
  const [confirm, setConfirm] = useState(false);
  const broadcast = variant === "broadcast";

  const list: LeaderboardEntry[] = [...leaderboard.entries]
    .sort((a, b) => b[sort] - a[sort] || b.score - a.score)
    .filter((entry) => entry[sort] > 0)
    .slice(0, limit);

  return (
    <section className={cn("glass-card rounded-[1.75rem]", broadcast ? "p-4" : "p-4 sm:p-5")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={cn("flex items-center gap-2 font-display text-white", broadcast ? "text-3xl" : "text-2xl")}>
          <Trophy className={cn("text-[#d4af37]", broadcast ? "h-8 w-8" : "h-7 w-7")} />
          المتصدرون
        </h2>
        {!broadcast ? (
          <span className="text-sm font-bold text-white/55">{leaderboard.totalViewers} مشاهد متفاعل</span>
        ) : null}
      </div>

      {!broadcast ? (
        <div className="no-scrollbar -mx-1 mt-3 flex gap-2 overflow-x-auto px-1">
          {SORTS.map((item) => (
            <button key={item.id} type="button" onClick={() => setSort(item.id)} className={cn("filter-pill", sort === item.id && "filter-pill-active")}>
              {item.label}
            </button>
          ))}
        </div>
      ) : null}

      <ol className="mt-3 space-y-2">
        {list.length === 0 ? (
          <li className="py-6 text-center text-base text-white/55">يظهر هنا أكثر المشاهدين تفاعلًا أثناء البث 🔥</li>
        ) : (
          <AnimatePresence initial={false}>
            {list.map((entry, index) => (
              <motion.li
                key={entry.uniqueId}
                layout
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                className={cn(
                  "flex items-center gap-3 rounded-2xl border px-3",
                  broadcast ? "py-2" : "py-2.5",
                  index === 0 ? "border-[#d4af37]/60 bg-[#d4af37]/[0.12]" : "border-white/[0.08] bg-white/[0.03]",
                )}
              >
                <span className={cn("w-8 shrink-0 text-center font-black", index < 3 ? "text-2xl" : "text-lg text-[#d4af37]")}>
                  {MEDALS[index] ?? index + 1}
                </span>
                <span className="relative">
                  <Avatar id={entry.uniqueId} name={entry.nickname} src={entry.avatar} className={broadcast ? "h-12 w-12 text-sm" : "h-11 w-11 text-sm"} />
                  {index === 0 ? <Crown className="absolute -top-3 left-1/2 h-5 w-5 -translate-x-1/2 text-[#f6c453]" /> : null}
                </span>
                <span className="min-w-0 flex-1">
                  <VipName name={entry.nickname} ids={[entry.uniqueId]} className={cn("block truncate font-black text-white", broadcast ? "text-lg" : "text-base")} />
                  <span className="flex flex-wrap gap-x-3 text-xs font-bold text-white/60">
                    <Stat icon={<MessageCircle className="h-3.5 w-3.5" />} value={entry.comments} />
                    <Stat icon={<Heart className="h-3.5 w-3.5 text-rose-400" />} value={entry.likes} />
                    {entry.diamonds ? <Stat icon={<Gift className="h-3.5 w-3.5 text-[#f6c453]" />} value={entry.diamonds} /> : null}
                    {entry.shares ? <Stat icon={<Share2 className="h-3.5 w-3.5" />} value={entry.shares} /> : null}
                  </span>
                </span>
                <span className={cn("shrink-0 font-black text-[#f5dc9a]", broadcast ? "text-xl" : "text-lg")}>
                  {compact(entry[sort])}
                </span>
              </motion.li>
            ))}
          </AnimatePresence>
        )}
      </ol>

      {!broadcast ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs leading-5 text-white/45">النقاط: تعليق = 1، كل 10 لايكات = 1، الماسة = 2، مشاركة أو متابعة = 5</p>
          {role === "admin" ? (
            <button type="button" onClick={() => setConfirm(true)} className="btn btn-ghost btn-sm">
              <RotateCcw className="h-4 w-4" />
              تصفير اللوحة
            </button>
          ) : null}
        </div>
      ) : null}

      <ConfirmDialog
        open={confirm}
        title="تصفير لوحة المتصدرين؟"
        description="سيتم مسح نقاط كل المشاهدين والبدء من الصفر."
        confirmLabel="تصفير"
        onConfirm={() => void command("leaderboard.reset").then((ok) => ok && toast("تم تصفير لوحة المتصدرين", "info"))}
        onClose={() => setConfirm(false)}
      />
    </section>
  );
}
