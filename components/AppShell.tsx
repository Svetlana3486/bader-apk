"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  Dices,
  Gamepad2,
  Music2,
  History,
  LibraryBig,
  LogOut,
  Maximize,
  Minimize,
  MonitorPlay,
  Radio,
  Settings,
  ShieldCheck,
  Volume2,
  VolumeX,
  WifiOff,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { MusicPlayer } from "@/components/MusicPlayer";
import { useMusicHere } from "@/lib/musicHere";
import { Toaster } from "@/components/Toaster";
import { LiveStatusBadge } from "@/components/live/LiveStatusBadge";
import { useGame } from "@/lib/store";
import { sound } from "@/lib/sound";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "اللعبة", short: "اللعبة", icon: Gamepad2 },
  { href: "/live", label: "TikTok LIVE", short: "LIVE", icon: Radio },
  { href: "/music", label: "الأغاني", short: "الأغاني", icon: Music2 },
  { href: "/games", label: "الألعاب", short: "الألعاب", icon: Dices },
  { href: "/admin", label: "لوحة الإدارة", short: "الإدارة", icon: ShieldCheck },
  { href: "/questions", label: "بنك الأسئلة", short: "الأسئلة", icon: LibraryBig },
  { href: "/history", label: "السجل والجولات", short: "السجل", icon: History },
  { href: "/settings", label: "الإعدادات", short: "الإعدادات", icon: Settings },
];

export function useFullscreen() {
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const handler = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", handler);
    handler();
    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);

  const toggle = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      /* المتصفح لا يدعم ملء الشاشة */
    }
  };

  return { isFullscreen, toggle };
}

function Backdrop() {
  return (
    <div className="app-backdrop" aria-hidden>
      <span className="orb left-[-14%] top-[-8%] h-[480px] w-[480px] animate-float bg-violet-700/35" />
      <span className="orb right-[-10%] top-[10%] h-[380px] w-[380px] animate-float bg-cyan-500/20 [animation-delay:2s]" />
      <span className="orb bottom-[-18%] left-[28%] h-[420px] w-[420px] animate-float bg-amber-500/10 [animation-delay:4s]" />
    </div>
  );
}

