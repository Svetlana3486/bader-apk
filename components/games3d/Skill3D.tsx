"use client";

import { useRef } from "react";
import { Play, RotateCcw, SkipForward } from "lucide-react";
import { ChatHint, GameShell, Panel } from "@/components/minigames/shared";
import { defaultMatch } from "@/components/minigames/RaceGames";
import { Frame3D, HudBanner, HudPill, LobbyPanel, ScoreList, ThreeView, isJoinComment, joinerFrom, matchChoice, useLatest, useOwnerTick, type Joiner } from "@/components/games3d/shared3d";
import { fireWinnerConfetti } from "@/lib/confetti";
import { CAPITALS, EMOJI_PUZZLES, FLAGS, SCRAMBLE_WORDS } from "@/lib/minigames/content2";
import { firstNumber, isRoundOwner, normalizeArabic, useChatComments, useCountdown, useMiniGame, useMiniGameView } from "@/lib/minigames/core";
import { sound } from "@/lib/sound";
import { useGame } from "@/lib/store";
import { THREE, approach, avatarTexture, colorFor, gold, makeCharacter, makeGround, mesh, standard, syncCharacters, textSprite, type Character, type Stage3D } from "@/lib/three/engine";

interface Scored extends Joiner {
  value: number;
}

function addScore(list: Scored[], who: Joiner, amount: number): Scored[] {
  const existing = list.find((item) => item.id === who.id);
  const next = existing ? list.map((item) => (item.id === who.id ? { ...item, value: item.value + amount } : item)) : [...list, { ...who, value: amount }];
  return next.sort((a, b) => b.value - a.value).slice(0, 100);
}

function shuffle<T>(items: T[]): T[] {
  return [...items].sort(() => Math.random() - 0.5);
}

/* ═════════ 🎯 مدفع الحظ ═════════ */

interface Shot extends Joiner {
  lane: number;
  points: number;
  hit: boolean;
  at: number;
}

interface CannonState {
  phase: "idle" | "open" | "done";
  targets: number[];
  shots: Shot[];
  scores: Scored[];
  endsAt: number | null;
  duration: number;
  round: number;
}

const LANES = 8;
export const cannonInitial = (): CannonState => ({ phase: "idle", targets: [], shots: [], scores: [], endsAt: null, duration: 45, round: 0 });

export function CannonControl() {
  const { serverNow } = useGame();
  const [game, setGame, reset] = useMiniGame<CannonState>("cannon", cannonInitial);
  const owner = isRoundOwner(game);

  useChatComments(owner && game.phase === "open", (comment) => {
    const tokens = normalizeArabic(comment.comment).split(" ").filter(Boolean);
    if (tokens.length > 2) return;
    const value = firstNumber(comment.comment);
    if (value === null || value < 1 || value > LANES) return;
    setGame((state) => {
      if (state.phase !== "open" || state.shots.some((shot) => shot.id === comment.uniqueId)) return state;
      const lane = value - 1;
      const hit = Math.random() < 0.7;
      const points = hit ? state.targets[lane] : 0;
      const who = joinerFrom(comment);
      return { ...state, shots: [...state.shots, { ...who, lane, hit, points, at: serverNow() }].slice(-60), scores: points ? addScore(state.scores, who, points) : state.scores };
    });
  });

  useOwnerTick(owner && game.phase === "open", 500, () => {
    if (game.endsAt && serverNow() >= game.endsAt) {
      setGame((state) => ({ ...state, phase: "done" }));
      void fireWinnerConfetti();
    }
  });

  const start = () => {
    const values = shuffle([10, 20, 30, 50, 100, 200, -20, -50]);
    setGame((state) => ({ ...state, phase: "open", targets: values, shots: [], endsAt: serverNow() + state.duration * 1000, round: state.round + 1 }));
    sound.reveal();
  };

  return (
    <GameShell
      id="cannon"
      onReset={reset}
      controls={
        <>
          <ChatHint text="المشاهد يكتب رقم من 1 إلى 8 عشان يوجّه المدفع، وتنطلق كرة فوقها صورته على الهدف. كل واحد له طلقة وحدة بالجولة، وبعض الأهداف تنقّص نقاط 😈" />
          <Panel title="التحكم">
            <button type="button" onClick={start} disabled={game.phase === "open"} className="btn btn-gold btn-xl w-full">
              <Play className="h-6 w-6" />
              {game.round ? "جولة جديدة" : "ابدأ"}
            </button>
            <div className="toggle-row mt-3">
              <span className="text-base font-bold text-white">مدة الجولة (ثانية)</span>
              <input type="number" min={10} max={300} value={game.duration} onChange={(event) => setGame((state) => ({ ...state, duration: Math.max(10, Math.min(300, Number(event.target.value) || 45)) }))} className="field w-24 text-center text-lg font-bold" aria-label="المدة" />
            </div>
            <p className="mt-2 text-base text-white/70">{game.shots.length} طلقة هالجولة</p>
          </Panel>
          <ScoreList title="النقاط" rows={game.scores} />
        </>
      }
      display={<CannonDisplay state={game} />}
    />
  );
}

