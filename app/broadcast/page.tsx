"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Maximize, Minimize, Music2, Users, Volume2, VolumeX } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { CategoryIcon } from "@/components/CategoryIcon";
import { ShineName } from "@/components/ShineName";
import { LoadingScreen, useFullscreen } from "@/components/AppShell";
import { Wheel } from "@/components/Wheel";
import { GAME_VIEWS } from "@/components/minigames/registry";
import { MINI_GAME_MAP } from "@/lib/minigames/core";
import { Leaderboard } from "@/components/Leaderboard";
import { MusicPlayer } from "@/components/MusicPlayer";
import { LiveStatusBadge } from "@/components/live/LiveStatusBadge";
import { getCategory, LEVELS } from "@/lib/categories";
import { splitKeywords } from "@/lib/constants";
import { sound } from "@/lib/sound";
import { useGame } from "@/lib/store";
import type { Player } from "@/lib/types";
import { useStageEffects } from "@/lib/useStageEffects";
import { cn, formatDuration } from "@/lib/utils";
import { VipName, vipBox } from "@/components/VipName";
import { vipOf } from "@/lib/vip";

const SOUND_KEY = "bader-broadcast-sound";
const MUSIC_KEY = "bader-broadcast-music";

/**
 * LIVE BROADCAST MODE — شاشة نظيفة للمشاهدين بدون أي أدوات تحكم.
 * تُعرض في بث TikTok (عبر TikTok LIVE Studio أو مشاركة الشاشة) وتتبع اللعبة لحظيًا.
 */
