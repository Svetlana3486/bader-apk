"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Database,
  Download,
  Gauge,
  HardDrive,
  Maximize,
  Minimize,
  Music2,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useGame } from "@/lib/store";
import { sound } from "@/lib/sound";
import { BUILTIN_QUESTIONS } from "@/lib/questions";
import { cn } from "@/lib/utils";

const SPEEDS = [
  { value: 1, title: "هادئ", hint: "دوران طويل ومشوّق" },
  { value: 2, title: "عادي", hint: "التوازن المثالي" },
  { value: 3, title: "سريع", hint: "ما عندنا وقت" },
];

export default function SettingsPage() {
  const {
    state,
    resolvedQuestions,
    updateSettings,
    resetGame,
    clearHistory,
    resetQuestionBank,
    hardReset,
    importData,
    exportData,
    toast,
  } = useGame();

  const [confirmGame, setConfirmGame] = useState(false);
  const [confirmHard, setConfirmHard] = useState(false);
  const [confirmBank, setConfirmBank] = useState(false);
  const [pendingImport, setPendingImport] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handler = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", handler);
    handler();
    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
      sound.click();
    } catch {
      toast("المتصفح لا يدعم وضع ملء الشاشة", "error");
    }
  };

  const downloadBackup = () => {
    const blob = new Blob([exportData()], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const date = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `bader-challenges-backup-${date}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    sound.success();
    toast("تم تنزيل النسخة الاحتياطية");
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      JSON.parse(text);
      setPendingImport(text);
    } catch {
      sound.error();
      toast("الملف غير صالح — تأكد أنه نسخة احتياطية من الموقع", "error");
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  const storageSize = (() => {
    try {
      return new Blob([JSON.stringify(state)]).size;
    } catch {
      return 0;
    }
  })();

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 pb-10 pt-8 sm:px-6 lg:px-8">
      <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-sm font-bold tracking-widest text-white/50">
        <SlidersHorizontal className="h-4 w-4 text-gold/70" />
        تخصيص التجربة
      </div>
      <h1 className="font-display mt-3 text-3xl font-bold text-white sm:text-4xl">الإعدادات</h1>
      <p className="mt-1.5 max-w-xl text-base leading-6 text-white/40">
        تحكم بالأصوات وسرعة العجلة ووضع الشاشة، واحفظ نسخة من بياناتك في أي وقت.
      </p>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {/* الصوت */}
        <section className="panel p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl border border-gold/20 bg-gold/[0.08] text-gold">
                <Music2 className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-base font-semibold text-white">الأصوات</h2>
                <p className="text-sm text-white/35">مؤثرات الدوران والاختيار والأزرار</p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={!state.settings.muted}
              onClick={() => {
                const next = !state.settings.muted;
                updateSettings({ muted: next });
                sound.setMuted(next);
                sound.unlock();
                if (!next) sound.click();
                toast(next ? "تم كتم الأصوات" : "تم تشغيل الأصوات", "info");
              }}
              className={cn(
                "relative h-7 w-12 shrink-0 rounded-full border transition-colors",
                state.settings.muted
                  ? "border-white/10 bg-white/[0.06]"
                  : "border-gold/40 bg-gold/25",
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 h-5 w-5 rounded-full shadow-md transition-all",
                  state.settings.muted
                    ? "right-0.5 bg-white/40"
                    : "right-[26px] bg-gradient-to-br from-[#ffe6a3] to-[#f6c453]",
                )}
              />
            </button>
          </div>

          <div className="mt-5">
            <div className="flex items-center justify-between">
              <label htmlFor="volume" className="flex items-center gap-1.5 text-sm font-bold text-white/55">
                {state.settings.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                مستوى الصوت
              </label>
              <span className="text-sm font-bold text-gold/80">
                {Math.round(state.settings.volume * 100)}%
              </span>
            </div>
            <input
              id="volume"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={state.settings.volume}
              onChange={(event) => updateSettings({ volume: Number(event.target.value) })}
              className="mt-3 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-[#f6c453]"
              style={{
                background: `linear-gradient(to left, #f6c453 ${state.settings.volume * 100}%, rgba(255,255,255,0.08) ${state.settings.volume * 100}%)`,
              }}
            />
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  sound.setMuted(false);
                  sound.spinStart();
                  window.setTimeout(() => sound.spinEnd(), 450);
                  if (state.settings.muted) updateSettings({ muted: false });
                }}
                className="btn btn-ghost btn-sm"
              >
                <Volume2 className="h-4 w-4" />
                تجربة صوت العجلة
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.setMuted(false);
                  sound.fanfare();
                  if (state.settings.muted) updateSettings({ muted: false });
                }}
                className="btn btn-ghost btn-sm"
              >
                <Sparkles className="h-4 w-4" />
                صوت الاحتفال
              </button>
            </div>
          </div>
        </section>

        {/* سرعة العجلة */}
        <section className="panel p-5">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl border border-violet-400/20 bg-violet-500/[0.08] text-violet-300">
              <Gauge className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-base font-semibold text-white">سرعة العجلة</h2>
              <p className="text-sm text-white/35">اختر إيقاع الدوران المناسب لجلسك</p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            {SPEEDS.map((speed) => (
              <button
                key={speed.value}
                type="button"
                onClick={() => {
                  updateSettings({ speed: speed.value });
                  sound.click();
                }}
                className={cn(
                  "rounded-xl border px-2 py-3 text-center transition",
                  state.settings.speed === speed.value
                    ? "border-gold/40 bg-gold/[0.09] text-white shadow-[0_0_25px_-12px_rgba(246,196,83,0.6)]"
                    : "border-white/[0.07] bg-white/[0.02] text-white/40 hover:text-white/70",
                )}
              >
                <span className="block text-base font-bold">{speed.title}</span>
                <span className="mt-0.5 block text-xs leading-4 opacity-55">{speed.hint}</span>
              </button>
            ))}
          </div>

          <div className="mt-5 flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-3">
            <div>
              <p className="text-sm font-bold text-white/70">وضع ملء الشاشة</p>
              <p className="text-xs text-white/30">أفضل تجربة للبث والتجمعات</p>
            </div>
            <button type="button" onClick={toggleFullscreen} className="btn btn-ghost btn-sm">
              {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
              {isFullscreen ? "خروج" : "تفعيل"}
            </button>
          </div>

          <div className="mt-3 flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-3">
            <div>
              <p className="text-sm font-bold text-white/70">وضع الصوت</p>
              <p className="text-xs text-white/30">
                {state.settings.muted ? "مكتوم — لا تصدر أصوات" : "مفعّل — مؤثرات كاملة"}
              </p>
            </div>
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                state.settings.muted ? "bg-rose-400" : "animate-pulse bg-emerald-400",
              )}
            />
          </div>
        </section>

        {/* البيانات */}
        <section className="panel p-5">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl border border-emerald-400/20 bg-emerald-500/[0.08] text-emerald-300">
              <Database className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-base font-semibold text-white">البيانات والنسخ الاحتياطي</h2>
              <p className="text-sm text-white/35">محفوظة في قاعدة بيانات الخادم (SQLite)</p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-2 py-2.5">
              <p className="font-display text-lg font-semibold text-white">{state.players.length}</p>
              <p className="text-xs font-bold text-white/30">لاعب</p>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-2 py-2.5">
              <p className="font-display text-lg font-semibold text-white">{resolvedQuestions.length}</p>
              <p className="text-xs font-bold text-white/30">سؤال</p>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-2 py-2.5">
              <p className="font-display text-lg font-semibold text-white">{state.history.length}</p>
              <p className="text-xs font-bold text-white/30">سجل</p>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5">
            <span className="flex items-center gap-1.5 text-sm font-semibold text-white/40">
              <HardDrive className="h-4 w-4" />
              حجم بيانات اللعبة
            </span>
            <span className="text-sm font-bold text-white/60">{(storageSize / 1024).toFixed(1)} كيلوبايت</span>
          </div>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <button type="button" onClick={downloadBackup} className="btn btn-gold btn-sm flex-1">
              <Download className="h-4 w-4" />
              تنزيل نسخة احتياطية
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="btn btn-ghost btn-sm flex-1"
            >
              <Upload className="h-4 w-4" />
              استيراد نسخة
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(event) => void handleFile(event.target.files?.[0])}
            />
          </div>

          <p className="mt-3 flex items-start gap-1.5 text-xs leading-5 text-white/25">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400/50" />
            البيانات محفوظة في ملف data/bader.db على جهازك (الخادم المحلي) ولا تُرسل لأي جهة خارجية. احفظ نسخة احتياطية بانتظام.
          </p>
        </section>

        {/* منطقة الخطر */}
        <section className="panel border-rose-500/10 p-5">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl border border-rose-500/20 bg-rose-500/[0.08] text-rose-300">
              <AlertTriangle className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-base font-semibold text-white">منطقة الخطر</h2>
              <p className="text-sm text-white/35">إجراءات لا يمكن التراجع عنها</p>
            </div>
          </div>

          <div className="mt-4 space-y-1.5">
            <button
              type="button"
              onClick={() => {
                setConfirmGame(true);
                sound.click();
              }}
              className="flex w-full items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5 text-right transition hover:border-white/15"
            >
              <span>
                <span className="block text-sm font-bold text-white/70">إعادة ضبط اللعبة</span>
                <span className="block text-xs text-white/25">مسح الجولات والسجل — مع إبقاء اللاعبين والأسئلة</span>
              </span>
              <RotateCcw className="h-4 w-4 shrink-0 text-white/30" />
            </button>
            <button
              type="button"
              onClick={() => {
                clearHistory();
                sound.error();
                toast("تم مسح سجل الأسئلة", "info");
              }}
              className="flex w-full items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5 text-right transition hover:border-white/15"
            >
              <span>
                <span className="block text-sm font-bold text-white/70">مسح السجل فقط</span>
                <span className="block text-xs text-white/25">حذف كل الأسئلة المسجلة والإحصائيات</span>
              </span>
              <Trash2 className="h-4 w-4 shrink-0 text-white/30" />
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmBank(true);
                sound.click();
              }}
              className="flex w-full items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5 text-right transition hover:border-white/15"
            >
              <span>
                <span className="block text-sm font-bold text-white/70">استعادة بنك الأسئلة</span>
                <span className="block text-xs text-white/25">التراجع عن التعديلات وإظهار الأسئلة المحذوفة</span>
              </span>
              <Database className="h-4 w-4 shrink-0 text-white/30" />
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmHard(true);
                sound.click();
              }}
              className="flex w-full items-center justify-between rounded-xl border border-rose-500/25 bg-rose-500/[0.07] px-3.5 py-2.5 text-right transition hover:bg-rose-500/[0.12]"
            >
              <span>
                <span className="block text-sm font-bold text-rose-200">حذف جميع البيانات</span>
                <span className="block text-xs text-rose-300/40">اللاعبون، الأسئلة الخاصة، السجل، والإعدادات</span>
              </span>
              <Trash2 className="h-4 w-4 shrink-0 text-rose-300/60" />
            </button>
          </div>
        </section>
      </div>

      <div className="panel mt-4 flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-white/30">
          <ShieldCheck className="h-4 w-4 text-gold/50" />
          تحديات بدر | Bader Challenges — الإصدار 2.0
        </div>
        <div className="flex items-center gap-3 text-xs font-bold tracking-widest text-white/20">
          <span>{BUILTIN_QUESTIONS.length} سؤال أساسي</span>
          <span className="h-1 w-1 rounded-full bg-gold/40" />
          <span>SQLITE + WEBSOCKET</span>
        </div>
      </div>

      <ConfirmDialog
        open={confirmGame}
        title="إعادة ضبط اللعبة؟"
        description="سيتم مسح الجولات والسجل والإحصائيات وتقدّم اللاعبين. اللاعبون والأسئلة ستبقى كما هي."
        confirmLabel="إعادة الضبط"
        onConfirm={() => {
          resetGame();
          sound.error();
          toast("تمت إعادة ضبط اللعبة", "info");
        }}
        onClose={() => setConfirmGame(false)}
      />

      <ConfirmDialog
        open={confirmBank}
        title="استعادة بنك الأسئلة الأصلي؟"
        description="سيتم التراجع عن تعديلات الأسئلة الأساسية وإظهار الأسئلة المخفية. أسئلتك الخاصة لن تُحذف."
        confirmLabel="استعادة المكتبة"
        tone="gold"
        onConfirm={() => {
          resetQuestionBank();
          sound.success();
          toast("تمت استعادة المكتبة الأصلية");
        }}
        onClose={() => setConfirmBank(false)}
      />

      <ConfirmDialog
        open={confirmHard}
        title="حذف جميع البيانات نهائيًا؟"
        description="سيتم حذف كل اللاعبين والأسئلة الخاصة والسجل والإعدادات من هذا المتصفح. ننصح بتنزيل نسخة احتياطية أولًا."
        confirmLabel="نعم، احذف كل شيء"
        onConfirm={() => {
          hardReset();
          sound.error();
          toast("تم حذف جميع البيانات", "info");
        }}
        onClose={() => setConfirmHard(false)}
      />

      <ConfirmDialog
        open={Boolean(pendingImport)}
        title="استيراد نسخة احتياطية؟"
        description="سيتم استبدال كل البيانات الحالية (اللاعبين، الأسئلة، السجل، الإعدادات) بمحتوى الملف. لا يمكن التراجع."
        confirmLabel="استيراد واستبدال"
        tone="gold"
        onConfirm={() => {
          const raw = pendingImport;
          setPendingImport(null);
          if (!raw) return;
          void importData(raw).then((ok) => {
            if (ok) {
              sound.success();
              toast("تم استيراد النسخة الاحتياطية بنجاح");
            } else {
              sound.error();
              toast("تعذر استيراد الملف", "error");
            }
          });
        }}
        onClose={() => setPendingImport(null)}
      />
    </div>
  );
}