export function CannonView() {
  const state = useMiniGameView<CannonState>("cannon");
  return state ? <CannonDisplay state={state} big /> : null;
}

function laneSpot(lane: number, distance = 15) {
  const angle = ((lane - (LANES - 1) / 2) / (LANES - 1)) * 2.3;
  return new THREE.Vector3(Math.sin(angle) * distance, 0, -Math.cos(angle) * distance);
}

function CannonDisplay({ state, big = false }: { state: CannonState; big?: boolean }) {
  const ref = useLatest(state);
  const remaining = useCountdown(state.phase === "open" ? state.endsAt : null);
  const last = state.shots[state.shots.length - 1];

  const setup = (stage: Stage3D) => {
    stage.scene.background = new THREE.Color(0x0e1a2b);
    stage.scene.fog = new THREE.Fog(0x0e1a2b, 30, 80);
    stage.scene.add(makeGround(200, 0x24402a));
    const cannon = new THREE.Group();
    const base = mesh(new THREE.CylinderGeometry(1.4, 1.8, 1, 20), gold());
    const barrel = mesh(new THREE.CylinderGeometry(0.5, 0.65, 3.4, 16), standard(0x2b2b2b, { metalness: 0.7, roughness: 0.3 }));
    barrel.rotation.x = Math.PI / 2 - 0.5;
    barrel.position.set(0, 1.4, -0.8);
    cannon.add(base, barrel);
    cannon.position.y = 0.5;
    stage.scene.add(cannon);
    const targetGroup = new THREE.Group();
    stage.scene.add(targetGroup);
    let targetKey = "";
    const flights: Array<{ ball: THREE.Group; from: THREE.Vector3; to: THREE.Vector3; life: number; shot: Shot }> = [];
    const seen = new Set<string>();
    const popups: Array<{ sprite: THREE.Sprite; life: number }> = [];

    return stage.onFrame((dt, t) => {
      const current = ref.current;
      const key = current.targets.join(",");
      if (key !== targetKey) {
        targetKey = key;
        targetGroup.clear();
        seen.clear();
        current.targets.forEach((points, lane) => {
          const spot = laneSpot(lane);
          const color = points < 0 ? 0xdc2626 : points >= 100 ? 0xd4af37 : 0x22c55e;
          [2.2, 1.5, 0.8].forEach((radius, ring) => {
            const disc = mesh(new THREE.CylinderGeometry(radius, radius, 0.12 + ring * 0.04, 28), standard(ring % 2 ? 0xffffff : color));
            disc.position.set(spot.x, 0.06 + ring * 0.04, spot.z);
            targetGroup.add(disc);
          });
          const label = textSprite(points > 0 ? `+${points}` : `${points}`, { size: 1.5, color: points < 0 ? "#fca5a5" : "#f5dc9a" });
          label.position.set(spot.x, 2.4, spot.z);
          const number = textSprite(`${lane + 1}`, { size: 1.7, background: "rgba(212,175,55,0.9)", color: "#000" });
          number.position.set(spot.x * 0.55, 0.9, spot.z * 0.55);
          targetGroup.add(label, number);
        });
      }
      current.shots.forEach((shot) => {
        const id = `${shot.id}-${shot.at}`;
        if (seen.has(id)) return;
        seen.add(id);
        const ball = new THREE.Group();
        ball.add(mesh(new THREE.SphereGeometry(0.45, 14, 10), standard(0x1f1f1f, { metalness: 0.6 })));
        const face = new THREE.Sprite(new THREE.SpriteMaterial({ map: avatarTexture(shot.avatar, shot.name, colorFor(shot.id)), depthWrite: false }));
        face.scale.set(1.1, 1.1, 1);
        face.position.y = 0.9;
        ball.add(face);
        const to = laneSpot(shot.lane, shot.hit ? 15 : 9 + Math.random() * 3);
        if (!shot.hit) to.x += (Math.random() - 0.5) * 4;
        ball.position.set(0, 2, 0);
        stage.scene.add(ball);
        flights.push({ ball, from: new THREE.Vector3(0, 2, 0), to, life: 0, shot });
        cannon.rotation.y = -Math.atan2(to.x, -to.z);
        stage.shake(0.2);
      });
      for (let index = flights.length - 1; index >= 0; index -= 1) {
        const flight = flights[index];
        flight.life += dt * 0.8;
        flight.ball.position.lerpVectors(flight.from, flight.to, flight.life);
        flight.ball.position.y = 2 + Math.sin(flight.life * Math.PI) * 8 - flight.life * 1.5;
        if (flight.life >= 1) {
          stage.burst(flight.to.clone().setY(0.5), flight.shot.points < 0 ? 0xdc2626 : flight.shot.points ? 0xd4af37 : 0x9e9e9e, flight.shot.points ? 30 : 10, 5);
          const popup = textSprite(flight.shot.hit ? `${flight.shot.name} ${flight.shot.points > 0 ? "+" : ""}${flight.shot.points}` : `${flight.shot.name} طاشت!`, { size: 0.7 });
          popup.position.copy(flight.to).setY(3);
          stage.scene.add(popup);
          popups.push({ sprite: popup, life: 0 });
          stage.scene.remove(flight.ball);
          flights.splice(index, 1);
        }
      }
      for (let index = popups.length - 1; index >= 0; index -= 1) {
        const popup = popups[index];
        popup.life += dt;
        popup.sprite.position.y += dt * 1.2;
        popup.sprite.material.opacity = Math.max(0, 1 - popup.life / 2);
        if (popup.life > 2) {
          stage.scene.remove(popup.sprite);
          popup.sprite.material.map?.dispose();
          popup.sprite.material.dispose();
          popups.splice(index, 1);
        }
      }
      stage.setCamera([Math.sin(t * 0.15) * 3, 13, 15], [0, 0, -7]);
    });
  };

  return (
    <Frame3D
      big={big}
      hud={
        <>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <HudPill>🎯 مدفع الحظ</HudPill>
            {state.phase === "open" ? <HudPill className="text-[#f5dc9a]">⏱ {Math.ceil(remaining / 1000)}</HudPill> : null}
            {state.scores[0] ? <HudPill>🥇 {state.scores[0].name} ({state.scores[0].value})</HudPill> : null}
          </div>
          {state.phase === "done" ? (
            <HudBanner big={big}>🏆 {state.scores[0] ? `${state.scores[0].name} بـ ${state.scores[0].value} نقطة` : "خلصت الجولة"}</HudBanner>
          ) : state.phase === "open" ? (
            <HudBanner big={big}>{last ? `💥 ${last.name} رمى على ${last.lane + 1}` : "اكتبوا رقم من 1 إلى 8 وارموا!"}</HudBanner>
          ) : (
            <HudBanner big={big}>🎯 جهزوا أرقامكم… 1 إلى 8</HudBanner>
          )}
        </>
      }
    >
      <ThreeView setup={setup} options={{ camera: [0, 13, 15], look: [0, 0, -7] }} />
    </Frame3D>
  );
}

