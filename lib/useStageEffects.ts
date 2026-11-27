"use client";

import { useEffect, useRef } from "react";
import { fireMiniBurst, fireWinnerConfetti } from "./confetti";
import { sound } from "./sound";
import type { StageState } from "./types";

/** تشغيل الأصوات والاحتفالات عند تغيّر مرحلة اللعبة (مرة واحدة لكل تغيير) */
export function useStageEffects(stage: StageState, enabled = true) {
  const lastKey = useRef<string | null>(null);
  const ready = useRef(false);

  useEffect(() => {
    const key = `${stage.phase}|${stage.winnerId}|${stage.question?.id}|${stage.result}|${stage.penalty}`;
    // تجاهل أول لقطة بعد فتح الصفحة حتى لا تتكرر الاحتفالات عند التحديث
    if (!ready.current) {
      ready.current = true;
      lastKey.current = key;
      return;
    }
    if (key === lastKey.current) return;
    const previous = lastKey.current;
    lastKey.current = key;
    if (!enabled) return;

    const previousPhase = previous?.split("|")[0];
    if (stage.phase === "winner" && previousPhase === "spinning") {
      sound.fanfare();
      void fireWinnerConfetti();
    } else if (stage.phase === "question" && stage.question) {
      if (stage.isBonus || stage.question.category === "challenges") sound.challenge();
      else sound.reveal();
    } else if (stage.phase === "result") {
      if (stage.result === "answered") {
        sound.win();
        void fireMiniBurst();
      } else if (stage.penalty) {
        sound.challenge();
      } else {
        sound.skip();
      }
    }
  }, [stage.phase, stage.winnerId, stage.question?.id, stage.result, stage.penalty, stage.isBonus, stage.question, enabled]);
}
