"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, FlaskConical, Link2, MessageSquareText, Plug, PlugZap, Radio, Send, UserPlus, Users } from "lucide-react";
import { LIVE_STATUS_TEXT, LiveStatusBadge } from "@/components/live/LiveStatusBadge";
import { useGame } from "@/lib/store";
import { sound } from "@/lib/sound";
import { cn, formatDuration } from "@/lib/utils";
import { DEFAULT_LIVE_URL, primaryKeyword } from "@/lib/constants";

const URL_KEY = "bader-live-url";

export function LiveConnectPanel() {
  const { live, command, toast, state, serverNow, config } = useGame();
  const [url, setUrl] = useState("");
  const [simulate, setSimulate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [testName, setTestName] = useState("");
  const [testUser, setTestUser] = useState("");
  const [testComment, setTestComment] = useState("");

  useEffect(() => {
    try {
      setUrl(window.localStorage.getItem(URL_KEY) || DEFAULT_LIVE_URL);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNow(serverNow()), 1000);
    return () => clearInterval(timer);
  }, [serverNow]);

  const connected = live.status === "connected";
  const pending = live.status === "connecting" || live.status === "reconnecting";
  const tiktokCount = state.players.filter((player) => player.source === "tiktok").length;

  const connect = async () => {
    if (!simulate && !url.trim()) {
      sound.error();
      toast("الصق رابط البث أولًا — مثال: tiktok.com/@username/live", "error");
      return;
    }
    try {
      window.localStorage.setItem(URL_KEY, url.trim());
    } catch {
      /* ignore */
    }
    sound.click();
    setBusy(true);
    const result = await command("live.connect", { url: url.trim(), simulate }, { silent: true });
    setBusy(false);
    if (result) {
      sound.success();
      toast(simulate ? "تم تشغيل وضع المحاكاة" : "تم الاتصال بالبث المباشر 🎉");
    } else {
      sound.error();
    }
  };

  const disconnect = async () => {
    setBusy(true);
    await command("live.disconnect");
    setBusy(false);
    toast("تم قطع الاتصال بالبث", "info");
  };

  const sendTest = async () => {
    await command("live.testComment", {
      nickname: testName || "مشاهد تجريبي",
      uniqueId: testUser,
      comment: testComment || primaryKeyword(config.registration.settings.keyword),
    });
    sound.click();
  };

  return (
    <section className="glass-card neon-frame relative overflow-hidden rounded-[1.75rem] p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="icon-tile icon-tile-pink">
            <Radio className="h-6 w-6" />
          </span>
          <div>
            <h2 className="font-display text-2xl font-bold text-white">الاتصال بالبث</h2>
            <p className="text-sm text-white/60">الصق رابط بث TikTok المباشر واضغط Connect LIVE</p>
          </div>
        </div>
        <LiveStatusBadge live={live} large />
      </div>

      <div className="mt-5 space-y-3">
        <label htmlFor="live-url" className="flex items-center gap-2 text-base font-bold text-white/80">
          <Link2 className="h-5 w-5 text-cyan-300" />
          رابط البث أو اسم الحساب
        </label>
        <input
          id="live-url"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !connected && !pending) void connect();
          }}
          disabled={connected || pending || busy}
          dir="ltr"
          inputMode="url"
          autoComplete="off"
          placeholder="https://www.tiktok.com/@username/live"
          className="field field-lg text-left"
        />
        {url.trim() !== DEFAULT_LIVE_URL && !connected && !pending ? (
          <button type="button" onClick={() => setUrl(DEFAULT_LIVE_URL)} className="btn btn-ghost btn-sm">
            استخدم حسابي <span dir="ltr">@ba.d90</span>
          </button>
        ) : null}
        {live.username ? (
          <p className="text-base text-white/70">
            الحساب المستخرج: <span className="font-black text-cyan-200" dir="ltr">@{live.username}</span>
          </p>
        ) : null}

        <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-amber-300/20 bg-amber-300/[0.05] px-4 py-3">
          <input
            type="checkbox"
            checked={simulate}
            disabled={connected || pending}
            onChange={(event) => setSimulate(event.target.checked)}
            className="h-5 w-5 accent-amber-400"
          />
          <FlaskConical className="h-5 w-5 text-amber-300" />
          <span className="text-base font-bold text-white/85">وضع المحاكاة (تجربة بدون بث حقيقي)</span>
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => void connect()}
            disabled={connected || pending || busy}
            className="btn btn-live btn-xl"
          >
            <PlugZap className="h-6 w-6" />
            {pending || busy ? "جاري الاتصال…" : "Connect LIVE"}
          </button>
          <button
            type="button"
            onClick={() => void disconnect()}
            disabled={(!connected && !pending && live.status !== "error") || busy}
            className="btn btn-ghost btn-xl"
          >
            <Plug className="h-6 w-6" />
            Disconnect
          </button>
        </div>
      </div>

      {live.error && live.status !== "connected" ? (
        <div
          role="alert"
          className={cn(
            "mt-4 flex items-start gap-3 rounded-2xl border p-4 text-base leading-7",
            live.status === "reconnecting"
              ? "border-amber-300/30 bg-amber-300/10 text-amber-100"
              : "border-rose-400/35 bg-rose-500/10 text-rose-100",
          )}
        >
          <AlertTriangle className="mt-1 h-5 w-5 shrink-0" />
          <div>
            <p className="font-bold">{LIVE_STATUS_TEXT[live.status]}</p>
            <p>{live.error}</p>
            {live.status === "reconnecting" && live.nextRetryAt ? (
              <p className="mt-1 text-sm opacity-80">
                المحاولة {live.reconnectAttempt} — بعد {formatDuration(live.nextRetryAt - now)}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<Radio className="h-5 w-5" />} label="حالة الاتصال" value={LIVE_STATUS_TEXT[live.status]} small />
        <Stat icon={<MessageSquareText className="h-5 w-5" />} label="التعليقات المستلمة" value={live.commentCount} />
        <Stat icon={<UserPlus className="h-5 w-5" />} label="سجّلوا من البث" value={live.registeredCount} />
        <Stat icon={<Users className="h-5 w-5" />} label="المشاركون المسجلون" value={state.players.length} hint={`${tiktokCount} من TikTok`} />
      </div>
      {connected ? (
        <p className="mt-3 text-sm text-white/55">
          متصل منذ {live.connectedAt ? formatDuration(now - live.connectedAt) : "—"}
          {live.viewerCount !== null ? ` • ${live.viewerCount} مشاهد` : ""}
          {live.roomId ? ` • الغرفة ${live.roomId}` : ""}
        </p>
      ) : null}

      {/* تعليق تجريبي */}
      <details className="mt-5 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <summary className="cursor-pointer text-base font-bold text-white/80">🧪 إرسال تعليق تجريبي (لاختبار التسجيل)</summary>
        <p className="mt-2 text-sm text-white/55">يمر التعليق بنفس قواعد التسجيل تمامًا — مفيد لاختبار الإعدادات قبل البث.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <input value={testName} onChange={(event) => setTestName(event.target.value)} placeholder="الاسم الظاهر" className="field" />
          <input value={testUser} onChange={(event) => setTestUser(event.target.value)} dir="ltr" placeholder="username" className="field text-left" />
          <input
            value={testComment}
            onChange={(event) => setTestComment(event.target.value)}
            placeholder={`التعليق (افتراضيًا: ${primaryKeyword(config.registration.settings.keyword)})`}
            className="field"
          />
        </div>
        <button type="button" onClick={() => void sendTest()} className="btn btn-violet btn-md mt-3">
          <Send className="h-5 w-5" />
          إرسال التعليق
        </button>
      </details>
    </section>
  );
}

function Stat({ icon, label, value, hint, small = false }: { icon: React.ReactNode; label: string; value: string | number; hint?: string; small?: boolean }) {
  return (
    <div className="stat-tile">
      <span className="flex items-center gap-2 text-sm font-bold text-white/60">
        <span className="text-cyan-300">{icon}</span>
        {label}
      </span>
      <span className={cn("mt-1 block font-black text-white", small ? "text-lg" : "text-3xl")}>{value}</span>
      {hint ? <span className="text-xs text-white/45">{hint}</span> : null}
    </div>
  );
}
