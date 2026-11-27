"use client";

import type { ReactNode } from "react";
import { Play, RotateCcw } from "lucide-react";
import { ChatHint, GameShell, Panel } from "@/components/minigames/shared";
import { Frame3D, HudBanner, HudBar, HudPill, ScoreList, ThreeView, joinerFrom, matchChoice, useLatest, useOwnerTick, type Joiner } from "@/components/games3d/shared3d";
import { fireWinnerConfetti } from "@/lib/confetti";
import { isRoundOwner, useChatComments, useCountdown, useEngagement, useMiniGame, useMiniGameView } from "@/lib/minigames/core";
import { sound } from "@/lib/sound";
import { useGame } from "@/lib/store";
import { THREE, approach, avatarTexture, gold, makeCharacter, makeGround, mesh, standard, syncCharacters, type Character, type Stage3D } from "@/lib/three/engine";
import type { LiveComment, LiveEngagement } from "@/lib/types";

/* ═════════ أدوات مشتركة ═════════ */

interface Dealer extends Joiner {
  value: number;
}

function addDamage(list: Dealer[], who: { uniqueId: string; nickname: string; avatar?: string }, amount: number): Dealer[] {
  const existing = list.find((item) => item.id === who.uniqueId);
  const next = existing ? list.map((item) => (item.id === who.uniqueId ? { ...item, value: item.value + amount } : item)) : [...list, { ...joinerFrom(who), value: amount }];
  return next.sort((a, b) => b.value - a.value).slice(0, 60);
}

function DurationField({ value, onChange, label = "المدة (ثانية)" }: { value: number; onChange: (value: number) => void; label?: string }) {
  return (
    <div className="toggle-row mt-3">
      <span className="text-base font-bold text-white">{label}</span>
      <input type="number" min={20} max={600} value={value} onChange={(event) => onChange(Math.max(20, Math.min(600, Number(event.target.value) || 90)))} className="field w-24 text-center text-lg font-bold" aria-label={label} />
    </div>
  );
}

function StartPanel({ running, onStart, onStop, label, children }: { running: boolean; onStart: () => void; onStop: () => void; label: string; children?: ReactNode }) {
  return (
    <Panel title="التحكم">
      {running ? (
        <button type="button" onClick={onStop} className="btn btn-ghost btn-xl w-full">
          <RotateCcw className="h-6 w-6" />
          إيقاف الجولة
        </button>
      ) : (
        <button type="button" onClick={onStart} className="btn btn-gold btn-xl w-full">
          <Play className="h-6 w-6" />
          {label}
        </button>
      )}
      {children}
    </Panel>
  );
}

/* ═════════ ⚔️ ساحة الأبطال ═════════ */

interface ArenaState {
  phase: "idle" | "fight" | "done";
  teams: [Joiner[], Joiner[]];
  hp: [number, number];
  maxHp: number;
  endsAt: number | null;
  duration: number;
  hits: Array<{ team: 0 | 1; at: number; big: boolean }>;
  dealers: Dealer[];
  winner: 0 | 1 | null;
  round: number;
}

export const arenaInitial = (): ArenaState => ({ phase: "idle", teams: [[], []], hp: [300, 300], maxHp: 300, endsAt: null, duration: 120, hits: [], dealers: [], winner: null, round: 0 });

const TEAM_WORDS = [["احمر", "حمر", "الاحمر", "1", "red"], ["ازرق", "زرق", "الازرق", "2", "blue"]];
const TEAM_NAMES = ["الأحمر", "الأزرق"];
const TEAM_COLORS = [0xef4444, 0x3b82f6];

