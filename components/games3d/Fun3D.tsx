"use client";

import { Play, RotateCcw, Star } from "lucide-react";
import { ChatHint, GameShell, Panel } from "@/components/minigames/shared";
import { Frame3D, HudBanner, HudBar, HudPill, LobbyPanel, ScoreList, ThreeView, isJoinComment, joinerFrom, matchChoice, useLatest, useOwnerTick, type Joiner } from "@/components/games3d/shared3d";
import { fireWinnerConfetti } from "@/lib/confetti";
import { firstNumber, isRoundOwner, normalizeArabic, useChatComments, useCountdown, useEngagement, useMiniGame, useMiniGameView } from "@/lib/minigames/core";
import { BUILTIN_QUESTIONS } from "@/lib/questions";
import { sound } from "@/lib/sound";
import { useGame } from "@/lib/store";
import { THREE, approach, colorFor, gold, makeCharacter, makeGround, mesh, standard, textSprite, type Character, type Stage3D } from "@/lib/three/engine";

interface Scored extends Joiner {
  value: number;
}

function addScore(list: Scored[], who: Joiner, amount: number): Scored[] {
  const existing = list.find((item) => item.id === who.id);
  const next = existing ? list.map((item) => (item.id === who.id ? { ...item, value: item.value + amount } : item)) : [...list, { ...who, value: amount }];
  return next.sort((a, b) => b.value - a.value).slice(0, 100);
}

/* ═════════ 🐣 حيوان البث الأليف ═════════ */

const PET_ACTIONS = [
  { words: ["اكل", "كل", "أكل", "اكله", "طعام", "food"], label: "🍎 أكل" },
  { words: ["لعب", "العب", "play"], label: "⚽ لعب" },
  { words: ["نوم", "نام", "نامي", "sleep"], label: "😴 نوم" },
];
const ACCESSORIES = ["🎩 قبعة", "🕶 نظارة", "👑 تاج", "🎀 فيونكة"];

interface PetState {
  active: boolean;
  name: string;
  hunger: number;
  fun: number;
  energy: number;
  xp: number;
  accessories: number;
  carers: Scored[];
  last: { action: number; by: string; at: number } | null;
  lastGift: { by: string; at: number } | null;
  round: number;
}

export const petInitial = (): PetState => ({ active: false, name: "بدورة", hunger: 70, fun: 70, energy: 70, xp: 0, accessories: 0, carers: [], last: null, lastGift: null, round: 0 });

const levelOf = (xp: number) => Math.min(10, Math.floor(xp / 50) + 1);

