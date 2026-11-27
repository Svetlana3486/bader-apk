"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  Dices,
  Disc3,
  Download,
  Gavel,
  History,
  Image as ImageIcon,
  LayoutDashboard,
  LibraryBig,
  LogOut,
  Music2,
  Plus,
  Radio,
  RotateCcw,
  Save,
  Settings2,
  ShieldCheck,
  Trash2,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { CategoryIcon } from "@/components/CategoryIcon";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PlayersPanel } from "@/components/PlayersPanel";
import { VipBannerPanel } from "@/components/VipBannerPanel";
import { GamesSettings } from "@/components/minigames/GamesSettings";
import { LiveConnectPanel } from "@/components/live/LiveConnectPanel";
import { LogPanel } from "@/components/live/LiveFeeds";
import { LIVE_STATUS_TEXT } from "@/components/live/LiveStatusBadge";
import { RegistrationSettingsPanel, Toggle } from "@/components/live/RegistrationSettingsPanel";
import { CATEGORIES, getCategory } from "@/lib/categories";
import { sound } from "@/lib/sound";
import { SOUND_EFFECTS } from "@/lib/storage";
import { useGame } from "@/lib/store";
import type { CategoryId } from "@/lib/types";
import { cn, formatDate, formatTime } from "@/lib/utils";

