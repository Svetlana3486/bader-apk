"use client";

import { Info, MonitorPlay, Radio } from "lucide-react";
import { PlayersPanel } from "@/components/PlayersPanel";
import { Leaderboard } from "@/components/Leaderboard";
import { LiveConnectPanel } from "@/components/live/LiveConnectPanel";
import { CommentFeed, LogPanel, RecentJoins } from "@/components/live/LiveFeeds";
import { RegistrationSettingsPanel } from "@/components/live/RegistrationSettingsPanel";

export default function LiveControlCenterPage() {
  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 pb-8 pt-6 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-pink-400/30 bg-pink-500/10 px-4 py-1.5 text-sm font-black tracking-wider text-pink-200">
            <Radio className="h-4 w-4" />
            TikTok LIVE
          </span>
          <h1 className="font-display neon-title mt-3 text-[clamp(2rem,7vw,3.4rem)] font-bold text-white">TikTok LIVE Control Center</h1>
          <p className="mt-2 max-w-2xl text-lg leading-8 text-white/60">
            اربط البث، وكل مشاهد يكتب كلمة التسجيل يُضاف تلقائيًا مع اسمه وصورته — والقائمة تتحدث مباشرة.
          </p>
        </div>
        <a href="/broadcast" target="_blank" rel="noopener" className="btn btn-live btn-lg">
          <MonitorPlay className="h-6 w-6" />
          فتح وضع البث
        </a>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <div className="space-y-5">
          <LiveConnectPanel />
          <div className="glass-card rounded-[1.5rem] p-4">
            <p className="mb-2 text-base font-bold text-white/70">✨ أحدث المنضمين</p>
            <RecentJoins big />
          </div>
          <PlayersPanel maxHeight="min(65vh, 680px)" />
        </div>
        <div className="space-y-5">
          <RegistrationSettingsPanel />
          <CommentFeed />
          <Leaderboard />
          <LogPanel />
        </div>
      </div>

      <aside className="glass-card mt-6 flex items-start gap-3 rounded-[1.5rem] border-amber-300/20 p-5 text-base leading-8 text-white/70">
        <Info className="mt-1 h-6 w-6 shrink-0 text-amber-300" />
        <p>
          <b className="text-amber-100">تنبيه مهم:</b> الاتصال ببث TikTok يتم من الخادم عبر مكتبة{" "}
          <span dir="ltr">tiktok-live-connector</span> وهي مكتبة <b>غير رسمية</b> وغير تابعة لـ TikTok، تعتمد على خادم توقيع
          خارجي (Euler Stream). قد تتوقف أو تتأخر إذا غيّرت TikTok نظامها أو عند تجاوز حد الطلبات المجاني. لا نطلب ولا نخزّن أي
          كلمة مرور أو كوكيز لحسابك — الاتصال للقراءة فقط.
        </p>
      </aside>
    </div>
  );
}
