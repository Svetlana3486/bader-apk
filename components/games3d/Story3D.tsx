"use client";

import { Play, RotateCcw } from "lucide-react";
import { ChatHint, GameShell, Panel } from "@/components/minigames/shared";
import { Frame3D, HudBanner, HudBar, HudPill, ScoreList, ThreeView, joinerFrom, matchChoice, useLatest, useOwnerTick, type Joiner } from "@/components/games3d/shared3d";
import { fireWinnerConfetti } from "@/lib/confetti";
import { firstNumber, isRoundOwner, normalizeArabic, useChatComments, useCountdown, useMiniGame, useMiniGameView } from "@/lib/minigames/core";
import { sound } from "@/lib/sound";
import { useGame } from "@/lib/store";
import { THREE, approach, gold, makeCharacter, makeGround, makeStars, mesh, standard, textSprite, type Stage3D } from "@/lib/three/engine";

interface Scored extends Joiner {
  value: number;
}

function addScore(list: Scored[], who: Joiner, amount: number): Scored[] {
  const existing = list.find((item) => item.id === who.id);
  const next = existing ? list.map((item) => (item.id === who.id ? { ...item, value: item.value + amount } : item)) : [...list, { ...who, value: amount }];
  return next.sort((a, b) => b.value - a.value).slice(0, 100);
}

function TimeField({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void }) {
  return (
    <div className="toggle-row mt-3">
      <span className="text-base font-bold text-white">{label}</span>
      <input type="number" min={min} max={max} value={value} onChange={(event) => onChange(Math.max(min, Math.min(max, Number(event.target.value) || min)))} className="field w-24 text-center text-lg font-bold" aria-label={label} />
    </div>
  );
}

/* ═════════ 🕵️ مين القاتل؟ ═════════ */

const SHIRTS = [
  { name: "أحمر", color: 0xdc2626 },
  { name: "أزرق", color: 0x2563eb },
  { name: "أخضر", color: 0x16a34a },
  { name: "أصفر", color: 0xeab308 },
];
const ROOMS = [
  { name: "المطبخ", icon: "🍳" },
  { name: "المكتبة", icon: "📚" },
  { name: "الحديقة", icon: "🌳" },
];
const SUSPECT_NAMES = ["أبو فهد", "أم سعود", "الطباخ", "السايق", "الخادم", "الضيف"];

interface Suspect {
  shirt: number;
  hat: boolean;
  glasses: boolean;
  room: number;
}

interface MysteryState {
  phase: "idle" | "clues" | "reveal";
  suspects: Suspect[];
  culprit: number;
  clues: string[];
  shown: number;
  nextAt: number | null;
  clueSeconds: number;
  votes: Record<string, number>;
  /** اسم وصورة كل مصوّت */
  voterInfo: Record<string, Joiner>;
  correct: Joiner[];
  scores: Scored[];
  round: number;
}

export const mysteryInitial = (): MysteryState => ({ phase: "idle", suspects: [], culprit: 0, clues: [], shown: 0, nextAt: null, clueSeconds: 15, votes: {}, voterInfo: {}, correct: [], scores: [], round: 0 });

/** قصة جديدة: 6 مشتبهين + أدلة توصل لواحد فقط */
function makeMystery(): Pick<MysteryState, "suspects" | "culprit" | "clues"> {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const suspects: Suspect[] = Array.from({ length: 6 }, () => ({ shirt: Math.floor(Math.random() * 4), hat: Math.random() < 0.5, glasses: Math.random() < 0.5, room: Math.floor(Math.random() * 3) }));
    const keys = new Set(suspects.map((s) => `${s.shirt}${s.hat}${s.glasses}${s.room}`));
    if (keys.size < 6) continue;
    const culprit = Math.floor(Math.random() * 6);
    const target = suspects[culprit];
    const facts = [
      { text: `${ROOMS[target.room].icon} المجرم كان في ${ROOMS[target.room].name}`, test: (s: Suspect) => s.room === target.room },
      { text: `👕 المجرم لابس ${SHIRTS[target.shirt].name}`, test: (s: Suspect) => s.shirt === target.shirt },
      { text: target.hat ? "🎩 المجرم لابس قبعة" : "🎩 المجرم ما يلبس قبعة", test: (s: Suspect) => s.hat === target.hat },
      { text: target.glasses ? "👓 المجرم لابس نظارة" : "👓 المجرم ما يلبس نظارة", test: (s: Suspect) => s.glasses === target.glasses },
    ].sort(() => Math.random() - 0.5);
    let remaining = suspects.map((_, index) => index);
    const clues: string[] = [];
    for (const fact of facts) {
      const next = remaining.filter((index) => fact.test(suspects[index]));
      if (next.length < remaining.length) {
        clues.push(fact.text);
        remaining = next;
      }
      if (remaining.length === 1) break;
    }
    if (remaining.length === 1 && clues.length >= 2) return { suspects, culprit, clues };
  }
  return makeMystery();
}