export function PetControl() {
  const { serverNow } = useGame();
  const [game, setGame, reset] = useMiniGame<PetState>("pet", petInitial);
  const owner = isRoundOwner(game);

  useChatComments(owner && game.active, (comment) => {
    const action = matchChoice(comment.comment, PET_ACTIONS.map((item) => item.words));
    if (action === null) return;
    setGame((state) => {
      const clamp = (value: number) => Math.max(0, Math.min(100, value));
      return {
        ...state,
        hunger: action === 0 ? clamp(state.hunger + 6) : state.hunger,
        fun: action === 1 ? clamp(state.fun + 6) : state.fun,
        energy: action === 2 ? clamp(state.energy + 8) : action === 1 ? clamp(state.energy - 2) : state.energy,
        xp: state.xp + 1,
        carers: addScore(state.carers, joinerFrom(comment), 1),
        last: { action, by: comment.nickname, at: serverNow() },
      };
    });
  });

  useEngagement(owner && game.active, (item) => {
    if (item.kind !== "gift") return;
    setGame((state) => ({
      ...state,
      xp: state.xp + Math.min(200, item.amount * 2),
      accessories: Math.min(ACCESSORIES.length, state.accessories + 1),
      carers: addScore(state.carers, joinerFrom(item), item.amount),
      lastGift: { by: item.nickname, at: serverNow() },
    }));
    void fireWinnerConfetti();
  });

  // الجوع والملل والتعب يزيدون مع الوقت
  useOwnerTick(owner && game.active, 4000, () => {
    setGame((state) => ({ ...state, hunger: Math.max(0, state.hunger - 1.5), fun: Math.max(0, state.fun - 1.2), energy: Math.max(0, state.energy - 0.8) }));
  });

  return (
    <GameShell
      id="pet"
      onReset={reset}
      controls={
        <>
          <ChatHint text="ربّوا الحيوان مع بعض! اكتبوا «أكل» أو «لعب» أو «نوم». كل ما اهتميتوا فيه يكبر ويترقى، والهدايا تعطيه إكسسوارات 👑 إذا أهملتوه يزعل 😢" />
          <Panel title="التحكم">
            <button type="button" onClick={() => setGame((state) => ({ ...state, active: !state.active, round: state.active ? state.round : state.round + 1 }))} className={game.active ? "btn btn-ghost btn-xl w-full" : "btn btn-gold btn-xl w-full"}>
              {game.active ? <RotateCcw className="h-6 w-6" /> : <Play className="h-6 w-6" />}
              {game.active ? "إيقاف مؤقت" : "🐣 صحّوا الحيوان"}
            </button>
            <div className="toggle-row mt-3">
              <span className="text-base font-bold text-white">اسم الحيوان</span>
              <input value={game.name} onChange={(event) => setGame((state) => ({ ...state, name: event.target.value.slice(0, 16) || "بدورة" }))} className="field w-36 text-center text-lg font-bold" aria-label="اسم الحيوان" />
            </div>
            <p className="mt-3 text-base text-white/75">
              المستوى {levelOf(game.xp)} — {game.xp} خبرة — {game.accessories ? ACCESSORIES.slice(0, game.accessories).join(" ") : "بدون إكسسوارات"}
            </p>
          </Panel>
          <ScoreList title="💖 أكثر من اهتم فيه" rows={game.carers} />
        </>
      }
      display={<PetDisplay state={game} />}
    />
  );
}

export function PetView() {
  const state = useMiniGameView<PetState>("pet");
  return state ? <PetDisplay state={state} big /> : null;
}