/* ═════════ 🎳 بولينج البث ═════════ */

interface BowlingState {
  phase: "lobby" | "aim" | "roll" | "result";
  players: Joiner[];
  played: string[];
  bowler: Joiner | null;
  votes: [number, number, number, number];
  voters: string[];
  endsAt: number | null;
  aimSeconds: number;
  knocked: number[];
  aimX: number;
  scores: Scored[];
  round: number;
}

export const bowlingInitial = (): BowlingState => ({ phase: "lobby", players: [], played: [], bowler: null, votes: [0, 0, 0, 0], voters: [], endsAt: null, aimSeconds: 12, knocked: [], aimX: 0, scores: [], round: 0 });
const AIM_WORDS = [["يسار", "شمال", "left"], ["يمين", "right"], ["نص", "وسط", "النص", "center"], ["قوه", "قوة", "اقوى", "power"]];
const PINS: Array<[number, number]> = [[0, 0], [-0.5, -0.85], [0.5, -0.85], [-1, -1.7], [0, -1.7], [1, -1.7], [-1.5, -2.55], [-0.5, -2.55], [0.5, -2.55], [1.5, -2.55]];

export function BowlingControl() {
  const { serverNow } = useGame();
  const [game, setGame, reset] = useMiniGame<BowlingState>("bowling", bowlingInitial);
  const owner = isRoundOwner(game);

  useChatComments(owner && game.phase === "lobby", (comment) => {
    if (!isJoinComment(comment.comment)) return;
    setGame((state) => (state.players.some((player) => player.id === comment.uniqueId) ? state : { ...state, players: [...state.players, joinerFrom(comment)] }));
    sound.register();
  });

  useChatComments(owner && game.phase === "aim", (comment) => {
    const choice = matchChoice(comment.comment, AIM_WORDS);
    if (choice === null) return;
    setGame((state) => {
      if (state.voters.includes(comment.uniqueId)) return state;
      const votes = [...state.votes] as BowlingState["votes"];
      votes[choice] += 1;
      return { ...state, votes, voters: [...state.voters, comment.uniqueId] };
    });
  });

  useOwnerTick(owner && (game.phase === "aim" || game.phase === "roll"), 300, () => {
    if (!game.endsAt || serverNow() < game.endsAt) return;
    if (game.phase === "aim") {
      const [left, right, center, power] = game.votes;
      const total = Math.max(1, left + right + center + power);
      const aimX = Math.max(-1, Math.min(1, ((right - left) / total) * 1.6 + (Math.random() - 0.5) * 0.5));
      const strength = 0.55 + (power / total) * 0.45 + (center / total) * 0.15;
      const expected = Math.round(10 * (1 - Math.abs(aimX) * 0.75) * strength + (Math.random() - 0.5) * 3);
      const count = Math.max(0, Math.min(10, expected));
      const order = PINS.map((pin, index) => ({ index, distance: Math.abs(pin[0] - aimX * 1.6) + Math.abs(pin[1]) * 0.2 + Math.random() * 0.4 })).sort((a, b) => a.distance - b.distance);
      setGame((state) => ({ ...state, phase: "roll", aimX, knocked: order.slice(0, count).map((item) => item.index), endsAt: serverNow() + 3500 }));
    } else {
      setGame((state) => ({ ...state, phase: "result", endsAt: null, scores: state.bowler ? addScore(state.scores, state.bowler, state.knocked.length) : state.scores }));
      if (game.knocked.length === 10) void fireWinnerConfetti();
    }
  });

  const nextBowler = () => {
    const pool = game.players.filter((player) => !game.played.includes(player.id));
    const list = pool.length ? pool : game.players;
    if (!list.length) return;
    const bowler = list[Math.floor(Math.random() * list.length)];
    setGame((state) => ({
      ...state,
      phase: "aim",
      bowler,
      played: pool.length ? [...state.played, bowler.id] : [bowler.id],
      votes: [0, 0, 0, 0],
      voters: [],
      knocked: [],
      aimX: 0,
      endsAt: serverNow() + state.aimSeconds * 1000,
      round: state.round + 1,
    }));
    sound.spinStart();
  };

  return (
    <GameShell
      id="bowling"
      onReset={reset}
      controls={
        <>
          <ChatHint text="اكتبوا 5 للدخول. كل جولة يُختار لاعب يرمي، والجمهور يوجه الكرة: «يمين» «يسار» «نص» «قوة». كل قارورة ما طاحت = تحدي للرامي 😈" />
          <LobbyPanel
            players={game.players}
            joinOpen={game.phase === "lobby"}
            onStart={nextBowler}
            startLabel={game.phase === "lobby" ? "🎳 اختر أول رامي" : "🎳 الرامي التالي"}
            startDisabled={!game.players.length || game.phase === "aim" || game.phase === "roll"}
            onClear={game.phase === "lobby" ? () => setGame((state) => ({ ...state, players: [], played: [] })) : undefined}
            extra={
              game.phase !== "lobby" ? (
                <button type="button" className="btn btn-ghost btn-md mt-2 w-full" onClick={() => setGame((state) => ({ ...state, phase: "lobby", bowler: null, endsAt: null }))}>
                  <RotateCcw className="h-4 w-4" />
                  رجوع للتسجيل
                </button>
              ) : null
            }
          />
          <ScoreList title="النقاط (قوارير طاحت)" rows={game.scores} />
        </>
      }
      display={<BowlingDisplay state={game} />}
    />
  );
}

