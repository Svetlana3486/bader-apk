"use client";

import { useEffect, useRef, useState } from "react";
import { Music2, Volume2, VolumeX } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { useGame } from "@/lib/store";
import { useMusicHere } from "@/lib/musicHere";
import { cn } from "@/lib/utils";

/* ───── تحميل مشغّل يوتيوب الرسمي (IFrame API) ───── */

interface YTPlayer {
  loadVideoById: (options: { videoId: string; startSeconds?: number }) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  setVolume: (volume: number) => void;
  unMute?: () => void;
  stopVideo: () => void;
  destroy: () => void;
}

declare global {
  interface Window {
    YT?: { Player: new (element: HTMLElement, options: Record<string, unknown>) => YTPlayer };
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytLoading: Promise<void> | null = null;
function loadYouTubeApi(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();
  if (ytLoading) return ytLoading;
  ytLoading = new Promise<void>((resolve) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      resolve();
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    document.head.appendChild(script);
  });
  return ytLoading;
}

function formatClock(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/**
 * مشغّل الأغاني المتزامن مع الخادم.
 * playHere = هل يخرج الصوت من هذا الجهاز (يُفعّل في شاشة البث أو صفحة الأغاني فقط).
 */
export function MusicPlayer({
  playHere,
  variant = "panel",
}: {
  playHere: boolean;
  /** headless = مشغّل خفي يعمل في الخلفية بكل الصفحات */
  variant?: "panel" | "broadcast" | "headless";
}) {
  const { music, serverNow } = useGame();
  const [here, setHere] = useMusicHere();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ytHostRef = useRef<HTMLDivElement | null>(null);
  const ytRef = useRef<YTPlayer | null>(null);
  const [ytReady, setYtReady] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const current = music.current;
  const volume = music.settings.volume;

  const elapsedMs = () => {
    if (!current || music.startedAt === null) return 0;
    const reference = music.paused && music.pausedAt ? music.pausedAt : serverNow();
    return Math.max(0, reference - music.startedAt);
  };

  useEffect(() => {
    const timer = setInterval(() => setNow(serverNow()), 500);
    return () => clearInterval(timer);
  }, [serverNow]);

  /* يوتيوب: إنشاء المشغّل عند الحاجة */
  const needsYouTube = playHere && current?.source === "youtube";
  useEffect(() => {
    if (!needsYouTube || ytRef.current || !ytHostRef.current) return;
    let cancelled = false;
    void loadYouTubeApi().then(() => {
      if (cancelled || !ytHostRef.current || !window.YT) return;
      const host = document.createElement("div");
      ytHostRef.current.appendChild(host);
      ytRef.current = new window.YT.Player(host, {
        width: "100%",
        height: "100%",
        playerVars: { autoplay: 1, controls: 0, disablekb: 1, modestbranding: 1, rel: 0, playsinline: 1 },
        events: { onReady: () => setYtReady(true) },
      });
    });
    return () => {
      cancelled = true;
    };
  }, [needsYouTube]);

  useEffect(() => {
    return () => {
      ytRef.current?.destroy();
      ytRef.current = null;
    };
  }, []);

  /* مزامنة التشغيل مع الخادم */
  useEffect(() => {
    const audio = audioRef.current;
    if (!playHere) {
      audio?.pause();
      ytRef.current?.pauseVideo?.();
      return;
    }
    if (!current) {
      audio?.pause();
      if (ytReady) ytRef.current?.stopVideo();
      return;
    }
    const position = elapsedMs() / 1000;
    if (current.source === "itunes" && audio) {
      ytRef.current?.pauseVideo?.();
      if (audio.dataset.track !== current.id) {
        audio.dataset.track = current.id;
        audio.src = current.ref;
      }
      audio.volume = volume / 100;
      const sync = () => {
        if (Math.abs(audio.currentTime - position) > 1.5) audio.currentTime = Math.min(position, 29.5);
        if (music.paused) audio.pause();
        else void audio.play().catch(() => undefined);
      };
      if (audio.readyState >= 1) sync();
      else audio.onloadedmetadata = sync;
    } else if (current.source === "youtube" && ytReady && ytRef.current) {
      audio?.pause();
      const player = ytRef.current;
      player.unMute?.();
      player.setVolume(volume);
      if (ytHostRef.current?.dataset.track !== current.id) {
        if (ytHostRef.current) ytHostRef.current.dataset.track = current.id;
        player.loadVideoById({ videoId: current.ref, startSeconds: position });
      } else if (Math.abs(player.getCurrentTime() - position) > 2) {
        player.seekTo(position, true);
      }
      if (music.paused) player.pauseVideo();
      else player.playVideo();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playHere, current?.id, music.paused, music.startedAt, volume, ytReady]);

  /* المتصفح يمنع الصوت قبل أول ضغطة — نعيد المحاولة عند أول تفاعل */
  useEffect(() => {
    if (!playHere) return;
    const retry = () => {
      if (!current || music.paused) return;
      if (current.source === "itunes") void audioRef.current?.play().catch(() => undefined);
      else {
        ytRef.current?.unMute?.();
        ytRef.current?.playVideo?.();
      }
    };
    window.addEventListener("pointerdown", retry);
    window.addEventListener("keydown", retry);
    return () => {
      window.removeEventListener("pointerdown", retry);
      window.removeEventListener("keydown", retry);
    };
  }, [playHere, current, music.paused]);

  /* تصحيح الانحراف كل 5 ثوانٍ */
  useEffect(() => {
    if (!playHere || !current || music.paused) return;
    const timer = setInterval(() => {
      const position = elapsedMs() / 1000;
      if (current.source === "itunes" && audioRef.current && Math.abs(audioRef.current.currentTime - position) > 2) {
        audioRef.current.currentTime = Math.min(position, 29.5);
      }
      if (current.source === "youtube" && ytRef.current && ytReady && Math.abs(ytRef.current.getCurrentTime() - position) > 3) {
        ytRef.current.seekTo(position, true);
      }
    }, 5000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playHere, current?.id, music.paused, music.startedAt, ytReady]);

  const elapsed = current ? Math.min(current.durationMs, elapsedMs()) : 0;
  void now;
  const progress = current ? (elapsed / current.durationMs) * 100 : 0;
  const broadcast = variant === "broadcast";
  const showVideo = playHere && current?.source === "youtube";

  if (variant === "headless") {
    // خارج الشاشة بدل الإخفاء: يوتيوب لا يشغّل إطارًا مخفيًا بالكامل
    return (
      <div aria-hidden className="pointer-events-none fixed -left-[9999px] top-0 h-[180px] w-[320px] opacity-0">
        {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
        <audio ref={audioRef} preload="auto" />
        <div ref={ytHostRef} className="h-full w-full" />
      </div>
    );
  }

  return (
    <div className={cn("glass-card overflow-hidden rounded-[1.5rem]", broadcast ? "p-3" : "p-4")}>
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <audio ref={audioRef} preload="auto" className="hidden" />
      <div
        ref={ytHostRef}
        className={cn("overflow-hidden rounded-xl bg-black", showVideo ? "mb-3 aspect-video min-h-[200px] w-full" : "h-0 w-0")}
        aria-hidden={!showVideo}
      />
      {!broadcast ? (
        <button
          type="button"
          onClick={() => setHere(!here)}
          className={cn(
            "mb-3 flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm font-bold transition",
            here ? "border-[#d4af37]/50 bg-[#d4af37]/15 text-[#f5dc9a]" : "border-white/15 bg-white/5 text-white/60 hover:text-white",
          )}
        >
          {here ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          {here ? "الصوت يطلع من هذا الجهاز (بكل الصفحات)" : "الصوت مطفي هنا — اضغط للتشغيل من هذا الجهاز"}
        </button>
      ) : null}
      {current ? (
        <div className="flex items-center gap-3">
          {current.thumbnail ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={current.thumbnail} alt="" className={cn("shrink-0 rounded-xl object-cover", broadcast ? "h-14 w-14" : "h-16 w-16")} />
          ) : (
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-[#d4af37]/20 text-[#d4af37]">
              <Music2 className="h-7 w-7" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-xs font-bold text-[#d4af37]">
              <span className="equalizer h-3 text-[#d4af37]">
                <span />
                <span />
                <span />
                <span />
              </span>
              {music.paused ? "متوقفة مؤقتًا" : "يعمل الآن"}
              {current.source === "itunes" ? " • مقطع 30 ثانية" : ""}
            </p>
            <p className={cn("truncate font-black text-white", broadcast ? "text-lg" : "text-lg")}>{current.title}</p>
            <p className="flex items-center gap-1.5 truncate text-sm text-white/60">
              {current.artist}
              {current.requestedBy.uniqueId !== "admin" ? (
                <>
                  <span className="text-white/30">•</span>
                  <Avatar id={current.requestedBy.uniqueId} name={current.requestedBy.nickname} src={current.requestedBy.avatar} className="h-5 w-5 text-[8px]" />
                  طلب {current.requestedBy.nickname}
                </>
              ) : null}
            </p>
          </div>
        </div>
      ) : (
        <p className="flex items-center gap-2 text-base font-bold text-white/60">
          <Music2 className="h-5 w-5 text-[#d4af37]" />
          {music.settings.enabled ? `اكتب «${music.settings.command} + اسم الأغنية» في التعليقات` : "طلبات الأغاني متوقفة"}
        </p>
      )}
      {current ? (
        <div className="mt-3">
          <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-gradient-to-l from-[#fff1bd] to-[#b8862b] transition-[width] duration-500" style={{ width: `${progress}%` }} />
          </div>
          <div className="mt-1 flex justify-between text-xs font-bold text-white/50" dir="ltr">
            <span>{formatClock(elapsed)}</span>
            <span>{formatClock(current.durationMs)}</span>
          </div>
        </div>
      ) : null}
      {music.queue.length && !broadcast ? (
        <p className="mt-2 text-sm text-white/55">التالي: {music.queue[0].title}{music.queue.length > 1 ? ` (+${music.queue.length - 1})` : ""}</p>
      ) : null}
    </div>
  );
}