function PetDisplay({ state, big = false }: { state: PetState; big?: boolean }) {
  const { serverNow } = useGame();
  const ref = useLatest(state);
  const mood = (state.hunger + state.fun + state.energy) / 3;
  const level = levelOf(state.xp);
  const recent = state.last && serverNow() - state.last.at < 3000 ? state.last : null;
  const gift = state.lastGift && serverNow() - state.lastGift.at < 4000 ? state.lastGift : null;

  const setup = (stage: Stage3D) => {
    stage.scene.background = new THREE.Color(0x87c9f0);
    stage.scene.fog = new THREE.Fog(0x87c9f0, 30, 70);
    stage.scene.add(makeGround(200, 0x7cc46a));
    for (let index = 0; index < 14; index += 1) {
      const angle = (index / 14) * Math.PI * 2;
      const flower = mesh(new THREE.SphereGeometry(0.35, 8, 6), standard([0xf472b6, 0xfacc15, 0xffffff, 0xa78bfa][index % 4]));
      flower.position.set(Math.sin(angle) * (7 + (index % 3)), 0.3, Math.cos(angle) * (7 + (index % 3)) - 2);
      stage.scene.add(flower);
    }
    const house = new THREE.Group();
    const walls = mesh(new THREE.BoxGeometry(3, 2.4, 2.6), standard(0xfde68a));
    walls.position.y = 1.2;
    const roof = mesh(new THREE.ConeGeometry(2.4, 1.6, 4), standard(0xdc2626));
    roof.position.y = 3.2;
    roof.rotation.y = Math.PI / 4;
    house.add(walls, roof);
    house.position.set(-6, 0, -6);
    stage.scene.add(house);

    const pet = new THREE.Group();
    const furMaterial = standard(0xffb4c8, { roughness: 0.8 });
    const body = mesh(new THREE.SphereGeometry(1.6, 28, 22), furMaterial);
    body.position.y = 1.6;
    body.scale.set(1, 0.92, 0.95);
    const ears = [-0.8, 0.8].map((x) => {
      const ear = mesh(new THREE.ConeGeometry(0.42, 1, 12), furMaterial);
      ear.position.set(x, 3.05, 0);
      ear.rotation.z = x > 0 ? -0.35 : 0.35;
      return ear;
    });
    const eyes = [-0.55, 0.55].map((x) => {
      const eye = mesh(new THREE.SphereGeometry(0.3, 14, 10), standard(0x1f1f1f), false);
      eye.position.set(x, 2, 1.38);
      const shine = mesh(new THREE.SphereGeometry(0.09, 8, 6), standard(0xffffff, { emissive: 0xffffff }), false);
      shine.position.set(0.09, 0.1, 0.25);
      eye.add(shine);
      return eye;
    });
    const cheeks = [-1, 1].map((x) => {
      const cheek = mesh(new THREE.SphereGeometry(0.22, 10, 8), standard(0xff7aa2), false);
      cheek.position.set(x, 1.6, 1.25);
      cheek.scale.set(1, 0.6, 0.4);
      return cheek;
    });
    const mouth = mesh(new THREE.TorusGeometry(0.22, 0.05, 6, 16, Math.PI), standard(0x7f1d1d), false);
    mouth.position.set(0, 1.55, 1.5);
    const feet = [-0.7, 0.7].map((x) => {
      const foot = mesh(new THREE.SphereGeometry(0.4, 12, 8), furMaterial);
      foot.position.set(x, 0.25, 0.4);
      foot.scale.set(1, 0.6, 1.2);
      return foot;
    });
    pet.add(body, ...ears, ...eyes, ...cheeks, mouth, ...feet);
    // الإكسسوارات
    const hat = new THREE.Group();
    const hatBrim = mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.08, 20), standard(0x111111));
    const hatTop = mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.8, 20), standard(0x111111));
    hatTop.position.y = 0.4;
    hat.add(hatBrim, hatTop);
    hat.position.set(0, 3.15, 0);
    const glasses = new THREE.Group();
    [-0.55, 0.55].forEach((x) => {
      const lens = mesh(new THREE.TorusGeometry(0.34, 0.06, 6, 18), standard(0x111111), false);
      lens.position.set(x, 2, 1.5);
      glasses.add(lens);
    });
    const crown = mesh(new THREE.CylinderGeometry(0.7, 0.8, 0.6, 6, 1, true), gold({ side: THREE.DoubleSide, emissive: 0x6a4a00 }));
    crown.position.y = 3.35;
    const bow = mesh(new THREE.TorusKnotGeometry(0.25, 0.09, 40, 6), standard(0xec4899));
    bow.position.set(0.9, 2.9, 0.4);
    const extras = [hat, glasses, crown, bow];
    extras.forEach((item) => {
      item.visible = false;
      pet.add(item);
    });
    stage.scene.add(pet);
    const zzz = textSprite("💤", { background: "none", size: 1 });
    zzz.position.set(1.6, 4, 0);
    pet.add(zzz);
    const food = mesh(new THREE.SphereGeometry(0.35, 12, 8), standard(0xef4444));
    const ball = mesh(new THREE.SphereGeometry(0.45, 14, 10), standard(0x3b82f6));
    stage.scene.add(food, ball);
    let actionKey = "";
    let actionStart = 0;
    let giftKey = "";

    return stage.onFrame((dt, t) => {
      const current = ref.current;
      const now = serverNow();
      const mood = (current.hunger + current.fun + current.energy) / 3;
      const level = levelOf(current.xp);
      const scale = approach(pet.scale.x, 0.75 + level * 0.07, 2, dt);
      pet.scale.setScalar(scale);
      const sad = mood < 35;
      const sleeping = current.last?.action === 2 && now - current.last.at < 3500;
      const key = current.last ? `${current.last.at}` : "";
      if (key !== actionKey) {
        actionKey = key;
        actionStart = now;
      }
      const since = (now - actionStart) / 1000;
      const action = current.last && since < 2.5 ? current.last.action : -1;
      // حركات
      const hop = action === 0 || action === 1 ? Math.abs(Math.sin(since * 9)) * 0.8 : Math.abs(Math.sin(t * 2.2)) * 0.12;
      pet.position.y = sleeping ? 0 : hop;
      pet.rotation.y = action === 1 ? since * 6 : Math.sin(t * 0.7) * 0.3;
      pet.rotation.z = sad ? 0.18 : Math.sin(t * 1.8) * 0.05;
      const blink = Math.sin(t * 2.7) > 0.97 || sleeping;
      eyes.forEach((eye) => (eye.scale.y = blink ? 0.12 : 1));
      ears.forEach((ear, index) => (ear.rotation.z = (index ? -1 : 1) * (sad ? 1.1 : 0.35 + Math.sin(t * 3) * 0.08)));
      mouth.rotation.z = sad ? 0 : Math.PI;
      mouth.position.y = sad ? 1.42 : 1.55;
      furMaterial.color.setHex(sad ? 0xc9a3ae : 0xffb4c8);
      zzz.visible = sleeping;
      zzz.position.y = 4 + Math.sin(t * 3) * 0.2;
      extras.forEach((item, index) => (item.visible = index < current.accessories));
      food.visible = action === 0;
      if (food.visible) food.position.set(0, Math.max(2.2, 7 - since * 6), 2);
      ball.visible = action === 1;
      if (ball.visible) ball.position.set(Math.sin(since * 4) * 3, 0.45 + Math.abs(Math.sin(since * 8)) * 2, 2.5);
      const giftAt = current.lastGift ? `${current.lastGift.at}` : "";
      if (giftAt && giftAt !== giftKey) {
        giftKey = giftAt;
        stage.burst(new THREE.Vector3(0, 3.5, 0), 0xd4af37, 50, 7);
      }
      if (!sad && Math.random() < 0.01) stage.burst(new THREE.Vector3((Math.random() - 0.5) * 3, 3.5, 1), 0xff7aa2, 5, 2);
      stage.setCamera([Math.sin(t * 0.12) * 4, 5, 11], [0, 2, 0]);
    });
  };

  return (
    <Frame3D
      big={big}
      hud={
        <>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <HudPill>🐣 {state.name} — مستوى {level}</HudPill>
            <HudPill>{mood > 70 ? "😄 مبسوط" : mood > 35 ? "🙂 عادي" : "😢 زعلان"}</HudPill>
          </div>
          <div className="mt-2 grid w-full max-w-[13rem] grid-cols-1 gap-1 self-start">
            <HudBar value={state.hunger} max={100} color="#f97316" label={`🍎 الشبع ${Math.round(state.hunger)}`} />
            <HudBar value={state.fun} max={100} color="#3b82f6" label={`⚽ الوناسة ${Math.round(state.fun)}`} />
            <HudBar value={state.energy} max={100} color="#a855f7" label={`😴 الطاقة ${Math.round(state.energy)}`} />
          </div>
          {gift ? (
            <HudBanner big={big}>🎁 {gift.by} أهدى {state.name} إكسسوار جديد!</HudBanner>
          ) : recent ? (
            <HudBanner big={big}>
              {PET_ACTIONS[recent.action].label} من {recent.by}
            </HudBanner>
          ) : (
            <HudBanner big={big}>{state.active ? "اكتبوا «أكل» أو «لعب» أو «نوم» 💖" : `${state.name} نايم… صحّوه!`}</HudBanner>
          )}
        </>
      }
    >
      <ThreeView setup={setup} options={{ camera: [0, 5, 11], look: [0, 2, 0] }} />
    </Frame3D>
  );
}