export function BowlingView() {
  const state = useMiniGameView<BowlingState>("bowling");
  return state ? <BowlingDisplay state={state} big /> : null;
}

function BowlingDisplay({ state, big = false }: { state: BowlingState; big?: boolean }) {
  const { serverNow } = useGame();
  const ref = useLatest(state);
  const remaining = useCountdown(state.phase === "aim" ? state.endsAt : null);
  const standing = 10 - state.knocked.length;

  const setup = (stage: Stage3D) => {
    stage.scene.background = new THREE.Color(0x120a1e);
    const lane = mesh(new THREE.BoxGeometry(4, 0.2, 26), standard(0xc89b63, { roughness: 0.35 }));
    lane.position.set(0, -0.1, -11);
    stage.scene.add(lane);
    [-2.3, 2.3].forEach((x) => {
      const gutter = mesh(new THREE.BoxGeometry(0.6, 0.15, 26), standard(0x222222));
      gutter.position.set(x, -0.15, -11);
      stage.scene.add(gutter);
    });
    for (let index = 0; index < 7; index += 1) {
      const arrow = mesh(new THREE.ConeGeometry(0.15, 0.4, 3), gold(), false);
      arrow.rotation.x = -Math.PI / 2;
      arrow.position.set((index - 3) * 0.45, 0.01, -5);
      stage.scene.add(arrow);
    }
    const back = mesh(new THREE.BoxGeometry(6, 4, 0.4), standard(0x2a1a40, { emissive: 0x4a2a80, emissiveIntensity: 0.4 }));
    back.position.set(0, 2, -25);
    stage.scene.add(back);
    const pinGeometry = new THREE.CylinderGeometry(0.12, 0.2, 0.9, 12);
    const pins = PINS.map(([x, z]) => {
      const pin = new THREE.Group();
      const body = mesh(pinGeometry, standard(0xffffff));
      body.position.y = 0.45;
      const stripe = mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.08, 12), standard(0xdc2626));
      stripe.position.y = 0.72;
      const top = mesh(new THREE.SphereGeometry(0.15, 10, 8), standard(0xffffff));
      top.position.y = 0.95;
      pin.add(body, stripe, top);
      pin.position.set(x, 0, -20 + z);
      stage.scene.add(pin);
      return pin;
    });
    const ball = mesh(new THREE.SphereGeometry(0.45, 18, 14), standard(0x6d28d9, { metalness: 0.5, roughness: 0.2 }));
    stage.scene.add(ball);
    let bowler: Character | null = null;
    let bowlerId = "";
    let rollKey = "";
    let rollStart = 0;

    return stage.onFrame((dt, t) => {
      const current = ref.current;
      if ((current.bowler?.id ?? "") !== bowlerId) {
        if (bowler) stage.scene.remove(bowler.group);
        bowlerId = current.bowler?.id ?? "";
        bowler = current.bowler ? makeCharacter({ id: current.bowler.id, name: current.bowler.name, avatar: current.bowler.avatar, scale: 1.3 }) : null;
        if (bowler) {
          bowler.group.position.set(-1.2, 0, 1.5);
          bowler.group.rotation.y = Math.PI;
          stage.scene.add(bowler.group);
        }
      }
      bowler?.animate(t, current.phase === "aim" ? 0.2 : 0);
      const key = `${current.round}-${current.phase}`;
      if (current.phase === "roll" && rollKey !== key) {
        rollKey = key;
        rollStart = serverNow();
      }
      const rolling = current.phase === "roll" || current.phase === "result";
      const progress = current.phase === "roll" ? Math.min(1, (serverNow() - rollStart) / 2600) : current.phase === "result" ? 1 : 0;
      if (!rolling) {
        ball.position.set(-0.6 + Math.sin(t * 2) * 0.2, 0.45, 0.6);
        pins.forEach((pin, index) => {
          pin.position.set(PINS[index][0], 0, -20 + PINS[index][1]);
          pin.rotation.set(0, 0, 0);
        });
      } else {
        const curve = current.aimX * 1.6 * progress * progress;
        ball.position.set(curve, 0.45, 0.6 - progress * 20.5);
        ball.rotation.x -= dt * 12;
        pins.forEach((pin, index) => {
          const fallen = current.knocked.includes(index) && progress > 0.92;
          const goal = fallen ? 1.5 : 0;
          pin.rotation.x = approach(pin.rotation.x, -goal, 6, dt);
          pin.rotation.z = approach(pin.rotation.z, fallen ? (index % 2 ? 0.6 : -0.6) : 0, 6, dt);
          if (fallen) pin.position.z = approach(pin.position.z, -20 + PINS[index][1] - 1.2, 3, dt);
        });
        if (progress > 0.92 && progress < 0.95) {
          stage.burst(new THREE.Vector3(0, 1, -20.5), 0xffffff, 30, 6);
          stage.shake(0.3);
        }
      }
      const follow = rolling ? Math.min(1, progress) : 0;
      stage.setCamera([0, 4 + follow * 2, 7 - follow * 18], [0, 0.5, -6 - follow * 14]);
    });
  };

  const [left, right, center, power] = state.votes;
  return (
    <Frame3D
      big={big}
      hud={
        <>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <HudPill>🎳 بولينج البث</HudPill>
            {state.phase === "aim" ? <HudPill className="text-[#f5dc9a]">⏱ {Math.ceil(remaining / 1000)}</HudPill> : null}
            {state.bowler ? <HudPill>🎳 الرامي: {state.bowler.name}</HudPill> : null}
          </div>
          {state.phase === "aim" ? (
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
              <HudPill className="text-sm">⬅️ يسار {left}</HudPill>
              <HudPill className="text-sm">⏺ نص {center}</HudPill>
              <HudPill className="text-sm">➡️ يمين {right}</HudPill>
              <HudPill className="text-sm">💪 قوة {power}</HudPill>
            </div>
          ) : null}
          {state.phase === "result" ? (
            <HudBanner big={big}>{standing === 0 ? `🎉 سترايك! ${state.bowler?.name} طيّح الكل!` : `${state.bowler?.name}: طاح ${state.knocked.length} — باقي ${standing} = ${standing} تحدي 😈`}</HudBanner>
          ) : state.phase === "aim" ? (
            <HudBanner big={big}>وجّهوا الكرة: «يمين» «يسار» «نص» «قوة»</HudBanner>
          ) : state.phase === "roll" ? (
            <HudBanner big={big}>🎳 الكرة ماشية…</HudBanner>
          ) : (
            <HudBanner big={big}>اكتبوا 5 للدخول — {state.players.length} لاعب</HudBanner>
          )}
        </>
      }
    >
      <ThreeView setup={setup} options={{ camera: [0, 4, 7], look: [0, 0.5, -6] }} />
    </Frame3D>
  );
}

