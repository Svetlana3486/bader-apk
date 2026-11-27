"use client";

import { useRef } from "react";
import { ChatHint, GameShell } from "@/components/minigames/shared";
import { Frame3D, HudBanner, HudPill, LobbyPanel, ScoreList, ThreeView, isJoinComment, joinerFrom, useLatest, useOwnerTick, type Joiner } from "@/components/games3d/shared3d";
import { fireWinnerConfetti } from "@/lib/confetti";
import { isRoundOwner, useChatComments, useCountdown, useEngagement, useMiniGame, useMiniGameView } from "@/lib/minigames/core";
import { sound } from "@/lib/sound";
import { useGame } from "@/lib/store";
import { THREE, approach, gold, makeGround, mesh, standard, syncCharacters, textSprite, type Character, type Stage3D } from "@/lib/three/engine";

const TRACK = 100;

interface Racer extends Joiner {
  progress: number;
  stunUntil: number;
  boostUntil: number;
  finishedAt: number | null;
}

interface RaceState {
  phase: "lobby" | "racing" | "done";
  racers: Racer[];
  obstacles: number[];
  endsAt: number | null;
  duration: number;
  winners: string[];
  event: { text: string; at: number } | null;
  round: number;
}

export const race3dInitial = (): RaceState => ({ phase: "lobby", racers: [], obstacles: [], endsAt: null, duration: 120, winners: [], event: null, round: 0 });