const TABS = [
  { id: "overview", label: "نظرة عامة", icon: LayoutDashboard },
  { id: "branding", label: "الشعار والعجلة", icon: ImageIcon },
  { id: "live", label: "البث المباشر", icon: Radio },
  { id: "participants", label: "المشاركون", icon: Users },
  { id: "registration", label: "التسجيل", icon: Settings2 },
  { id: "questions", label: "الأسئلة والتصنيفات", icon: LibraryBig },
  { id: "penalties", label: "العقوبات", icon: Gavel },
  { id: "games", label: "الألعاب", icon: Dices },
  { id: "wheel", label: "الروليت", icon: Disc3 },
  { id: "sounds", label: "الأصوات", icon: Music2 },
  { id: "history", label: "سجل الجولات", icon: History },
  { id: "stats", label: "الإحصائيات", icon: BarChart3 },
  { id: "security", label: "الأمان", icon: ShieldCheck },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default function AdminPage() {
  const [tab, setTab] = useState<TabId>("overview");

  useEffect(() => {
    const hash = window.location.hash.slice(1) as TabId;
    if (TABS.some((item) => item.id === hash)) setTab(hash);
  }, []);

  useEffect(() => {
    document.querySelector(".tab-pill-active")?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [tab]);

  const select = (id: TabId) => {
    setTab(id);
    sound.click();
    window.history.replaceState(null, "", `#${id}`);
  };

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 pb-8 pt-6 sm:px-6 lg:px-8">
      <span className="inline-flex items-center gap-2 rounded-full border border-violet-400/30 bg-violet-500/10 px-4 py-1.5 text-sm font-black tracking-wider text-violet-200">
        <ShieldCheck className="h-4 w-4" />
        ADMIN
      </span>
      <h1 className="font-display neon-title mt-3 text-[clamp(2rem,7vw,3.2rem)] font-bold text-white">Admin Control Panel</h1>
      <p className="mt-1 text-lg text-white/60">تحكم كامل في البث، المشاركين، الأسئلة، الروليت، الأصوات والسجل.</p>

      <div className="no-scrollbar sticky top-[var(--header-h)] z-20 -mx-4 mt-5 flex gap-2 overflow-x-auto bg-[#050403]/80 px-4 py-3 backdrop-blur-xl sm:mx-0 sm:rounded-2xl">
        {TABS.map((item) => (
          <button key={item.id} type="button" onClick={() => select(item.id)} className={cn("tab-pill", tab === item.id && "tab-pill-active")}>
            <item.icon className="h-5 w-5" />
            {item.label}
          </button>
        ))}
      </div>

      <div className="mt-5">
        {tab === "overview" ? <Overview onSelect={select} /> : null}
        {tab === "branding" ? <BrandingPanel /> : null}
        {tab === "live" ? (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-2">
            <LiveConnectPanel />
            <LogPanel />
          </div>
        ) : null}
        {tab === "participants" ? <PlayersPanel /> : null}
        {tab === "registration" ? (
          <div className="mx-auto max-w-3xl">
            <RegistrationSettingsPanel />
          </div>
        ) : null}
        {tab === "questions" ? <CategoriesEditor /> : null}
        {tab === "penalties" ? <PenaltiesEditor /> : null}
        {tab === "games" ? (
          <Card title="إعدادات الألعاب" icon={<Dices className="h-6 w-6" />}>
            <p className="mb-4 text-base leading-7 text-white/65">
              عدّل وقت كل لعبة، واختر إذا تبي تشوف الإجابة أثناء الجولة أو تخليها مخفية لين ينتهي الوقت. التعديلات تنحفظ فورًا وتطبّق من الجولة الجاية.
            </p>
            <GamesSettings />
          </Card>
        ) : null}
        {tab === "wheel" ? <WheelSettingsPanel /> : null}
        {tab === "sounds" ? <SoundsPanel /> : null}
        {tab === "history" ? <RecentRounds /> : null}
        {tab === "stats" ? <ParticipantStats /> : null}
        {tab === "security" ? <SecurityPanel /> : null}
      </div>
    </div>
  );
}

function Card({ title, icon, children, action }: { title: string; icon: React.ReactNode; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="glass-card rounded-[1.75rem] p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-3 font-display text-2xl font-bold text-white">
          <span className="icon-tile icon-tile-violet">{icon}</span>
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Overview({ onSelect }: { onSelect: (id: TabId) => void }) {
  const { state, live, config, resolvedQuestions, activePlayers } = useGame();
  const tiktok = state.players.filter((player) => player.source === "tiktok").length;
  const excluded = state.players.filter((player) => player.excluded).length;
  const tiles = [
    { label: "حالة البث", value: LIVE_STATUS_TEXT[live.status], tab: "live" as TabId },
    { label: "المشاركون", value: state.players.length, tab: "participants" as TabId },
    { label: "من TikTok", value: tiktok, tab: "participants" as TabId },
    { label: "في السحب", value: activePlayers.length, tab: "wheel" as TabId },
    { label: "مستبعدون", value: excluded, tab: "participants" as TabId },
    { label: "التسجيل", value: config.registration.open ? "مفتوح" : "مغلق", tab: "registration" as TabId },
    { label: "الجولة", value: state.round, tab: "history" as TabId },
    { label: "مرات التدوير", value: state.stats.totalSpins, tab: "stats" as TabId },
    { label: "إجابات", value: state.stats.answered, tab: "stats" as TabId },
    { label: "رفض", value: state.stats.skipped, tab: "stats" as TabId },
    { label: "الأسئلة", value: resolvedQuestions.length, tab: "questions" as TabId },
    { label: "تعليقات البث", value: live.commentCount, tab: "live" as TabId },
  ];
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {tiles.map((tile) => (
          <button key={tile.label} type="button" onClick={() => onSelect(tile.tab)} className="stat-tile text-right transition hover:border-cyan-300/40">
            <span className="block text-sm font-bold text-white/60">{tile.label}</span>
            <span className="mt-1 block text-2xl font-black text-white">{tile.value}</span>
          </button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/" className="btn btn-gold btn-lg">🎡 شاشة اللعبة</Link>
        <Link href="/live" className="btn btn-live btn-lg">📡 مركز TikTok LIVE</Link>
        <a href="/broadcast" target="_blank" rel="noopener" className="btn btn-cyan btn-lg">📺 وضع البث</a>
        <Link href="/questions" className="btn btn-violet btn-lg">📚 بنك الأسئلة</Link>
      </div>
      <RecentRounds limit={8} />
    </div>
  );
}

function CategoriesEditor() {
  const { state, command, toast, resolvedQuestions } = useGame();
  const [drafts, setDrafts] = useState<Record<string, { name: string; emoji: string; description: string }>>({});

  const counts = useMemo(
    () =>
      resolvedQuestions.reduce<Record<string, number>>((acc, question) => {
        acc[question.category] = (acc[question.category] ?? 0) + 1;
        return acc;
      }, {}),
    [resolvedQuestions],
  );

  const bankCategories = state.categories;

  const save = async (id: CategoryId) => {
    const draft = drafts[id];
    if (!draft) return;
    const ok = await command("categories.update", { id, patch: draft });
    if (ok) {
      toast("تم حفظ التصنيف");
      setDrafts((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
    }
  };

  return (
    <Card
      title="التصنيفات"
      icon={<LibraryBig className="h-6 w-6" />}
      action={
        <div className="flex gap-2">
          <Link href="/questions" className="btn btn-violet btn-md">إدارة الأسئلة</Link>
          <button
            type="button"
            className="btn btn-ghost btn-md"
            onClick={() => void command("categories.reset").then((ok) => ok && toast("تمت استعادة التصنيفات الأصلية", "info"))}
          >
            <RotateCcw className="h-5 w-5" />
            استعادة الأصل
          </button>
        </div>
      }
    >
      <div className="grid gap-3 lg:grid-cols-2">
        {CATEGORIES.map((base) => {
          const override = bankCategories[base.id];
          const enabled = override?.enabled !== false;
          const draft = drafts[base.id] ?? {
            name: override?.name || base.name,
            emoji: override?.emoji || base.emoji,
            description: override?.description || base.description,
          };
          const dirty = Boolean(drafts[base.id]);
          return (
            <div key={base.id} className={cn("rounded-2xl border p-4", enabled ? "border-white/12 bg-white/[0.03]" : "border-white/5 opacity-60")}>
              <div className="flex items-center gap-3">
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-3xl" style={{ background: `linear-gradient(135deg, ${base.from}, ${base.to})` }}>
                  <CategoryIcon icon={draft.emoji === base.emoji ? base.icon : ""} emoji={draft.emoji} className="h-11 w-11 text-3xl" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-lg font-black text-white">{draft.name}</p>
                  <p className="text-sm text-white/55">{counts[base.id] ?? 0} سؤال</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={`تفعيل ${base.name}`}
                  onClick={() => void command("categories.update", { id: base.id, patch: { enabled: !enabled } })}
                  className={cn("switch", enabled && "switch-on")}
                >
                  <span className="switch-thumb" />
                </button>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-[5rem_1fr]">
                <input
                  value={draft.emoji}
                  maxLength={8}
                  onChange={(event) => setDrafts((current) => ({ ...current, [base.id]: { ...draft, emoji: event.target.value } }))}
                  className="field text-center text-xl"
                  aria-label="الأيقونة"
                />
                <input
                  value={draft.name}
                  maxLength={40}
                  onChange={(event) => setDrafts((current) => ({ ...current, [base.id]: { ...draft, name: event.target.value } }))}
                  className="field"
                  aria-label="اسم التصنيف"
                />
              </div>
              <input
                value={draft.description}
                maxLength={120}
                onChange={(event) => setDrafts((current) => ({ ...current, [base.id]: { ...draft, description: event.target.value } }))}
                className="field mt-2"
                aria-label="وصف التصنيف"
              />
              {dirty ? (
                <button type="button" onClick={() => void save(base.id)} className="btn btn-gold btn-sm mt-3">
                  <Save className="h-4 w-4" />
                  حفظ
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function PenaltiesEditor() {
  const { state, command, toast } = useGame();
  const penalties = state.penalties;
  const [text, setText] = useState("");

  const update = (payload: Record<string, unknown>) => command("penalties.update", payload);

  return (
    <Card title="نظام العقوبات" icon={<Gavel className="h-6 w-6" />}>
      <Toggle
        checked={penalties.enabled}
        onChange={(value) => void update({ enabled: value })}
        label="تفعيل العقوبات عند رفض الإجابة"
        hint="عند الضغط على «رفض الإجابة» تظهر عقوبة عشوائية على الشاشة وفي وضع البث"
      />
      <div className="mt-4 flex gap-2">
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={200}
          placeholder="أضف عقوبة جديدة…"
          className="field"
          onKeyDown={(event) => {
            if (event.key === "Enter" && text.trim()) {
              void update({ list: [...penalties.list, text.trim()] }).then((ok) => ok && setText(""));
            }
          }}
        />
        <button
          type="button"
          disabled={!text.trim()}
          onClick={() => void update({ list: [...penalties.list, text.trim()] }).then((ok) => ok && setText(""))}
          className="btn btn-gold btn-md"
        >
          <Plus className="h-5 w-5" />
          إضافة
        </button>
      </div>
      <ul className="mt-4 space-y-2">
        {penalties.list.map((item, index) => (
          <li key={`${item}-${index}`} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <span className="text-base font-black text-rose-300">{index + 1}</span>
            <span className="flex-1 text-base text-white/90">{item}</span>
            <button
              type="button"
              onClick={() => void update({ list: penalties.list.filter((_, i) => i !== index) })}
              className="row-btn hover:text-rose-300"
              aria-label="حذف العقوبة"
            >
              <Trash2 className="h-5 w-5" />
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => void update({ reset: true }).then((ok) => ok && toast("تمت استعادة العقوبات الافتراضية", "info"))}
        className="btn btn-ghost btn-md mt-4"
      >
        <RotateCcw className="h-5 w-5" />
        استعادة العقوبات الافتراضية
      </button>
    </Card>
  );
}

function WheelSettingsPanel() {
  const { config, command, state, updateSettings, toast, activePlayers } = useGame();
  const [confirm, setConfirm] = useState<null | "rounds" | "game">(null);
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="إعدادات الروليت" icon={<Disc3 className="h-6 w-6" />}>
        <div className="space-y-3">
          <Toggle
            checked={config.wheel.removeAfterPick}
            onChange={(value) => void command("wheel.update", { removeAfterPick: value })}
            label="استبعاد اللاعب تلقائيًا بعد اختياره"
            hint="يُزال من العجلة فور اختياره (يمكن إعادته من قائمة المشاركين)"
          />
          <Toggle
            checked={config.wheel.showAvatars}
            onChange={(value) => void command("wheel.update", { showAvatars: value })}
            label="عرض صور المشاركين على العجلة"
            hint="تظهر الصور على العجلة عندما يكون العدد 30 أو أقل (وتظهر دائمًا في القوائم وشاشة الفائز)"
          />
          <div className="toggle-row">
            <span className="text-base font-bold text-white">سرعة الدوران (لهذا الجهاز)</span>
            <div className="flex gap-1">
              {[
                { value: 1, label: "هادئ" },
                { value: 2, label: "عادي" },
                { value: 3, label: "سريع" },
              ].map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => updateSettings({ speed: option.value })}
                  className={cn("filter-pill", state.settings.speed === option.value && "filter-pill-active")}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          <p className="rounded-2xl bg-white/[0.04] p-4 text-base leading-7 text-white/65">
            ✅ نظام عادل: لا يُختار نفس الشخص مرتين حتى يشارك الجميع في الجولة. حاليًا في السحب {activePlayers.length} مشارك.
          </p>
        </div>
      </Card>
      <Card title="التحكم بالجولات" icon={<RotateCcw className="h-6 w-6" />}>
        <div className="grid gap-3">
          <button type="button" onClick={() => void command("round.new").then((ok) => ok && toast("بدأت جولة جديدة"))} className="btn btn-gold btn-lg">
            بدء جولة جديدة
          </button>
          <button type="button" onClick={() => void command("players.activateAll").then((ok) => ok && toast("تمت إعادة تفعيل الجميع", "info"))} className="btn btn-ghost btn-lg">
            إعادة تفعيل جميع المشاركين
          </button>
          <button type="button" onClick={() => setConfirm("rounds")} className="btn btn-ghost btn-lg">
            تصفير الجولات (الإبقاء على السجل)
          </button>
          <button type="button" onClick={() => setConfirm("game")} className="btn btn-crimson btn-lg">
            إعادة ضبط اللعبة (مسح السجل والإحصائيات)
          </button>
        </div>
      </Card>
      <ConfirmDialog
        open={confirm !== null}
        title={confirm === "game" ? "إعادة ضبط اللعبة؟" : "تصفير الجولات؟"}
        description={confirm === "game" ? "سيتم مسح السجل والإحصائيات والجولات. المشاركون والأسئلة يبقون." : "يعود العداد للجولة 1 ويُعاد الجميع للسحب."}
        confirmLabel="تأكيد"
        onConfirm={() => void command(confirm === "game" ? "game.reset" : "round.reset")}
        onClose={() => setConfirm(null)}
      />
    </div>
  );
}

function SoundsPanel() {
  const { state, updateSettings } = useGame();
  const { settings } = state;
  return (
    <Card title="مكتبة المؤثرات الصوتية" icon={<Music2 className="h-6 w-6" />}>
      <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        <div className="space-y-4">
          <Toggle
            checked={!settings.muted}
            onChange={(value) => {
              sound.unlock();
              updateSettings({ muted: !value });
            }}
            label="تشغيل الأصوات"
            hint="كتم/تشغيل كل المؤثرات على هذا الجهاز"
          />
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-base font-bold text-white">
                {settings.muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
                مستوى الصوت
              </span>
              <span className="text-lg font-black text-cyan-200">{Math.round(settings.volume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.volume}
              onChange={(event) => updateSettings({ volume: Number(event.target.value) })}
              className="range mt-4 w-full"
              aria-label="مستوى الصوت"
            />
          </div>
          <p className="text-sm leading-6 text-white/55">
            💡 صوت «وضع البث» مستقل: فعّله من زر السماعة داخل شاشة البث حتى لا يتكرر الصوت إذا فتحت الشاشتين على نفس الجهاز.
          </p>
        </div>
        <ul className="space-y-2">
          {SOUND_EFFECTS.map((effect) => (
            <li key={effect.id} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
              <button
                type="button"
                role="switch"
                aria-checked={settings.sfx[effect.id]}
                aria-label={effect.label}
                onClick={() => updateSettings({ sfx: { ...settings.sfx, [effect.id]: !settings.sfx[effect.id] } })}
                className={cn("switch", settings.sfx[effect.id] && "switch-on")}
              >
                <span className="switch-thumb" />
              </button>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-bold text-white">{effect.label}</span>
                <span className="block text-sm text-white/55">{effect.hint}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  sound.unlock();
                  sound.setMuted(false);
                  sound.preview(effect.id);
                  sound.setMuted(settings.muted);
                }}
                className="btn btn-ghost btn-sm"
              >
                ▶ تجربة
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

function RecentRounds({ limit = 40 }: { limit?: number }) {
  const { state } = useGame();
  const list = state.history.slice(0, limit);
  return (
    <Card
      title="سجل الجولات"
      icon={<History className="h-6 w-6" />}
      action={
        <div className="flex gap-2">
          <Link href="/history" className="btn btn-ghost btn-md">السجل الكامل</Link>
          <a href="/api/data/export" className="btn btn-ghost btn-md" download>
            <Download className="h-5 w-5" />
            نسخة احتياطية
          </a>
        </div>
      }
    >
      {list.length === 0 ? (
        <p className="py-6 text-center text-base text-white/50">لا توجد جولات مسجلة بعد</p>
      ) : (
        <ul className="space-y-2">
          {list.map((entry) => {
            const meta = getCategory(entry.category);
            return (
              <li key={entry.id} className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-base font-black text-white">{entry.playerName}</span>
                  <span className="flex items-center gap-2 text-sm text-white/55">
                    <span>{meta.emoji} {meta.name}</span>•<span>الجولة {entry.round}</span>•
                    <span>{formatDate(entry.at)} {formatTime(entry.at)}</span>
                  </span>
                </div>
                <p className="mt-1 text-base text-white/75">{entry.question}</p>
                <p className={cn("mt-1 text-sm font-bold", entry.result === "skipped" ? "text-rose-300" : "text-emerald-300")}>
                  {entry.result === "skipped" ? `رفض الإجابة${entry.penalty ? ` — العقوبة: ${entry.penalty}` : ""}` : entry.result === "bonus" ? "أنجز تحديًا إضافيًا" : "أجاب ✅"}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function ParticipantStats() {
  const { state } = useGame();
  const rows = useMemo(() => {
    const map = new Map<string, { name: string; answered: number; skipped: number; bonus: number; avatar?: string; id: string }>();
    state.history.forEach((entry) => {
      const key = entry.playerId || entry.playerName;
      const player = state.players.find((item) => item.id === entry.playerId);
      const row = map.get(key) ?? { id: key, name: entry.playerName, answered: 0, skipped: 0, bonus: 0, avatar: player?.avatar };
      if (entry.result === "answered") row.answered += 1;
      else if (entry.result === "skipped") row.skipped += 1;
      else row.bonus += 1;
      map.set(key, row);
    });
    return [...map.values()].sort((a, b) => b.answered + b.bonus - (a.answered + a.bonus));
  }, [state.history, state.players]);

  const tiktok = state.players.filter((player) => player.source === "tiktok").length;
  const total = state.stats.answered + state.stats.skipped;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          { label: "إجمالي المشاركين", value: state.players.length },
          { label: "من TikTok", value: tiktok },
          { label: "يدوي", value: state.players.length - tiktok },
          { label: "مرات التدوير", value: state.stats.totalSpins },
          { label: "نسبة الإجابة", value: total ? `${Math.round((state.stats.answered / total) * 100)}%` : "—" },
        ].map((tile) => (
          <div key={tile.label} className="stat-tile">
            <span className="block text-sm font-bold text-white/60">{tile.label}</span>
            <span className="mt-1 block text-3xl font-black text-white">{tile.value}</span>
          </div>
        ))}
      </div>
      <Card title="إحصائيات المشاركين" icon={<BarChart3 className="h-6 w-6" />}>
        {rows.length === 0 ? (
          <p className="py-6 text-center text-base text-white/50">ستظهر الإحصائيات بعد أول جولة</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-right text-base">
              <thead>
                <tr className="text-sm text-white/55">
                  <th className="pb-3">#</th>
                  <th className="pb-3">المشارك</th>
                  <th className="pb-3">أجاب</th>
                  <th className="pb-3">رفض</th>
                  <th className="pb-3">تحدي إضافي</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={row.id} className="border-t border-white/10">
                    <td className="py-3 font-black text-amber-300">{index + 1}</td>
                    <td className="py-3">
                      <span className="flex items-center gap-3">
                        <Avatar id={row.id} name={row.name} src={row.avatar} className="h-10 w-10 text-sm" />
                        <span className="font-bold text-white">{row.name}</span>
                      </span>
                    </td>
                    <td className="py-3 font-bold text-emerald-300">{row.answered}</td>
                    <td className="py-3 font-bold text-rose-300">{row.skipped}</td>
                    <td className="py-3 font-bold text-cyan-200">{row.bonus}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function SecurityPanel() {
  return (
    <Card title="الأمان والدخول" icon={<ShieldCheck className="h-6 w-6" />}>
      <ul className="space-y-3 text-base leading-8 text-white/75">
        <li>🔐 لوحة الإدارة محمية بكلمة مرور من متغير البيئة <code dir="ltr" className="rounded bg-white/10 px-2">ADMIN_PASSWORD</code> في ملف <code dir="ltr" className="rounded bg-white/10 px-2">.env.local</code>.</li>
        <li>🍪 الجلسة في كوكي HttpOnly موقّع (7 أيام) — لا يمكن لأي سكربت في المتصفح قراءتها.</li>
        <li>🚫 لا نطلب ولا نخزن كلمة مرور TikTok أو الكوكيز الخاصة بأي حساب.</li>
        <li>🖼️ صور الحسابات تُجلب من خوادم TikTok فقط عبر الخادم وتُخزن محليًا — المتصفح لا يرى الروابط الأصلية.</li>
        <li>📺 وضع البث <code dir="ltr" className="rounded bg-white/10 px-2">/broadcast</code> عام للقراءة فقط ولا يستطيع تنفيذ أي إجراء.</li>
      </ul>
      <button
        type="button"
        onClick={() => {
          void fetch("/api/auth/logout", { method: "POST" }).finally(() => {
            window.location.href = "/login";
          });
        }}
        className="btn btn-crimson btn-lg mt-5"
      >
        <LogOut className="h-5 w-5" />
        تسجيل الخروج
      </button>
    </Card>
  );
}

function ScaleSlider({
  label,
  value,
  onChange,
  max = 2.5,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  max?: number;
}) {
  const percent = Math.round(value * 100);
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-lg font-bold text-white">{label}</span>
        <span className="text-2xl font-black text-[#f5dc9a]">{percent}%</span>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          onClick={() => onChange(Math.max(0.4, Math.round((value - 0.1) * 10) / 10))}
          className="btn btn-ghost btn-lg w-16 text-2xl"
          aria-label={`تصغير ${label}`}
        >
          −
        </button>
        <input
          type="range"
          min={0.4}
          max={max}
          step={0.05}
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
          className="range flex-1"
          aria-label={label}
        />
        <button
          type="button"
          onClick={() => onChange(Math.min(max, Math.round((value + 0.1) * 10) / 10))}
          className="btn btn-ghost btn-lg w-16 text-2xl"
          aria-label={`تكبير ${label}`}
        >
          +
        </button>
      </div>
    </div>
  );
}

function BrandingPanel() {
  const { config, command, toast } = useGame();
  const [logoScale, setLogoScale] = useState(config.branding.logoScale);
  const [titleScale, setTitleScale] = useState(config.branding.titleScale);
  const [wheelScale, setWheelScale] = useState(config.branding.wheelScale);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setLogoScale(config.branding.logoScale);
    setTitleScale(config.branding.titleScale);
    setWheelScale(config.branding.wheelScale);
  }, [config.branding.logoScale, config.branding.titleScale, config.branding.wheelScale]);

  const save = (next: { logoScale?: number; titleScale?: number; wheelScale?: number }) => {
    // معاينة فورية في هذه الصفحة، ثم حفظ في الخادم ليتطبق على كل الشاشات
    if (next.logoScale !== undefined) document.documentElement.style.setProperty("--logo-scale", String(next.logoScale));
    if (next.titleScale !== undefined) document.documentElement.style.setProperty("--title-scale", String(next.titleScale));
    if (next.wheelScale !== undefined) document.documentElement.style.setProperty("--wheel-scale", String(next.wheelScale));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void command("branding.update", next), 250);
  };

  return (
    <Card
      title="الشعار والعجلة"
      icon={<ImageIcon className="h-6 w-6" />}
      action={
        <button
          type="button"
          onClick={() => void command("branding.update", { reset: true }).then((ok) => ok && toast("تمت استعادة الحجم الافتراضي", "info"))}
          className="btn btn-ghost btn-md"
        >
          <RotateCcw className="h-5 w-5" />
          الحجم الافتراضي
        </button>
      }
    >
      <p className="mb-4 text-base leading-7 text-white/65">
        يتغير حجم الشعار والعجلة في الصفحة الرئيسية وفي شاشة البث للمشاهدين مباشرة. الإعداد محفوظ في الخادم ويطبّق على كل الأجهزة.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <ScaleSlider
          label="حجم صورة الشعار"
          value={logoScale}
          onChange={(value) => {
            setLogoScale(value);
            save({ logoScale: value });
          }}
        />
        <ScaleSlider
          label="حجم اسم «تحديات بدر»"
          value={titleScale}
          onChange={(value) => {
            setTitleScale(value);
            save({ titleScale: value });
          }}
        />
        <ScaleSlider
          label="حجم الروليت (العجلة)"
          value={wheelScale}
          max={1.6}
          onChange={(value) => {
            setWheelScale(value);
            save({ wheelScale: value });
          }}
        />
        <div className="flex items-center">
          <Toggle
            checked={config.branding.showLeaderboard}
            onChange={(value) => void command("branding.update", { showLeaderboard: value })}
            label="عرض لوحة المتصدرين في شاشة البث"
            hint="أكثر 5 مشاهدين تفاعلًا تظهر بجانب العجلة للمشاهدين"
          />
        </div>
      </div>
      <div className="mt-5 rounded-2xl border border-[#d4af37]/30 bg-black/40 p-5">
        <p className="mb-3 text-sm font-bold text-white/55">معاينة</p>
        <div className="flex items-center gap-4 overflow-x-auto">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.webp" alt="" className="logo-mark brand-logo-header shrink-0 rounded-full object-contain" />
          <span className="flex flex-col items-start leading-none">
            <span className="brand-title brand-title-header gold-text whitespace-nowrap">تحديات بدر</span>
            <span className="brand-sub-header mt-2 whitespace-nowrap font-bold tracking-[0.28em] text-[#d4af37]/80">BADER CHALLENGES</span>
          </span>
        </div>
      </div>
      <VipBannerPanel />
    </Card>
  );
}