/* ═════════ 🗼 برج التحديات ═════════ */

interface Climber extends Joiner {
  floor: number;
}

interface TowerState {
  phase: "idle" | "question" | "reveal" | "done";
  climbers: Climber[];
  question: { prompt: string; kind: string; style: "emoji" | "text" | "letters" } | null;
  solved: string[];
  reveal: string | null;
  endsAt: number | null;
  qSeconds: number;
  floors: number;
  winner: string | null;
  qid: number;
  round: number;
}

export const towerInitial = (): TowerState => ({ phase: "idle", climbers: [], question: null, solved: [], reveal: null, endsAt: null, qSeconds: 25, floors: 10, winner: null, qid: 0, round: 0 });

function makeTowerQuestion(): { prompt: string; kind: string; style: "emoji" | "text" | "letters"; answers: string[] } {
  const pick = <T,>(items: T[]) => items[Math.floor(Math.random() * items.length)];
  const type = Math.floor(Math.random() * 5);
  if (type === 0) {
    const item = pick(CAPITALS);
    return { prompt: `عاصمة ${item.prompt}؟`, kind: "🌍 عواصم", style: "text", answers: item.answers };
  }
  if (type === 1) {
    const item = pick(FLAGS);
    return { prompt: item.prompt, kind: "🚩 علم أي دولة؟", style: "emoji", answers: item.answers };
  }
  if (type === 2) {
    const item = pick(EMOJI_PUZZLES);
    return { prompt: item.prompt, kind: "🧩 وش يقصد الإيموجي؟", style: "emoji", answers: item.answers };
  }
  if (type === 3) {
    const word = pick(SCRAMBLE_WORDS);
    const letters = shuffle(Array.from(word));
    return { prompt: letters.join(" "), kind: "🔤 رتّب الحروف", style: "letters", answers: [word] };
  }
  const a = 3 + Math.floor(Math.random() * 30);
  const b = 2 + Math.floor(Math.random() * 12);
  const op = pick(["+", "-", "×"]);
  const result = op === "+" ? a + b : op === "-" ? a - b : a * b;
  return { prompt: `${a} ${op} ${b} = ?`, kind: "➗ حساب سريع", style: "text", answers: [String(result)] };
}

