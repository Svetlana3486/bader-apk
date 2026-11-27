"use client";

import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Crown,
  Download,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  UserRoundPlus,
  Users,
  UserX,
  X,
} from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useGame } from "@/lib/store";
import { sound } from "@/lib/sound";
import type { Player } from "@/lib/types";
import { cn } from "@/lib/utils";
import { VipName, vipBox } from "@/components/VipName";
import { vipOf } from "@/lib/vip";

const PAGE = 120;

type Filter = "all" | "ready" | "done" | "excluded" | "tiktok" | "pinned";

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: "all", label: "الكل" },
  { id: "ready", label: "جاهز" },
  { id: "done", label: "لعب دوره" },
  { id: "excluded", label: "مستبعد" },
  { id: "tiktok", label: "TikTok" },
  { id: "pinned", label: "مثبّت" },
];

export function PlayerStatusBadge({ player, selected }: { player: Player; selected: boolean }) {
  if (player.excluded || !player.active) return <span className="status-pill status-paused">مستبعد</span>;
  if (selected) return <span className="status-pill status-done">لعب دوره</span>;
  return <span className="status-pill status-ready">جاهز</span>;
}

export function PlayersPanel({ locked = false, maxHeight = "min(70vh, 720px)" }: { locked?: boolean; maxHeight?: string }) {
  const {
    state,
    activePlayers,
    eligiblePlayers,
    addPlayers,
    removePlayer,
    toggleExcluded,
    togglePin,
    activateAll,
    clearPlayers,
    toast,
    role,
  } = useGame();
  const [value, setValue] = useState("");
  const [username, setUsername] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [limit, setLimit] = useState(PAGE);
  const [adding, setAdding] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Player | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const isAdmin = role === "admin";

  const selectedSet = useMemo(() => new Set(state.selectedThisRound), [state.selectedThisRound]);
  const pinnedCount = state.players.filter((player) => player.pinned).length;

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase().replace(/^@/, "");
    return state.players
      .filter((player) => {
        if (filter === "ready" && (player.excluded || selectedSet.has(player.id))) return false;
        if (filter === "done" && !selectedSet.has(player.id)) return false;
        if (filter === "excluded" && !player.excluded) return false;
        if (filter === "tiktok" && player.source !== "tiktok") return false;
        if (filter === "pinned" && !player.pinned) return false;
        if (!term) return true;
        return (
          player.name.toLowerCase().includes(term) ||
          (player.uniqueId ?? "").toLowerCase().includes(term) ||
          String(player.number) === term
        );
      })
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.number - b.number);
  }, [state.players, search, filter, selectedSet]);

  const handleAdd = async () => {
    if (!value.trim()) {
      sound.error();
      toast("اكتب اسمًا واحدًا على الأقل", "error");
      inputRef.current?.focus();
      return;
    }
    setAdding(true);
    const result = await addPlayers(value, username.trim() || undefined);
    setAdding(false);
    if (result.added > 0) {
      sound.success();
      const parts = [`تمت إضافة ${result.added} مشارك`];
      if (result.duplicates > 0) parts.push(`${result.duplicates} مكرر تم تجاهله`);
      toast(parts.join(" • "));
      setValue("");
      setUsername("");
      inputRef.current?.focus();
    } else if (result.duplicates > 0) {
      sound.error();
      toast("الاسم موجود مسبقًا", "error");
    }
  };

  return (
    <section className="glass-card overflow-hidden rounded-[1.75rem]">
      {/* الرأس */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-4 sm:px-5">
        <div className="flex items-center gap-3">
          <span className="icon-tile icon-tile-cyan">
            <Users className="h-6 w-6" />
          </span>
          <div>
            <h2 className="font-display text-2xl font-bold text-white">المشاركون</h2>
            <p className="text-sm font-semibold text-white/60">
              {state.players.length} مسجّل • {activePlayers.length} في السحب • {eligiblePlayers.length} متبقّي
            </p>
          </div>
        </div>
        {isAdmin ? (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setShowAdd((open) => !open)} className="btn btn-cyan btn-md">
              {showAdd ? <X className="h-5 w-5" /> : <UserRoundPlus className="h-5 w-5" />}
              {showAdd ? "إغلاق" : "إضافة يدويًا"}
            </button>
            <a href="/api/participants/export?format=csv" className="btn btn-ghost btn-md" download>
              <Download className="h-5 w-5" />
              CSV
            </a>
            <a href="/api/participants/export?format=json" className="btn btn-ghost btn-md" download>
              <Download className="h-5 w-5" />
              JSON
            </a>
          </div>
        ) : null}
      </div>

      <div className="space-y-4 p-4 sm:p-5">
        <AnimatePresence initial={false}>
          {showAdd && isAdmin ? (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="rounded-2xl border border-cyan-400/25 bg-cyan-400/[0.05] p-4">
                <label htmlFor="player-names" className="mb-2 block text-base font-bold text-white/80">
                  اسم المشارك (أو عدة أسماء — سطر لكل اسم)
                </label>
                <textarea
                  id="player-names"
                  ref={inputRef}
                  value={value}
                  onChange={(event) => setValue(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      if (!locked) void handleAdd();
                    }
                  }}
                  rows={2}
                  disabled={locked || adding}
                  placeholder={"محمد\nسارة، عبدالله، نورة"}
                  className="field min-h-[96px] resize-none"
                />
                <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto]">
                  <input
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    disabled={locked || adding}
                    dir="ltr"
                    placeholder="@username (اختياري — لاسم واحد)"
                    className="field text-left"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAdd()}
                    disabled={locked || adding || !value.trim()}
                    className="btn btn-gold btn-md"
                  >
                    <Plus className="h-5 w-5" />
                    إضافة
                  </button>
                </div>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* البحث والفلاتر */}
        <div className="flex flex-col gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-white/40" />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setLimit(PAGE);
              }}
              placeholder="ابحث بالاسم أو @المستخدم أو الرقم"
              className="field pr-12"
              aria-label="البحث عن مشارك"
            />
          </div>
          <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setFilter(item.id);
                  setLimit(PAGE);
                }}
                className={cn("filter-pill", filter === item.id && "filter-pill-active")}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {isAdmin && state.players.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={locked}
              onClick={() => {
                activateAll();
                sound.click();
                toast("تمت إعادة تفعيل جميع المشاركين", "info");
              }}
              className="btn btn-ghost btn-sm"
            >
              <RotateCcw className="h-4 w-4" />
              إعادة تفعيل الجميع
            </button>
            <button
              type="button"
              disabled={locked}
              onClick={() => {
                setConfirmClear(true);
                sound.click();
              }}
              className="btn btn-ghost btn-sm text-rose-200 hover:border-rose-400/40"
            >
              <Trash2 className="h-4 w-4" />
              إفراغ القائمة
            </button>
          </div>
        ) : null}

        {/* القائمة */}
        <div className="@container no-scrollbar -mx-1 overflow-y-auto px-1" style={{ maxHeight }}>
          {state.players.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-white/15 bg-white/[0.02] px-5 py-10 text-center">
              <div className="mx-auto mb-3 grid h-16 w-16 place-items-center rounded-full border border-amber-300/30 bg-amber-300/10 text-amber-200">
                <Crown className="h-8 w-8" />
              </div>
              <p className="text-xl font-black text-white">الساحة تنتظر أبطالها</p>
              <p className="mx-auto mt-2 max-w-sm text-base leading-7 text-white/55">
                اربط بث TikTok ليسجّل المشاهدون بكتابة كلمة التسجيل، أو أضف الأسماء يدويًا.
              </p>
            </div>
          ) : visible.length === 0 ? (
            <p className="py-8 text-center text-base text-white/50">لا توجد نتائج مطابقة</p>
          ) : (
            <ul className="grid gap-2.5 @3xl:grid-cols-2">
              {visible.slice(0, limit).map((player) => {
                const selected = selectedSet.has(player.id);
                const box = vipBox(vipOf(player.uniqueId, player.name));
                return (
                  <li
                    key={player.id}
                    className={cn(
                      "participant-card group",
                      player.pinned && "participant-card-pinned",
                      selected && "participant-card-done",
                      player.excluded && "opacity-55",
                      box.className,
                    )}
                    style={box.style}
                  >
                    <div className="relative">
                      <Avatar id={player.id} name={player.name} src={player.avatar} className="h-14 w-14 text-base" />
                      <span className="absolute -bottom-1 -left-1 grid h-6 min-w-6 place-items-center rounded-full border border-white/20 bg-[#15110a] px-1 text-xs font-black text-cyan-200">
                        {player.number}
                      </span>
                    </div>
                    <div className={cn("min-w-0 flex-1", box.className && "vip-text")}>
                      <p className="vip-name-row flex items-center gap-1.5 truncate text-lg font-black text-white">
                        {player.pinned ? <Pin className="h-4 w-4 shrink-0 text-amber-300" /> : null}
                        <VipName name={player.name} ids={[player.uniqueId]} badge={false} className="truncate" />
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm">
                        {box.className ? <span className={cn("vip-badge text-base", vipOf(player.uniqueId, player.name)?.theme === "red" && "vip-red")}>⚡ {vipOf(player.uniqueId, player.name)?.badge}</span> : null}
                        {player.uniqueId ? (
                          <span className="truncate font-semibold text-cyan-200/80" dir="ltr">@{player.uniqueId}</span>
                        ) : (
                          <span className="text-white/40">يدوي</span>
                        )}
                        <PlayerStatusBadge player={player} selected={selected} />
                      </p>
                    </div>
                    {isAdmin ? (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={locked}
                          onClick={() => {
                            togglePin(player.id);
                            sound.click();
                          }}
                          className={cn("row-btn", player.pinned && "text-amber-300")}
                          aria-label={player.pinned ? `إلغاء تثبيت ${player.name}` : `تثبيت ${player.name}`}
                          title={player.pinned ? "إلغاء التثبيت" : "تثبيت"}
                        >
                          {player.pinned ? <PinOff className="h-5 w-5" /> : <Pin className="h-5 w-5" />}
                        </button>
                        <button
                          type="button"
                          disabled={locked}
                          onClick={() => {
                            toggleExcluded(player.id);
                            sound.click();
                            toast(player.excluded ? `تمت إعادة ${player.name} للسحب` : `تم استبعاد ${player.name}`, "info");
                          }}
                          className={cn("row-btn", player.excluded && "text-emerald-300")}
                          aria-label={player.excluded ? `إعادة ${player.name}` : `استبعاد ${player.name}`}
                          title={player.excluded ? "إعادة للسحب" : "استبعاد"}
                        >
                          {player.excluded ? <UserCheck className="h-5 w-5" /> : <UserX className="h-5 w-5" />}
                        </button>
                        <button
                          type="button"
                          disabled={locked}
                          onClick={() => setDeleteTarget(player)}
                          className="row-btn hover:text-rose-300"
                          aria-label={`حذف ${player.name}`}
                          title="حذف"
                        >
                          <Trash2 className="h-5 w-5" />
                        </button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
          {visible.length > limit ? (
            <button type="button" onClick={() => setLimit((current) => current + PAGE)} className="btn btn-ghost btn-md mt-3 w-full">
              عرض المزيد ({visible.length - limit})
            </button>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={confirmClear}
        title="إفراغ قائمة المشاركين؟"
        description={
          pinnedCount > 0
            ? `سيتم حذف المشاركين وتقدّم الجولة. المشاركون المثبّتون (${pinnedCount}) سيبقون.`
            : "سيتم حذف جميع المشاركين وتقدّم الجولة الحالية. لا يمكن التراجع."
        }
        confirmLabel="نعم، أفرغ القائمة"
        onConfirm={() => {
          clearPlayers(pinnedCount > 0);
          sound.error();
          toast("تم إفراغ قائمة المشاركين", "info");
        }}
        onClose={() => setConfirmClear(false)}
      />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`حذف ${deleteTarget?.name ?? ""}؟`}
        description="سيُزال المشارك من القائمة والعجلة. يمكنه التسجيل من جديد إذا كانت إعادة التسجيل مسموحة."
        confirmLabel="حذف"
        onConfirm={() => {
          if (deleteTarget) {
            removePlayer(deleteTarget.id);
            sound.skip();
            toast(`تم حذف ${deleteTarget.name}`, "info");
          }
        }}
        onClose={() => setDeleteTarget(null)}
      />
    </section>
  );
}
