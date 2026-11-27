"use client";

import { useEffect, useRef, useState, type ReactElement } from "react";
import { ImagePlus, Plus, RotateCcw, Save, Trash2, UserMinus } from "lucide-react";
import { Toggle } from "@/components/live/RegistrationSettingsPanel";
import { vipBox } from "@/components/VipName";
import { useGame } from "@/lib/store";
import type { VipMember } from "@/lib/types";
import { cn } from "@/lib/utils";

/** شريط تمرير بسيط لإعدادات البنر */
function Slider({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void }): ReactElement {
  return (
    <label className="block rounded-xl bg-white/[0.03] px-3 py-2">
      <span className="flex items-center justify-between text-sm font-bold text-white/80">
        {label}
        <span className="text-[#f5dc9a]" dir="ltr">
          {value}%
        </span>
      </span>
      <input type="range" min={min} max={max} value={value} onChange={(event) => onChange(Number(event.target.value))} className="mt-1 w-full accent-[#d4af37]" />
    </label>
  );
}

const split = (text: string) =>
  text
    .split(/[,،\n]/)
    .map((item) => item.trim())
    .filter(Boolean);

/** بطاقة عضو واحد: بياناته + البنر حقه */
function VipCard({ vip }: { vip: VipMember }) {
  const { command, toast } = useGame();
  const [accounts, setAccounts] = useState(vip.uniqueIds.map((id) => `@${id}`).join("، "));
  const [names, setNames] = useState(vip.names.join("، "));
  const [badge, setBadge] = useState(vip.badge);
  const [theme, setTheme] = useState<"gold" | "red">(vip.theme ?? "gold");
  const [size, setSize] = useState({ fit: vip.bannerFit, zoom: vip.bannerZoom, x: vip.bannerX, y: vip.bannerY, dim: vip.bannerDim });
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setSize({ fit: vip.bannerFit, zoom: vip.bannerZoom, x: vip.bannerX, y: vip.bannerY, dim: vip.bannerDim });
  }, [vip.bannerFit, vip.bannerZoom, vip.bannerX, vip.bannerY, vip.bannerDim]);

  const payload = (extra: Partial<typeof size> = {}) => {
    const next = { ...size, ...extra };
    return {
      id: vip.id,
      uniqueIds: split(accounts).map((item) => item.replace(/^@/, "")),
      names: split(names),
      badge,
      theme,
      bannerFit: next.fit,
      bannerZoom: next.zoom,
      bannerX: next.x,
      bannerY: next.y,
      bannerDim: next.dim,
    };
  };

  const saveInfo = async () => {
    const ok = await command("vips.save", payload());
    if (ok) toast("تم حفظ بيانات العضو ✅");
  };

  // المقاس يتحفظ لحاله بعد ما توقف تحريك
  const changeSize = (extra: Partial<typeof size>) => {
    setSize((current) => ({ ...current, ...extra }));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void command("vips.save", payload(extra), { silent: true }), 350);
  };

  const upload = async (file: File) => {
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return toast("الصورة لازم تكون PNG أو JPG أو WebP أو GIF", "error");
    if (file.size > 4 * 1024 * 1024) return toast("الصورة كبيرة — الحد 4 ميقا", "error");
    setBusy(true);
    try {
      const response = await fetch(`/api/vip/banner/${encodeURIComponent(vip.id)}`, { method: "POST", headers: { "content-type": file.type }, body: file });
      const body = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!response.ok || !body.ok) throw new Error(body.error || "تعذر رفع الصورة");
      toast("تم حفظ البنر 🎉");
    } catch (error) {
      toast(error instanceof Error ? error.message : "تعذر رفع الصورة", "error");
    } finally {
      setBusy(false);
    }
  };

  const removeBanner = async () => {
    setBusy(true);
    const response = await fetch(`/api/vip/banner/${encodeURIComponent(vip.id)}`, { method: "DELETE" }).catch(() => null);
    setBusy(false);
    if (response?.ok) toast("تم حذف البنر", "info");
    else toast("تعذر حذف البنر", "error");
  };

  const removeMember = async () => {
    if (!window.confirm(`تشيل ${vip.names[0] ?? vip.uniqueIds[0] ?? "العضو"} من أعضاء VIP؟`)) return;
    await command("vips.remove", { id: vip.id });
    toast("تم حذف العضو", "info");
  };

  // المعاينة تستخدم المقاس الحالي فورًا
  const preview = vipBox({ ...vip, theme, bannerFit: size.fit, bannerZoom: size.zoom, bannerX: size.x, bannerY: size.y, bannerDim: size.dim });
  const title = split(names)[0] ?? split(accounts)[0] ?? "عضو VIP";

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
      <div className={cn("flex min-h-[5.25rem] items-center gap-3 rounded-2xl px-4 py-3", preview.className)} style={preview.style}>
        <span className="player-avatar grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 border-[#fde68a] bg-black/50 text-lg">👑</span>
        <span className="flex min-w-0 flex-col">
          <span className={cn("vip-name truncate text-xl", theme === "red" && "vip-red")}>{title}</span>
          <span className={cn("vip-badge mt-1 w-fit text-base", theme === "red" && "vip-red")}>⚡ {badge || "VIP"}</span>
        </span>
      </div>

      {/* لون العضو */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-sm font-bold text-white/75">اللون:</span>
        {(
          [
            ["gold", "👑 ذهبي"],
            ["red", "❤️ أحمر فخم"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => {
              setTheme(value);
              void command("vips.save", { ...payload(), theme: value }, { silent: true });
            }}
            className={cn("btn btn-md", theme === value ? (value === "red" ? "bg-red-700 text-white" : "btn-gold") : "btn-ghost")}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        <label className="block">
          <span className="mb-1 block text-sm font-bold text-white/75">حساب تيك توك</span>
          <input value={accounts} onChange={(event) => setAccounts(event.target.value)} placeholder="@pwrd" dir="ltr" className="field w-full" />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-bold text-white/75">الاسم (اختياري)</span>
          <input value={names} onChange={(event) => setNames(event.target.value)} placeholder="محمد الابرزي" className="field w-full" />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-bold text-white/75">الشارة</span>
          <input value={badge} maxLength={12} onChange={(event) => setBadge(event.target.value)} placeholder="VIP" className="field w-full" />
        </label>
      </div>
      <p className="mt-1 text-xs text-white/45">تقدر تحط أكثر من حساب أو اسم بينهم فاصلة. ⚠️ الاسم أي أحد يقدر يكتبه — الحساب أضمن.</p>

      <div className="mt-3 space-y-2">
        <Toggle checked={size.fit} onChange={(fit) => changeSize({ fit })} label="البنر: ملء تلقائي" hint="طفّه عشان تكبّر وتصغّر الصورة بنفسك" />
        <div className="grid gap-2 sm:grid-cols-2">
          {!size.fit ? <Slider label="حجم الصورة" value={size.zoom} min={50} max={400} onChange={(zoom) => changeSize({ zoom })} /> : null}
          <Slider label="المكان: يمين ↔ يسار" value={size.x} min={0} max={100} onChange={(x) => changeSize({ x })} />
          <Slider label="المكان: فوق ↕ تحت" value={size.y} min={0} max={100} onChange={(y) => changeSize({ y })} />
          <Slider label="التغميق" value={size.dim} min={0} max={85} onChange={(dim) => changeSize({ dim })} />
        </div>
      </div>

      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
          event.target.value = "";
        }}
      />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn btn-gold btn-md" onClick={() => void saveInfo()}>
          <Save className="h-5 w-5" />
          حفظ البيانات
        </button>
        <button type="button" className="btn btn-violet btn-md" disabled={busy} onClick={() => input.current?.click()}>
          <ImagePlus className="h-5 w-5" />
          {busy ? "جاري الرفع…" : "صورة البنر"}
        </button>
        <button type="button" className="btn btn-ghost btn-md" disabled={busy || !vip.bannerVersion} onClick={() => void removeBanner()}>
          <Trash2 className="h-5 w-5" />
          حذف البنر
        </button>
        <button type="button" className="btn btn-ghost btn-md" onClick={() => changeSize({ fit: true, zoom: 100, x: 50, y: 50, dim: 45 })}>
          <RotateCcw className="h-4 w-4" />
          المقاس الافتراضي
        </button>
        <button type="button" className="btn btn-ghost btn-md text-rose-300" onClick={() => void removeMember()}>
          <UserMinus className="h-5 w-5" />
          حذف العضو
        </button>
      </div>
    </div>
  );
}