/* ═════════ 🎤 نجم الحفلة ═════════ */

interface PartyState {
  phase: "lobby" | "spotlight" | "rating" | "result";
  players: Joiner[];
  played: string[];
  star: Joiner | null;
  challenge: string | null;
  ratings: Record<string, number>;
  endsAt: number | null;
  rateSeconds: number;
  average: number | null;
  scores: Scored[];
  round: number;
}

export const partyInitial = (): PartyState => ({ phase: "lobby", players: [], played: [], star: null, challenge: null, ratings: {}, endsAt: null, rateSeconds: 20, average: null, scores: [], round: 0 });

const STAGE_CHALLENGES = BUILTIN_QUESTIONS.filter((question) => question.category === "challenges" || question.category === "funny");

export function PartyControl() {
  const { serverNow } = useGame();
  const [game, setGame, reset] = useMiniGame<PartyState>("party", partyInitial);
  const owner = isRoundOwner(game);

  useChatComments(owner && game.phase === "lobby", (comment) => {
    if (!isJoinComment(comment.comment)) return;
    setGame((state) => (state.players.some((player) => player.id === comment.uniqueId) ? state : { ...state, players: [...state.players, joinerFrom(comment)] }));
    sound.register();
  });

  useChatComments(owner && game.phase === "rating", (comment) => {
    const tokens = normalizeArabic(comment.comment).split(" ").filter(Boolean);
    if (tokens.length > 2 || comment.uniqueId === game.star?.id) return;
    const value = firstNumber(comment.comment);
    if (value === null || value < 1 || value > 10) return;
    setGame((state) => (state.ratings[comment.uniqueId] !== undefined ? state : { ...state, ratings: { ...state.ratings, [comment.uniqueId]: value } }));
  });

  useOwnerTick(owner && game.phase === "rating", 400, () => {
    if (!game.endsAt || serverNow() < game.endsAt) return;
    setGame((state) => {
      const values = Object.values(state.ratings);
      const average = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
      return { ...state, phase: "result", average, endsAt: null, scores: state.star ? addScore(state.scores, state.star, Math.round(average * 10) / 10) : state.scores };
    });
  });

  const pickStar = () => {
    const pool = game.players.filter((player) => !game.played.includes(player.id));
    const list = pool.length ? pool : game.players;
    if (!list.length) return;
    const star = list[Math.floor(Math.random() * list.length)];
    const challenge = STAGE_CHALLENGES.length ? STAGE_CHALLENGES[Math.floor(Math.random() * STAGE_CHALLENGES.length)].text : "سوّ أداء يضحّك الجمهور!";
    setGame((state) => ({ ...state, phase: "spotlight", star, challenge, ratings: {}, average: null, played: pool.length ? [...state.played, star.id] : [star.id], round: state.round + 1 }));
    sound.fanfare();
  };

  return (
    <GameShell
      id="party"
      onReset={reset}
      controls={
        <>
          <ChatHint text="اكتبوا 5 للدخول. يُختار نجم عشوائي يطلع على المسرح ويسوي التحدي، وبعدها الجمهور يقيّمه من 1 إلى 10. تقييم عالي = تصفيق 👏 وتقييم منخفض = طماطم 🍅" />
          <LobbyPanel
            players={game.players}
            joinOpen={game.phase === "lobby"}
            onStart={pickStar}
            startLabel={game.phase === "lobby" ? "🎤 اختر النجم" : "🎤 النجم التالي"}
            startDisabled={!game.players.length || game.phase === "rating"}
            onClear={game.phase === "lobby" ? () => setGame((state) => ({ ...state, players: [], played: [] })) : undefined}
            extra={
              <>
                {game.phase === "spotlight" ? (
                  <button type="button" onClick={() => setGame((state) => ({ ...state, phase: "rating", ratings: {}, endsAt: serverNow() + state.rateSeconds * 1000 }))} className="btn btn-violet btn-lg mt-2 w-full">
                    <Star className="h-5 w-5" />
                    ابدأ التقييم
                  </button>
                ) : null}
                {game.phase !== "lobby" ? (
                  <button type="button" className="btn btn-ghost btn-md mt-2 w-full" onClick={() => setGame((state) => ({ ...state, phase: "lobby", star: null, endsAt: null }))}>
                    <RotateCcw className="h-4 w-4" />
                    رجوع للتسجيل
                  </button>
                ) : null}
                <div className="toggle-row mt-3">
                  <span className="text-base font-bold text-white">وقت التقييم (ثانية)</span>
                  <input type="number" min={5} max={90} value={game.rateSeconds} onChange={(event) => setGame((state) => ({ ...state, rateSeconds: Math.max(5, Math.min(90, Number(event.target.value) || 20)) }))} className="field w-24 text-center text-lg font-bold" aria-label="وقت التقييم" />
                </div>
              </>
            }
          />
          <ScoreList title="⭐ أعلى النجوم تقييمًا" rows={game.scores.map((item) => ({ ...item, value: item.value.toFixed(1) }))} />
        </>
      }
      display={<PartyDisplay state={game} />}
    />
  );
}

