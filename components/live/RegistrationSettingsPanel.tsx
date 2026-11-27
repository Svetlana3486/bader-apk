"use client";

import { useEffect, useState } from "react";
import { DoorClosed, DoorOpen, KeyRound, RotateCcw, Save, Settings2 } from "lucide-react";
import { useGame } from "@/lib/store";
import { sound } from "@/lib/sound";
import type { RegistrationSettings } from "@/lib/types";
import { cn, formatDuration } from "@/lib/utils";

export function Toggle({
  checked,
  onChange,
  label,
  hint,
  disabled = false,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  hint?: string;
  disabled?: boolean;
}) {
  return (
    <label className={cn("toggle-row", disabled && "opacity-45")}>
      <span className="min-w-0">
        <span className="block text-base font-bold text-white">{label}</span>
        {hint ? <span className="mt-0.5 block text-sm leading-6 text-white/55">{hint}</span> : null}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn("switch", checked && "switch-on")}
      >
        <span className="switch-thumb" />
      </button>
    </label>
  );
}

/** لوحة إعدادات التسجيل التلقائي من تعليقات البث */
export function RegistrationSettingsPanel() {
  const { config, command, toast, serverNow } = useGame();
  const registration = config.registration;
  const [draft, setDraft] = useState<RegistrationSettings>(registration.settings);
  const [dirty, setDirty] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!dirty) setDraft(registration.settings);
  }, [registration.settings, dirty]);

  useEffect(() => {
    const timer = setInterval(() => setNow(serverNow()), 1000);
    return () => clearInterval(timer);
  }, [serverNow]);

  const patch = (value: Partial<RegistrationSettings>) => {
    setDraft((current) => ({ ...current, ...value }));
    setDirty(true);
  };

  const save = async () => {
    if (!draft.keyword.trim()) {
      sound.error();
      toast("كلمة التسجيل لا يمكن أن تكون فارغة", "error");
      return;
    }
    const result = await command("registration.update", draft);
    if (result) {
      setDirty(false);
      sound.success();
      toast("تم حفظ إعدادات التسجيل");
    }
  };

  const quick = async (enabled: boolean) => {
    const result = await command(enabled ? "registration.open" : "registration.close");
    if (result) {
      sound.click();
      toast(enabled ? "تم فتح التسجيل ✅" : "تم إغلاق التسجيل", "info");
    }
  };

  return (
    <section className="glass-card rounded-[1.75rem] p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="icon-tile icon-tile-violet">
            <Settings2 className="h-6 w-6" />
          </span>
          <div>
            <h2 className="font-display text-2xl font-bold text-white">إعدادات التسجيل</h2>
            <p className="text-sm text-white/60">يُسجَّل فقط من يكتب كلمة التسجيل في التعليقات</p>
          </div>
        </div>
        <span className={cn("status-pill text-base", registration.open ? "status-ready" : "status-paused")}>
          {registration.open ? "التسجيل مفتوح" : "التسجيل مغلق"}
        </span>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <button type="button" onClick={() => void quick(true)} disabled={registration.open} className="btn btn-gold btn-lg">
          <DoorOpen className="h-5 w-5" />
          فتح التسجيل
        </button>
        <button type="button" onClick={() => void quick(false)} disabled={!registration.open} className="btn btn-ghost btn-lg">
          <DoorClosed className="h-5 w-5" />
          إغلاق التسجيل
        </button>
      </div>
      {registration.open && registration.closesAt ? (
        <p className="mt-3 rounded-xl bg-amber-300/10 px-4 py-2 text-center text-base font-bold text-amber-100">
          يُغلق تلقائيًا بعد {formatDuration(registration.closesAt - now)}
        </p>
      ) : null}
      <p className="mt-3 text-sm text-white/55">
        سجّل في هذه الجلسة: <b className="text-white">{registration.sessionRegistered}</b> • طلبات مرفوضة:{" "}
        <b className="text-white">{registration.rejected}</b>
      </p>

      <div className="mt-5 space-y-3">
        <div>
          <label htmlFor="reg-keyword" className="mb-2 flex items-center gap-2 text-base font-bold text-white/85">
            <KeyRound className="h-5 w-5 text-amber-300" />
            كلمة التسجيل
          </label>
          <input
            id="reg-keyword"
            value={draft.keyword}
            maxLength={80}
            onChange={(event) => patch({ keyword: event.target.value })}
            className="field field-lg text-center text-2xl font-black"
          />
          <p className="mt-2 text-sm text-white/55">يمكنك وضع أكثر من كلمة مفصولة بفاصلة، مثل: دخول، ادخل، أشارك</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => patch({ matchMode: "word" })}
              className={cn("filter-pill justify-center", draft.matchMode === "word" && "filter-pill-active")}
            >
              ضمن التعليق
            </button>
            <button
              type="button"
              onClick={() => patch({ matchMode: "exact" })}
              className={cn("filter-pill justify-center", draft.matchMode === "exact" && "filter-pill-active")}
            >
              تطابق تام فقط
            </button>
          </div>
        </div>

        <Toggle checked={draft.enabled} onChange={(value) => patch({ enabled: value })} label="تفعيل التسجيل" hint="عند الإيقاف تُتجاهل كل طلبات التسجيل" />

        <div className="toggle-row">
          <span>
            <span className="block text-base font-bold text-white">الحد الأقصى للمشاركين</span>
            <span className="block text-sm text-white/55">0 = بلا حد</span>
          </span>
          <input
            type="number"
            min={0}
            max={5000}
            value={draft.maxParticipants}
            onChange={(event) => patch({ maxParticipants: Math.max(0, Number(event.target.value) || 0) })}
            className="field w-28 text-center text-lg font-bold"
            aria-label="الحد الأقصى للمشاركين"
          />
        </div>

        <Toggle
          checked={draft.oncePerSession}
          onChange={(value) => patch({ oncePerSession: value })}
          label="التسجيل مرة واحدة فقط"
          hint="كل حساب يسجّل مرة واحدة في جلسة التسجيل حتى لو حُذف لاحقًا"
        />
        <Toggle
          checked={draft.allowReRegisterAfterDelete}
          disabled={draft.oncePerSession}
          onChange={(value) => patch({ allowReRegisterAfterDelete: value })}
          label="السماح بإعادة التسجيل بعد حذف الاسم"
          hint={draft.oncePerSession ? "معطّل لأن «التسجيل مرة واحدة» مفعّل" : "المحذوف يستطيع كتابة الكلمة من جديد"}
        />
        <Toggle
          checked={draft.preventDuplicateNames}
          onChange={(value) => patch({ preventDuplicateNames: value })}
          label="منع الحسابات المكررة"
          hint="رفض الحسابات التي تحمل نفس الاسم الظاهر لمشارك موجود (نفس الحساب لا يتكرر أبدًا)"
        />
        <Toggle
          checked={draft.autoClose}
          onChange={(value) => patch({ autoClose: value })}
          label="إغلاق التسجيل تلقائيًا"
          hint="عند اكتمال العدد الأقصى أو انتهاء مدة التسجيل"
        />
        <div className={cn("toggle-row", !draft.autoClose && "opacity-45")}>
          <span>
            <span className="block text-base font-bold text-white">مدة التسجيل (دقائق)</span>
            <span className="block text-sm text-white/55">0 = بدون مدة — تبدأ عند فتح التسجيل</span>
          </span>
          <input
            type="number"
            min={0}
            max={600}
            disabled={!draft.autoClose}
            value={draft.durationMinutes}
            onChange={(event) => patch({ durationMinutes: Math.max(0, Number(event.target.value) || 0) })}
            className="field w-28 text-center text-lg font-bold"
            aria-label="مدة التسجيل بالدقائق"
          />
        </div>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-[1fr_auto]">
        <button type="button" onClick={() => void save()} disabled={!dirty} className="btn btn-gold btn-lg">
          <Save className="h-5 w-5" />
          {dirty ? "حفظ الإعدادات" : "الإعدادات محفوظة"}
        </button>
        <button
          type="button"
          onClick={() => {
            void command("registration.resetSession").then((ok) => {
              if (ok) toast("بدأت جلسة تسجيل جديدة — صُفّرت قائمة «سجّل سابقًا»", "info");
            });
          }}
          className="btn btn-ghost btn-lg"
          title="تصفير سجل من سجّلوا سابقًا ومن تم حذفهم"
        >
          <RotateCcw className="h-5 w-5" />
          جلسة جديدة
        </button>
      </div>
    </section>
  );
}
