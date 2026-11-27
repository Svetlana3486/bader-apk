"use client";

import { ChatHint, GameShell } from "@/components/minigames/shared";
import { Frame3D, HudBanner, HudPill, LobbyPanel, ThreeView, isJoinComment, joinerFrom, matchChoice, useLatest, useOwnerTick, type Joiner } from "@/components/games3d/shared3d";
import { fireWinnerConfetti } from "@/lib/confetti";
import { isRoundOwner, useChatComments, useCountdown, useMiniGame, useMiniGameView } from "@/lib/minigames/core";
import { sound } from "@/lib/sound";
import { useGame } from "@/lib/store";
import { THREE, approach, makeStars, mesh, standard, syncCharacters, textSprite, type Character, type Stage3D } from "@/lib/three/engine";
import type { MiniGameId } from "@/lib/types";

/**
 * لعبتا «جزيرة النجاة» و«سقوط البلاطات»: كل لاعب يختار منطقة، يصير حدث يدمّر منطقة أو أكثر،
 * واللي فيها يطيح. آخر واحد يضل واقف يفوز.
 */

interface Survivor extends Joiner {
  zone: number;
  alive: boolean;
}

interface SurvivalState {
  phase: "lobby" | "choose" | "event" | "done";
  players: Survivor[];
  endsAt: number | null;
  chooseSeconds: number;
  doomed: number[];
  eventKind: number;
  stage: number;
  winner: string | null;
  round: number;
}

export const survivalInitial = (): SurvivalState => ({ phase: "lobby", players: [], endsAt: null, chooseSeconds: 15, doomed: [], eventKind: 0, stage: 0, winner: null, round: 0 });

interface Variant {
  id: Extract<MiniGameId, "island" | "tiles">;
  title: string;
  zones: string[];
  colors: number[];
  choices: string[][];
  hint: string;
  events: string[];
}

const ISLAND: Variant = {
  id: "island",
  title: "🏝️ جزيرة النجاة",
  zones: ["1", "2", "3", "4"],
  colors: [0x22c55e, 0x3b82f6, 0xeab308, 0xef4444],
  choices: [["1", "١", "واحد"], ["2", "٢", "اثنين"], ["3", "٣", "ثلاثه"], ["4", "٤", "اربعه"]],
  hint: "اكتبوا 5 للدخول. كل جولة اكتبوا رقم المنطقة (1 - 4) عشان تركضون لها قبل ما يجي الحدث. اللي في المنطقة المدمرة يطيح!",
  events: ["🌊 موجة عملاقة", "🌋 بركان", "☄️ نيزك"],
};

const TILES: Variant = {
  id: "tiles",
  title: "🧱 سقوط البلاطات",
  zones: ["أحمر", "أزرق", "أصفر", "أخضر"],
  colors: [0xef4444, 0x3b82f6, 0xeab308, 0x22c55e],
  choices: [["احمر", "حمرا", "حمراء", "red"], ["ازرق", "زرقا", "زرقاء", "blue"], ["اصفر", "صفرا", "صفراء", "yellow"], ["اخضر", "خضرا", "خضراء", "green"]],
  hint: "اكتبوا 5 للدخول. كل جولة اكتبوا لون البلاطة (أحمر، أزرق، أصفر، أخضر) عشان تنطون عليها. البلاطات اللي تطيح تاخذ اللي فوقها!",
  events: ["⬇️ البلاطات تطيح"],
};

function hash(text: string) {
  let value = 0;
  for (let index = 0; index < text.length; index += 1) value = (value * 33 + text.charCodeAt(index)) >>> 0;
  return value;
}