export default function BroadcastPage() {
  const { hydrated, state, stage, config, live, activePlayers, categories, recentJoins, serverNow, connection, music, leaderboard, songNotice, minigames } = useGame();
  const [musicOn, setMusicOn] = useState(true);
  const [songVisible, setSongVisible] = useState(false);

  useEffect(() => {
    try {
      setMusicOn(window.localStorage.getItem(MUSIC_KEY) !== "0");
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (!songNotice) return;
    setSongVisible(true);
    const timer = setTimeout(() => setSongVisible(false), 5000);
    return () => clearTimeout(timer);
  }, [songNotice]);
  const { isFullscreen, toggle } = useFullscreen();
  const [soundOn, setSoundOn] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const [joinToast, setJoinToast] = useState<Player | null>(null);

  useEffect(() => {
    try {
      setSoundOn(window.localStorage.getItem(SOUND_KEY) === "1");
    } catch {
      /* ignore */
    }
  }, []);

  // صوت هذه الشاشة مستقل عن لوحة التحكم حتى لا يتكرر الصوت على نفس الجهاز
  useEffect(() => {
    sound.setOverride(!soundOn);
    return () => sound.setOverride(null);
  }, [soundOn]);

  useEffect(() => {
    const timer = setInterval(() => setNow(serverNow()), 1000);
    return () => clearInterval(timer);
  }, [serverNow]);

  // إخفاء أزرار الشاشة تلقائيًا
  useEffect(() => {
    let timer = setTimeout(() => setControlsVisible(false), 3500);
    const show = () => {
      setControlsVisible(true);
      clearTimeout(timer);
      timer = setTimeout(() => setControlsVisible(false), 3500);
    };
    window.addEventListener("pointermove", show);
    window.addEventListener("touchstart", show);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointermove", show);
      window.removeEventListener("touchstart", show);
    };
  }, []);

  // إعلان المنضمين الجدد
  const latestJoin = recentJoins[0];
  useEffect(() => {
    if (!latestJoin) return;
    setJoinToast(latestJoin);
    const timer = setTimeout(() => setJoinToast(null), 3200);
    return () => clearTimeout(timer);
  }, [latestJoin]);

  useStageEffects(stage, true);

  const winner = stage.winnerId ? state.players.find((player) => player.id === stage.winnerId) ?? null : null;
  const keyword = config.registration.settings.keyword;
  const registration = config.registration;
  const overlay = ["winner", "categories", "question", "result"].includes(stage.phase) && winner;
  const enabledCategories = useMemo(() => categories.filter((category) => category.enabled), [categories]);

  if (!hydrated) return <LoadingScreen label="جاري تجهيز شاشة البث…" />;

  const toggleMusic = () => {
    const next = !musicOn;
    setMusicOn(next);
    try {
      window.localStorage.setItem(MUSIC_KEY, next ? "1" : "0");
    } catch {
      /* ignore */
    }
  };

  const toggleSound = () => {
    const next = !soundOn;
    sound.unlock();
    setSoundOn(next);
    try {
      window.localStorage.setItem(SOUND_KEY, next ? "1" : "0");
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="broadcast-root relative flex min-h-dvh flex-col overflow-hidden">
      <div className="app-backdrop" aria-hidden>
        <span className="orb left-[-20%] top-[-10%] h-[60vmax] w-[60vmax] animate-float bg-violet-700/35" />
        <span className="orb bottom-[-20%] right-[-20%] h-[55vmax] w-[55vmax] animate-float bg-cyan-500/20 [animation-delay:3s]" />
      </div>

      {/* الشريط العلوي */}
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-3 px-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-8">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.webp" alt="" className="logo-mark brand-logo-broadcast rounded-full object-contain" />
          <span className="flex min-w-0 flex-col leading-none">
            <span className="brand-title brand-title-broadcast gold-text">تحديات بدر</span>
            <span className="mt-1 hidden text-sm font-bold tracking-[0.3em] text-[#d4af37]/80 sm:block lg:text-xl">BADER CHALLENGES</span>
          </span>
          <LiveStatusBadge live={live} large />
        </div>
        <div className="flex items-center gap-2 rounded-2xl border border-cyan-300/30 bg-black/40 px-4 py-2 backdrop-blur">
          <Users className="h-7 w-7 text-cyan-300" />
          <span className="text-3xl font-black text-white sm:text-4xl">{state.players.length}</span>
          <span className="hidden text-lg font-bold text-white/70 sm:inline">مشارك</span>
        </div>
      </header>

      {/* دعوة التسجيل */}
      <div className="relative z-20 mt-3 px-4 sm:px-8">
        {registration.open ? (
          <motion.div
            animate={{ scale: [1, 1.025, 1] }}
            transition={{ duration: 2.2, repeat: Infinity }}
            className="cta-banner mx-auto flex max-w-3xl flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-3xl px-5 py-3 text-center"
          >
            <span className="text-xl font-black text-white sm:text-3xl">اكتب في التعليقات</span>
            {splitKeywords(keyword).map((word, index) => (
              <span key={word} className="contents">
                {index > 0 ? <span className="text-xl font-black text-white sm:text-3xl">أو</span> : null}
                <span className="keyword-chip">{word}</span>
              </span>
            ))}
            <span className="text-xl font-black text-white sm:text-3xl">للمشاركة</span>
            {registration.closesAt ? (
              <span className="w-full text-lg font-bold text-amber-100">يُغلق بعد {formatDuration(registration.closesAt - now)}</span>
            ) : null}
          </motion.div>
        ) : (
          <div className="mx-auto max-w-xl rounded-3xl border border-white/15 bg-black/40 px-5 py-3 text-center text-xl font-black text-white/80 sm:text-2xl">
            🔒 التسجيل مغلق
          </div>
        )}
      </div>

      {minigames.active && GAME_VIEWS[minigames.active] ? (
        <ActiveGameOverlay id={minigames.active} />
      ) : null}
      {/* المحتوى */}
      <main className="relative z-10 flex flex-1 flex-col gap-4 px-3 pb-4 pt-4 sm:px-8 lg:flex-row lg:items-center">
        <div className="mx-auto w-full max-w-[min(92vw,calc(72vh*var(--wheel-scale)))] lg:max-w-[min(62vw,calc(78vh*var(--wheel-scale)))] lg:flex-[1.3]">
          <Wheel
            players={activePlayers}
            selectedIds={state.selectedThisRound}
            stage={stage}
            serverNow={serverNow}
            showAvatars={config.wheel.showAvatars}
            sounds={soundOn}
          />
        </div>

        <aside className="w-full space-y-4 lg:flex-1">
          {music.current || music.queue.length ? <MusicPlayer playHere={musicOn} variant="broadcast" /> : null}
          {config.branding.showLeaderboard && leaderboard.entries.length ? <Leaderboard variant="broadcast" limit={5} /> : null}
          <h2 className="mb-3 text-center text-2xl font-black text-white lg:text-right">المشاركون</h2>
          {state.players.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-white/20 p-6 text-center text-xl font-bold text-white/70">
              كن أول المشاركين — اكتب «{splitKeywords(keyword)[0]}»
            </p>
          ) : (
            <ul className="broadcast-grid">
              {state.players
                .filter((player) => !player.excluded)
                .slice(-40)
                .reverse()
                .map((player) => (
                  <li key={player.id} className={cn("broadcast-player", state.selectedThisRound.includes(player.id) && "opacity-45")}>
                    <Avatar id={player.id} name={player.name} src={player.avatar} className="h-14 w-14 text-base sm:h-16 sm:w-16" />
                    <VipName name={player.name} ids={[player.uniqueId]} badge={false} className="mt-1.5 w-full justify-center truncate text-center text-base font-black text-white" />
                  </li>
                ))}
            </ul>
          )}
          {activePlayers.length > 40 ? (
            <p className="mt-2 text-center text-lg font-bold text-white/70">+ {activePlayers.length - 40} مشارك آخر</p>
          ) : null}
        </aside>
      </main>

      {/* إعلان انضمام */}
      <AnimatePresence>
        {songNotice && songVisible && !overlay ? (
          <motion.div
            key={songNotice.id}
            initial={{ opacity: 0, y: -40, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed inset-x-0 top-28 z-40 mx-auto flex w-fit max-w-[92vw] items-center gap-3 rounded-full border border-[#d4af37]/60 bg-black/80 px-5 py-3 backdrop-blur-xl"
          >
            <Avatar id={songNotice.uniqueId} name={songNotice.nickname} src={songNotice.avatar} className="h-12 w-12 text-sm" />
            <span className="truncate text-xl font-black text-white sm:text-2xl">
              {songNotice.kind === "queued" ? `🎵 ${songNotice.nickname} طلب: ${songNotice.title}` : `🎵 ما لقينا «${songNotice.title}»`}
            </span>
          </motion.div>
        ) : null}
        {joinToast && !overlay ? (
          <motion.div
            key={joinToast.id}
            initial={{ opacity: 0, y: 60, scale: 0.8 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30, scale: 0.9 }}
            className="fixed inset-x-0 bottom-6 z-40 mx-auto flex w-fit max-w-[92vw] items-center gap-3 rounded-full border border-emerald-300/50 bg-emerald-500/20 px-5 py-3 backdrop-blur-xl"
          >
            <Avatar id={joinToast.id} name={joinToast.name} src={joinToast.avatar} className="h-12 w-12 text-sm" />
            <span className="flex min-w-0 items-center gap-1.5 truncate text-xl font-black text-white sm:text-2xl">انضم <VipName name={joinToast.name} ids={[joinToast.uniqueId]} /> 🎉</span>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* طبقة اللعب */}
      <AnimatePresence mode="wait">
        {overlay && winner ? (
          <motion.div
            key={`${stage.phase}-${stage.question?.id ?? ""}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="stage-overlay fixed inset-0 z-30 grid place-items-center overflow-y-auto p-4 sm:p-10"
          >
            {stage.phase === "winner" ? (
              <motion.div
                initial={{ scale: 0.7, y: 40 }}
                animate={{ scale: 1, y: 0 }}
                transition={{ type: "spring", stiffness: 200, damping: 16 }}
                className="text-center"
              >
                <p className="text-[clamp(2rem,7vw,4.5rem)] font-black text-white">🎉 تم اختيار اللاعب!</p>
                <div className="relative mx-auto mt-8 h-[min(56vw,40vh)] w-[min(56vw,40vh)]">
                  <span className="absolute -inset-4 animate-spin-slow rounded-full bg-[conic-gradient(from_0deg,#fff1bd,#d4af37,#6b4c16,#f6c453,#fff1bd)] opacity-90 blur-lg" />
                  <Avatar id={winner.id} name={winner.name} src={winner.avatar} className="relative h-full w-full text-[clamp(3rem,10vw,7rem)] ring-[6px] ring-white/85" />
                </div>
                <h1 className="winner-name font-display mt-8 break-words text-[clamp(3rem,12vw,8rem)] font-bold leading-[1.05]">
                  {vipOf(winner.uniqueId, winner.name) ? <VipName name={winner.name} ids={[winner.uniqueId]} /> : <ShineName name={winner.name} />}
                </h1>
                {winner.uniqueId ? (
                  <p className="mt-3 text-[clamp(1.4rem,4vw,2.4rem)] font-bold text-cyan-200" dir="ltr">@{winner.uniqueId}</p>
                ) : null}
              </motion.div>
            ) : null}

            {stage.phase === "categories" ? (
              <div className="w-full max-w-6xl text-center">
                <PlayerHeader player={winner} />
                <p className="mt-6 text-[clamp(1.8rem,6vw,3.5rem)] font-black text-white">اختر نوع التحدي</p>
                <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {[...enabledCategories, getCategory("random")].map((category, index) => (
                    <motion.div
                      key={category.id}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.05 }}
                      className="rounded-3xl border p-4 text-center"
                      style={{ borderColor: `${category.from}88`, background: `linear-gradient(150deg, ${category.from}33, ${category.to}1a)` }}
                    >
                      <CategoryIcon icon={category.icon} emoji={category.emoji} className="mx-auto h-[clamp(3.5rem,10vw,5.5rem)] w-[clamp(3.5rem,10vw,5.5rem)] text-6xl" />
                      <span className="mt-1 block text-[clamp(1.1rem,3.5vw,1.6rem)] font-black text-white">{category.name}</span>
                    </motion.div>
                  ))}
                </div>
              </div>
            ) : null}

            {stage.phase === "question" && stage.question ? (
              <BroadcastQuestion player={winner} />
            ) : null}

            {stage.phase === "result" ? (
              <motion.div initial={{ scale: 0.8 }} animate={{ scale: 1 }} className="w-full max-w-5xl text-center">
                <PlayerHeader player={winner} />
                <p className="mt-6 text-[clamp(4rem,14vw,8rem)]">{stage.result === "answered" ? "🏆" : "🙅"}</p>
                <p className="text-[clamp(2rem,7vw,4.5rem)] font-black text-white">
                  {stage.result === "answered" ? "أحسنت! تم التحدي" : "رفض الإجابة!"}
                </p>
                {stage.result === "skipped" && stage.penalty ? (
                  <div className="mx-auto mt-6 max-w-4xl rounded-[2rem] border-2 border-rose-400/60 bg-rose-500/15 p-6 sm:p-10">
                    <p className="text-[clamp(1.4rem,4vw,2.2rem)] font-black text-rose-200">⚖️ العقوبة</p>
                    <p className="mt-3 text-[clamp(1.8rem,6vw,3.6rem)] font-black leading-snug text-white">{stage.penalty}</p>
                  </div>
                ) : null}
              </motion.div>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* أدوات الشاشة (تختفي تلقائيًا) */}
      <div
        className={cn(
          "fixed bottom-4 left-4 z-50 flex gap-2 transition-opacity duration-500",
          controlsVisible ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      >
        <button type="button" onClick={toggleSound} className="icon-btn icon-btn-lg bg-black/60" aria-label={soundOn ? "كتم صوت البث" : "تشغيل صوت البث"}>
          {soundOn ? <Volume2 className="h-7 w-7" /> : <VolumeX className="h-7 w-7 text-rose-300" />}
        </button>
        <button type="button" onClick={toggleMusic} className="icon-btn icon-btn-lg bg-black/60" aria-label={musicOn ? "كتم الأغاني" : "تشغيل الأغاني"} title={musicOn ? "الأغاني تعمل" : "الأغاني مكتومة"}>
          <Music2 className={cn("h-7 w-7", !musicOn && "text-rose-300")} />
        </button>
        <button type="button" onClick={() => void toggle()} className="icon-btn icon-btn-lg bg-black/60" aria-label={isFullscreen ? "الخروج من ملء الشاشة" : "ملء الشاشة"}>
          {isFullscreen ? <Minimize className="h-7 w-7" /> : <Maximize className="h-7 w-7" />}
        </button>
      </div>
      {!soundOn && controlsVisible ? (
        <p className="fixed bottom-6 left-36 z-50 hidden rounded-xl bg-black/60 px-3 py-2 text-sm font-bold text-white/80 sm:block">
          🔇 صوت شاشة البث مكتوم — اضغط لتفعيله
        </p>
      ) : null}
      {/* حقوق البرمجة */}
      <p className="dev-credit pointer-events-none fixed bottom-2 right-3 z-40 hidden rounded-lg bg-black/40 px-2.5 py-1 text-xs sm:block">💻 برمجة <b>محمد الابرزي</b> 🛡️</p>
      {connection !== "open" ? (
        <div className="fixed inset-x-0 top-0 z-[60] bg-amber-500 px-4 py-2 text-center text-lg font-black text-black">
          جاري إعادة الاتصال…
        </div>
      ) : null}
    </div>
  );
}

function PlayerHeader({ player }: { player: Player }) {
  return (
    <div className="mx-auto flex w-fit max-w-full items-center gap-4 rounded-full border border-white/20 bg-black/40 py-2 pl-6 pr-2 backdrop-blur">
      <Avatar id={player.id} name={player.name} src={player.avatar} className="h-16 w-16 text-xl sm:h-20 sm:w-20" ring />
      <div className="min-w-0 text-right">
        <p className="text-base font-bold text-cyan-200 sm:text-lg">اللاعب المختار</p>
        <p className="truncate text-[clamp(1.6rem,5vw,2.6rem)] font-black leading-tight text-white">{player.name}</p>
      </div>
    </div>
  );
}

function BroadcastQuestion({ player }: { player: Player }) {
  const { stage } = useGame();
  const question = stage.question;
  if (!question) return null;
  const meta = getCategory(question.category);
  return (
    <motion.div
      initial={{ opacity: 0, y: 30, filter: "blur(8px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      className="w-full max-w-6xl text-center"
    >
      <PlayerHeader player={player} />
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <span
          className="inline-flex items-center gap-2 rounded-full border-2 px-5 py-2 text-[clamp(1.2rem,4vw,2rem)] font-black text-white"
          style={{ borderColor: `${meta.from}aa`, background: `linear-gradient(135deg, ${meta.from}55, ${meta.to}33)` }}
        >
          <CategoryIcon icon={meta.icon} emoji={meta.emoji} className="h-[1.6em] w-[1.6em]" />
          {meta.name}
        </span>
        <span className="rounded-full border-2 px-4 py-2 text-[clamp(1rem,3vw,1.5rem)] font-black" style={{ borderColor: LEVELS[question.level].color, color: LEVELS[question.level].color }}>
          {LEVELS[question.level].label}
        </span>
        {stage.isBonus ? (
          <span className="rounded-full border-2 border-amber-300 px-4 py-2 text-[clamp(1rem,3vw,1.5rem)] font-black text-amber-200">⚡ تحدي إضافي</span>
        ) : null}
      </div>
      <div
        className="mt-6 grid min-h-[30vh] place-items-center rounded-[2.5rem] border-2 p-6 sm:p-12"
        style={{ borderColor: `${meta.from}88`, background: `linear-gradient(160deg, ${meta.from}26, rgba(0,0,0,0.35))`, boxShadow: `0 0 80px -20px ${meta.glow}` }}
      >
        <p className="broadcast-question text-white">{question.text}</p>
      </div>
    </motion.div>
  );
}

function ActiveGameOverlay({ id }: { id: keyof typeof GAME_VIEWS }) {
  const View = GAME_VIEWS[id];
  const meta = MINI_GAME_MAP[id];
  return (
    <div className="fixed inset-x-0 bottom-0 top-[clamp(7rem,16vh,13rem)] z-[25] overflow-y-auto bg-[#050403] p-4 sm:p-8">
      <div className="mx-auto max-w-5xl">
        <h2 className="mb-4 flex items-center justify-center gap-3 text-[clamp(2rem,6vw,3.5rem)]">
          <span>{meta.emoji}</span>
          <span className="font-display gold-text">{meta.name}</span>
        </h2>
        <View />
      </div>
</div>
  );
}