export function MysteryControl() {
  const { serverNow } = useGame();
  const [game, setGame, reset] = useMiniGame<MysteryState>("mystery", mysteryInitial);
  const owner = isRoundOwner(game);

  useChatComments(owner && game.phase === "clues", (comment) => {
    const tokens = normalizeArabic(comment.comment).split(" ").filter(Boolean);
    if (tokens.length > 2) return;
    const value = firstNumber(comment.comment);
    if (value === null || value < 1 || value > 6) return;
    setGame((state) => ({ ...state, votes: { ...state.votes, [comment.uniqueId]: value - 1 }, voterInfo: { ...state.voterInfo, [comment.uniqueId]: joinerFrom(comment) } }));
  });

  const reveal = () => {
    setGame((state) => {
      const info = state.voterInfo ?? {};
      const correct = Object.entries(state.votes)
        .filter(([, choice]) => choice === state.culprit)
        .map(([id]) => info[id])
        .filter(Boolean);
      let scores = state.scores;
      correct.forEach((who) => (scores = addScore(scores, who, 1)));
      return { ...state, phase: "reveal", correct: correct.slice(0, 20), scores, nextAt: null };
    });
    sound.win();
  };

  useOwnerTick(owner && game.phase === "clues", 400, () => {
    if (!game.nextAt || serverNow() < game.nextAt) return;
    if (game.shown < game.clues.length) setGame((state) => ({ ...state, shown: state.shown + 1, nextAt: serverNow() + state.clueSeconds * 1000 }));
    else reveal();
  });

  const start = () => {
    const story = makeMystery();
    setGame((state) => ({ ...state, ...story, phase: "clues", shown: 1, votes: {}, correct: [], voterInfo: {}, nextAt: serverNow() + state.clueSeconds * 1000, round: state.round + 1 }));
    sound.reveal();
  };

  return (
    <GameShell
      id="mystery"
      onReset={reset}
      controls={
        <>
          <ChatHint text="6 مشتبهين، واحد منهم المجرم. كل شوي يطلع دليل جديد. المشاهدين يكتبون رقم المشتبه (1 - 6)، وآخر رقم يكتبه الواحد هو اللي ينحسب. اللي يعرف المجرم ياخذ نقطة 🕵️" />
          <Panel title="التحكم">
            <button type="button" onClick={start} disabled={game.phase === "clues"} className="btn btn-gold btn-xl w-full">
              <Play className="h-6 w-6" />
              {game.round ? "قضية جديدة" : "ابدأ التحقيق"}
            </button>
            {game.phase === "clues" ? (
              <button type="button" onClick={reveal} className="btn btn-violet btn-lg mt-2 w-full">
                اكشف المجرم الحين
              </button>
            ) : null}
            <TimeField label="وقت كل دليل (ثانية)" value={game.clueSeconds} min={5} max={90} onChange={(clueSeconds) => setGame((state) => ({ ...state, clueSeconds }))} />
            {game.phase === "clues" ? <p className="mt-3 rounded-xl bg-white/[0.04] px-3 py-2 text-base text-white/75">المجرم (لك فقط): <b className="text-[#f5dc9a]">رقم {game.culprit + 1}</b> — {Object.keys(game.votes).length} صوت</p> : null}
          </Panel>
          <ScoreList title="أذكى المحققين" rows={game.scores} />
        </>
      }
      display={<MysteryDisplay state={game} />}
    />
  );
}

export function MysteryView() {
  const state = useMiniGameView<MysteryState>("mystery");
  return state ? <MysteryDisplay state={state} big /> : null;
}