/** إدارة أعضاء VIP: إضافة وتعديل وحذف + بنر لكل عضو */
export function VipBannerPanel() {
  const { config, command, toast } = useGame();
  const vips = config.vips ?? [];
  const [account, setAccount] = useState("");
  const [name, setName] = useState("");
  const [badge, setBadge] = useState("VIP");

  const add = async () => {
    const uniqueIds = split(account).map((item) => item.replace(/^@/, ""));
    const names = split(name);
    if (!uniqueIds.length && !names.length) return toast("اكتب حساب تيك توك أو اسم", "error");
    const ok = await command("vips.save", { uniqueIds, names, badge });
    if (ok) {
      toast("تمت إضافة العضو 👑");
      setAccount("");
      setName("");
      setBadge("VIP");
    }
  };

  return (
    <div className="mt-5 rounded-2xl border border-[#d4af37]/30 bg-black/40 p-5">
      <p className="text-lg font-black text-white">👑 أعضاء VIP ({vips.length})</p>
      <p className="mt-1 text-sm leading-6 text-white/60">
        أعضاء VIP يطلعون بتاج واسم ذهبي وشارة وبنر خاص في كل الموقع. مقاس البنر المناسب <b className="text-[#f5dc9a]">1200 × 300</b>.
      </p>

      {/* إضافة عضو */}
      <div className="mt-4 rounded-2xl border border-dashed border-[#d4af37]/40 p-4">
        <p className="mb-2 font-bold text-white">➕ إضافة عضو جديد</p>
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_8rem_auto]">
          <input value={account} onChange={(event) => setAccount(event.target.value)} placeholder="@حساب_تيك_توك" dir="ltr" className="field" aria-label="حساب تيك توك" />
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="الاسم (اختياري)" className="field" aria-label="الاسم" />
          <input value={badge} maxLength={12} onChange={(event) => setBadge(event.target.value)} placeholder="الشارة" className="field" aria-label="الشارة" />
          <button type="button" className="btn btn-gold btn-md" onClick={() => void add()}>
            <Plus className="h-5 w-5" />
            إضافة
          </button>
        </div>
      </div>

      <div className="mt-4 space-y-4">
        {vips.length ? vips.map((vip) => <VipCard key={vip.id} vip={vip} />) : <p className="text-white/55">ما فيه أعضاء للحين.</p>}
      </div>
    </div>
  );
}
