"use client";

import * as THREE from "three";

/**
 * محرك ثلاثي الأبعاد خفيف مشترك لكل ألعاب 3D:
 * مسرح + كاميرا ناعمة + إضاءة + شخصيات بصور المشاهدين + جزيئات واهتزاز.
 * مصمم ليكون خفيفًا على الجوال (دقة أقل، بدون ظلال).
 */

export const GOLD = 0xd4af37;
export const PALETTE = [0xef4444, 0x3b82f6, 0x22c55e, 0xeab308, 0xa855f7, 0xec4899, 0x14b8a6, 0xf97316, 0x6366f1, 0x84cc16, 0x06b6d4, 0xf43f5e];

export function colorFor(id: string): number {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) hash = (hash * 31 + id.charCodeAt(index)) | 0;
  return PALETTE[Math.abs(hash) % PALETTE.length];
}

type FrameCallback = (dt: number, t: number) => void;

interface Particle {
  points: THREE.Points;
  velocities: Float32Array;
  life: number;
  maxLife: number;
}

export interface StageOptions {
  background?: number;
  fog?: [number, number];
  camera?: [number, number, number];
  look?: [number, number, number];
  fov?: number;
}

const isMobile = () => typeof window !== "undefined" && window.matchMedia("(max-width: 768px)").matches;