export function ArenaControl() {
  const { serverNow } = useGame();
  const [game, setGame, reset] = useMiniGame<ArenaState>("arena", arenaInitial);
  const owner = isRoundOwner(game);

  const teamOf = (state: ArenaState, id: string): 0 | 1 | null => (state.teams[0].some((p) => p.id === id) ? 0 : state.teams[1].some((p) => p.id === id) ? 1 : null);

  const hit = (state: ArenaState, team: 0 | 1, amount: number, who: LiveComment | LiveEngagement, big: boolean): ArenaState => {
    if (state.phase !== "fight") return state;
    const target = team === 0 ? 1 : 0;
    const hp = [...state.hp] as [number, number];
    hp[target] = Math.max(0, hp[target] - amount);
    const next: ArenaState = { ...state, hp, hits: [...state.hits.slice(-5), { team, at: serverNow(), big }], dealers: addDamage(state.dealers, who, amount) };
    if (hp[target] <= 0) {
      void fireWinnerConfetti();
      return { ...next, phase: "done", winner: team };
    }
    return next;
  };

  useChatComments(owner && game.phase !== "done", (comment) => {
    const choice = matchChoice(comment.comment, TEAM_WORDS);
    setGame((state) => {
      let current = state;
      let team = teamOf(state, comment.uniqueId);
      if (team === null && choice !== null) {
        team = choice as 0 | 1;
        const teams = [...state.teams] as ArenaState["teams"];
        teams[team] = [...teams[team], joinerFrom(comment)];
        current = { ...state, teams };
        return current;
      }
      if (team === null || current.phase !== "fight") return current;
      return hit(current, team, 1, comment, false);
    });
  });

  useEngagement(owner && game.phase === "fight", (item) => {
    setGame((state) => {
      const team = teamOf(state, item.uniqueId);
      if (team === null) return state;
      return item.kind === "gift" ? hit(state, team, Math.min(60, item.amount * 2), item, true) : hit(state, team, Math.min(10, item.amount * 0.2), item, false);
    });
  });

  useOwnerTick(owner && game.phase === "fight", 500, () => {
    if (!game.endsAt || serverNow() < game.endsAt) return;
    setGame((state) => ({ ...state, phase: "done", winner: state.hp[0] === state.hp[1] ? null : state.hp[0] > state.hp[1] ? 0 : 1 }));
    void fireWinnerConfetti();
  });

  return (
    <GameShell
      id="arena"
      onReset={reset}
      controls={
        <>
          <ChatHint text="اكتبوا «أحمر» أو «أزرق» (أو 1 / 2) عشان تنضمون لفريق. بعد البداية: كل تعليق ضربة، اللايكات ضربات خفيفة، والهدايا ضربات خاصة 💥" />
          <StartPanel
            running={game.phase === "fight"}
            label="⚔️ ابدأ المعركة"
            onStart={() => setGame((state) => ({ ...state, phase: "fight", hp: [state.maxHp, state.maxHp], hits: [], dealers: [], winner: null, endsAt: serverNow() + state.duration * 1000, round: state.round + 1 }))}
            onStop={() => setGame((state) => ({ ...state, phase: "idle", endsAt: null }))}
          >
            <DurationField value={game.duration} onChange={(duration) => setGame((state) => ({ ...state, duration }))} />
            <div className="toggle-row mt-3">
              <span className="text-base font-bold text-white">صحة كل بطل</span>
              <input type="number" min={50} max={5000} value={game.maxHp} onChange={(event) => setGame((state) => ({ ...state, maxHp: Math.max(50, Math.min(5000, Number(event.target.value) || 300)) }))} className="field w-24 text-center text-lg font-bold" aria-label="الصحة" />
            </div>
            <p className="mt-3 text-base font-bold text-white/75">
              🔴 {game.teams[0].length} — 🔵 {game.teams[1].length}
            </p>
            <button type="button" className="btn btn-ghost btn-md mt-2" onClick={() => setGame((state) => ({ ...state, teams: [[], []] }))} disabled={game.phase === "fight"}>
              إفراغ الفرق
            </button>
          </StartPanel>
          <ScoreList title="أقوى الضاربين" rows={game.dealers.map((dealer) => ({ ...dealer, value: Math.round(dealer.value) }))} />
        </>
      }
      display={<ArenaDisplay state={game} />}
    />
  );
}

export function ArenaView() {
  const state = useMiniGameView<ArenaState>("arena");
  return state ? <ArenaDisplay state={state} big /> : null;
}