function SurvivalControl({ variant }: { variant: Variant }) {
  const { serverNow } = useGame();
  const [game, setGame, reset] = useMiniGame<SurvivalState>(variant.id, survivalInitial);
  const owner = isRoundOwner(game);

  useChatComments(owner && game.phase === "lobby", (comment) => {
    if (!isJoinComment(comment.comment)) return;
    setGame((state) =>
      state.players.some((player) => player.id === comment.uniqueId) || state.players.length >= 80
        ? state
        : { ...state, players: [...state.players, { ...joinerFrom(comment), zone: hash(comment.uniqueId) % 4, alive: true }] },
    );
    sound.register();
  });

  useChatComments(owner && game.phase === "choose", (comment) => {
    const zone = matchChoice(comment.comment, variant.choices);
    if (zone === null) return;
    setGame((state) => ({ ...state, players: state.players.map((player) => (player.id === comment.uniqueId && player.alive ? { ...player, zone } : player)) }));
  });

  useOwnerTick(owner && (game.phase === "choose" || game.phase === "event"), 300, () => {
    if (!game.endsAt || serverNow() < game.endsAt) return;
    if (game.phase === "choose") {
      // نختار المناطق المدمرة: وحدة أو ثنتين، بشرط يضل أحد حي
      const alive = game.players.filter((player) => player.alive);
      const count = alive.length > 6 ? 2 : 1;
      let doomed: number[] = [];
      for (let attempt = 0; attempt < 20; attempt += 1) {
        doomed = [0, 1, 2, 3].sort(() => Math.random() - 0.5).slice(0, count);
        if (alive.some((player) => !doomed.includes(player.zone))) break;
      }
      if (!alive.some((player) => !doomed.includes(player.zone))) doomed = doomed.slice(0, 1).filter((zone) => !alive.every((player) => player.zone === zone));
      setGame((state) => ({ ...state, phase: "event", doomed, eventKind: Math.floor(Math.random() * variant.events.length), endsAt: serverNow() + 4000 }));
      sound.spinStart();
    } else {
      setGame((state) => {
        const players = state.players.map((player) => (player.alive && state.doomed.includes(player.zone) ? { ...player, alive: false } : player));
        const alive = players.filter((player) => player.alive);
        if (alive.length <= 1) {
          void fireWinnerConfetti();
          return { ...state, players, phase: "done", winner: alive[0]?.id ?? null, endsAt: null };
        }
        return { ...state, players, phase: "choose", doomed: [], stage: state.stage + 1, endsAt: serverNow() + state.chooseSeconds * 1000 };
      });
    }
  });

  const start = () => {
    if (game.players.length < 2) return;
    setGame((state) => ({
      ...state,
      phase: "choose",
      players: state.players.map((player) => ({ ...player, alive: true })),
      doomed: [],
      stage: 1,
      winner: null,
      endsAt: serverNow() + state.chooseSeconds * 1000,
      round: state.round + 1,
    }));
  };

  const alive = game.players.filter((player) => player.alive);

  return (
    <GameShell
      id={variant.id}
      onReset={reset}
      controls={
        <>
          <ChatHint text={variant.hint} />
          <LobbyPanel
            players={game.phase === "lobby" ? game.players : alive}
            joinOpen={game.phase === "lobby"}
            onStart={game.phase === "lobby" ? start : () => setGame((state) => ({ ...state, phase: "lobby", winner: null, doomed: [], endsAt: null, players: state.players.map((player) => ({ ...player, alive: true })) }))}
            startLabel={game.phase === "lobby" ? "ابدأ اللعبة" : "رجوع للتسجيل"}
            startDisabled={game.phase === "lobby" && game.players.length < 2}
            onClear={game.phase === "lobby" ? () => setGame((state) => ({ ...state, players: [] })) : undefined}
            extra={
              <div className="toggle-row mt-3">
                <span className="text-base font-bold text-white">وقت الاختيار (ثانية)</span>
                <input
                  type="number"
                  min={5}
                  max={60}
                  value={game.chooseSeconds}
                  onChange={(event) => setGame((state) => ({ ...state, chooseSeconds: Math.max(5, Math.min(60, Number(event.target.value) || 15)) }))}
                  className="field w-24 text-center text-lg font-bold"
                  aria-label="وقت الاختيار"
                />
              </div>
            }
          />
        </>
      }
      display={<SurvivalDisplay state={game} variant={variant} />}
    />
  );
}