export class Stage3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly mobile = isMobile();
  /** موضع الكاميرا والنقطة اللي تطالعها — تتحرك لها بنعومة */
  readonly camGoal = new THREE.Vector3(0, 8, 14);
  readonly lookGoal = new THREE.Vector3();
  camSpeed = 3;
  private readonly look = new THREE.Vector3();
  private readonly frames = new Set<FrameCallback>();
  private readonly particles: Particle[] = [];
  private readonly clock = new THREE.Clock();
  private readonly observer: ResizeObserver;
  private raf = 0;
  private shakeAmount = 0;
  readonly sun: THREE.DirectionalLight;

  constructor(private readonly container: HTMLElement, options: StageOptions = {}) {
    this.renderer = new THREE.WebGLRenderer({ antialias: !this.mobile, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.mobile ? 1.25 : 1.75));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = !this.mobile;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const canvas = this.renderer.domElement;
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    container.appendChild(canvas);

    const background = options.background ?? 0x07050c;
    this.scene.background = new THREE.Color(background);
    if (options.fog) this.scene.fog = new THREE.Fog(background, options.fog[0], options.fog[1]);

    this.camera = new THREE.PerspectiveCamera(options.fov ?? 50, 16 / 9, 0.1, 600);
    this.setCamera(options.camera ?? [0, 8, 14], options.look ?? [0, 0, 0], true);

    this.scene.add(new THREE.HemisphereLight(0xfff2d6, 0x1a1020, 1.15));
    this.sun = new THREE.DirectionalLight(0xffffff, 1.7);
    this.sun.position.set(8, 16, 8);
    this.sun.castShadow = !this.mobile;
    this.sun.shadow.mapSize.set(1024, 1024);
    const shadowCam = this.sun.shadow.camera;
    shadowCam.left = -30;
    shadowCam.right = 30;
    shadowCam.top = 30;
    shadowCam.bottom = -30;
    this.scene.add(this.sun);

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(container);
    this.resize();
    this.loop();
  }

  private resize() {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight || (width * 9) / 16);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  setCamera(position: [number, number, number] | THREE.Vector3, look: [number, number, number] | THREE.Vector3, instant = false) {
    if (Array.isArray(position)) this.camGoal.set(...position);
    else this.camGoal.copy(position);
    if (Array.isArray(look)) this.lookGoal.set(...look);
    else this.lookGoal.copy(look);
    if (instant) {
      this.camera.position.copy(this.camGoal);
      this.look.copy(this.lookGoal);
      this.camera.lookAt(this.look);
    }
  }

  onFrame(callback: FrameCallback): () => void {
    this.frames.add(callback);
    return () => this.frames.delete(callback);
  }

  shake(amount = 0.4) {
    this.shakeAmount = Math.max(this.shakeAmount, amount);
  }

  /** انفجار جزيئات ملونة */
  burst(position: THREE.Vector3, color: number = GOLD, count = 28, speed = 6) {
    const total = this.mobile ? Math.ceil(count / 2) : count;
    const positions = new Float32Array(total * 3);
    const velocities = new Float32Array(total * 3);
    for (let index = 0; index < total; index += 1) {
      positions.set([position.x, position.y, position.z], index * 3);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;
      const power = speed * (0.4 + Math.random() * 0.8);
      velocities.set([Math.sin(phi) * Math.cos(theta) * power, Math.abs(Math.cos(phi)) * power + 2, Math.sin(phi) * Math.sin(theta) * power], index * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({ color, size: 0.22, transparent: true, depthWrite: false });
    const points = new THREE.Points(geometry, material);
    this.scene.add(points);
    this.particles.push({ points, velocities, life: 0, maxLife: 1.2 });
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;
    this.frames.forEach((callback) => callback(dt, t));

    const blend = 1 - Math.exp(-this.camSpeed * dt);
    this.camera.position.lerp(this.camGoal, blend);
    this.look.lerp(this.lookGoal, blend);
    if (this.shakeAmount > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeAmount;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeAmount;
      this.shakeAmount *= Math.exp(-6 * dt);
    }
    this.camera.lookAt(this.look);

    for (let index = this.particles.length - 1; index >= 0; index -= 1) {
      const particle = this.particles[index];
      particle.life += dt;
      const attribute = particle.points.geometry.getAttribute("position") as THREE.BufferAttribute;
      const array = attribute.array as Float32Array;
      for (let offset = 0; offset < array.length; offset += 3) {
        particle.velocities[offset + 1] -= 9.8 * dt;
        array[offset] += particle.velocities[offset] * dt;
        array[offset + 1] += particle.velocities[offset + 1] * dt;
        array[offset + 2] += particle.velocities[offset + 2] * dt;
      }
      attribute.needsUpdate = true;
      (particle.points.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - particle.life / particle.maxLife);
      if (particle.life >= particle.maxLife) {
        this.scene.remove(particle.points);
        particle.points.geometry.dispose();
        (particle.points.material as THREE.Material).dispose();
        this.particles.splice(index, 1);
      }
    }
    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    this.observer.disconnect();
    this.frames.clear();
    this.scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.geometry && !SHARED_GEOMETRIES.has(mesh.geometry)) mesh.geometry.dispose();
      const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
      (Array.isArray(material) ? material : material ? [material] : []).forEach((item) => {
        const map = (item as THREE.MeshStandardMaterial).map;
        if (map && !SHARED_TEXTURES.has(map)) map.dispose();
        item.dispose();
      });
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

/* ───── مواد وأشكال مشتركة ───── */

const SHARED_GEOMETRIES = new Set<THREE.BufferGeometry>();
const SHARED_TEXTURES = new Set<THREE.Texture>();

function shared<T extends THREE.BufferGeometry>(geometry: T): T {
  SHARED_GEOMETRIES.add(geometry);
  return geometry;
}

let geometries: {
  body: THREE.CapsuleGeometry;
  head: THREE.SphereGeometry;
  arm: THREE.CapsuleGeometry;
  leg: THREE.CapsuleGeometry;
} | null = null;

function charGeometries() {
  geometries ??= {
    body: shared(new THREE.CapsuleGeometry(0.34, 0.45, 4, 12)),
    head: shared(new THREE.SphereGeometry(0.34, 18, 14)),
    arm: shared(new THREE.CapsuleGeometry(0.09, 0.34, 3, 6)),
    leg: shared(new THREE.CapsuleGeometry(0.11, 0.26, 3, 6)),
  };
  return geometries;
}

export function standard(color: number, options: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.1, ...options });
}

export function gold(options: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.3, metalness: 0.85, ...options });
}

export function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, shadows = true) {
  const item = new THREE.Mesh(geometry, material);
  item.castShadow = shadows;
  item.receiveShadow = shadows;
  return item;
}