function ArenaDisplay({ state, big = false }: { state: ArenaState; big?: boolean }) {
  const { serverNow } = useGame();
  const ref = useLatest(state);
  const remaining = useCountdown(state.phase === "fight" ? state.endsAt : null);

  const setup = (stage: Stage3D) => {
    stage.scene.background = new THREE.Color(0x0c0610);
    stage.scene.fog = new THREE.Fog(0x0c0610, 25, 70);
    const floor = mesh(new THREE.CylinderGeometry(14, 15, 1, 40), standard(0x3a2a1a, { roughness: 0.9 }));
    floor.position.y = -0.5;
    const ring = mesh(new THREE.TorusGeometry(14, 0.3, 8, 60), gold());
    ring.rotation.x = Math.PI / 2;
    stage.scene.add(floor, ring);
    for (let index = 0; index < 8; index += 1) {
      const angle = (index / 8) * Math.PI * 2;
      const torch = mesh(new THREE.CylinderGeometry(0.2, 0.3, 3, 8), gold());
      torch.position.set(Math.sin(angle) * 15.5, 1.5, Math.cos(angle) * 15.5);
      const flame = mesh(new THREE.SphereGeometry(0.4, 8, 6), standard(0xff8a00, { emissive: 0xff6a00, emissiveIntensity: 2 }), false);
      flame.position.set(torch.position.x, 3.3, torch.position.z);
      stage.scene.add(torch, flame);
    }
    const champions = [0, 1].map((team) => {
      const champion = makeCharacter({ id: `team-${team}`, name: `الفريق ${TEAM_NAMES[team]}`, color: TEAM_COLORS[team], scale: 2.6 });
      champion.face.material.map = avatarTexture(undefined, team ? "زرق" : "حمر", TEAM_COLORS[team]);
      champion.group.position.set(team ? 5 : -5, 0, 0);
      champion.group.rotation.y = team ? -Math.PI / 2 : Math.PI / 2;
      const sword = mesh(new THREE.BoxGeometry(0.12, 1.4, 0.12), gold());
      sword.position.set(0, -0.6, 0);
      champion.armR.add(sword);
      stage.scene.add(champion.group);
      return champion;
    });
    const crowd = new THREE.Group();
    stage.scene.add(crowd);
    const pools = [new Map<string, Character>(), new Map<string, Character>()];
    let lastHit = 0;
    const lunge = [0, 0];
    const flash = [0, 0];

    return stage.onFrame((dt, t) => {
      const current = ref.current;
      current.hits.forEach((item) => {
        if (item.at <= lastHit) return;
        lastHit = item.at;
        lunge[item.team] = 1;
        flash[item.team === 0 ? 1 : 0] = 1;
        const target = champions[item.team === 0 ? 1 : 0].group.position;
        stage.burst(target.clone().add(new THREE.Vector3(0, 3, 0)), item.big ? 0xffd700 : TEAM_COLORS[item.team], item.big ? 50 : 14, item.big ? 9 : 5);
        if (item.big) stage.shake(0.6);
      });
      champions.forEach((champion, team) => {
        lunge[team] = Math.max(0, lunge[team] - dt * 4);
        flash[team] = Math.max(0, flash[team] - dt * 4);
        const base = team ? 5 : -5;
        const dead = current.phase === "done" && current.winner !== null && current.winner !== team;
        champion.group.position.x = base + (team ? -1 : 1) * Math.sin(lunge[team] * Math.PI) * 2.5;
        champion.armR.rotation.x = -lunge[team] * 2.2;
        champion.group.rotation.z = approach(champion.group.rotation.z, dead ? (team ? -1.4 : 1.4) : 0, 4, dt);
        champion.animate(t, current.phase === "fight" ? 0.15 : 0);
        const material = (champion.rig.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
        material.emissive.setHex(0xffffff);
        material.emissiveIntensity = flash[team] * 0.8;
        if (current.phase === "done" && current.winner === team) champion.group.position.y = Math.abs(Math.sin(t * 4)) * 0.8;
        else champion.group.position.y = 0;
      });
      [0, 1].forEach((team) => {
        // كل مشجع بلون فريقه (بدل لون عشوائي)
        const members = current.teams[team].slice(0, 18).map((member) => ({ ...member, color: TEAM_COLORS[team] }));
        const characters = syncCharacters(crowd, pools[team], members);
        characters.forEach((character, index) => {
          const angle = (team ? -Math.PI / 2 : Math.PI / 2) + ((index % 9) - 4) * 0.17;
          const radius = 11 + Math.floor(index / 9) * 1.8;
          character.group.position.set(Math.sin(angle) * radius * -1, 0, Math.cos(angle) * radius);
          character.group.lookAt(0, 0, 0);
          character.animate(t, current.phase === "fight" ? 0.5 : 0);
        });
      });
      stage.setCamera([Math.sin(t * 0.1) * 4, 9, 19], [0, 2.5, 0]);
    });
  };

  return (
    <Frame3D
      big={big}
      hud={
        <>
          {/* من اليسار لليمين: الأحمر فوق البطل الأحمر (يسار) والأزرق فوق الأزرق (يمين) */}
          <div dir="ltr" className="grid grid-cols-[1fr_auto_1fr] items-start gap-3">
            <HudBar value={state.hp[0]} max={state.maxHp} color="linear-gradient(90deg,#f87171,#dc2626)" label={`🔴 الأحمر (${state.teams[0].length}) — ${Math.round(state.hp[0])}`} />
            <HudPill className="mt-4 text-[#f5dc9a]">{state.phase === "fight" ? `⏱ ${Math.ceil(remaining / 1000)}` : "⚔️"}</HudPill>
            <HudBar value={state.hp[1]} max={state.maxHp} color="linear-gradient(90deg,#60a5fa,#2563eb)" label={`🔵 الأزرق (${state.teams[1].length}) — ${Math.round(state.hp[1])}`} />
          </div>
          {state.phase === "done" ? (
            <HudBanner big={big}>{state.winner === null ? "🤝 تعادل!" : `🏆 فاز الفريق ${TEAM_NAMES[state.winner]}!`}</HudBanner>
          ) : state.phase === "idle" ? (
            <HudBanner big={big}>اكتبوا «أحمر» أو «أزرق» واختاروا فريقكم!</HudBanner>
          ) : (
            <HudBanner big={big}>💬 كل تعليق ضربة — 🎁 الهدايا ضربات خاصة</HudBanner>
          )}
        </>
      }
    >
      <ThreeView setup={setup} options={{ camera: [0, 9, 19], look: [0, 2.5, 0] }} />
    </Frame3D>
  );
}

/* ═════════ 🐉 وحش البث ═════════ */

interface MonsterState {
  phase: "idle" | "fight" | "won" | "lost";
  hp: number;
  maxHp: number;
  endsAt: number | null;
  duration: number;
  dealers: Dealer[];
  hits: Array<{ at: number; big: boolean }>;
  round: number;
}

export const monsterInitial = (): MonsterState => ({ phase: "idle", hp: 500, maxHp: 500, endsAt: null, duration: 90, dealers: [], hits: [], round: 0 });

export function MonsterControl() {
  const { serverNow } = useGame();
  const [game, setGame, reset] = useMiniGame<MonsterState>("monster", monsterInitial);
  const owner = isRoundOwner(game);

  const damage = (who: LiveComment | LiveEngagement, amount: number, big: boolean) => {
    setGame((state) => {
      if (state.phase !== "fight") return state;
      const hp = Math.max(0, state.hp - amount);
      const next: MonsterState = { ...state, hp, dealers: addDamage(state.dealers, who, amount), hits: [...state.hits.slice(-5), { at: serverNow(), big }] };
      if (hp <= 0) {
        void fireWinnerConfetti();
        return { ...next, phase: "won" };
      }
      return next;
    });
  };

  useChatComments(owner && game.phase === "fight", (comment) => damage(comment, 1, false));
  useEngagement(owner && game.phase === "fight", (item) => (item.kind === "gift" ? damage(item, Math.min(150, item.amount * 3), true) : damage(item, Math.min(10, item.amount * 0.2), false)));
  useOwnerTick(owner && game.phase === "fight", 500, () => {
    if (game.endsAt && serverNow() >= game.endsAt) setGame((state) => ({ ...state, phase: "lost" }));
  });

  return (
    <GameShell
      id="monster"
      onReset={reset}
      controls={
        <>
          <ChatHint text="كل المشاهدين فريق واحد ضد الوحش! كل تعليق = رصاصة، اللايكات = طلقات سريعة، الهدايا = صواريخ 🚀. اقضوا عليه قبل ما يخلص الوقت!" />
          <StartPanel
            running={game.phase === "fight"}
            label="🐉 أطلق الوحش"
            onStart={() => setGame((state) => ({ ...state, phase: "fight", hp: state.maxHp, dealers: [], hits: [], endsAt: serverNow() + state.duration * 1000, round: state.round + 1 }))}
            onStop={() => setGame((state) => ({ ...state, phase: "idle", endsAt: null }))}
          >
            <DurationField value={game.duration} onChange={(duration) => setGame((state) => ({ ...state, duration }))} />
            <div className="toggle-row mt-3">
              <span className="text-base font-bold text-white">صحة الوحش</span>
              <input type="number" min={50} max={20000} value={game.maxHp} onChange={(event) => setGame((state) => ({ ...state, maxHp: Math.max(50, Math.min(20000, Number(event.target.value) || 500)) }))} className="field w-28 text-center text-lg font-bold" aria-label="صحة الوحش" />
            </div>
          </StartPanel>
          <ScoreList title="أبطال الجولة" rows={game.dealers.map((dealer) => ({ ...dealer, value: Math.round(dealer.value) }))} />
        </>
      }
      display={<MonsterDisplay state={game} />}
    />
  );
}

export function MonsterView() {
  const state = useMiniGameView<MonsterState>("monster");
  return state ? <MonsterDisplay state={state} big /> : null;
}

function MonsterDisplay({ state, big = false }: { state: MonsterState; big?: boolean }) {
  const ref = useLatest(state);
  const remaining = useCountdown(state.phase === "fight" ? state.endsAt : null);
  const top = state.dealers.slice(0, 3);

  const setup = (stage: Stage3D) => {
    stage.scene.background = new THREE.Color(0x12081c);
    stage.scene.fog = new THREE.Fog(0x12081c, 30, 90);
    stage.scene.add(makeGround(200, 0x1d1626));
    const buildings: THREE.Mesh[] = [];
    for (let index = 0; index < 26; index += 1) {
      const angle = (index / 26) * Math.PI * 2;
      const radius = 16 + (index % 3) * 4;
      const height = 3 + ((index * 7) % 9);
      const building = mesh(new THREE.BoxGeometry(2.4, height, 2.4), standard(index % 2 ? 0x2c2440 : 0x3b2f57, { emissive: 0xffd36b, emissiveIntensity: 0.05 }));
      building.position.set(Math.sin(angle) * radius, height / 2, Math.cos(angle) * radius);
      building.userData.height = height;
      buildings.push(building);
      stage.scene.add(building);
    }
    // الوحش
    const monster = new THREE.Group();
    const skin = standard(0x4caf50, { roughness: 0.6 });
    const body = mesh(new THREE.SphereGeometry(4, 24, 18), skin);
    body.scale.set(1, 1.15, 0.9);
    body.position.y = 5;
    const belly = mesh(new THREE.SphereGeometry(2.8, 20, 14), standard(0xc5e1a5));
    belly.position.set(0, 4.4, 1.6);
    const eyes = [-1.3, 1.3].map((x) => {
      const eye = mesh(new THREE.SphereGeometry(0.9, 14, 10), standard(0xffffff));
      eye.position.set(x, 7, 3);
      const pupil = mesh(new THREE.SphereGeometry(0.42, 10, 8), standard(0x111111));
      pupil.position.set(0, 0, 0.6);
      eye.add(pupil);
      return eye;
    });
    const horns = [-1.8, 1.8].map((x) => {
      const horn = mesh(new THREE.ConeGeometry(0.6, 2.2, 10), standard(0xf5f5dc));
      horn.position.set(x, 9.3, 0);
      horn.rotation.z = x > 0 ? -0.4 : 0.4;
      return horn;
    });
    const mouth = mesh(new THREE.BoxGeometry(2.6, 0.5, 0.6), standard(0x3b0a0a));
    mouth.position.set(0, 5.6, 3.4);
    const arms = [-1, 1].map((side) => {
      const arm = mesh(new THREE.CapsuleGeometry(0.8, 3, 4, 8), skin);
      arm.position.set(side * 4.3, 5, 0);
      arm.rotation.z = side * 0.6;
      return arm;
    });
    monster.add(body, belly, ...eyes, ...horns, mouth, ...arms);
    stage.scene.add(monster);
    const bullets: Array<{ mesh: THREE.Mesh; from: THREE.Vector3; life: number; big: boolean }> = [];
    let lastHit = 0;
    let flash = 0;
    let gone = 0;

    return stage.onFrame((dt, t) => {
      const current = ref.current;
      current.hits.forEach((item) => {
        if (item.at <= lastHit) return;
        lastHit = item.at;
        const from = buildings[Math.floor(Math.random() * buildings.length)].position.clone();
        from.y = (buildings[0].userData.height as number) + 2;
        const bullet = mesh(new THREE.SphereGeometry(item.big ? 0.9 : 0.35, 10, 8), standard(item.big ? 0xff5a1f : 0xffe082, { emissive: item.big ? 0xff3d00 : 0xffd54f, emissiveIntensity: 2 }), false);
        bullet.position.copy(from);
        stage.scene.add(bullet);
        bullets.push({ mesh: bullet, from, life: 0, big: item.big });
      });
      for (let index = bullets.length - 1; index >= 0; index -= 1) {
        const bullet = bullets[index];
        bullet.life += dt * (bullet.big ? 1.4 : 2.4);
        const target = new THREE.Vector3(0, 6, 0);
        bullet.mesh.position.lerpVectors(bullet.from, target, bullet.life);
        bullet.mesh.position.y += Math.sin(bullet.life * Math.PI) * 4;
        if (bullet.life >= 1) {
          stage.burst(target.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 3, 3)), bullet.big ? 0xff5a1f : 0xffd54f, bullet.big ? 40 : 10, bullet.big ? 8 : 4);
          if (bullet.big) stage.shake(0.7);
          flash = 1;
          stage.scene.remove(bullet.mesh);
          bullet.mesh.geometry.dispose();
          bullets.splice(index, 1);
        }
      }
      flash = Math.max(0, flash - dt * 5);
      skin.emissive.setHex(0xff0000);
      skin.emissiveIntensity = flash * 0.6;
      const ratio = current.hp / Math.max(1, current.maxHp);
      const won = current.phase === "won";
      gone = won ? Math.min(1, gone + dt * 0.7) : Math.max(0, gone - dt);
      const breathing = 1 + Math.sin(t * 2) * 0.03;
      monster.scale.setScalar((0.75 + ratio * 0.25) * breathing * (1 - gone));
      monster.rotation.y = Math.sin(t * 0.6) * 0.3;
      monster.position.y = current.phase === "lost" ? Math.abs(Math.sin(t * 6)) * 1.2 : 0;
      arms.forEach((arm, side) => (arm.rotation.z = (side ? -1 : 1) * (0.6 + Math.sin(t * (current.phase === "lost" ? 8 : 2)) * 0.3)));
      if (won && gone < 0.95 && Math.random() < 0.3) stage.burst(new THREE.Vector3((Math.random() - 0.5) * 6, 5 + Math.random() * 4, 0), 0xd4af37, 20, 8);
      buildings.forEach((building, index) => {
        const height = building.userData.height as number;
        const target = current.phase === "lost" ? 0.15 : 1;
        building.scale.y = approach(building.scale.y, target, 2 + (index % 4), dt);
        building.position.y = (height * building.scale.y) / 2;
      });
      if (current.phase === "lost" && Math.random() < 0.08) stage.shake(0.4);
      stage.setCamera([Math.sin(t * 0.12) * 13, 9, Math.cos(t * 0.12) * 13], [0, 5, 0]);
    });
  };

  return (
    <Frame3D
      big={big}
      hud={
        <>
          <div className="grid grid-cols-[1fr_auto] items-start gap-3">
            <HudBar value={state.hp} max={state.maxHp} color="linear-gradient(90deg,#4ade80,#16a34a)" label={`🐉 صحة الوحش: ${Math.round(state.hp)} / ${state.maxHp}`} />
            <HudPill className="mt-4 text-[#f5dc9a]">{state.phase === "fight" ? `⏱ ${Math.ceil(remaining / 1000)}` : "🐉"}</HudPill>
          </div>
          {top.length && state.phase === "fight" ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {top.map((dealer, index) => (
                <HudPill key={dealer.id} className="text-sm">
                  {["🥇", "🥈", "🥉"][index]} {dealer.name} ({Math.round(dealer.value)})
                </HudPill>
              ))}
            </div>
          ) : null}
          {state.phase === "won" ? (
            <HudBanner big={big}>🏆 قضيتوا على الوحش! بطل الجولة: {top[0]?.name ?? "الجميع"}</HudBanner>
          ) : state.phase === "lost" ? (
            <HudBanner big={big}>💀 الوحش دمّر المدينة! حاولوا مرة ثانية</HudBanner>
          ) : state.phase === "idle" ? (
            <HudBanner big={big}>🐉 الوحش جاي… جهزوا تعليقاتكم!</HudBanner>
          ) : (
            <HudBanner big={big}>💬 علّقوا عشان تضربونه — 🎁 الهدايا صواريخ!</HudBanner>
          )}
        </>
      }
    >
      <ThreeView setup={setup} options={{ camera: [0, 13, 26], look: [0, 5, 0] }} />
    </Frame3D>
  );
}