function MysteryDisplay({ state, big = false }: { state: MysteryState; big?: boolean }) {
  const ref = useLatest(state);
  const remaining = useCountdown(state.phase === "clues" ? state.nextAt : null);
  const counts = [0, 1, 2, 3, 4, 5].map((index) => Object.values(state.votes).filter((vote) => vote === index).length);

  const setup = (stage: Stage3D) => {
    stage.scene.background = new THREE.Color(0x140c08);
    stage.scene.fog = new THREE.Fog(0x140c08, 20, 50);
    const floor = makeGround(80, 0x3e2723);
    stage.scene.add(floor);
    const wall = mesh(new THREE.BoxGeometry(30, 12, 0.5), standard(0x4e342e));
    wall.position.set(0, 6, -5);
    stage.scene.add(wall);
    for (let index = 0; index < 4; index += 1) {
      const frame = mesh(new THREE.BoxGeometry(2.4, 1.8, 0.1), gold());
      frame.position.set(-9 + index * 6, 7, -4.7);
      const painting = mesh(new THREE.PlaneGeometry(2, 1.4), standard([0x1e3a5f, 0x5f1e1e, 0x1e5f2e, 0x5f4b1e][index]));
      painting.position.set(frame.position.x, 7, -4.6);
      stage.scene.add(frame, painting);
    }
    const lamp = new THREE.SpotLight(0xffe0a0, 60, 40, 0.35, 0.5);
    lamp.position.set(0, 12, 6);
    stage.scene.add(lamp, lamp.target);
    let storyKey = "";
    const group = new THREE.Group();
    stage.scene.add(group);
    let suspects: ReturnType<typeof makeCharacter>[] = [];

    return stage.onFrame((dt, t) => {
      const current = ref.current;
      const key = `${current.round}`;
      if (key !== storyKey && current.suspects.length) {
        storyKey = key;
        group.clear();
        suspects = current.suspects.map((suspect, index) => {
          const character = makeCharacter({ id: `suspect-${index}-${current.round}`, name: SUSPECT_NAMES[index], color: SHIRTS[suspect.shirt].color, scale: 1.5 });
          character.group.position.set((index - 2.5) * 3.6, 0, 0);
          if (suspect.hat) {
            const brim = mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 16), standard(0x111111));
            brim.position.y = 1.72;
            const top = mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.45, 16), standard(0x111111));
            top.position.y = 1.97;
            character.rig.add(brim, top);
          }
          if (suspect.glasses) {
            [-0.15, 0.15].forEach((x) => {
              const lens = mesh(new THREE.TorusGeometry(0.11, 0.025, 6, 14), standard(0x111111), false);
              lens.position.set(x, 1.45, 0.42);
              character.rig.add(lens);
            });
          }
          const number = textSprite(`${index + 1}`, { size: 0.9, background: "rgba(212,175,55,0.9)", color: "#000" });
          number.position.y = 3.6;
          const room = textSprite(ROOMS[suspect.room].icon, { size: 0.8, background: "none" });
          room.position.set(0.9, 0.5, 0.6);
          character.group.add(number, room);
          group.add(character.group);
          return character;
        });
      }
      const revealed = current.phase === "reveal";
      suspects.forEach((character, index) => {
        const isCulprit = revealed && index === current.culprit;
        character.animate(t, 0);
        character.group.position.y = isCulprit ? Math.abs(Math.sin(t * 4)) * 0.5 : 0;
        character.group.rotation.y = Math.sin(t * 0.8 + index) * 0.25;
        const body = (character.rig.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
        body.emissive.setHex(isCulprit ? 0xff0000 : 0x000000);
        body.emissiveIntensity = isCulprit ? 0.5 + Math.sin(t * 8) * 0.3 : 0;
        character.group.scale.setScalar(approach(character.group.scale.x, revealed && !isCulprit ? 1.2 : 1.5, 3, dt));
      });
      const focus = revealed ? (current.culprit - 2.5) * 3.6 : Math.sin(t * 0.4) * 6;
      lamp.target.position.set(focus, 0, 0);
      stage.setCamera([focus * 0.4, 6, 16], [focus * 0.6, 2.5, 0]);
    });
  };

  return (
    <Frame3D
      big={big}
      hud={
        <>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <HudPill>🕵️ مين القاتل؟</HudPill>
            {state.phase === "clues" ? <HudPill className="text-[#f5dc9a]">⏱ {Math.ceil(remaining / 1000)}</HudPill> : null}
            {state.phase !== "idle" ? <HudPill>🗳 {Object.keys(state.votes).length} صوت</HudPill> : null}
          </div>
          {state.phase !== "idle" ? (
            <div className="mt-2 space-y-1">
              {state.clues.slice(0, state.shown).map((clue, index) => (
                <p key={clue} className="w-fit rounded-xl bg-black/70 px-3 py-1 text-sm font-bold text-white sm:text-base">
                  🔎 دليل {index + 1}: {clue}
                </p>
              ))}
            </div>
          ) : null}
          {state.phase === "clues" ? (
            <div className="mt-auto flex flex-wrap justify-center gap-1.5">
              {counts.map((count, index) => (
                <HudPill key={index} className="text-sm">
                  {index + 1}: {count}
                </HudPill>
              ))}
            </div>
          ) : null}
          {state.phase === "reveal" ? (
            <HudBanner big={big}>
              🚨 المجرم هو رقم {state.culprit + 1} ({SUSPECT_NAMES[state.culprit]})! — {state.correct.length ? `عرفوه: ${state.correct.slice(0, 5).map((who) => who.name).join("، ")}` : "ما أحد عرفه 😅"}
            </HudBanner>
          ) : state.phase === "idle" ? (
            <HudBanner big={big}>🕵️ جريمة في القصر… جهزوا عقولكم</HudBanner>
          ) : null}
        </>
      }
    >
      <ThreeView setup={setup} options={{ camera: [0, 6, 16], look: [0, 2.5, 0] }} />
    </Frame3D>
  );
}

/* ═════════ 👻 بيت الرعب ═════════ */

type Outcome = "treasure" | "trap" | "scare" | "exit" | "empty";
const OUTCOME_TEXT: Record<Outcome, string> = {
  treasure: "💰 كنز! +1",
  trap: "🪤 فخ! خسرتوا قلب",
  scare: "👻 بووو! خسرتوا قلب",
  exit: "🚪 لقيتوا المخرج!",
  empty: "😶 غرفة فاضية… كملوا",
};
const DOOR_WORDS = [["يسار", "شمال", "left"], ["يمين", "right"], ["باب", "قدام", "الباب", "front"]];
const DOOR_NAMES = ["⬅️ يسار", "➡️ يمين", "⬆️ الباب"];

interface HorrorState {
  phase: "idle" | "vote" | "outcome" | "won" | "lost";
  room: number;
  lives: number;
  treasure: number;
  votes: [number, number, number];
  voters: string[];
  choice: number | null;
  outcome: Outcome | null;
  endsAt: number | null;
  voteSeconds: number;
  round: number;
}

export const horrorInitial = (): HorrorState => ({ phase: "idle", room: 0, lives: 3, treasure: 0, votes: [0, 0, 0], voters: [], choice: null, outcome: null, endsAt: null, voteSeconds: 12, round: 0 });