export function TowerControl() {
  const { serverNow } = useGame();
  const [game, setGame, reset] = useMiniGame<TowerState>("tower", towerInitial);
  const owner = isRoundOwner(game);
  const answers = useRef<string[]>([]);

  const ask = () => {
    const question = makeTowerQuestion();
    answers.current = question.answers;
    setGame((state) => ({
      ...state,
      phase: "question",
      question: { prompt: question.prompt, kind: question.kind, style: question.style },
      solved: [],
      reveal: null,
      endsAt: serverNow() + state.qSeconds * 1000,
      qid: state.qid + 1,
      round: state.phase === "idle" || state.phase === "done" ? state.round + 1 : state.round,
    }));
    sound.reveal();
  };

  useChatComments(owner && game.phase === "question", (comment) => {
    if (!answers.current.length || !defaultMatch(comment.comment, answers.current)) return;
    setGame((state) => {
      if (state.phase !== "question" || state.solved.includes(comment.uniqueId) || state.solved.length >= 3) return state;
      const who = joinerFrom(comment);
      const exists = state.climbers.some((climber) => climber.id === who.id);
      const climbers = exists ? state.climbers.map((climber) => (climber.id === who.id ? { ...climber, floor: climber.floor + 1 } : climber)) : [...state.climbers, { ...who, floor: 1 }];
      const top = climbers.find((climber) => climber.floor >= state.floors);
      const solved = [...state.solved, who.id];
      if (top) {
        void fireWinnerConfetti();
        return { ...state, climbers, solved, phase: "done", winner: top.id, reveal: answers.current[0], endsAt: null };
      }
      return { ...state, climbers, solved, ...(solved.length >= 3 ? { phase: "reveal" as const, reveal: answers.current[0], endsAt: serverNow() + 3500 } : {}) };
    });
    sound.success();
  });

  useOwnerTick(owner && (game.phase === "question" || game.phase === "reveal"), 400, () => {
    if (!game.endsAt || serverNow() < game.endsAt) return;
    if (game.phase === "question") setGame((state) => ({ ...state, phase: "reveal", reveal: answers.current[0] ?? "—", endsAt: serverNow() + 3500 }));
    else ask();
  });

  return (
    <GameShell
      id="tower"
      onReset={() => {
        answers.current = [];
        reset();
      }}
      controls={
        <>
          <ChatHint text="كل طابق فيه تحدي (عواصم، أعلام، إيموجي، حروف، حساب). أول 3 يجاوبون صح بالتعليقات تطلع شخصياتهم طابق. أول واحد يوصل القمة يفوز 👑" />
          <Panel title="التحكم">
            <button type="button" onClick={ask} className="btn btn-gold btn-xl w-full" disabled={game.phase === "question"}>
              {game.phase === "idle" || game.phase === "done" ? <Play className="h-6 w-6" /> : <SkipForward className="h-6 w-6" />}
              {game.phase === "idle" ? "ابدأ التسلق" : game.phase === "done" ? "جولة جديدة" : "السؤال التالي"}
            </button>
            {game.phase === "done" ? (
              <button type="button" className="btn btn-ghost btn-md mt-2 w-full" onClick={() => setGame((state) => ({ ...state, climbers: [], phase: "idle", winner: null, question: null }))}>
                <RotateCcw className="h-4 w-4" />
                صفّر البرج
              </button>
            ) : null}
            <div className="toggle-row mt-3">
              <span className="text-base font-bold text-white">وقت السؤال (ثانية)</span>
              <input type="number" min={8} max={120} value={game.qSeconds} onChange={(event) => setGame((state) => ({ ...state, qSeconds: Math.max(8, Math.min(120, Number(event.target.value) || 25)) }))} className="field w-24 text-center text-lg font-bold" aria-label="وقت السؤال" />
            </div>
            <div className="toggle-row mt-3">
              <span className="text-base font-bold text-white">عدد الطوابق</span>
              <input type="number" min={3} max={30} value={game.floors} onChange={(event) => setGame((state) => ({ ...state, floors: Math.max(3, Math.min(30, Number(event.target.value) || 10)) }))} className="field w-24 text-center text-lg font-bold" aria-label="عدد الطوابق" />
            </div>
            {game.phase === "question" && answers.current[0] ? <p className="mt-3 rounded-xl bg-white/[0.04] px-3 py-2 text-base text-white/75">الإجابة (لك فقط): <b className="text-[#f5dc9a]">{answers.current[0]}</b></p> : null}
          </Panel>
          <ScoreList title="المتسلقين" rows={[...game.climbers].sort((a, b) => b.floor - a.floor).map((climber) => ({ ...climber, value: `طابق ${climber.floor}` }))} />
        </>
      }
      display={<TowerDisplay state={game} />}
    />
  );
}