export function PartyView() {
  const state = useMiniGameView<PartyState>("party");
  return state ? <PartyDisplay state={state} big /> : null;
}

function PartyDisplay({ state, big = false }: { state: PartyState; big?: boolean }) {
  const ref = useLatest(state);
  const remaining = useCountdown(state.phase === "rating" ? state.endsAt : null);
  const votes = Object.values(state.ratings);
  const liveAverage = votes.length ? votes.reduce((sum, value) => sum + value, 0) / votes.length : 0;

  const setup = (stage: Stage3D) => {
    stage.scene.background = new THREE.Color(0x0a0412);
    stage.scene.fog = new THREE.Fog(0x0a0412, 25, 60);
    stage.scene.add(makeGround(200, 0x150a22));
    const platform = mesh(new THREE.CylinderGeometry(5, 5.4, 1.2, 40), standard(0x2a1640));
    platform.position.y = 0.6;
    const rim = mesh(new THREE.TorusGeometry(5.2, 0.15, 8, 60), gold({ emissive: 0x6a4a00 }));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 1.2;
    const backdrop = mesh(new THREE.BoxGeometry(14, 8, 0.4), standard(0x3b0764, { emissive: 0x6b21a8, emissiveIntensity: 0.3 }));
    backdrop.position.set(0, 4, -5.5);
    const title = textSprite("🎤 نجم الحفلة", { size: 1.4, color: "#f5dc9a", background: "none" });
    title.position.set(0, 7, -5.2);
    stage.scene.add(platform, rim, backdrop, title);
    const beams = [0xf472b6, 0x60a5fa, 0xfacc15].map((color, index) => {
      const beam = mesh(new THREE.ConeGeometry(2.2, 12, 20, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }), false);
      beam.position.set((index - 1) * 5, 7, -1);
      stage.scene.add(beam);
      return beam;
    });
    // الجمهور
    const crowd: Character[] = [];
    for (let index = 0; index < 22; index += 1) {
      const fan = makeCharacter({ id: `fan-${index}`, name: "", color: colorFor(`fan${index}`), label: false, scale: 0.9 });
      const row = Math.floor(index / 11);
      fan.group.position.set((index % 11 - 5) * 1.5 + row * 0.7, 0, 8 + row * 2);
      fan.group.rotation.y = Math.PI;
      stage.scene.add(fan.group);
      crowd.push(fan);
    }
    let star: Character | null = null;
    let starId = "";
    const tomatoes: Array<{ mesh: THREE.Mesh; from: THREE.Vector3; life: number }> = [];

    return stage.onFrame((dt, t) => {
      const current = ref.current;
      if ((current.star?.id ?? "") !== starId) {
        if (star) stage.scene.remove(star.group);
        starId = current.star?.id ?? "";
        star = current.star ? makeCharacter({ id: current.star.id, name: current.star.name, avatar: current.star.avatar, scale: 2 }) : null;
        if (star) {
          star.group.position.set(0, 1.2, 0);
          stage.scene.add(star.group);
          stage.burst(new THREE.Vector3(0, 4, 0), 0xd4af37, 50, 7);
        }
      }
      const result = current.phase === "result" ? current.average ?? 0 : null;
      const cheering = result !== null && result >= 7;
      const booing = result !== null && result <= 4;
      if (star) {
        star.animate(t, current.phase === "spotlight" ? 0.6 : 0.1);
        star.group.rotation.y = Math.sin(t * 1.5) * 0.4;
        star.group.position.y = 1.2 + (cheering ? Math.abs(Math.sin(t * 5)) * 0.6 : 0);
      }
      crowd.forEach((fan, index) => {
        fan.animate(t, 0);
        fan.group.position.y = cheering ? Math.abs(Math.sin(t * 8 + index)) * 0.6 : Math.abs(Math.sin(t * 3 + index)) * 0.08;
        fan.armL.rotation.x = cheering ? -2.6 + Math.sin(t * 10 + index) * 0.3 : 0;
        fan.armR.rotation.x = cheering ? -2.6 + Math.cos(t * 10 + index) * 0.3 : 0;
      });
      beams.forEach((beam, index) => {
        beam.rotation.z = Math.sin(t * 0.9 + index * 2) * 0.35;
        beam.rotation.x = Math.cos(t * 0.7 + index) * 0.2;
      });
      if (cheering && Math.random() < 0.15) stage.burst(new THREE.Vector3((Math.random() - 0.5) * 8, 6, 0), [0xd4af37, 0xf472b6, 0x60a5fa][Math.floor(Math.random() * 3)], 20, 6);
      if (booing && star && Math.random() < 0.12) {
        const from = crowd[Math.floor(Math.random() * crowd.length)].group.position.clone().setY(1.5);
        const tomato = mesh(new THREE.SphereGeometry(0.3, 10, 8), standard(0xdc2626), false);
        stage.scene.add(tomato);
        tomatoes.push({ mesh: tomato, from, life: 0 });
      }
      for (let index = tomatoes.length - 1; index >= 0; index -= 1) {
        const tomato = tomatoes[index];
        tomato.life += dt * 1.4;
        tomato.mesh.position.lerpVectors(tomato.from, new THREE.Vector3(0, 3.5, 0), tomato.life);
        tomato.mesh.position.y += Math.sin(tomato.life * Math.PI) * 3;
        if (tomato.life >= 1) {
          stage.burst(tomato.mesh.position.clone(), 0xdc2626, 12, 3);
          stage.scene.remove(tomato.mesh);
          tomato.mesh.geometry.dispose();
          tomatoes.splice(index, 1);
        }
      }
      stage.setCamera([Math.sin(t * 0.15) * 5, 6, 17], [0, 3, 0]);
    });
  };

  return (
    <Frame3D
      big={big}
      hud={
        <>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <HudPill>🎤 نجم الحفلة</HudPill>
            {state.phase === "rating" ? <HudPill className="text-[#f5dc9a]">⏱ {Math.ceil(remaining / 1000)}</HudPill> : null}
            {state.phase === "rating" ? <HudPill>⭐ {liveAverage.toFixed(1)} ({votes.length} تقييم)</HudPill> : null}
          </div>
          {state.star && state.challenge && state.phase !== "result" ? (
            <div className="mx-auto mt-3 max-w-[90%] rounded-2xl border border-[#d4af37]/40 bg-black/70 px-4 py-2 text-center">
              <p className="text-sm font-bold text-[#f5dc9a] sm:text-base">🌟 النجم: {state.star.name}</p>
              <p className={big ? "text-[clamp(1.3rem,3.5vw,2.4rem)] font-black text-white" : "text-lg font-black text-white sm:text-xl"}>{state.challenge}</p>
            </div>
          ) : null}
          {state.phase === "result" && state.average !== null ? (
            <HudBanner big={big}>
              {state.average >= 7 ? "👏👏 تصفيق حار!" : state.average <= 4 ? "🍅🍅 طماطم!" : "🙂 أداء مقبول"} — {state.star?.name}: ⭐ {state.average.toFixed(1)} / 10
            </HudBanner>
          ) : state.phase === "rating" ? (
            <HudBanner big={big}>قيّموا النجم من 1 إلى 10 في التعليقات ⭐</HudBanner>
          ) : state.phase === "lobby" ? (
            <HudBanner big={big}>اكتبوا 5 وادخلوا الحفلة — {state.players.length} مشارك</HudBanner>
          ) : null}
        </>
      }
    >
      <ThreeView setup={setup} options={{ camera: [0, 6, 17], look: [0, 3, 0] }} />
    </Frame3D>
  );
}