export function HorrorControl() {
  const { serverNow } = useGame();
  const [game, setGame, reset] = useMiniGame<HorrorState>("horror", horrorInitial);
  const owner = isRoundOwner(game);

  useChatComments(owner && game.phase === "vote", (comment) => {
    const choice = matchChoice(comment.comment, DOOR_WORDS);
    if (choice === null) return;
    setGame((state) => {
      if (state.voters.includes(comment.uniqueId)) return state;
      const votes = [...state.votes] as HorrorState["votes"];
      votes[choice] += 1;
      return { ...state, votes, voters: [...state.voters, comment.uniqueId] };
    });
  });

  useOwnerTick(owner && (game.phase === "vote" || game.phase === "outcome"), 300, () => {
    if (!game.endsAt || serverNow() < game.endsAt) return;
    if (game.phase === "vote") {
      const max = Math.max(...game.votes);
      const options = [0, 1, 2].filter((index) => game.votes[index] === max);
      const choice = options[Math.floor(Math.random() * options.length)];
      const roll = Math.random();
      let outcome: Outcome = roll < 0.3 ? "treasure" : roll < 0.55 ? "empty" : roll < 0.78 ? "trap" : "scare";
      if (game.room >= 5 && Math.random() < 0.25) outcome = "exit";
      setGame((state) => ({ ...state, phase: "outcome", choice, outcome, endsAt: serverNow() + 4200, treasure: state.treasure + (outcome === "treasure" ? 1 : 0), lives: outcome === "trap" || outcome === "scare" ? state.lives - 1 : state.lives }));
      if (outcome === "scare") sound.error();
    } else {
      setGame((state) => {
        if (state.outcome === "exit") {
          void fireWinnerConfetti();
          return { ...state, phase: "won", endsAt: null };
        }
        if (state.lives <= 0) return { ...state, phase: "lost", endsAt: null };
        return { ...state, phase: "vote", room: state.room + 1, votes: [0, 0, 0], voters: [], choice: null, outcome: null, endsAt: serverNow() + state.voteSeconds * 1000 };
      });
    }
  });

  return (
    <GameShell
      id="horror"
      onReset={reset}
      controls={
        <>
          <ChatHint text="المشاهدين يقررون الطريق: «يمين» أو «يسار» أو «باب». الأغلبية تمشي. ممكن تلقون كنز أو فخ أو شي يخوف 👻 عندكم 3 قلوب، ولقوا المخرج!" />
          <Panel title="التحكم">
            <button
              type="button"
              onClick={() => setGame((state) => ({ ...state, phase: "vote", room: 1, lives: 3, treasure: 0, votes: [0, 0, 0], voters: [], choice: null, outcome: null, endsAt: serverNow() + state.voteSeconds * 1000, round: state.round + 1 }))}
              disabled={game.phase === "vote" || game.phase === "outcome"}
              className="btn btn-gold btn-xl w-full"
            >
              <Play className="h-6 w-6" />
              {game.round ? "ادخلوا من جديد" : "ادخلوا البيت 👻"}
            </button>
            {game.phase === "vote" || game.phase === "outcome" ? (
              <button type="button" onClick={() => setGame((state) => ({ ...state, phase: "idle", endsAt: null }))} className="btn btn-ghost btn-md mt-2 w-full">
                <RotateCcw className="h-4 w-4" />
                إيقاف
              </button>
            ) : null}
            <TimeField label="وقت التصويت (ثانية)" value={game.voteSeconds} min={5} max={60} onChange={(voteSeconds) => setGame((state) => ({ ...state, voteSeconds }))} />
          </Panel>
        </>
      }
      display={<HorrorDisplay state={game} />}
    />
  );
}

export function HorrorView() {
  const state = useMiniGameView<HorrorState>("horror");
  return state ? <HorrorDisplay state={state} big /> : null;
}

