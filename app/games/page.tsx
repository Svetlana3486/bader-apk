"use client";

import Link from "next/link";
import { MINI_GAMES } from "@/lib/minigames/core";
import { useGame } from "@/lib/store";
import { cn } from "@/lib/utils";
import type { MiniGameId } from "@/lib/types";

/** الألعاب الجديدة تطلع أول شي في الصفحة */
const NEW_GAMES: MiniGameId[] = ["islamic", "guessword", "namegame"];


export default function GamesHubPage() {
  const { minigames } = useGame();
  return (
    <div className="mx-auto w-full max-w-[1500px] px-4 pb-8 pt-6 sm:px-6 lg:px-8">
      <h1 className="font-display gold-text text-[clamp(2.2rem,7vw,3.6rem)]">الألعاب والتحديات</h1>
      <p className="mt-2 text-lg text-white/65">اختر لعبة، وتقدر تعرضها مباشرة في شاشة البث للمشاهدين.</p>
      {[
        { title: "🆕 الجديد", games: MINI_GAMES.filter((game) => NEW_GAMES.includes(game.id)) },
        { title: "🎮 ألعاب ثلاثية الأبعاد", games: MINI_GAMES.filter((game) => game.three) },
        { title: "🎲 ألعاب وتحديات", games: MINI_GAMES.filter((game) => !game.three && !NEW_GAMES.includes(game.id)) },
      ].map((section) => (
      <section key={section.title} className="mt-8">
      <h2 className="font-display text-[clamp(1.6rem,4vw,2.4rem)] text-white">{section.title}</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {section.games.map((game) => {
          const ready = true;
          const card = (
            <div
              className={cn("category-card relative flex h-full flex-col gap-3 p-5 text-right", !ready && "opacity-50")}
              style={{ ["--cat-from" as string]: game.from, ["--cat-to" as string]: game.to, ["--cat-glow" as string]: `${game.from}88` }}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="text-6xl">{game.emoji}</span>
                <span className="flex flex-wrap justify-end gap-1.5">
                  {game.three ? <span className="rounded-full border border-[#d4af37]/60 bg-[#d4af37]/20 px-3 py-1 text-xs font-black text-[#f5dc9a]">3D</span> : null}
                  <span className="rounded-full border border-white/15 bg-black/30 px-3 py-1 text-xs font-bold text-white/70">
                    {game.mode === "chat" ? "💬 من التعليقات" : game.mode === "players" ? "👥 لاعبين" : "💬 + 👥"}
                  </span>
                </span>
              </span>
              <span className="font-display text-2xl text-white">{game.name}</span>
              <span className="text-base text-white/65">{game.description}</span>
              <span className="mt-auto text-sm font-bold text-[#f5dc9a]">
                {ready ? (minigames.active === game.id ? "📺 معروضة في البث" : "العب الآن ←") : "قريبًا"}
              </span>
            </div>
          );
          return ready ? (
            <Link key={game.id} href={`/games/${game.id}`}>{card}</Link>
          ) : (
            <div key={game.id}>{card}</div>
          );
        })}
      </div>
      </section>
      ))}
    </div>
  );
}