/* ───── نصوص وصور ───── */

const avatarCache = new Map<string, THREE.CanvasTexture>();

function initialsOf(name: string) {
  const letters = Array.from(name.trim()).filter((char) => /[\p{L}\p{N}]/u.test(char));
  return letters.slice(0, 2).join("") || "؟";
}

/** صورة المشاهد في دائرة بإطار ذهبي (مع حروف اسمه لين تتحمل الصورة) */
export function avatarTexture(src: string | undefined, name: string, color: number): THREE.CanvasTexture {
  const key = `${src ?? ""}|${name}|${color}`;
  const cached = avatarCache.get(key);
  if (cached) return cached;
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d")!;
  const ring = () => {
    context.lineWidth = 8;
    context.strokeStyle = "#d4af37";
    context.beginPath();
    context.arc(size / 2, size / 2, size / 2 - 5, 0, Math.PI * 2);
    context.stroke();
  };
  context.fillStyle = `#${color.toString(16).padStart(6, "0")}`;
  context.beginPath();
  context.arc(size / 2, size / 2, size / 2 - 4, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#fff";
  context.font = "bold 46px Cairo, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(initialsOf(name), size / 2, size / 2 + 3);
  ring();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  SHARED_TEXTURES.add(texture);
  avatarCache.set(key, texture);
  if (src) {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      context.save();
      context.beginPath();
      context.arc(size / 2, size / 2, size / 2 - 4, 0, Math.PI * 2);
      context.clip();
      context.drawImage(image, 0, 0, size, size);
      context.restore();
      ring();
      texture.needsUpdate = true;
    };
    image.src = src;
  }
  return texture;
}

/** نص على شكل لوحة صغيرة تطالع الكاميرا دايم */
export function textSprite(text: string, options: { color?: string; background?: string; size?: number; bold?: boolean } = {}) {
  const fontSize = 44;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d")!;
  const font = `${options.bold === false ? 600 : 800} ${fontSize}px Cairo, sans-serif`;
  context.font = font;
  const width = Math.min(1024, Math.ceil(context.measureText(text).width) + 36);
  canvas.width = width;
  canvas.height = 72;
  context.font = font;
  if (options.background !== "none") {
    context.fillStyle = options.background ?? "rgba(5,3,10,0.72)";
    const radius = 30;
    context.beginPath();
    context.roundRect(2, 4, width - 4, 64, radius);
    context.fill();
  }
  context.fillStyle = options.color ?? "#ffffff";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.direction = "rtl";
  context.fillText(text, width / 2, 38);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, depthWrite: false, transparent: true });
  const sprite = new THREE.Sprite(material);
  const height = options.size ?? 0.4;
  sprite.scale.set((height * width) / 72, height, 1);
  sprite.renderOrder = 10;
  return sprite;
}

/* ───── الشخصيات ───── */

export interface Character {
  id: string;
  group: THREE.Group;
  /** الجسم بدون اللافتة — يتحرك ويقفز */
  rig: THREE.Group;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  face: THREE.Sprite;
  label: THREE.Sprite | null;
  color: number;
  name: string;
  /** حركة المشي/الوقوف كل إطار */
  animate: (t: number, moving: number) => void;
  setLabel: (text: string | null) => void;
}