function SurvivalDisplay({ state, variant, big = false }: { state: SurvivalState; variant: Variant; big?: boolean }) {
  const { serverNow } = useGame();
  const ref = useLatest(state);
  const remaining = useCountdown(state.phase === "choose" || state.phase === "event" ? state.endsAt : null);
  const alive = state.players.filter((player) => player.alive);
  const winner = state.players.find((player) => player.id === state.winner);
  const counts = [0, 1, 2, 3].map((zone) => alive.filter((player) => player.zone === zone).length);

  const setup = (stage: Stage3D) => {
    const island = variant.id === "island";
    stage.scene.background = new THREE.Color(island ? 0x0b2a4a : 0x0a0716);
    stage.scene.fog = new THREE.Fog(island ? 0x0b2a4a : 0x0a0716, 30, 80);
    const world = new THREE.Group();
    stage.scene.add(world);
    const zones: THREE.Group[] = [];
    const zoneBase: THREE.Mesh[][] = [[], [], [], []];
    let sea: THREE.Mesh | null = null;

    if (island) {
      sea = mesh(new THREE.PlaneGeometry(200, 200, 1, 1), standard(0x1e6aa8, { roughness: 0.25, metalness: 0.3 }));
      sea.rotation.x = -Math.PI / 2;
      sea.position.y = -0.6;
      world.add(sea);
      for (let zone = 0; zone < 4; zone += 1) {
        const group = new THREE.Group();
        const sand = mesh(new THREE.CylinderGeometry(9, 10, 1.2, 24, 1, false, zone * (Math.PI / 2) + 0.04, Math.PI / 2 - 0.08), standard(0xd9bf85));
        const grass = mesh(new THREE.CylinderGeometry(8.6, 8.6, 0.12, 24, 1, false, zone * (Math.PI / 2) + 0.06, Math.PI / 2 - 0.12), standard(variant.colors[zone], { roughness: 0.8 }));
        grass.position.y = 0.62;
        group.add(sand, grass);
        zoneBase[zone].push(grass);
        const angle = zone * (Math.PI / 2) + Math.PI / 4;
        const number = textSprite(variant.zones[zone], { size: 1.6, background: "rgba(0,0,0,0.55)" });
        number.position.set(Math.sin(angle) * 6.5, 3.6, Math.cos(angle) * 6.5);
        group.add(number);
        world.add(group);
        zones.push(group);
      }
    } else {
      world.add(makeStars(600, 90));
      for (let zone = 0; zone < 4; zone += 1) zones.push(new THREE.Group());
      const size = 6;
      // توزيع متساوي للألوان (9 بلاطات لكل لون) بترتيب عشوائي
      const order = Array.from({ length: size * size }, (_, index) => index % 4).sort(() => Math.random() - 0.5);
      for (let x = 0; x < size; x += 1) {
        for (let z = 0; z < size; z += 1) {
          const zone = order[x * size + z];
          const tile = mesh(new THREE.BoxGeometry(2.7, 0.5, 2.7), standard(variant.colors[zone], { emissive: variant.colors[zone], emissiveIntensity: 0.18 }));
          tile.position.set((x - (size - 1) / 2) * 3, 0, (z - (size - 1) / 2) * 3);
          zones[zone].add(tile);
          zoneBase[zone].push(tile);
        }
      }
      zones.forEach((group) => world.add(group));
    }

    const meteor = mesh(new THREE.SphereGeometry(1.4, 16, 12), standard(0xff5a1f, { emissive: 0xff3300, emissiveIntensity: 1 }));
    meteor.visible = false;
    world.add(meteor);
    const pool = new Map<string, Character>();
    const falls = new Map<string, number>();
    const spots = new Map<string, THREE.Vector3>();

    /** مكان اللاعب داخل منطقته */
    const spotFor = (player: Survivor) => {
      const seed = hash(player.id + player.zone);
      if (island) {
        const angle = player.zone * (Math.PI / 2) + 0.25 + ((seed % 100) / 100) * (Math.PI / 2 - 0.5);
        const radius = 2.5 + ((seed >> 8) % 100) / 100 * 5;
        return new THREE.Vector3(Math.sin(angle) * radius, 0.68, Math.cos(angle) * radius);
      }
      const tiles = zoneBase[player.zone];
      const tile = tiles[seed % tiles.length];
      return new THREE.Vector3(tile.position.x + (((seed >> 4) % 10) / 10 - 0.5) * 1.6, 0.25, tile.position.z + (((seed >> 9) % 10) / 10 - 0.5) * 1.6);
    };

    return stage.onFrame((dt, t) => {
      const current = ref.current;
      const now = serverNow();
      const eventing = current.phase === "event";
      const progress = eventing && current.endsAt ? 1 - Math.max(0, current.endsAt - now) / 4000 : 0;
      if (sea) sea.position.y = -0.6 + Math.sin(t * 0.8) * 0.08;
      // المناطق المدمرة تغرق/تطيح أثناء الحدث
      zones.forEach((group, zone) => {
        const doomed = eventing && current.doomed.includes(zone);
        const target = doomed && progress > 0.45 ? (island ? -2.4 : -30) : 0;
        group.position.y = approach(group.position.y, target, island ? 1.5 : 2.2, dt);
        if (doomed && progress < 0.45) group.position.x = Math.sin(t * 40) * 0.08;
        else group.position.x = 0;
        zoneBase[zone].forEach((item) => {
          const material = item.material as THREE.MeshStandardMaterial;
          material.emissiveIntensity = doomed && progress < 0.45 ? 0.5 + Math.sin(t * 20) * 0.4 : island ? 0 : 0.18;
          if (doomed && island) material.emissive.setHex(0xff2200);
          else if (island) material.emissive.setHex(0x000000);
        });
      });
      // النيزك/الحدث
      const doomedZone = current.doomed[0];
      if (eventing && doomedZone !== undefined && island && current.eventKind === 2) {
        meteor.visible = progress < 0.5;
        const angle = doomedZone * (Math.PI / 2) + Math.PI / 4;
        meteor.position.set(Math.sin(angle) * 6 * (progress * 2), 30 - progress * 60, Math.cos(angle) * 6 * (progress * 2));
        if (progress > 0.45 && progress < 0.5) stage.shake(0.6);
      } else meteor.visible = false;
      if (eventing && progress > 0.44 && progress < 0.47) {
        current.doomed.forEach((zone) => {
          const angle = zone * (Math.PI / 2) + Math.PI / 4;
          stage.burst(new THREE.Vector3(Math.sin(angle) * 6, 1, Math.cos(angle) * 6), island ? [0x4fc3f7, 0xff5a1f, 0xffb300][current.eventKind] : variant.colors[zone], 30, 7);
        });
      }

      const shownPlayers = current.players.filter((player) => player.alive || (falls.get(player.id) ?? 0) < 3);
      const characters = syncCharacters(world, pool, shownPlayers, (character) => character.group.scale.setScalar(island ? 1.6 : 1.4));
      characters.forEach((character, index) => {
        const player = shownPlayers[index];
        const goal = spotFor(player);
        const spot = spots.get(player.id) ?? goal.clone();
        const distance = spot.distanceTo(goal);
        spot.lerp(goal, 1 - Math.exp(-3 * dt));
        spots.set(player.id, spot);
        const falling = !player.alive || (eventing && current.doomed.includes(player.zone) && progress > 0.45);
        if (falling) {
          const fall = (falls.get(player.id) ?? 0) + dt;
          falls.set(player.id, fall);
          character.group.position.set(spot.x, spot.y - fall * fall * 6, spot.z);
          character.group.rotation.z = fall * 3;
        } else {
          falls.delete(player.id);
          character.group.position.copy(spot);
          character.group.rotation.z = 0;
          character.group.rotation.y = Math.atan2(goal.x - spot.x, goal.z - spot.z) || 0;
        }
        character.animate(t, Math.min(1, distance));
        if (player.id === current.winner) {
          character.group.position.y += Math.abs(Math.sin(t * 5)) * 0.8;
          if (Math.random() < 0.05) stage.burst(character.group.position.clone().add(new THREE.Vector3(0, 2, 0)), 0xd4af37, 12, 4);
        }
      });
      const radius = island ? 25 : 21;
      stage.setCamera([Math.sin(t * 0.08) * radius, island ? 21 : 20, Math.cos(t * 0.08) * radius], [0, 0, 0]);
    });
  };

  const eventName = variant.events[state.eventKind] ?? variant.events[0];
  return (
    <Frame3D
      big={big}
      hud={
        <>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <HudPill>{variant.title}</HudPill>
            {state.phase === "choose" ? <HudPill className="text-[#f5dc9a]">⏱ {Math.ceil(remaining / 1000)}</HudPill> : null}
            {state.phase !== "lobby" ? <HudPill>🧍 {alive.length} باقين</HudPill> : null}
          </div>
          {state.phase === "choose" ? (
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
              {variant.zones.map((zone, index) => (
                <HudPill key={zone} className="text-sm">
                  <span style={{ color: `#${variant.colors[index].toString(16).padStart(6, "0")}` }}>■</span> {zone}: {counts[index]}
                </HudPill>
              ))}
            </div>
          ) : null}
          {state.phase === "done" ? (
            <HudBanner big={big}>{winner ? `🏆 الناجي الأخير: ${winner.name}` : "💀 ما نجا أحد!"}</HudBanner>
          ) : state.phase === "event" ? (
            <HudBanner big={big}>
              {eventName} — {state.doomed.length ? `على ${state.doomed.map((zone) => variant.zones[zone]).join(" و ")}!` : "نجوتوا هالمرة!"}
            </HudBanner>
          ) : state.phase === "choose" ? (
            <HudBanner big={big}>الجولة {state.stage}: اكتبوا {variant.id === "island" ? "رقم المنطقة 1 - 4" : "اللون"} وانقذوا أنفسكم!</HudBanner>
          ) : (
            <HudBanner big={big}>اكتبوا 5 للدخول — {state.players.length} لاعب</HudBanner>
          )}
        </>
      }
    >
      <ThreeView setup={setup} options={{ camera: [0, 18, 22], look: [0, 0, 0] }} />
    </Frame3D>
  );
}

export function IslandControl() {
  return <SurvivalControl variant={ISLAND} />;
}
export function TilesControl() {
  return <SurvivalControl variant={TILES} />;
}
export function IslandView() {
  const state = useMiniGameView<SurvivalState>("island");
  return state ? <SurvivalDisplay state={state} variant={ISLAND} big /> : null;
}
export function TilesView() {
  const state = useMiniGameView<SurvivalState>("tiles");
  return state ? <SurvivalDisplay state={state} variant={TILES} big /> : null;
}