/* ═════════ 🏰 القلعة والحصار ═════════ */

interface CastleState {
  phase: "idle" | "siege" | "done";
  blocks: number;
  startBlocks: number;
  endsAt: number | null;
  duration: number;
  builders: Dealer[];
  attackers: Dealer[];
  actions: Array<{ kind: "build" | "attack"; at: number; big: boolean }>;
  sides: Record<string, "build" | "attack">;
  winner: "build" | "attack" | null;
  round: number;
}

const MAX_BLOCKS = 120;
export const castleInitial = (): CastleState => ({ phase: "idle", blocks: 50, startBlocks: 50, endsAt: null, duration: 90, builders: [], attackers: [], actions: [], sides: {}, winner: null, round: 0 });
const CASTLE_WORDS = [["بناء", "ابني", "بني", "بنا", "build"], ["هجوم", "اهجم", "هجم", "attack"]];

/** مواقع حجارة القلعة: أسوار مربعة فوق بعض */
const BLOCK_SPOTS: THREE.Vector3[] = (() => {
  const spots: THREE.Vector3[] = [];
  for (let level = 0; spots.length < MAX_BLOCKS; level += 1) {
    const size = level < 4 ? 3 : level < 7 ? 2 : 1;
    for (let side = 0; side < 4 && spots.length < MAX_BLOCKS; side += 1) {
      for (let step = 0; step < size * 2 && spots.length < MAX_BLOCKS; step += 1) {
        const offset = -size + step + 0.5;
        const x = side === 0 ? offset : side === 1 ? size : side === 2 ? -offset : -size;
        const z = side === 0 ? -size : side === 1 ? offset : side === 2 ? size : -offset;
        spots.push(new THREE.Vector3(x * 1.32, level * 1.3 + 0.65, z * 1.32));
      }
    }
  }
  return spots;
})();