function HorrorDisplay({ state, big = false }: { state: HorrorState; big?: boolean }) {
  const { serverNow } = useGame();
  const ref = useLatest(state);
  const remaining = useCountdown(state.phase === "vote" ? state.endsAt : null);
  const scared = state.phase === "outcome" && state.outcome === "scare";

  const setup = (stage: Stage3D) => {
    stage.scene.background = new THREE.Color(0x020103);
    stage.scene.fog = new THREE.Fog(0x020103, 6, 26);
    stage.scene.children.forEach((child) => {
      if ((child as THREE.Light).isLight) (child as THREE.Light).intensity *= 0.35;
    });
    const floor = mesh(new THREE.BoxGeometry(8, 0.2, 30), standard(0x2b1d14));
    floor.position.set(0, -0.1, -10);
    const ceiling = mesh(new THREE.BoxGeometry(8, 0.2, 30), standard(0x120c08));
    ceiling.position.set(0, 5, -10);
    const leftWall = mesh(new THREE.BoxGeometry(0.3, 5, 30), standard(0x3b2a20));
    leftWall.position.set(-4, 2.5, -10);
    const rightWall = leftWall.clone();
    rightWall.position.x = 4;
    const frontWall = mesh(new THREE.BoxGeometry(8, 5, 0.3), standard(0x3b2a20));
    frontWall.position.set(0, 2.5, -20);
    stage.scene.add(floor, ceiling, leftWall, rightWall, frontWall);
    const doorMaterial = standard(0x6b3d17, { emissive: 0x2a1405, emissiveIntensity: 0.6 });
    const doors = [
      { mesh: mesh(new THREE.BoxGeometry(0.2, 3.2, 1.8), doorMaterial), spot: new THREE.Vector3(-3.6, 0, -14) },
      { mesh: mesh(new THREE.BoxGeometry(0.2, 3.2, 1.8), doorMaterial), spot: new THREE.Vector3(3.6, 0, -14) },
      { mesh: mesh(new THREE.BoxGeometry(1.8, 3.2, 0.2), doorMaterial), spot: new THREE.Vector3(0, 0, -19.5) },
    ];
    doors.forEach((door, index) => {
      door.mesh.position.set(index === 0 ? -3.85 : index === 1 ? 3.85 : 0, 1.6, index === 2 ? -19.8 : -14);
      const label = textSprite(DOOR_NAMES[index], { size: 0.9 });
      label.position.set(door.mesh.position.x * 0.85, 3.6, door.mesh.position.z + (index === 2 ? 0.5 : 0));
      stage.scene.add(door.mesh, label);
    });
    const bulb = new THREE.PointLight(0xffb070, 40, 24, 1.4);
    bulb.position.set(0, 4.5, -8);
    stage.scene.add(bulb);
    const hero = makeCharacter({ id: "hero", name: "المغامر", color: 0x7c3aed, label: false });
    const torch = new THREE.PointLight(0xfff0c0, 6, 8);
    torch.position.set(0, 2, 0.5);
    hero.group.add(torch);
    stage.scene.add(hero.group);
    const ghost = new THREE.Group();
    const ghostBody = mesh(new THREE.SphereGeometry(1.6, 18, 14), standard(0xe8e8e8, { emissive: 0xffffff, emissiveIntensity: 0.3 }), false);
    ghostBody.scale.set(1, 1.3, 1);
    const eyes = [-0.55, 0.55].map((x) => {
      const eye = mesh(new THREE.SphereGeometry(0.32, 10, 8), standard(0x000000, { emissive: 0xff0000, emissiveIntensity: 2 }), false);
      eye.position.set(x, 0.4, 1.4);
      return eye;
    });
    const mouth = mesh(new THREE.SphereGeometry(0.45, 10, 8), standard(0x000000), false);
    mouth.position.set(0, -0.5, 1.45);
    mouth.scale.set(1, 1.4, 0.5);
    ghost.add(ghostBody, ...eyes, mouth);
    ghost.visible = false;
    stage.scene.add(ghost);
    const chest = new THREE.Group();
    const box = mesh(new THREE.BoxGeometry(1.2, 0.8, 0.8), standard(0x8b5a2b));
    const lid = mesh(new THREE.BoxGeometry(1.25, 0.25, 0.85), gold());
    lid.position.y = 0.5;
    chest.add(box, lid);
    chest.visible = false;
    stage.scene.add(chest);
    let outcomeStart = 0;
    let outcomeKey = "";

    return stage.onFrame((dt, t) => {
      const current = ref.current;
      bulb.intensity = 40 * (Math.random() < 0.04 ? 0.1 : 0.85 + Math.sin(t * 13) * 0.15);
      const key = `${current.round}-${current.room}-${current.phase}`;
      if (current.phase === "outcome" && outcomeKey !== key) {
        outcomeKey = key;
        outcomeStart = serverNow();
      }
      const progress = current.phase === "outcome" ? Math.min(1, (serverNow() - outcomeStart) / 4000) : 0;
      const target = current.choice !== null ? doors[current.choice].spot : new THREE.Vector3(0, 0, -4);
      const walk = current.phase === "outcome" ? Math.min(1, progress * 2) : 0;
      const start = new THREE.Vector3(0, 0, -3);
      hero.group.position.lerpVectors(start, target, walk);
      hero.group.rotation.y = Math.atan2(target.x - start.x, target.z - start.z) + Math.PI;
      hero.animate(t, walk > 0 && walk < 1 ? 1 : 0.05);
      if (current.choice !== null) {
        const door = doors[current.choice].mesh;
        door.rotation.y = current.choice === 2 ? 0 : approach(door.rotation.y, progress > 0.45 ? 1.2 : 0, 5, dt);
      } else doors.forEach((door) => (door.mesh.rotation.y = approach(door.mesh.rotation.y, 0, 5, dt)));
      const showing = progress > 0.5;
      ghost.visible = showing && current.outcome === "scare";
      if (ghost.visible) {
        ghost.position.set(target.x * 0.6, 2.2 + Math.sin(t * 20) * 0.1, target.z + 4 + (progress - 0.5) * 8);
        ghost.scale.setScalar(0.6 + (progress - 0.5) * 2);
        stage.shake(0.25);
      }
      chest.visible = showing && current.outcome === "treasure";
      if (chest.visible) {
        chest.position.set(target.x * 0.8, 0.4, target.z + 1.5);
        lid.rotation.x = -Math.min(1.2, (progress - 0.5) * 4);
        if (Math.random() < 0.15) stage.burst(chest.position.clone().setY(1), 0xd4af37, 8, 3);
      }
      if (showing && current.outcome === "trap" && Math.random() < 0.2) stage.burst(hero.group.position.clone().setY(0.5), 0xff3d00, 10, 4);
      if (current.phase === "won" && Math.random() < 0.2) stage.burst(new THREE.Vector3(0, 2, -18), 0xffffff, 15, 5);
      const camZ = hero.group.position.z + 7;
      stage.setCamera([hero.group.position.x * 0.4, 3.4, camZ], [hero.group.position.x * 0.6, 1.8, hero.group.position.z - 6]);
    });
  };

  return (
    <Frame3D
      big={big}
      hud={
        <>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <HudPill>👻 بيت الرعب — غرفة {state.room || "؟"}</HudPill>
            {state.phase === "vote" ? <HudPill className="text-[#f5dc9a]">⏱ {Math.ceil(remaining / 1000)}</HudPill> : null}
            <HudPill>
              {"❤️".repeat(Math.max(0, state.lives))}
              {"🖤".repeat(Math.max(0, 3 - state.lives))} 💰 {state.treasure}
            </HudPill>
          </div>
          {state.phase === "vote" ? (
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
              {DOOR_NAMES.map((name, index) => (
                <HudPill key={name} className="text-sm">
                  {name}: {state.votes[index]}
                </HudPill>
              ))}
            </div>
          ) : null}
          {scared ? <div className="absolute inset-0 animate-pulse bg-red-700/25" /> : null}
          {state.phase === "won" ? (
            <HudBanner big={big}>🏆 طلعتوا من بيت الرعب! جمعتوا {state.treasure} كنز</HudBanner>
          ) : state.phase === "lost" ? (
            <HudBanner big={big}>💀 خلصت القلوب… البيت أكلكم!</HudBanner>
          ) : state.phase === "outcome" && state.outcome ? (
            <HudBanner big={big}>
              {state.choice !== null ? `${DOOR_NAMES[state.choice]} — ` : ""}
              {OUTCOME_TEXT[state.outcome]}
            </HudBanner>
          ) : state.phase === "vote" ? (
            <HudBanner big={big}>وين نروح؟ اكتبوا «يمين» «يسار» «باب»</HudBanner>
          ) : (
            <HudBanner big={big}>👻 تجرؤون تدخلون؟</HudBanner>
          )}
        </>
      }
    >
      <ThreeView setup={setup} options={{ camera: [0, 3.4, 4], look: [0, 1.8, -9], fov: 60 }} />
    </Frame3D>
  );
}

