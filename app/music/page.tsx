"use client";

import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronsUp,
  Info,
  KeyRound,
  ListMusic,
  Music2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  SkipForward,
  Square,
  Trash2,
  UserPlus,
  Users,
  Volume2,
  X,
} from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { MusicPlayer } from "@/components/MusicPlayer";
import { Toggle } from "@/components/live/RegistrationSettingsPanel";
import { useGame } from "@/lib/store";
import { useMusicHere } from "@/lib/musicHere";
import type { MusicSettings, MusicTrack, YouTubeKeyStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

type Candidate = Omit<MusicTrack, "id" | "query" | "requestedBy" | "requestedAt">;

function minutes(ms: number) {
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export default function MusicPage() {
  const { music, command, toast } = useGame();
  const [playHere, togglePlayHere] = useMusicHere();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Candidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [newUser, setNewUser] = useState("");
  const [draft, setDraft] = useState<MusicSettings>(music.settings);
  const [dirty, setDirty] = useState(false);
  const settings = music.settings;

  useEffect(() => {
    if (!dirty) setDraft(music.settings);
  }, [music.settings, dirty]);

  const search = async () => {
    if (query.trim().length < 2) return;
    setSearching(true);
    const found = await command<Candidate[]>("music.search", { query });
    setSearching(false);
    setResults(found ?? []);
    if (found && !found.length) toast("لم يتم العثور على نتائج", "info");
  };

  const patch = (value: Partial<MusicSettings>) => {
    setDraft((current) => ({ ...current, ...value }));
    setDirty(true);
  };

  const save = async () => {
    const ok = await command("music.update", draft);
    if (ok) {
      setDirty(false);
      toast("تم حفظ إعدادات الأغاني");
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1500px] px-4 pb-8 pt-6 sm:px-6 lg:px-8">
      <div className="mb-6">
        <span className="inline-flex items-center gap-2 rounded-full border border-[#d4af37]/40 bg-[#d4af37]/10 px-4 py-1.5 text-sm font-black text-[#f5dc9a]">
          <Music2 className="h-4 w-4" />
          بوت الأغاني
        </span>
        <h1 className="font-display gold-text mt-3 text-[clamp(2.2rem,7vw,3.6rem)]">طلبات الأغاني</h1>
        <p className="mt-2 max-w-3xl text-lg leading-8 text-white/65">
          الأشخاص المسموح لهم يكتبون في تعليقات البث: <b className="text-[#f5dc9a]">{settings.command} + اسم الأغنية</b> — مثال:{" "}
          <b className="text-white">«{settings.command} يا مسافر وحدك»</b> — فيبحث البوت ويضيفها لقائمة التشغيل تلقائيًا.
        </p>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <div className="space-y-5">
          <MusicPlayer playHere={false} />

          <div className="glass-card space-y-4 rounded-[1.75rem] p-4 sm:p-5">
            <Toggle
              checked={playHere}
              onChange={togglePlayHere}
              label="تشغيل الصوت من هذا الجهاز"
              hint="فعّله على الجهاز اللي يطلع منه صوت البث — يكمل يشتغل وأنت تتنقل بين الصفحات. شاشة البث /broadcast فيها زر خاص بها."
            />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {music.paused || !music.current ? (
                <button type="button" onClick={() => void command("music.resume")} className="btn btn-gold btn-lg">
                  <Play className="h-5 w-5" />
                  تشغيل
                </button>
              ) : (
                <button type="button" onClick={() => void command("music.pause")} className="btn btn-gold btn-lg">
                  <Pause className="h-5 w-5" />
                  إيقاف مؤقت
                </button>
              )}
              <button type="button" onClick={() => void command("music.skip")} disabled={!music.current && !music.queue.length} className="btn btn-ghost btn-lg">
                <SkipForward className="h-5 w-5" />
                التالي
              </button>
              <button type="button" onClick={() => void command("music.restart")} disabled={!music.current} className="btn btn-ghost btn-lg">
                <RotateCcw className="h-5 w-5" />
                من البداية
              </button>
              <button type="button" onClick={() => void command("music.stop")} disabled={!music.current} className="btn btn-ghost btn-lg">
                <Square className="h-5 w-5" />
                إيقاف
              </button>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-base font-bold text-white">
                  <Volume2 className="h-5 w-5" />
                  مستوى صوت الأغاني
                </span>
                <span className="text-xl font-black text-[#f5dc9a]">{settings.volume}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={settings.volume}
                onChange={(event) => void command("music.update", { volume: Number(event.target.value) }, { silent: true })}
                className="range mt-4 w-full"
                aria-label="مستوى صوت الأغاني"
              />
            </div>
          </div>

          {/* البحث اليدوي */}
          <section className="glass-card rounded-[1.75rem] p-4 sm:p-5">
            <h2 className="flex items-center gap-2 font-display text-2xl text-white">
              <Search className="h-6 w-6 text-[#d4af37]" />
              إضافة أغنية يدويًا
            </h2>
            <div className="mt-3 flex gap-2">
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void search();
                }}
                placeholder="اسم الأغنية أو الفنان…"
                className="field field-lg"
              />
              <button type="button" onClick={() => void search()} disabled={searching || query.trim().length < 2} className="btn btn-gold btn-lg shrink-0">
                <Search className="h-5 w-5" />
                {searching ? "…" : "بحث"}
              </button>
            </div>
            {results.length ? (
              <ul className="mt-3 space-y-2">
                {results.map((result) => (
                  <li key={result.ref} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-2.5">
                    {result.thumbnail ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={result.thumbnail} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
                    ) : null}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold text-white">{result.title}</span>
                      <span className="block truncate text-sm text-white/55">
                        {result.artist} • {minutes(result.durationMs)}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void command("music.add", { candidate: result, query }).then((ok) => {
                          if (ok) {
                            toast(`تمت إضافة «${result.title}»`);
                            setResults([]);
                            setQuery("");
                          }
                        })
                      }
                      className="btn btn-gold btn-sm shrink-0"
                    >
                      <Plus className="h-4 w-4" />
                      إضافة
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>

          {/* قائمة التشغيل */}
          <section className="glass-card rounded-[1.75rem] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-display text-2xl text-white">
                <ListMusic className="h-6 w-6 text-[#d4af37]" />
                قائمة التشغيل ({music.queue.length})
              </h2>
              {music.queue.length ? (
                <button type="button" onClick={() => void command("music.clear")} className="btn btn-ghost btn-sm text-rose-200">
                  <Trash2 className="h-4 w-4" />
                  مسح القائمة
                </button>
              ) : null}
            </div>
            {music.queue.length === 0 ? (
              <p className="py-6 text-center text-base text-white/55">لا توجد أغاني في الانتظار</p>
            ) : (
              <ol className="mt-3 space-y-2">
                {music.queue.map((track, index) => (
                  <li key={track.id} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-2.5">
                    <span className="w-6 text-center font-black text-[#d4af37]">{index + 1}</span>
                    {track.thumbnail ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={track.thumbnail} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
                    ) : null}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold text-white">{track.title}</span>
                      <span className="flex items-center gap-1.5 truncate text-sm text-white/55">
                        {track.requestedBy.uniqueId === "admin" ? (
                          "أضافتها الإدارة"
                        ) : (
                          <>
                            <Avatar id={track.requestedBy.uniqueId} name={track.requestedBy.nickname} src={track.requestedBy.avatar} className="h-5 w-5 text-[8px]" />
                            {track.requestedBy.nickname}
                          </>
                        )}
                        <span className="text-white/30">•</span>
                        {minutes(track.durationMs)}
                      </span>
                    </span>
                    <span className="flex shrink-0 gap-0.5">
                      <button type="button" className="row-btn" onClick={() => void command("music.move", { id: track.id, dir: "top" })} aria-label="تشغيلها تاليًا" title="تاليًا">
                        <ChevronsUp className="h-5 w-5" />
                      </button>
                      <button type="button" className="row-btn" onClick={() => void command("music.move", { id: track.id, dir: "up" })} aria-label="لأعلى" title="لأعلى">
                        <ArrowUp className="h-5 w-5" />
                      </button>
                      <button type="button" className="row-btn" onClick={() => void command("music.move", { id: track.id, dir: "down" })} aria-label="لأسفل" title="لأسفل">
                        <ArrowDown className="h-5 w-5" />
                      </button>
                      <button type="button" className="row-btn hover:text-rose-300" onClick={() => void command("music.remove", { id: track.id })} aria-label="حذف" title="حذف">
                        <Trash2 className="h-5 w-5" />
                      </button>
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <div className="space-y-5">
          {/* من يحق له الطلب */}
          <section className="glass-card rounded-[1.75rem] p-4 sm:p-5">
            <h2 className="flex items-center gap-2 font-display text-2xl text-white">
              <Users className="h-6 w-6 text-[#d4af37]" />
              المسموح لهم بطلب الأغاني
            </h2>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {(
                [
                  { id: "allowed", label: "قائمة محددة" },
                  { id: "participants", label: "المشاركون" },
                  { id: "everyone", label: "الجميع" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void command("music.update", { mode: item.id })}
                  className={cn("filter-pill justify-center", settings.mode === item.id && "filter-pill-active")}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-sm leading-6 text-white/55">
              {settings.mode === "allowed"
                ? "فقط الحسابات في القائمة تحت."
                : settings.mode === "participants"
                  ? "المسجلون في اللعبة + الحسابات في القائمة تحت."
                  : "أي مشاهد في البث يقدر يطلب (مع حد الطلبات لكل شخص)."}
            </p>
            <div className="mt-4 flex gap-2">
              <input
                value={newUser}
                onChange={(event) => setNewUser(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && newUser.trim()) {
                    void command("music.allowedAdd", { uniqueId: newUser }).then((ok) => ok && setNewUser(""));
                  }
                }}
                dir="ltr"
                placeholder="@username"
                className="field field-lg text-left"
              />
              <button
                type="button"
                disabled={!newUser.trim()}
                onClick={() => void command("music.allowedAdd", { uniqueId: newUser }).then((ok) => ok && setNewUser(""))}
                className="btn btn-gold btn-lg shrink-0"
              >
                <UserPlus className="h-5 w-5" />
                إضافة
              </button>
            </div>
            <p className="mt-1 text-xs text-white/45">يمكن إضافة عدة حسابات مفصولة بفاصلة أو مسافة.</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {settings.allowed.length === 0 ? (
                <li className="text-sm text-white/50">لا يوجد أحد في القائمة بعد</li>
              ) : (
                settings.allowed.map((id) => (
                  <li key={id} className="inline-flex items-center gap-2 rounded-full border border-[#d4af37]/35 bg-[#d4af37]/10 py-1 pl-1 pr-3 text-base font-bold text-[#f5dc9a]">
                    <span dir="ltr">@{id}</span>
                    <button
                      type="button"
                      onClick={() => void command("music.allowedRemove", { uniqueId: id })}
                      className="grid h-7 w-7 place-items-center rounded-full text-white/60 hover:bg-white/10 hover:text-rose-300"
                      aria-label={`إزالة ${id}`}
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </li>
                ))
              )}
            </ul>
          </section>

          {/* الإعدادات */}
          <section className="glass-card space-y-3 rounded-[1.75rem] p-4 sm:p-5">
            <h2 className="font-display text-2xl text-white">إعدادات البوت</h2>
            <Toggle checked={draft.enabled} onChange={(value) => patch({ enabled: value })} label="تفعيل طلبات الأغاني" />
            <div className="toggle-row">
              <span>
                <span className="block text-base font-bold text-white">كلمة الطلب</span>
                <span className="block text-sm text-white/55">أول كلمة في التعليق</span>
              </span>
              <input value={draft.command} maxLength={30} onChange={(event) => patch({ command: event.target.value })} className="field w-40 text-center text-lg font-bold" aria-label="كلمة الطلب" />
            </div>
            {(
              [
                { key: "maxQueue", label: "أقصى عدد في القائمة", min: 1, max: 200 },
                { key: "perUserLimit", label: "طلبات لكل شخص في القائمة", min: 1, max: 20 },
                { key: "maxMinutes", label: "أقصى مدة للأغنية (دقائق)", min: 1, max: 60 },
              ] as const
            ).map((item) => (
              <div key={item.key} className="toggle-row">
                <span className="text-base font-bold text-white">{item.label}</span>
                <input
                  type="number"
                  min={item.min}
                  max={item.max}
                  value={draft[item.key]}
                  onChange={(event) => patch({ [item.key]: Number(event.target.value) || item.min } as Partial<MusicSettings>)}
                  className="field w-24 text-center text-lg font-bold"
                  aria-label={item.label}
                />
              </div>
            ))}
            <button type="button" onClick={() => void save()} disabled={!dirty} className="btn btn-gold btn-lg w-full">
              {dirty ? "حفظ الإعدادات" : "الإعدادات محفوظة"}
            </button>
          </section>

          <YouTubeKeys />

          <aside className="glass-card flex items-start gap-3 rounded-[1.5rem] p-4 text-base leading-7 text-white/70">
            <Info className="mt-1 h-5 w-5 shrink-0 text-[#d4af37]" />
            <div className="space-y-2">
              <p>
                مصدر البحث الحالي:{" "}
                <b className="text-[#f5dc9a]">{music.provider === "youtube" ? "YouTube (الأغنية كاملة)" : "iTunes (مقطع 30 ثانية)"}</b>
              </p>
              {music.provider === "itunes" ? (
                <p className="text-sm">
                  لتشغيل الأغاني كاملة: أنشئ مفتاح <b>YouTube Data API v3</b> مجاني من Google Cloud Console، وضعه في ملف{" "}
                  <code dir="ltr" className="rounded bg-white/10 px-1">.env.local</code> باسم{" "}
                  <code dir="ltr" className="rounded bg-white/10 px-1">YOUTUBE_API_KEY</code> ثم أعد تشغيل الموقع.
                </p>
              ) : null}
              <p className="text-sm text-amber-200/80">
                ⚠️ تشغيل أغاني محمية بحقوق النشر في بث TikTok قد يؤدي لكتم صوت البث أو تقييده من TikTok.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

const KEY_STATUS: Record<YouTubeKeyStatus["status"], { label: string; className: string }> = {
  active: { label: "يعمل", className: "status-ready" },
  exhausted: { label: "انتهى حد اليوم", className: "status-done" },
  invalid: { label: "غير صالح", className: "status-paused" },
};

/** إدارة مفاتيح YouTube — تُحفظ في الخادم ولا تظهر كاملة في المتصفح */
function YouTubeKeys() {
  const { music, command, toast } = useGame();
  const [keys, setKeys] = useState<YouTubeKeyStatus[]>([]);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void command<YouTubeKeyStatus[]>("music.keys", undefined, { silent: true }).then((list) => list && setKeys(list));
  }, [command, music.keysActive, music.keysTotal]);

  const add = async () => {
    if (!value.trim()) return;
    setBusy(true);
    const result = await command<{ added: number; problems: string[]; keys: YouTubeKeyStatus[] }>("music.keyAdd", { key: value });
    setBusy(false);
    if (!result) return;
    setKeys(result.keys);
    setValue("");
    if (result.added) toast(`تمت إضافة ${result.added} مفتاح ✅`);
    result.problems.forEach((problem) => toast(problem, "error"));
  };

  return (
    <section className="glass-card space-y-3 rounded-[1.75rem] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-2xl text-white">
          <KeyRound className="h-6 w-6 text-[#d4af37]" />
          مفاتيح YouTube
        </h2>
        <span className="text-sm font-bold text-white/60">
          {music.keysActive} / {music.keysTotal} يعمل • ≈ {music.keysActive * 100} أغنية متبقية اليوم
        </span>
      </div>
      <p className="text-sm leading-6 text-white/55">
        كل مفتاح يكفي تقريبًا 100 طلب أغنية يوميًا. إذا انتهى حد مفتاح ينتقل البوت تلقائيًا للمفتاح التالي، ويرجع المفتاح يعمل في اليوم التالي.
      </p>
      <div className="flex gap-2">
        <input
          type="password"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") void add();
          }}
          autoComplete="off"
          dir="ltr"
          placeholder="AIza… (يمكن لصق أكثر من مفتاح مفصولة بفاصلة)"
          className="field field-lg text-left"
          aria-label="مفتاح YouTube API"
        />
        <button type="button" onClick={() => void add()} disabled={busy || !value.trim()} className="btn btn-gold btn-lg shrink-0">
          <Plus className="h-5 w-5" />
          {busy ? "فحص…" : "إضافة"}
        </button>
      </div>
      <ul className="space-y-2">
        {keys.length === 0 ? (
          <li className="text-sm text-white/50">لا توجد مفاتيح — البحث يعمل حاليًا من iTunes (30 ثانية)</li>
        ) : (
          keys.map((key) => (
            <li key={key.id} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2">
              <span className="font-mono text-base text-white" dir="ltr">{key.masked}</span>
              <span className={cn("status-pill", KEY_STATUS[key.status].className)}>{KEY_STATUS[key.status].label}</span>
              <span className="flex-1 text-xs text-white/45">{key.source === "env" ? "من ملف .env.local" : "مضاف من اللوحة"}</span>
              {key.source === "panel" ? (
                <button
                  type="button"
                  onClick={() => void command<YouTubeKeyStatus[]>("music.keyRemove", { id: key.id }).then((list) => list && setKeys(list))}
                  className="row-btn hover:text-rose-300"
                  aria-label="حذف المفتاح"
                >
                  <Trash2 className="h-5 w-5" />
                </button>
              ) : null}
            </li>
          ))
        )}
      </ul>
      {keys.some((key) => key.status !== "active") ? (
        <button
          type="button"
          onClick={() => void command<YouTubeKeyStatus[]>("music.keysReset").then((list) => list && setKeys(list))}
          className="btn btn-ghost btn-sm"
        >
          <RotateCcw className="h-4 w-4" />
          إعادة فحص المفاتيح
        </button>
      ) : null}
    </section>
  );
}