export function makeCharacter(options: { id: string; name: string; avatar?: string; color?: number; scale?: number; label?: boolean }): Character {
  const g = charGeometries();
  const color = options.color ?? colorFor(options.id);
  const group = new THREE.Group();
  const rig = new THREE.Group();
  group.add(rig);
  const bodyMaterial = standard(color);
  const darkMaterial = standard(new THREE.Color(color).multiplyScalar(0.55).getHex());
  const body = mesh(g.body, bodyMaterial);
  body.position.y = 0.78;
  const head = mesh(g.head, standard(0xf1c9a5));
  head.position.y = 1.42;
  const armL = mesh(g.arm, bodyMaterial);
  const armR = mesh(g.arm, bodyMaterial);
  armL.position.set(-0.43, 0.9, 0);
  armR.position.set(0.43, 0.9, 0);
  const legL = mesh(g.leg, darkMaterial);
  const legR = mesh(g.leg, darkMaterial);
  legL.position.set(-0.15, 0.24, 0);
  legR.position.set(0.15, 0.24, 0);
  rig.add(body, head, armL, armR, legL, legR);

  const face = new THREE.Sprite(new THREE.SpriteMaterial({ map: avatarTexture(options.avatar, options.name, color), depthWrite: false }));
  face.scale.set(0.74, 0.74, 1);
  face.position.y = 1.42;
  face.renderOrder = 5;
  rig.add(face);

  const character: Character = {
    id: options.id,
    group,
    rig,
    armL,
    armR,
    legL,
    legR,
    face,
    label: null,
    color,
    name: options.name,
    animate: (t, moving) => {
      const swing = Math.sin(t * 10 + color) * 0.7 * moving;
      armL.rotation.x = swing;
      armR.rotation.x = -swing;
      legL.rotation.x = -swing;
      legR.rotation.x = swing;
      rig.position.y = moving > 0.05 ? Math.abs(Math.sin(t * 10 + color)) * 0.12 * moving : Math.sin(t * 2 + color) * 0.03;
    },
    setLabel: (text) => {
      if (character.label) {
        group.remove(character.label);
        character.label.material.map?.dispose();
        character.label.material.dispose();
        character.label = null;
      }
      if (text) {
        character.label = textSprite(text, { size: 0.42 });
        character.label.position.y = 2.05;
        group.add(character.label);
      }
    },
  };
  if (options.label !== false) character.setLabel(Array.from(options.name).slice(0, 14).join(""));
  if (options.scale) group.scale.setScalar(options.scale);
  return character;
}

export function disposeCharacter(character: Character) {
  character.group.parent?.remove(character.group);
  character.setLabel(null);
  character.group.traverse((object) => {
    const item = object as THREE.Mesh;
    const material = item.material as THREE.Material | undefined;
    if (material && !(material as THREE.SpriteMaterial).map) material.dispose();
    else if (material) material.dispose();
  });
}

/**
 * يطابق الشخصيات المعروضة مع قائمة اللاعبين: يضيف الجديد ويحذف المغادر.
 * يرجّع الشخصيات بنفس ترتيب القائمة.
 */
export function syncCharacters(
  parent: THREE.Object3D,
  pool: Map<string, Character>,
  entries: Array<{ id: string; name: string; avatar?: string; color?: number }>,
  onCreate?: (character: Character, index: number) => void,
): Character[] {
  const wanted = new Set(entries.map((entry) => entry.id));
  pool.forEach((character, id) => {
    if (!wanted.has(id)) {
      disposeCharacter(character);
      pool.delete(id);
    }
  });
  return entries.map((entry, index) => {
    let character = pool.get(entry.id);
    if (!character) {
      character = makeCharacter(entry);
      pool.set(entry.id, character);
      parent.add(character.group);
      onCreate?.(character, index);
    }
    return character;
  });
}

/* ───── عناصر بيئة جاهزة ───── */

export function makeGround(size: number, color: number) {
  const ground = mesh(new THREE.PlaneGeometry(size, size), standard(color, { roughness: 0.9 }));
  ground.rotation.x = -Math.PI / 2;
  ground.castShadow = false;
  return ground;
}

export function makeStars(count = 800, radius = 120) {
  const positions = new Float32Array(count * 3);
  for (let index = 0; index < count; index += 1) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const distance = radius * (0.6 + Math.random() * 0.4);
    positions.set([distance * Math.sin(phi) * Math.cos(theta), distance * Math.cos(phi), distance * Math.sin(phi) * Math.sin(theta)], index * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  return new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xffffff, size: 0.5, sizeAttenuation: true, transparent: true, opacity: 0.85 }));
}

/** تقريب ناعم لقيمة نحو هدف */
export function approach(current: number, target: number, speed: number, dt: number) {
  return current + (target - current) * (1 - Math.exp(-speed * dt));
}

export { THREE };