export function LoadingScreen({ label = "نُجهّز الساحة…" }: { label?: string }) {
  return (
    <div className="grid min-h-dvh place-items-center px-6">
      <Backdrop />
      <div className="flex flex-col items-center gap-7">
        <Logo size="lg" />
        <div className="flex items-center gap-3 text-lg font-bold text-cyan-200/80">
          <span className="equalizer text-cyan-300">
            <span />
            <span />
            <span />
            <span />
          </span>
          {label}
        </div>
        <div className="h-1.5 w-48 overflow-hidden rounded-full bg-white/10">
          <motion.div
            className="h-full w-1/2 rounded-full bg-gradient-to-l from-amber-200 via-amber-400 to-amber-700"
            animate={{ x: ["-120%", "260%"] }}
            transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
          />
        </div>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { hydrated, state, updateSettings, toast, connection, role, live } = useGame();
  const pathname = usePathname();
  const { isFullscreen, toggle } = useFullscreen();
  const muted = state.settings.muted;
  const [musicHere] = useMusicHere();

  const bare = pathname.startsWith("/broadcast") || pathname.startsWith("/login");
  const headerRef = useRef<HTMLElement | null>(null);

  // نقيس ارتفاع الشريط العلوي (يتغير مع حجم الشعار) لضبط العناصر الثابتة تحته
  useEffect(() => {
    const element = headerRef.current;
    if (!element) return;
    const apply = () => document.documentElement.style.setProperty("--header-h", `${Math.round(element.getBoundingClientRect().height)}px`);
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(element);
    return () => observer.disconnect();
  }, [hydrated, bare]);

  if (bare) {
    return (
      <>
        {children}
        <Toaster />
      </>
    );
  }

  const toggleSound = () => {
    sound.unlock();
    const next = !muted;
    updateSettings({ muted: next });
    sound.setMuted(next);
    if (!next) sound.click();
    toast(next ? "تم كتم الأصوات" : "تم تشغيل الأصوات", "info");
  };

  const logout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      window.location.href = "/login";
    }
  };

  if (!hydrated) {
    return (
      <>
        <LoadingScreen label={connection === "closed" ? "جاري الاتصال بالخادم…" : "نُجهّز الساحة…"} />
        <Toaster />
      </>
    );
  }

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <div className="relative flex min-h-dvh flex-col pb-[calc(5.5rem+env(safe-area-inset-bottom))] xl:pb-0">
      <Backdrop />

      <header ref={headerRef} className="sticky top-0 z-40 border-b border-white/10 bg-[#050403]/75 backdrop-blur-2xl">
        <div className="mx-auto flex w-full max-w-[1720px] items-center justify-between gap-3 px-4 py-2 sm:px-6 lg:px-8">
          <Logo size="header" className="shrink-0" />

          {/* القائمة: تتحول لأيقونات فقط عندما يضيق المكان (مثلًا عند تكبير الشعار) */}
          <div className="@container hidden min-w-0 flex-1 xl:block">
            <nav className="no-scrollbar flex items-center justify-center gap-1 overflow-x-auto" aria-label="التنقل الرئيسي">
              {NAV.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={item.label}
                    aria-label={item.label}
                    className={cn("nav-link shrink-0", active && "nav-link-active")}
                  >
                    <item.icon className={cn("h-6 w-6 @[64rem]:h-5 @[64rem]:w-5", active && "text-cyan-300")} />
                    <span className="hidden @[64rem]:inline">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Link href="/live" className="hidden sm:block" aria-label="حالة البث">
              <LiveStatusBadge live={live} />
            </Link>
            <a
              href="/broadcast"
              target="_blank"
              rel="noopener"
              className="btn btn-live btn-sm hidden md:inline-flex"
              title="فتح وضع البث للمشاهدين في نافذة جديدة"
            >
              <MonitorPlay className="h-5 w-5" />
              وضع البث
            </a>
            <button
              type="button"
              onClick={toggleSound}
              className={cn("icon-btn", muted && "border-rose-500/30 text-rose-300")}
              aria-label={muted ? "تشغيل الأصوات" : "كتم الأصوات"}
              title={muted ? "تشغيل الأصوات" : "كتم الأصوات"}
            >
              {muted ? <VolumeX className="h-6 w-6" /> : <Volume2 className="h-6 w-6" />}
            </button>
            <button
              type="button"
              onClick={() => {
                void toggle();
                sound.click();
              }}
              className="icon-btn"
              aria-label={isFullscreen ? "الخروج من ملء الشاشة" : "ملء الشاشة"}
              title={isFullscreen ? "الخروج من ملء الشاشة" : "ملء الشاشة"}
            >
              {isFullscreen ? <Minimize className="h-6 w-6" /> : <Maximize className="h-6 w-6" />}
            </button>
            {role === "admin" ? (
              <button type="button" onClick={() => void logout()} className="icon-btn hidden sm:inline-flex" aria-label="تسجيل الخروج" title="تسجيل الخروج">
                <LogOut className="h-6 w-6" />
              </button>
            ) : null}
          </div>
        </div>
      </header>

      {connection !== "open" ? (
        <div className="sticky top-[var(--header-h)] z-30 flex items-center justify-center gap-2 bg-amber-500/90 px-4 py-2 text-center text-base font-bold text-black">
          <WifiOff className="h-5 w-5" />
          انقطع الاتصال بالخادم — جاري إعادة الاتصال تلقائيًا…
        </div>
      ) : role === "viewer" ? (
        <div className="sticky top-[var(--header-h)] z-30 flex flex-wrap items-center justify-center gap-3 bg-rose-600/90 px-4 py-2 text-center text-base font-bold text-white">
          انتهت جلسة الإدارة — لا يمكن تنفيذ أي إجراء.
          <a href={`/login?next=${encodeURIComponent(pathname)}`} className="rounded-lg bg-white px-3 py-1 text-rose-700">
            تسجيل الدخول
          </a>
        </div>
      ) : null}

      <main className="relative z-10 flex-1">{children}</main>
      {/* مشغّل الأغاني الدائم: يبقى يعمل أثناء التنقل بين الصفحات */}
      <MusicPlayer playHere={musicHere} variant="headless" />

      <footer className="relative z-10 mt-10 border-t border-white/10 py-6">
        <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 sm:px-8">
          <p className="hidden text-sm font-semibold text-white/45 xl:block">تحديات بدر — منصة تحديات تفاعلية متصلة ببث TikTok LIVE 🎮</p>
          {/* حقوق البرمجة */}
          <div className="dev-credit flex w-full flex-col items-center gap-1 text-center xl:w-auto xl:items-end xl:text-left">
            <span>💻 برمجة وتطوير: <b>محمد الابرزي</b> — جميع الحقوق محفوظة © {new Date().getFullYear()}</span>
            <span>🛡️ الموقع تحت حماية المبرمج <b>محمد الابرزي</b></span>
          </div>
          <div className="hidden items-center gap-3 text-xs font-bold tracking-[0.25em] text-white/30 xl:flex">
            <span>BADER CHALLENGES</span>
            <span className="h-1 w-1 rounded-full bg-cyan-400/60" />
            <span>v2.0</span>
          </div>
        </div>
      </footer>

      {/* شريط تنقل سفلي كبير للجوال */}
      <nav
        className="bottom-nav fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-white/10 bg-[#060504]/92 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-2xl xl:hidden"
        aria-label="التنقل السفلي"
      >
        {NAV.slice(0, 6).map((item) => {
          const active = isActive(item.href);
          return (
            <Link key={item.href} href={item.href} className={cn("bottom-nav-item", active && "bottom-nav-item-active")}>
              <item.icon className="h-7 w-7" />
              <span>{item.short}</span>
            </Link>
          );
        })}
      </nav>

      <Toaster />
    </div>
  );
}
