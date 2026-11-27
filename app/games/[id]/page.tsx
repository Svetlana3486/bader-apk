"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { GAME_CONTROLS } from "@/components/minigames/registry";
import type { MiniGameId } from "@/lib/types";

export default function MiniGamePage() {
  const params = useParams<{ id: string }>();
  const Control = GAME_CONTROLS[params.id as MiniGameId];
  if (!Control) {
    return (
      <div className="grid min-h-[50vh] place-items-center text-center">
        <div>
          <p className="text-2xl font-bold text-white">اللعبة غير موجودة</p>
          <Link href="/games" className="btn btn-gold btn-lg mt-4">رجوع للألعاب</Link>
        </div>
      </div>
    );
  }
  return <Control />;
}