export function TowerView() {
  const state = useMiniGameView<TowerState>("tower");
  return state ? <TowerDisplay state={state} big /> : null;
}

const FLOOR_H = 2.2;

function TowerDisplay({ state, big = false }: { state: TowerState; big?: boolean }) {
  const ref = useLatest(state);
  const remaining = useCountdown(state.phase === "question" ? state.endsAt : null);
  const winner = state.climbers.find((climber) => climber.id === state.winner);

  const setup = (stage: Stage3D) => {
    stage.scene.background = new THREE.Color(0x0d0a1f);
    stage.scene.fog = new THREE.Fog(0x0d0a1f, 30, 90);
    stage.scene.add(makeGround(200, 0x1b1530));
    const tower = new THREE.Group();
    stage.scene.add(tower);
    let floorsBuilt = 0;
    const build = (floors: number) => {
      tower.clear();
      for (let floor = 0; floor < floors; floor += 1) {
        const level = mesh(new THREE.CylinderGeometry(3.2 - floor * 0.08, 3.4 - floor * 0.08, FLOOR_H - 0.2, 24), standard(floor % 2 ? 0x3b2f57 : 0x2c2440));
        level.position.y = floor * FLOOR_H + FLOOR_H / 2;
        const rim = mesh(new THREE.TorusGeometry(3.5 - floor * 0.08, 0.12, 6, 32), gold());
        rim.rotation.x = Math.PI / 2;
        rim.position.y = (floor + 1) * FLOOR_H;
        const label = textSprite(`${floor + 1}`, { size: 0.7, background: "rgba(212,175,55,0.85)", color: "#000" });
        label.position.set(0, floor * FLOOR_H + FLOOR_H / 2, 3.6);
        tower.add(level, rim, label);
      }
      const crown = mesh(new THREE.ConeGeometry(1.2, 2, 6), gold({ emissive: 0x6a4a00 }));
      crown.position.y = floors * FLOOR_H + 1.2;
      tower.add(crown);
      floorsBuilt = floors;
    };
    const pool = new Map<string, Character>();
    const heights = new Map<string, number>();

    return stage.onFrame((dt, t) => {
      const current = ref.current;
      if (current.floors !== floorsBuilt) build(current.floors);
      const characters = syncCharacters(stage.scene, pool, current.climbers.slice(0, 40));
      let top = 0;
      characters.forEach((character, index) => {
        const climber = current.climbers[index];
        const goal = Math.min(climber.floor, current.floors) * FLOOR_H;
        const height = approach(heights.get(climber.id) ?? 0, goal, 2.5, dt);
        heights.set(climber.id, height);
        const angle = index * 2.399 + t * 0.05;
        const radius = 4.2 - Math.min(climber.floor, current.floors) * 0.08;
        character.group.position.set(Math.sin(angle) * radius, height, Math.cos(angle) * radius);
        character.group.rotation.y = angle;
        character.animate(t, Math.min(1, Math.abs(goal - height)));
        if (climber.id === current.winner) character.group.position.y += Math.abs(Math.sin(t * 5)) * 0.6;
        top = Math.max(top, height);
      });
      const focus = Math.max(4, top);
      stage.setCamera([Math.sin(t * 0.15) * 22, focus + 6, Math.cos(t * 0.15) * 22], [0, focus, 0]);
    });
  };

  return (
    <Frame3D
      big={big}
      hud={
        <>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <HudPill>🗼 برج التحديات</HudPill>
            {state.phase === "question" ? <HudPill className="text-[#f5dc9a]">⏱ {Math.ceil(remaining / 1000)}</HudPill> : null}
            <HudPill>👑 القمة: طابق {state.floors}</HudPill>
          </div>
          {state.question && state.phase !== "done" ? (
            <div className="mx-auto mt-3 max-w-[90%] rounded-2xl border border-[#d4af37]/40 bg-black/70 px-4 py-2 text-center">
              <p className="text-sm font-bold text-[#f5dc9a] sm:text-base">{state.question.kind}</p>
              <p className={big ? "text-[clamp(1.8rem,5vw,3.4rem)] font-black text-white" : "text-2xl font-black text-white sm:text-3xl"} dir={state.question.style === "text" && /[0-9]/.test(state.question.prompt) ? "ltr" : undefined}>
                {state.question.prompt}
              </p>
            </div>
          ) : null}
          {state.phase === "done" ? (
            <HudBanner big={big}>👑 {winner?.name} وصل القمة!</HudBanner>
          ) : state.phase === "reveal" ? (
            <HudBanner big={big}>✅ الإجابة: {state.reveal}</HudBanner>
          ) : state.phase === "idle" ? (
            <HudBanner big={big}>جاوبوا صح وتسلقوا البرج 🗼</HudBanner>
          ) : (
            <HudBanner big={big}>أول 3 يجاوبون صح يطلعون طابق ({state.solved.length}/3)</HudBanner>
          )}
        </>
      }
    >
      <ThreeView setup={setup} options={{ camera: [0, 9, 17], look: [0, 4, 0] }} />
    </Frame3D>
  );
}