export function Race3DControl() {
  const { serverNow } = useGame();
  const [game, setGame, reset] = useMiniGame<RaceState>("race3d", race3dInitial);
  const lastHit = useRef(new Map<string, number>());
  const owner = isRoundOwner(game);

  useChatComments(owner && game.phase === "lobby", (comment) => {
    if (!isJoinComment(comment.comment)) return;
    setGame((state) => (state.racers.some((racer) => racer.id === comment.uniqueId) || state.racers.length >= 60 ? state : { ...state, racers: [...state.racers, { ...joinerFrom(comment), progress: 0, stunUntil: 0, boostUntil: 0, finishedAt: null }] }));
    sound.register();
  });

  const advance = (id: string, amount: number, boost = false) => {
    const now = serverNow();
    setGame((state) => {
      if (state.phase !== "racing") return state;
      let event = state.event;
      const winners = [...state.winners];
      const racers = state.racers.map((racer) => {
        if (racer.id !== id || racer.finishedAt || now < racer.stunUntil) return racer;
        const gain = amount * (now < racer.boostUntil ? 2 : 1);
        const next = Math.min(TRACK, racer.progress + gain);
        let stunUntil = racer.stunUntil;
        // عقبات: ممكن يطيح ويدوخ ثانية ونص
        if (!boost && state.obstacles.some((spot) => racer.progress < spot && next >= spot) && Math.random() < 0.3) {
          stunUntil = now + 1600;
          event = { text: `💥 ${racer.name} طاح في الحفرة!`, at: now };
        }
        const finishedAt = next >= TRACK ? now : null;
        if (finishedAt) {
          winners.push(racer.id);
          event = { text: `🏁 ${racer.name} وصل خط النهاية!`, at: now };
        }
        return { ...racer, progress: stunUntil > now && stunUntil !== racer.stunUntil ? racer.progress : next, stunUntil, finishedAt, boostUntil: boost ? now + 3000 : racer.boostUntil };
      });
      const done = winners.length >= Math.min(3, racers.length);
      if (done && state.winners.length < winners.length) void fireWinnerConfetti();
      return { ...state, racers, winners, event, phase: done ? "done" : state.phase };
    });
  };

  useChatComments(owner && game.phase === "racing", (comment) => {
    const now = Date.now();
    if (now - (lastHit.current.get(comment.uniqueId) ?? 0) < 250) return;
    lastHit.current.set(comment.uniqueId, now);
    advance(comment.uniqueId, 1.6);
  });

  useEngagement(owner && game.phase === "racing", (item) => {
    if (item.kind === "like") advance(item.uniqueId, Math.min(4, item.amount * 0.15));
    else {
      advance(item.uniqueId, Math.min(15, item.amount * 0.6), true);
      setGame((state) => ({ ...state, event: { text: `🚀 تيربو لـ ${item.nickname}!`, at: serverNow() } }));
    }
  });

  // انتهاء الوقت: الترتيب حسب أبعد واحد
  useOwnerTick(owner && game.phase === "racing", 500, () => {
    if (!game.endsAt || serverNow() < game.endsAt) return;
    setGame((state) => {
      const order = [...state.racers].sort((a, b) => (a.finishedAt ?? Infinity) - (b.finishedAt ?? Infinity) || b.progress - a.progress);
      return { ...state, phase: "done", winners: order.slice(0, 3).map((racer) => racer.id), event: { text: "⏰ خلص الوقت!", at: serverNow() } };
    });
    void fireWinnerConfetti();
  });

  const start = () => {
    if (game.racers.length < 1) return;
    const obstacles = Array.from({ length: 5 }, (_, index) => 14 + index * 16 + Math.random() * 8);
    setGame((state) => ({
      ...state,
      phase: "racing",
      racers: state.racers.map((racer) => ({ ...racer, progress: 0, stunUntil: 0, boostUntil: 0, finishedAt: null })),
      obstacles,
      winners: [],
      endsAt: serverNow() + state.duration * 1000,
      event: { text: "🏁 انطلقوا! كل تعليق خطوة، واللايكات سرعة، والهدايا تيربو", at: serverNow() },
      round: state.round + 1,
    }));
    sound.spinStart();
  };

  const ranking = [...game.racers].sort((a, b) => b.progress - a.progress);

  return (
    <GameShell
      id="race3d"
      onReset={reset}
      controls={
        <>
          <ChatHint text="اكتبوا 5 للدخول. بعد الانطلاق: كل تعليق = خطوة، اللايكات = سرعة، الهدايا = تيربو 🚀. احذروا الحفر!" />
          <LobbyPanel
            players={game.racers}
            joinOpen={game.phase === "lobby"}
            onStart={game.phase === "lobby" ? start : () => setGame((state) => ({ ...state, phase: "lobby", winners: [], event: null, racers: state.racers.map((racer) => ({ ...racer, progress: 0, finishedAt: null })) }))}
            startLabel={game.phase === "lobby" ? "🏁 انطلق السباق" : game.phase === "racing" ? "إيقاف ورجوع للتسجيل" : "سباق جديد"}
            startDisabled={game.phase === "lobby" && !game.racers.length}
            onClear={game.phase === "lobby" ? () => setGame((state) => ({ ...state, racers: [] })) : undefined}
          />
          <ScoreList title="الترتيب" rows={ranking.map((racer) => ({ ...racer, value: racer.finishedAt ? "🏁" : `${Math.round(racer.progress)}%` }))} />
        </>
      }
      display={<RaceDisplay state={game} />}
    />
  );
}

export function Race3DView() {
  const state = useMiniGameView<RaceState>("race3d");
  return state ? <RaceDisplay state={state} big /> : null;
}

/** مطية بسيطة (جمل) تحت الفارس */
function makeCamel(color: number) {
  const group = new THREE.Group();
  const fur = standard(color);
  const body = mesh(new THREE.BoxGeometry(0.7, 0.5, 1.3), fur);
  body.position.y = 1;
  const hump = mesh(new THREE.SphereGeometry(0.32, 10, 8), fur);
  hump.position.set(0, 1.32, 0.1);
  const neck = mesh(new THREE.BoxGeometry(0.22, 0.7, 0.22), fur);
  neck.position.set(0, 1.35, -0.7);
  neck.rotation.x = -0.4;
  const head = mesh(new THREE.BoxGeometry(0.28, 0.24, 0.45), fur);
  head.position.set(0, 1.72, -0.95);
  group.add(body, hump, neck, head);
  const legs: THREE.Mesh[] = [];
  [[-0.22, -0.45], [0.22, -0.45], [-0.22, 0.45], [0.22, 0.45]].forEach(([x, z]) => {
    const leg = mesh(new THREE.BoxGeometry(0.14, 0.8, 0.14), fur);
    leg.position.set(x, 0.4, z);
    legs.push(leg);
    group.add(leg);
  });
  return { group, legs };
}