/* ═════════ 🚀 سفينة الفضاء ═════════ */

const SHIP_EVENTS = [
  { name: "☄️ نيازك قادمة!", command: "دروع", words: ["دروع", "درع", "shield"] },
  { name: "🔥 عطل في المحرك!", command: "إصلاح", words: ["اصلاح", "صلح", "صلحوا", "fix"] },
  { name: "👽 فضائيين يهاجمون!", command: "ليزر", words: ["ليزر", "laser"] },
];

interface ShipState {
  phase: "idle" | "flying" | "lost";
  hull: number;
  distance: number;
  event: { kind: number; need: number; count: number; endsAt: number; result: "ok" | "fail" | null; voters: string[] } | null;
  nextEventAt: number | null;
  need: number;
  eventSeconds: number;
  crew: Scored[];
  best: number;
  round: number;
}

export const spaceshipInitial = (): ShipState => ({ phase: "idle", hull: 100, distance: 0, event: null, nextEventAt: null, need: 5, eventSeconds: 8, crew: [], best: 0, round: 0 });

export function SpaceshipControl() {
  const { serverNow } = useGame();
  const [game, setGame, reset] = useMiniGame<ShipState>("spaceship", spaceshipInitial);
  const owner = isRoundOwner(game);

  useChatComments(owner && game.phase === "flying", (comment) => {
    setGame((state) => {
      const event = state.event;
      if (!event || event.result || event.voters.includes(comment.uniqueId)) return state;
      if (matchChoice(comment.comment, [SHIP_EVENTS[event.kind].words]) === null) return state;
      const count = event.count + 1;
      const result = count >= event.need ? "ok" : null;
      return {
        ...state,
        event: { ...event, count, voters: [...event.voters, comment.uniqueId], result, endsAt: result ? serverNow() + 1800 : event.endsAt },
        crew: addScore(state.crew, joinerFrom(comment), 1),
        distance: result ? state.distance + 50 : state.distance,
      };
    });
  });

  useOwnerTick(owner && game.phase === "flying", 1000, () => {
    const now = serverNow();
    setGame((state) => {
      if (state.phase !== "flying") return state;
      let next: ShipState = { ...state, distance: state.distance + 10 };
      const event = state.event;
      if (event && now >= event.endsAt) {
        if (!event.result) {
          const hull = Math.max(0, state.hull - 25);
          next = { ...next, hull, event: { ...event, result: "fail", endsAt: now + 1800 } };
          if (hull <= 0) return { ...next, phase: "lost", best: Math.max(state.best, next.distance) };
        } else next = { ...next, event: null, nextEventAt: now + 4000 + Math.random() * 5000 };
      } else if (!event && state.nextEventAt && now >= state.nextEventAt) {
        const kind = Math.floor(Math.random() * SHIP_EVENTS.length);
        next = { ...next, event: { kind, need: state.need, count: 0, endsAt: now + state.eventSeconds * 1000, result: null, voters: [] }, nextEventAt: null };
        sound.error();
      }
      return next;
    });
  });

  return (
    <GameShell
      id="spaceship"
      onReset={reset}
      controls={
        <>
          <ChatHint text="أنتم طاقم السفينة! كل شوي يصير حدث: نيازك ← اكتبوا «دروع»، عطل ← «إصلاح»، فضائيين ← «ليزر». لازم يكتبها عدد كافي قبل ما يخلص الوقت، وإلا تتضرر السفينة 🚀" />
          <Panel title="التحكم">
            <button
              type="button"
              onClick={() => setGame((state) => ({ ...state, phase: "flying", hull: 100, distance: 0, event: null, nextEventAt: serverNow() + 4000, crew: [], round: state.round + 1 }))}
              disabled={game.phase === "flying"}
              className="btn btn-gold btn-xl w-full"
            >
              <Play className="h-6 w-6" />
              🚀 انطلاق
            </button>
            {game.phase === "flying" ? (
              <button type="button" onClick={() => setGame((state) => ({ ...state, phase: "idle", event: null, best: Math.max(state.best, state.distance) }))} className="btn btn-ghost btn-md mt-2 w-full">
                <RotateCcw className="h-4 w-4" />
                هبوط (إيقاف)
              </button>
            ) : null}
            <TimeField label="العدد المطلوب لكل حدث" value={game.need} min={1} max={100} onChange={(need) => setGame((state) => ({ ...state, need }))} />
            <TimeField label="وقت الحدث (ثانية)" value={game.eventSeconds} min={4} max={30} onChange={(eventSeconds) => setGame((state) => ({ ...state, eventSeconds }))} />
            <p className="mt-2 text-base text-white/70">🏆 أبعد مسافة: {game.best} كم</p>
          </Panel>
          <ScoreList title="أنشط أفراد الطاقم" rows={game.crew} />
        </>
      }
      display={<ShipDisplay state={game} />}
    />
  );
}

