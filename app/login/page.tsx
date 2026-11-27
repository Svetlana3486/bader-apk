"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Eye, EyeOff, Lock, LogIn, MonitorPlay } from "lucide-react";
import { Logo } from "@/components/Logo";

function LoginForm() {
  const params = useSearchParams();
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const target = (() => {
    const next = params.get("next") ?? "/";
    // منع إعادة التوجيه لمواقع خارجية
    return next.startsWith("/") && !next.startsWith("//") ? next : "/";
  })();

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!password) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !data.ok) {
        setError(data.error ?? "تعذر تسجيل الدخول");
        setLoading(false);
        return;
      }
      window.location.href = target;
    } catch {
      setError("تعذر الاتصال بالخادم");
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} className="glass-card neon-frame w-full max-w-md rounded-[2rem] p-6 sm:p-8">
      <div className="flex justify-center">
        <Logo size="lg" />
      </div>
      <h1 className="font-display mt-7 text-center text-3xl font-bold text-white">لوحة التحكم</h1>
      <p className="mt-2 text-center text-base text-white/60">أدخل كلمة مرور الإدارة للمتابعة</p>

      <label htmlFor="password" className="mt-7 flex items-center gap-2 text-base font-bold text-white/80">
        <Lock className="h-5 w-5 text-cyan-300" />
        كلمة المرور
      </label>
      <div className="relative mt-2">
        <input
          id="password"
          type={show ? "text" : "password"}
          value={password}
          autoFocus
          autoComplete="current-password"
          onChange={(event) => setPassword(event.target.value)}
          className="field field-lg pl-14"
          dir="ltr"
        />
        <button
          type="button"
          onClick={() => setShow((value) => !value)}
          className="absolute left-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-xl text-white/60 hover:text-white"
          aria-label={show ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
        >
          {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
        </button>
      </div>
      {error ? (
        <p role="alert" className="mt-3 rounded-xl border border-rose-400/40 bg-rose-500/10 px-4 py-2 text-base font-bold text-rose-200">
          {error}
        </p>
      ) : null}
      <button type="submit" disabled={loading || !password} className="btn btn-gold btn-xl mt-6 w-full">
        <LogIn className="h-6 w-6" />
        {loading ? "جاري الدخول…" : "دخول"}
      </button>
      <a href="/broadcast" className="btn btn-ghost btn-md mt-3 w-full">
        <MonitorPlay className="h-5 w-5" />
        وضع البث للمشاهدين (بدون تسجيل)
      </a>
      <p className="dev-credit mt-5 text-center">
        💻 برمجة وتطوير: <b>محمد الابرزي</b>
        <br />🛡️ الموقع تحت حماية المبرمج <b>محمد الابرزي</b>
      </p>
    </form>
  );
}

export default function LoginPage() {
  return (
    <div className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="app-backdrop" aria-hidden>
        <span className="orb left-[-10%] top-[-10%] h-[420px] w-[420px] bg-violet-700/40" />
        <span className="orb bottom-[-15%] right-[-8%] h-[380px] w-[380px] bg-cyan-500/25" />
      </div>
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