export function CastleControl() {
  const { serverNow } = useGame();
  const [game, setGame, reset] = useMiniGame<CastleState>("castle", castleInitial);
  const owner = isRoundOwner(game);

  const act = (who: LiveComment | LiveEngagement, kind: "build" | "attack", amount: number, big: boolean) => {
    setGame((state) => {
      if (state.phase !== "siege") return state;
      const blocks = Math.max(0, Math.min(MAX_BLOCKS, state.blocks + (kind === "build" ? amount : -amount)));
      const next: CastleState = {
        ...state,
        blocks,
        sides: { ...state.sides, [who.uniqueId]: kind },
        builders: kind === "build" ? addDamage(state.builders, who, amount) : state.builders,
        attackers: kind === "attack" ? addDamage(state.attackers, who, amount) : state.attackers,
        actions: [...state.actions.slice(-7), { kind, at: serverNow(), big }],
      };
      if (blocks <= 0) {
        void fireWinnerConfetti();
        return { ...next, phase: "done", winner: "attack" };
      }
      return next;
    });
  };

  useChatComments(owner && game.phase === "siege", (comment) => {
    const choice = matchChoice(comment.comment, CASTLE_WORDS);
    if (choice !== null) act(comment, choice === 0 ? "build" : "attack", 1, false);
  });
  useEngagement(owner && game.phase === "siege", (item) => {
    const side = game.sides[item.uniqueId];
    if (!side) return;
    act(item, side, item.kind === "gift" ? Math.min(20, Math.ceil(item.amount / 2)) : Math.min(3, Math.floor(item.amount / 10)), item.kind === "gift");
  });
  useOwnerTick(owner && game.phase === "siege", 500, () => {
    if (!game.endsAt || serverNow() < game.endsAt) return;
    setGame((state) => ({ ...state, phase: "done", winner: state.blocks >= state.startBlocks ? "build" : "attack" }));
    void fireWinnerConfetti();
  });

  return (
    <GameShell
      id="castle"
      onReset={reset}
      controls={
        <>
          <ChatHint text="فريقين: اكتب «بناء» عشان تبني القلعة، أو «هجوم» عشان تهدمها. الهدايا تساعد آخر فريق اخترته. لو انهدمت القلعة يفوز المهاجمين، ولو صمدت لين نهاية الوقت يفوز البناؤون." />
          <StartPanel
            running={game.phase === "siege"}
            label="🏰 ابدأ الحصار"
            onStart={() => setGame((state) => ({ ...state, phase: "siege", blocks: state.startBlocks, builders: [], attackers: [], actions: [], sides: {}, winner: null, endsAt: serverNow() + state.duration * 1000, round: state.round + 1 }))}
            onStop={() => setGame((state) => ({ ...state, phase: "idle", endsAt: null }))}
          >
            <DurationField value={game.duration} onChange={(duration) => setGame((state) => ({ ...state, duration }))} />
          </StartPanel>
          <ScoreList title="🧱 أكثر البنائين" rows={game.builders.map((item) => ({ ...item, value: item.value }))} />
          <ScoreList title="💣 أكثر المهاجمين" rows={game.attackers.map((item) => ({ ...item, value: item.value }))} />
        </>
      }
      display={<CastleDisplay state={game} />}
    />
  );
}