export function SpaceshipView() {
  const state = useMiniGameView<ShipState>("spaceship");
  return state ? <ShipDisplay state={state} big /> : null;
}

function ShipDisplay({ state, big = false }: { state: ShipState; big?: boolean }) {
  const ref = useLatest(state);
  const remaining = useCountdown(state.event && !state.event.result ? state.event.endsAt : null);
  const event = state.event;

  const setup = (stage: Stage3D) => {
    stage.scene.background = new THREE.Color(0x01010a);
    const stars = makeStars(1200, 140);
    stage.scene.add(stars);
    const ship = new THREE.Group();
    const hullMaterial = standard(0xd1d5db, { metalness: 0.6, roughness: 0.3 });
    const body = mesh(new THREE.CylinderGeometry(0.9, 1.3, 5, 16), hullMaterial);
    body.rotation.x = Math.PI / 2;
    const nose = mesh(new THREE.ConeGeometry(0.9, 2, 16), gold());
    nose.rotation.x = -Math.PI / 2;
    nose.position.z = -3.5;
    const cockpit = mesh(new THREE.SphereGeometry(0.7, 14, 10), standard(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 0.6, metalness: 0.2, roughness: 0.1 }));
    cockpit.position.set(0, 0.7, -1.4);
    const wings = mesh(new THREE.BoxGeometry(6, 0.2, 1.8), hullMaterial);
    wings.position.z = 0.8;
    const fin = mesh(new THREE.BoxGeometry(0.2, 1.6, 1.4), gold());
    fin.position.set(0, 1, 1.8);
    const flame = mesh(new THREE.ConeGeometry(0.8, 2.4, 14), standard(0xff7a00, { emissive: 0xff5500, emissiveIntensity: 2.5 }), false);
    flame.rotation.x = -Math.PI / 2;
    flame.position.z = 3.6;
    ship.add(body, nose, cockpit, wings, fin, flame);
    stage.scene.add(ship);
    const shield = mesh(new THREE.SphereGeometry(4.4, 24, 18), new THREE.MeshStandardMaterial({ color: 0x60a5fa, transparent: true, opacity: 0, emissive: 0x3b82f6, emissiveIntensity: 0.8, depthWrite: false }), false);
    stage.scene.add(shield);
    const threats = new THREE.Group();
    stage.scene.add(threats);
    let threatKey = "";
    const laserBeams: Array<{ mesh: THREE.Mesh; life: number }> = [];

    return stage.onFrame((dt, t) => {
      const current = ref.current;
      const flying = current.phase === "flying";
      const positions = stars.geometry.getAttribute("position") as THREE.BufferAttribute;
      const array = positions.array as Float32Array;
      for (let index = 2; index < array.length; index += 3) {
        array[index] += dt * (flying ? 60 : 6);
        if (array[index] > 60) array[index] -= 200;
      }
      positions.needsUpdate = true;
      ship.position.y = Math.sin(t * 1.6) * 0.3;
      ship.rotation.z = Math.sin(t * 1.1) * 0.08 + (current.phase === "lost" ? t * 2 : 0);
      if (current.phase === "lost") ship.position.y -= (t % 10) * 0.3;
      flame.scale.set(0.45, 0.45 + (flying ? Math.random() * 0.25 : 0), 0.45);
      const event = current.event;
      const key = event ? `${event.kind}-${event.endsAt}` : "";
      if (event && key !== threatKey && !event.result) {
        threatKey = key;
        threats.clear();
        for (let index = 0; index < (event.kind === 1 ? 0 : 5); index += 1) {
          const threat = event.kind === 0 ? mesh(new THREE.DodecahedronGeometry(1 + Math.random()), standard(0x6b5b4b)) : new THREE.Group();
          if (event.kind === 2) {
            const saucer = mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.3, 20), standard(0x22c55e, { emissive: 0x16a34a, emissiveIntensity: 0.5 }));
            const dome = mesh(new THREE.SphereGeometry(0.6, 12, 8), standard(0xa7f3d0, { emissive: 0x34d399 }));
            dome.position.y = 0.3;
            threat.add(saucer, dome);
          }
          threat.position.set((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 8, -40 - Math.random() * 20);
          threats.add(threat);
        }
      }
      if (!event) threats.clear();
      const fault = event && event.kind === 1 && event.result !== "ok";
      if (fault && Math.random() < 0.4) stage.burst(new THREE.Vector3((Math.random() - 0.5) * 3, ship.position.y + 0.5, 1), 0xff5a1f, 6, 3);
      threats.children.forEach((threat) => {
        const pace = event?.result === "ok" ? -40 : 9;
        threat.position.z += dt * pace;
        threat.rotation.x += dt;
        threat.rotation.y += dt * 1.3;
        if (event?.result === "fail" && threat.position.z > -6) {
          stage.burst(threat.position.clone(), 0xff7043, 20, 6);
          threat.position.z = -80;
          stage.shake(0.6);
        }
      });
      const shieldGoal = event && event.kind === 0 && event.result === "ok" ? 0.35 : 0;
      const shieldMaterial = shield.material as THREE.MeshStandardMaterial;
      shieldMaterial.opacity = approach(shieldMaterial.opacity, shieldGoal, 6, dt);
      shield.position.copy(ship.position);
      if (event && event.kind === 2 && event.result === "ok" && Math.random() < 0.3) {
        const beam = mesh(new THREE.CylinderGeometry(0.08, 0.08, 30, 6), standard(0xff1744, { emissive: 0xff1744, emissiveIntensity: 3 }), false);
        beam.rotation.x = Math.PI / 2;
        beam.position.set((Math.random() - 0.5) * 2, ship.position.y, -17);
        stage.scene.add(beam);
        laserBeams.push({ mesh: beam, life: 0 });
      }
      for (let index = laserBeams.length - 1; index >= 0; index -= 1) {
        laserBeams[index].life += dt;
        if (laserBeams[index].life > 0.15) {
          stage.scene.remove(laserBeams[index].mesh);
          laserBeams[index].mesh.geometry.dispose();
          laserBeams.splice(index, 1);
        }
      }
      if (event?.kind === 1 && event.result === "ok" && Math.random() < 0.2) stage.burst(new THREE.Vector3(0, ship.position.y + 1, 1), 0x4ade80, 8, 3);
      stage.setCamera([7 + Math.sin(t * 0.2) * 2, 4.5, 10], [0, 0, -3]);
    });
  };

  return (
    <Frame3D
      big={big}
      hud={
        <>
          <div className="grid grid-cols-[1fr_auto] items-start gap-3">
            <HudBar value={state.hull} max={100} color={state.hull > 50 ? "linear-gradient(90deg,#4ade80,#16a34a)" : "linear-gradient(90deg,#f87171,#dc2626)"} label={`🛡 هيكل السفينة ${state.hull}%`} />
            <HudPill className="mt-4 text-[#f5dc9a]">🚀 {state.distance} كم</HudPill>
          </div>
          {event ? (
            <div className="mx-auto mt-3 rounded-2xl border border-red-400/60 bg-black/75 px-4 py-2 text-center">
              <p className={big ? "text-[clamp(1.5rem,4vw,2.6rem)] font-black text-white" : "text-xl font-black text-white"}>{SHIP_EVENTS[event.kind].name}</p>
              {event.result === "ok" ? (
                <p className="text-lg font-black text-emerald-300">✅ نجحتوا!</p>
              ) : event.result === "fail" ? (
                <p className="text-lg font-black text-red-300">💥 تضررت السفينة!</p>
              ) : (
                <p className="text-lg font-bold text-[#f5dc9a]">
                  اكتبوا «{SHIP_EVENTS[event.kind].command}» — {event.count}/{event.need} ⏱ {Math.ceil(remaining / 1000)}
                </p>
              )}
            </div>
          ) : null}
          {state.phase === "lost" ? (
            <HudBanner big={big}>💥 السفينة تحطمت! وصلتوا {state.distance} كم</HudBanner>
          ) : state.phase === "idle" ? (
            <HudBanner big={big}>🚀 الطاقم جاهز؟ أبعد مسافة: {state.best} كم</HudBanner>
          ) : !event ? (
            <HudBanner big={big}>✨ الطريق آمن… استعدوا</HudBanner>
          ) : null}
        </>
      }
    >
      <ThreeView setup={setup} options={{ camera: [0, 4, 12], look: [0, 0, -6] }} />
    </Frame3D>
  );
}