function RaceDisplay({ state, big = false }: { state: RaceState; big?: boolean }) {
  const { serverNow } = useGame();
  const ref = useLatest(state);
  const remaining = useCountdown(state.phase === "racing" ? state.endsAt : null);
  const leader = [...state.racers].sort((a, b) => b.progress - a.progress)[0];
  const winners = state.winners.map((id) => state.racers.find((racer) => racer.id === id)).filter(Boolean) as Racer[];
  const showEvent = state.event && serverNow() - state.event.at < 4000;

  const setup = (stage: Stage3D) => {
    stage.scene.fog = new THREE.Fog(0x1a0f08, 30, 90);
    stage.scene.background = new THREE.Color(0x1a0f08);
    const world = new THREE.Group();
    stage.scene.add(world);
    const sand = makeGround(400, 0x6b4a2b);
    world.add(sand);
    const trackMesh = mesh(new THREE.BoxGeometry(22, 0.1, TRACK + 16), standard(0xc2a36b, { roughness: 1 }));
    trackMesh.position.set(0, 0.02, -TRACK / 2);
    trackMesh.castShadow = false;
    world.add(trackMesh);
    // خط البداية والنهاية
    const startLine = mesh(new THREE.BoxGeometry(22, 0.12, 0.4), standard(0xffffff));
    startLine.position.set(0, 0.05, 0);
    const finishLine = mesh(new THREE.BoxGeometry(22, 0.12, 1), gold({ emissive: 0x3a2a00 }));
    finishLine.position.set(0, 0.05, -TRACK);
    world.add(startLine, finishLine);
    const arch = new THREE.Group();
    [-11.5, 11.5].forEach((x) => {
      const pillar = mesh(new THREE.BoxGeometry(0.6, 6, 0.6), gold());
      pillar.position.set(x, 3, -TRACK);
      arch.add(pillar);
    });
    const beam = mesh(new THREE.BoxGeometry(23.6, 0.8, 0.8), gold());
    beam.position.set(0, 6, -TRACK);
    const finishText = textSprite("🏁 خط النهاية", { size: 1.2, color: "#f5dc9a" });
    finishText.position.set(0, 7.3, -TRACK);
    arch.add(beam, finishText);
    world.add(arch);
    // نخيل على الجوانب
    for (let index = 0; index < 18; index += 1) {
      const z = -index * 7 + 4;
      [-14, 14].forEach((x) => {
        const trunk = mesh(new THREE.CylinderGeometry(0.18, 0.28, 4, 6), standard(0x7a5230));
        trunk.position.set(x + (Math.random() - 0.5) * 2, 2, z);
        const leaves = mesh(new THREE.ConeGeometry(1.6, 1.2, 7), standard(0x2f7d32));
        leaves.position.set(trunk.position.x, 4.4, z);
        world.add(trunk, leaves);
      });
    }

    const obstacleGroup = new THREE.Group();
    world.add(obstacleGroup);
    let obstacleKey = "";
    const pool = new Map<string, Character>();
    const mounts = new Map<string, ReturnType<typeof makeCamel>>();
    const shown = new Map<string, number>();
    const dizzy = textSprite("💫", { background: "none", size: 0.8 });
    let lastWinnerCount = 0;

    return stage.onFrame((dt, t) => {
      const current = ref.current;
      const now = serverNow();
      // العقبات
      const key = current.obstacles.join(",");
      if (key !== obstacleKey) {
        obstacleKey = key;
        obstacleGroup.clear();
        current.obstacles.forEach((spot, index) => {
          const hole = mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.12, 16), standard(0x1b120a));
          hole.position.set(((index * 7) % 15) - 7, 0.08, -spot);
          const rock = mesh(new THREE.DodecahedronGeometry(0.7), standard(0x6b6b6b));
          rock.position.set(-((index * 5) % 13) + 6, 0.6, -spot - 1.5);
          obstacleGroup.add(hole, rock);
        });
      }
      const lanes = Math.max(1, Math.min(12, current.racers.length));
      const laneWidth = 20 / lanes;
      const characters = syncCharacters(world, pool, current.racers, (character) => {
        const camel = makeCamel(0xb08655);
        character.group.add(camel.group);
        character.rig.position.y = 0;
        character.rig.scale.setScalar(0.85);
        if (character.label) character.label.position.y = 3.1;
        mounts.set(character.id, camel);
      });
      mounts.forEach((_, id) => {
        if (!pool.has(id)) mounts.delete(id);
      });
      let leaderZ = 0;
      characters.forEach((character, index) => {
        const racer = current.racers[index];
        const previous = shown.get(racer.id) ?? 0;
        const value = approach(previous, racer.progress, 3, dt);
        shown.set(racer.id, value);
        const lane = index % lanes;
        const row = Math.floor(index / lanes);
        character.group.position.set((lane - (lanes - 1) / 2) * laneWidth, 0, -value + row * 1.6);
        const moving = Math.min(1, Math.abs(racer.progress - value) * 2);
        character.animate(t, 0);
        character.rig.position.y = 1.15 + Math.abs(Math.sin(t * 9 + index)) * 0.15 * moving;
        const camel = mounts.get(racer.id);
        camel?.legs.forEach((leg, legIndex) => {
          leg.rotation.x = Math.sin(t * 12 + legIndex * Math.PI) * 0.6 * moving;
        });
        const stunned = now < racer.stunUntil;
        character.group.rotation.y = stunned ? t * 8 : 0;
        if (stunned && dizzy.parent !== character.group) {
          character.group.add(dizzy);
          dizzy.position.set(0, 3.3, 0);
        }
        if (now < racer.boostUntil && Math.random() < 0.3) stage.burst(character.group.position.clone().add(new THREE.Vector3(0, 1, 1)), 0xff7a00, 6, 2);
        leaderZ = Math.min(leaderZ, character.group.position.z);
      });
      if (!current.racers.some((racer) => now < racer.stunUntil)) dizzy.parent?.remove(dizzy);
      if (current.winners.length > lastWinnerCount) stage.burst(new THREE.Vector3(0, 2, -TRACK), 0xd4af37, 60, 9);
      lastWinnerCount = current.winners.length;
      stage.setCamera([0, 12, leaderZ + 18], [0, 0, leaderZ - 8]);
    });
  };

  return (
    <Frame3D
      big={big}
      hud={
        <>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <HudPill>🏁 سباق الفرسان</HudPill>
            {state.phase === "racing" ? <HudPill className="text-[#f5dc9a]">⏱ {Math.ceil(remaining / 1000)}</HudPill> : null}
            {leader && state.phase === "racing" ? <HudPill>🥇 {leader.name}</HudPill> : null}
          </div>
          {state.phase === "done" && winners.length ? (
            <HudBanner big={big}>🏆 {winners.map((racer, index) => `${["🥇", "🥈", "🥉"][index]} ${racer.name}`).join("   ")}</HudBanner>
          ) : showEvent ? (
            <HudBanner big={big}>{state.event?.text}</HudBanner>
          ) : state.phase === "lobby" ? (
            <HudBanner big={big}>اكتبوا 5 للدخول للسباق — {state.racers.length} فارس</HudBanner>
          ) : null}
        </>
      }
    >
      <ThreeView setup={setup} options={{ camera: [0, 10, 15], look: [0, 0, -8] }} />
    </Frame3D>
  );
}