export function CastleView() {
  const state = useMiniGameView<CastleState>("castle");
  return state ? <CastleDisplay state={state} big /> : null;
}

function CastleDisplay({ state, big = false }: { state: CastleState; big?: boolean }) {
  const ref = useLatest(state);
  const remaining = useCountdown(state.phase === "siege" ? state.endsAt : null);
  const builders = state.builders.reduce((sum, item) => sum + item.value, 0);
  const attackers = state.attackers.reduce((sum, item) => sum + item.value, 0);

  const setup = (stage: Stage3D) => {
    stage.scene.background = new THREE.Color(0x1b2a3a);
    stage.scene.fog = new THREE.Fog(0x1b2a3a, 30, 90);
    stage.scene.add(makeGround(200, 0x3d5a2a));
    const geometry = new THREE.BoxGeometry(1.28, 1.28, 1.28);
    const stone = standard(0x9e9e9e, { roughness: 0.85 });
    const blocks = BLOCK_SPOTS.map((spot) => {
      const block = mesh(geometry, stone);
      block.position.copy(spot);
      block.visible = false;
      stage.scene.add(block);
      return block;
    });
    const flag = mesh(new THREE.BoxGeometry(1.4, 0.8, 0.05), standard(0xd4af37, { emissive: 0x3a2a00 }));
    stage.scene.add(flag);
    const catapult = new THREE.Group();
    const base = mesh(new THREE.BoxGeometry(2.4, 0.6, 3.4), standard(0x6d4c41));
    const arm = mesh(new THREE.BoxGeometry(0.3, 0.3, 4), standard(0x8d6e63));
    arm.position.set(0, 1.2, 0);
    catapult.add(base, arm);
    catapult.position.set(-10, 0.3, 7);
    catapult.lookAt(0, 0.3, 0);
    stage.scene.add(catapult);
    const shown = new Array(MAX_BLOCKS).fill(0);
    const stones: Array<{ mesh: THREE.Mesh; life: number; target: THREE.Vector3 }> = [];
    let lastAction = 0;
    let armSwing = 0;

    return stage.onFrame((dt, t) => {
      const current = ref.current;
      current.actions.forEach((action) => {
        if (action.at <= lastAction) return;
        lastAction = action.at;
        const top = BLOCK_SPOTS[Math.max(0, current.blocks - 1)];
        if (action.kind === "attack") {
          armSwing = 1;
          const rock = mesh(new THREE.DodecahedronGeometry(action.big ? 1 : 0.5), standard(0x5d4037), false);
          rock.position.copy(catapult.position);
          stage.scene.add(rock);
          stones.push({ mesh: rock, life: 0, target: top.clone() });
        } else stage.burst(top.clone(), 0xd4af37, action.big ? 30 : 8, 3);
      });
      armSwing = Math.max(0, armSwing - dt * 3);
      arm.rotation.x = -armSwing * 1.4;
      for (let index = stones.length - 1; index >= 0; index -= 1) {
        const rock = stones[index];
        rock.life += dt * 1.3;
        rock.mesh.position.lerpVectors(catapult.position, rock.target, rock.life);
        rock.mesh.position.y += Math.sin(rock.life * Math.PI) * 9;
        rock.mesh.rotation.x += dt * 8;
        if (rock.life >= 1) {
          stage.burst(rock.target, 0x9e9e9e, 18, 5);
          stage.shake(0.3);
          stage.scene.remove(rock.mesh);
          rock.mesh.geometry.dispose();
          stones.splice(index, 1);
        }
      }
      blocks.forEach((block, index) => {
        const goal = index < current.blocks ? 1 : 0;
        shown[index] = approach(shown[index], goal, 8, dt);
        block.visible = shown[index] > 0.02;
        block.scale.setScalar(Math.max(0.01, shown[index]));
        block.position.y = BLOCK_SPOTS[index].y + (1 - shown[index]) * (goal ? 4 : -0.5);
      });
      const top = BLOCK_SPOTS[Math.max(0, current.blocks - 1)];
      flag.position.set(top.x, top.y + 1.6, top.z);
      flag.rotation.y = Math.sin(t * 3) * 0.3;
      flag.visible = current.blocks > 0;
      stage.setCamera([Math.sin(t * 0.1) * 17, 10, Math.cos(t * 0.1) * 17], [0, 4, 0]);
    });
  };

  return (
    <Frame3D
      big={big}
      hud={
        <>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <HudPill>🧱 بناء: {builders}</HudPill>
            <HudPill className="text-[#f5dc9a]">{state.phase === "siege" ? `⏱ ${Math.ceil(remaining / 1000)}` : "🏰"} — {state.blocks} حجر</HudPill>
            <HudPill>💣 هجوم: {attackers}</HudPill>
          </div>
          {state.phase === "done" ? (
            <HudBanner big={big}>{state.winner === "build" ? "🏆 القلعة صمدت! فاز البناؤون" : "🏆 القلعة انهدمت! فاز المهاجمون"}</HudBanner>
          ) : state.phase === "idle" ? (
            <HudBanner big={big}>اختاروا: «بناء» 🧱 أو «هجوم» 💣</HudBanner>
          ) : (
            <HudBanner big={big}>اكتب «بناء» أو «هجوم» — لازم تصمد القلعة فوق {state.startBlocks} حجر</HudBanner>
          )}
        </>
      }
    >
      <ThreeView setup={setup} options={{ camera: [0, 12, 22], look: [0, 4, 0] }} />
    </Frame3D>
  );
}

