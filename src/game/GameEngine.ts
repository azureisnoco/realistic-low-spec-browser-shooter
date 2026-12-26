import { AudioEngine } from "./audio";
import { LEVELS, WEAPONS, canOccupy, createWorld, tileAt } from "./config";
import { drawSoldier } from "./soldiers";
import { createTextures, type TextureSet } from "./textures";
import type {
  EngineCallbacks,
  EnemyKind,
  HudSnapshot,
  Phase,
  Quality,
  WeaponId,
} from "./types";
import { drawViewWeapon, type ScreenPoint } from "./weaponView";

interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  radius: number;
  state: "alive" | "dying" | "dead";
  deathT: number;
  walkPhase: number;
  attackCd: number;
  strafe: number;
  strafeT: number;
  hitFlash: number;
  muzzleT: number;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
}

interface Tracer {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  maxLife: number;
  color: string;
  width: number;
}

interface Pickup {
  x: number;
  y: number;
  kind: "health" | "ammo";
  bob: number;
}

interface DamageArc {
  angle: number;
  life: number;
  maxLife: number;
}

interface RayHit {
  dist: number;
  tile: number;
  side: number;
  wallX: number;
}

interface Projection {
  x: number;
  y: number;
  depth: number;
}

interface ShotHit {
  enemy: Enemy;
  distance: number;
  headshot: boolean;
  z: number;
}

export function detectQuality(): Quality {
  if (typeof window === "undefined" || typeof navigator === "undefined") return "balanced";
  const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  const cores = navigator.hardwareConcurrency ?? 4;
  const memory = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4;
  if (coarse || cores <= 4 || memory <= 3) return "performance";
  if (cores >= 12 && memory >= 8) return "high";
  return "balanced";
}

export const initialHud: HudSnapshot = {
  phase: "menu",
  level: 1,
  levelName: LEVELS[0].name,
  location: LEVELS[0].location,
  score: 0,
  best: 0,
  kills: 0,
  quota: LEVELS[0].quota,
  remaining: LEVELS[0].quota,
  alive: 0,
  health: 100,
  maxHealth: 100,
  armor: 50,
  stamina: 100,
  weaponId: "rifle",
  weaponName: WEAPONS.rifle.name,
  mag: WEAPONS.rifle.magSize,
  magSize: WEAPONS.rifle.magSize,
  reserve: WEAPONS.rifle.startReserve,
  reloading: false,
  reloadToken: 0,
  reloadDuration: WEAPONS.rifle.reloadTime,
  ads: false,
  sprinting: false,
  heading: 0,
  fps: 60,
  quality: detectQuality(),
  muted: false,
  hitToken: 0,
  hitKill: false,
  damageToken: 0,
  messageToken: 0,
  messageTitle: "",
  messageSub: "",
  shootToken: 0,
};

const BEST_KEY = "browser-duty-best-score-v1";
const TAU = Math.PI * 2;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function angleDelta(target: number, current: number): number {
  return Math.atan2(Math.sin(target - current), Math.cos(target - current));
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;
  private quality: Quality;
  private textures: TextureSet;
  private floorPattern: CanvasPattern | null = null;
  private vignetteGradient: CanvasGradient | null = null;
  private audio = new AudioEngine();

  private world = createWorld();
  private levelIndex = 0;
  private level = LEVELS[0];

  private rafId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private accumulator = 0;
  private hudTimer = 0;
  private fpsTimer = 0;
  private fpsFrames = 0;
  private fps = 60;
  private lastHudKey = "";

  phase: Phase = "menu";

  private width = 1;
  private height = 1;
  private rayCount = 260;
  private columnWidth = 1;
  private focal = 1;
  private horizon = 1;
  private depthBuffer = new Float32Array(320);
  private resizeObserver: ResizeObserver | null = null;

  private keys = new Set<string>();
  private touchMoveVector = { x: 0, y: 0 };
  private mouseFiring = false;
  private touchFiring = false;
  private mouseAds = false;
  private touchAds = false;
  private touchSprint = false;
  private pointerLocked = false;
  private lockAcquiredOnce = false;

  private player = {
    x: this.world.playerStart.x,
    y: this.world.playerStart.y,
    angle: this.world.playerAngle,
    pitch: 0,
    radius: 0.27,
    health: 100,
    maxHealth: 100,
    armor: 50,
    stamina: 100,
    dead: false,
    deathT: 0,
  };

  private weaponId: WeaponId = "rifle";
  private ammo: Record<WeaponId, { mag: number; reserve: number }> = {
    rifle: { mag: WEAPONS.rifle.magSize, reserve: WEAPONS.rifle.startReserve },
    pistol: { mag: WEAPONS.pistol.magSize, reserve: WEAPONS.pistol.startReserve },
  };

  private fireCooldown = 0;
  private reloading = false;
  private reloadT = 0;
  private reloadDuration = 0;
  private reloadToken = 0;
  private reloadSoundStage = false;
  private recoil = 0;
  private muzzleT = 0;
  private shootToken = 0;
  private adsBlend = 0;
  private moveAmount = 0;
  private bobTime = 0;
  private muzzleScreen: ScreenPoint = { x: 0, y: 0 };

  private score = 0;
  private best = 0;
  private levelStartScore = 0;
  private kills = 0;
  private spawned = 0;
  private spawnTimer = 0.5;
  private completionT = -1;
  private completionBonus = 0;

  private enemies: Enemy[] = [];
  private particles: Particle[] = [];
  private tracers: Tracer[] = [];
  private pickups: Pickup[] = [];
  private damageArcs: DamageArc[] = [];
  private nextEntityId = 1;

  private hitToken = 0;
  private hitKill = false;
  private damageToken = 0;
  private damageFlashT = 0;
  private messageToken = 0;
  private messageTitle = "";
  private messageSub = "";
  private messageT = 0;
  private menuTime = 0;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks, quality: Quality) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Canvas 2D context is not available");
    this.ctx = ctx;
    this.callbacks = callbacks;
    this.quality = quality;
    this.textures = createTextures();
    this.floorPattern = ctx.createPattern(this.textures.floor, "repeat");

    try {
      this.best = Number(window.localStorage.getItem(BEST_KEY) ?? "0") || 0;
    } catch {
      this.best = 0;
    }

    this.loadLevel(0, true);
    this.bindEvents();
    this.resize();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.canvas);

    this.lastTime = performance.now();
    this.rafId = window.requestAnimationFrame(this.frame);
    this.callbacks.onPhase("menu");
    this.emitHud(true);
  }

  // ---------- Public React-facing API ----------

  setQuality(quality: Quality): void {
    this.quality = quality;
    this.resize();
    this.emitHud(true);
  }

  setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
    this.emitHud(true);
  }

  startCampaign(): void {
    this.audio.unlock();
    this.score = 0;
    this.loadLevel(0);
    this.phase = "briefing";
    this.callbacks.onPhase("briefing");
    this.emitHud(true);
  }

  deploy(): void {
    this.audio.unlock();
    if (this.phase === "briefing") {
      this.phase = "playing";
      this.lastTime = performance.now();
      this.requestPointerLock();
      this.callbacks.onPhase("playing");
      this.emitHud(true);
    } else if (this.phase === "paused") {
      this.resume();
    }
  }

  resume(): void {
    if (this.phase !== "paused") return;
    this.audio.unlock();
    this.phase = "playing";
    this.clearInput();
    this.lastTime = performance.now();
    this.requestPointerLock();
    this.callbacks.onPhase("playing");
    this.emitHud(true);
  }

  pause(): void {
    if (this.phase !== "playing") return;
    this.phase = "paused";
    this.clearInput();
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.callbacks.onPhase("paused");
    this.emitHud(true);
  }

  restartLevel(): void {
    this.audio.unlock();
    this.score = this.levelStartScore;
    this.loadLevel(this.levelIndex);
    this.phase = "playing";
    this.lastTime = performance.now();
    this.requestPointerLock();
    this.callbacks.onPhase("playing");
    this.emitHud(true);
  }

  nextLevel(): void {
    this.audio.unlock();
    if (this.levelIndex < LEVELS.length - 1) {
      this.loadLevel(this.levelIndex + 1);
      this.phase = "briefing";
      this.callbacks.onPhase("briefing");
    } else {
      this.finishVictory();
    }
    this.emitHud(true);
  }

  toMenu(): void {
    this.phase = "menu";
    this.clearInput();
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.loadLevel(0, true);
    this.callbacks.onPhase("menu");
    this.emitHud(true);
  }

  setTouchMove(x: number, forward: number): void {
    this.touchMoveVector.x = clamp(x, -1, 1);
    this.touchMoveVector.y = clamp(forward, -1, 1);
  }

  look(dx: number, dy: number, touch = false): void {
    if (this.phase !== "playing" || this.player.dead) return;
    const sensitivity = touch ? 0.0044 : 0.00225;
    const adsMultiplier = this.adsBlend > 0.45 ? 0.58 : 1;
    this.player.angle += dx * sensitivity * adsMultiplier;
    this.player.pitch = clamp(this.player.pitch - dy * sensitivity * 0.72 * adsMultiplier, -0.24, 0.24);
  }

  setTouchFiring(down: boolean): void {
    this.audio.unlock();
    this.touchFiring = down;
    if (down) this.firePressed();
  }

  setTouchAds(down: boolean): void {
    this.touchAds = down;
  }

  setTouchSprint(down: boolean): void {
    this.touchSprint = down;
  }

  firePressed(): void {
    this.audio.unlock();
    if (this.phase !== "playing" || this.player.dead) return;
    this.tryFire();
  }

  reload(): void {
    this.startReload();
  }

  switchWeapon(id: WeaponId): void {
    if (this.weaponId === id) return;
    this.weaponId = id;
    this.reloading = false;
    this.reloadT = 0;
    this.fireCooldown = 0.22;
    this.recoil = 0;
    this.muzzleT = 0;
    this.audio.uiClick();
    this.emitHud(true);
  }

  cycleWeapon(): void {
    this.switchWeapon(this.weaponId === "rifle" ? "pistol" : "rifle");
  }

  destroy(): void {
    window.cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    window.removeEventListener("keydown", this.handleKeyDown);
    window.removeEventListener("keyup", this.handleKeyUp);
    window.removeEventListener("blur", this.handleBlur);
    document.removeEventListener("visibilitychange", this.handleVisibility);
    document.removeEventListener("pointerlockchange", this.handlePointerLockChange);
    this.canvas.removeEventListener("pointerdown", this.handleCanvasPointerDown);
    window.removeEventListener("pointerup", this.handlePointerUp);
    window.removeEventListener("pointermove", this.handlePointerMove);
    this.canvas.removeEventListener("contextmenu", this.handleContextMenu);
    this.audio.destroy();
  }

  // ---------- Setup and events ----------

  private bindEvents(): void {
    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("keyup", this.handleKeyUp);
    window.addEventListener("blur", this.handleBlur);
    document.addEventListener("visibilitychange", this.handleVisibility);
    document.addEventListener("pointerlockchange", this.handlePointerLockChange);
    this.canvas.addEventListener("pointerdown", this.handleCanvasPointerDown);
    window.addEventListener("pointerup", this.handlePointerUp);
    window.addEventListener("pointermove", this.handlePointerMove);
    this.canvas.addEventListener("contextmenu", this.handleContextMenu);
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    const gameCodes = [
      "KeyW",
      "KeyA",
      "KeyS",
      "KeyD",
      "ArrowUp",
      "ArrowDown",
      "ArrowLeft",
      "ArrowRight",
      "Space",
    ];
    if (gameCodes.includes(event.code)) event.preventDefault();
    this.audio.unlock();

    if (event.code === "Enter" && this.phase === "menu") {
      this.startCampaign();
      return;
    }
    if (event.code === "Enter" && this.phase === "briefing") {
      this.deploy();
      return;
    }
    if ((event.code === "KeyP" || event.code === "Escape") && !event.repeat) {
      if (this.phase === "playing") this.pause();
      else if (this.phase === "paused") this.resume();
      return;
    }
    if (this.phase !== "playing") return;

    this.keys.add(event.code);
    if (event.repeat) return;

    if (event.code === "KeyR") this.startReload();
    if (event.code === "Digit1") this.switchWeapon("rifle");
    if (event.code === "Digit2") this.switchWeapon("pistol");
    if (event.code === "Space") this.firePressed();
  };

  private handleKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private handleBlur = (): void => {
    this.clearInput();
    if (this.phase === "playing") this.pause();
  };

  private handleVisibility = (): void => {
    if (document.hidden && this.phase === "playing") this.pause();
  };

  private handlePointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
    if (this.pointerLocked) this.lockAcquiredOnce = true;
    if (!this.pointerLocked) {
      this.mouseFiring = false;
      this.mouseAds = false;
      this.keys.clear();
      this.touchMoveVector.x = 0;
      this.touchMoveVector.y = 0;
      if (this.phase === "playing" && this.lockAcquiredOnce) this.pause();
    }
  };

  private handleCanvasPointerDown = (event: PointerEvent): void => {
    this.audio.unlock();
    if (this.phase !== "playing") return;
    if (event.pointerType === "mouse") {
      if (event.button === 0) {
        this.mouseFiring = true;
        this.firePressed();
        if (!this.pointerLocked) this.requestPointerLock();
      }
      if (event.button === 2) this.mouseAds = true;
    }
  };

  private handlePointerUp = (event: PointerEvent): void => {
    if (event.pointerType === "mouse") {
      if (event.button === 0) this.mouseFiring = false;
      if (event.button === 2) this.mouseAds = false;
    }
  };

  private handlePointerMove = (event: PointerEvent): void => {
    if (this.phase !== "playing" || this.player.dead) return;
    if (this.pointerLocked) {
      this.look(event.movementX, event.movementY, false);
    } else if (event.pointerType === "mouse" && this.mouseFiring) {
      this.look(event.movementX, event.movementY, false);
    }
  };

  private handleContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
  };

  private requestPointerLock(): void {
    try {
      const result = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      if (result && typeof result.catch === "function") result.catch(() => undefined);
    } catch {
      // Pointer lock is optional; drag-look and touch controls remain available.
    }
  }

  private clearInput(): void {
    this.keys.clear();
    this.touchMoveVector.x = 0;
    this.touchMoveVector.y = 0;
    this.mouseFiring = false;
    this.touchFiring = false;
    this.mouseAds = false;
    this.touchAds = false;
    this.touchSprint = false;
  }

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const cssWidth = Math.max(1, rect.width || window.innerWidth);
    const cssHeight = Math.max(1, rect.height || window.innerHeight);
    const maxWidth = this.quality === "performance" ? 560 : this.quality === "balanced" ? 960 : 1440;
    const scale = Math.min(1, maxWidth / cssWidth);
    this.canvas.width = Math.round(cssWidth * scale);
    this.canvas.height = Math.round(cssHeight * scale);
    this.width = this.canvas.width;
    this.height = this.canvas.height;

    const targetRays =
      this.quality === "performance"
        ? this.width / 2.7
        : this.quality === "balanced"
          ? this.width / 2.05
          : this.width / 1.55;
    this.rayCount = Math.round(clamp(targetRays, 168, this.quality === "high" ? 560 : 380));
    this.columnWidth = this.width / this.rayCount;
    this.depthBuffer = new Float32Array(this.rayCount);
    this.vignetteGradient = this.ctx.createRadialGradient(
      this.width / 2,
      this.height / 2,
      Math.min(this.width, this.height) * 0.28,
      this.width / 2,
      this.height / 2,
      Math.max(this.width, this.height) * 0.72,
    );
    this.vignetteGradient.addColorStop(0, "rgba(0,0,0,0)");
    this.vignetteGradient.addColorStop(1, "rgba(0,0,0,.48)");
  }

  // ---------- Level and entity setup ----------

  private loadLevel(index: number, menuScene = false): void {
    this.levelIndex = index;
    this.level = LEVELS[index];
    this.world = createWorld();

    const start = this.world.playerStart;
    this.player.x = start.x;
    this.player.y = start.y;
    this.player.angle = this.world.playerAngle;
    this.player.pitch = 0;
    this.player.health = 100;
    this.player.armor = 50;
    this.player.stamina = 100;
    this.player.dead = false;
    this.player.deathT = 0;

    this.weaponId = "rifle";
    this.ammo = {
      rifle: { mag: WEAPONS.rifle.magSize, reserve: WEAPONS.rifle.startReserve },
      pistol: { mag: WEAPONS.pistol.magSize, reserve: WEAPONS.pistol.startReserve },
    };
    this.fireCooldown = 0;
    this.reloading = false;
    this.reloadT = 0;
    this.reloadDuration = 0;
    this.recoil = 0;
    this.muzzleT = 0;
    this.adsBlend = 0;
    this.moveAmount = 0;
    this.bobTime = 0;

    this.kills = 0;
    this.spawned = 0;
    this.spawnTimer = menuScene ? 99 : 0.65;
    this.completionT = -1;
    this.completionBonus = 0;
    this.levelStartScore = this.score;

    this.enemies = [];
    this.particles = [];
    this.tracers = [];
    this.pickups = [];
    this.damageArcs = [];

    this.messageTitle = this.level.name;
    this.messageSub = this.level.location;
    this.messageT = 3.2;
    this.messageToken += 1;

    if (menuScene) {
      for (let i = 0; i < 5; i += 1) this.spawnEnemy();
    } else {
      this.spawnEnemy(undefined, 18);
      this.spawnEnemy(undefined, 19);
      if (this.level.maxAlive >= 5) this.spawnEnemy(undefined, 12);
    }
  }

  private spawnEnemy(forcedKind?: EnemyKind, spawnIndex?: number): void {
    if (this.spawned >= this.level.quota) return;

    const reinforcementPool = [6, 7, 8, 9, 10, 11, 12, 13, 14, 18, 19];
    let spawn =
      spawnIndex !== undefined
        ? this.world.spawns[spawnIndex % this.world.spawns.length]
        : this.world.spawns[reinforcementPool[this.spawned % reinforcementPool.length]];

    if (spawnIndex === undefined) {
      for (let attempt = 0; attempt < reinforcementPool.length; attempt += 1) {
        const poolIndex = reinforcementPool[(this.nextEntityId + attempt * 3 + Math.floor(Math.random() * reinforcementPool.length)) % reinforcementPool.length];
        const candidate = this.world.spawns[poolIndex];
        const distance = Math.hypot(candidate.x - this.player.x, candidate.y - this.player.y);
        const occupied = this.enemies.some((enemy) => Math.hypot(enemy.x - candidate.x, enemy.y - candidate.y) < 1.1);
        if (distance > 4.2 && distance < 16.5 && !occupied) {
          spawn = candidate;
          break;
        }
      }
    }

    const roll = Math.random();
    const kind: EnemyKind =
      forcedKind ??
      (roll < this.level.heavyChance
        ? "heavy"
        : roll < this.level.heavyChance + this.level.rusherChance
          ? "rusher"
          : "rifleman");

    const kindHealth = kind === "heavy" ? 1.85 : kind === "rusher" ? 0.82 : 1;
    const kindSpeed = kind === "heavy" ? 0.72 : kind === "rusher" ? 1.38 : 1;
    const maxHp = Math.round(this.level.health * kindHealth);

    this.enemies.push({
      id: this.nextEntityId++,
      kind,
      x: spawn.x,
      y: spawn.y,
      hp: maxHp,
      maxHp,
      speed: this.level.speed * kindSpeed * (0.9 + Math.random() * 0.2),
      radius: kind === "heavy" ? 0.42 : 0.34,
      state: "alive",
      deathT: 0,
      walkPhase: Math.random() * TAU,
      attackCd: 0.4 + Math.random() * 0.7,
      strafe: Math.random() < 0.5 ? -1 : 1,
      strafeT: 0.8 + Math.random() * 1.8,
      hitFlash: 0,
      muzzleT: 0,
    });
    this.spawned += 1;

    for (let i = 0; i < 8; i += 1) {
      this.particles.push({
        x: spawn.x,
        y: spawn.y,
        z: 0.15 + Math.random() * 0.7,
        vx: (Math.random() - 0.5) * 0.8,
        vy: (Math.random() - 0.5) * 0.8,
        vz: 0.4 + Math.random() * 0.8,
        life: 0.45 + Math.random() * 0.3,
        maxLife: 0.75,
        size: 2 + Math.random() * 3,
        color: "rgba(178, 164, 132, .55)",
        gravity: 1.8,
      });
    }
  }

  // ---------- Main loop and updates ----------

  private frame = (now: number): void => {
    const frameDt = Math.min(0.1, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += frameDt;
    this.fpsTimer += frameDt;
    this.fpsFrames += 1;
    if (this.fpsTimer >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsTimer);
      this.fpsTimer = 0;
      this.fpsFrames = 0;
    }

    if (this.phase === "playing") {
      this.accumulator += frameDt;
      const fixedStep = 1 / 60;
      let steps = 0;
      while (this.accumulator >= fixedStep && steps < 5) {
        this.update(fixedStep);
        this.accumulator -= fixedStep;
        steps += 1;
      }
      if (steps === 5) this.accumulator = 0;
    } else if (this.phase === "menu") {
      this.updateMenu(frameDt);
    }

    this.render();

    this.hudTimer += frameDt;
    if (this.hudTimer >= 0.1) {
      this.emitHud();
      this.hudTimer = 0;
    }
    this.rafId = window.requestAnimationFrame(this.frame);
  };

  private updateMenu(dt: number): void {
    this.menuTime += dt;
    const start = this.world.playerStart;
    this.player.x = start.x + Math.cos(this.menuTime * 0.11) * 0.35;
    this.player.y = start.y + Math.sin(this.menuTime * 0.09) * 0.22;
    this.player.angle = this.world.playerAngle + Math.sin(this.menuTime * 0.16) * 0.24;
    this.player.pitch = Math.sin(this.menuTime * 0.22) * 0.018;
    this.updateParticles(dt);
  }

  private update(dt: number): void {
    if (this.player.dead) {
      this.player.deathT -= dt;
      this.damageFlashT = Math.max(0, this.damageFlashT - dt);
      this.updateParticles(dt);
      this.updateTracers(dt);
      if (this.player.deathT <= 0) this.finishGameOver();
      return;
    }

    this.updatePlayer(dt);
    this.updateSpawning(dt);
    this.updateEnemies(dt);
    this.updateSeparation();
    this.updatePickups(dt);
    this.updateParticles(dt);
    this.updateTracers(dt);
    this.updateDamageArcs(dt);
    this.updateCompletion(dt);

    if (this.messageT > 0) this.messageT -= dt;
    this.damageFlashT = Math.max(0, this.damageFlashT - dt);

    const weapon = WEAPONS[this.weaponId];
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    const firingHeld = this.mouseFiring || this.touchFiring || this.keys.has("Space");
    if (firingHeld && weapon.automatic && this.fireCooldown <= 0) {
      this.tryFire();
    }

    if (this.reloading) {
      this.reloadT -= dt;
      if (!this.reloadSoundStage && this.reloadT < this.reloadDuration * 0.55) {
        this.audio.reloadStage();
        this.reloadSoundStage = true;
      }
      if (this.reloadT <= 0) this.finishReload();
    }

    const adsTarget = this.mouseAds || this.touchAds ? 1 : 0;
    this.adsBlend += (adsTarget - this.adsBlend) * Math.min(1, dt * 13);
    this.recoil = Math.max(0, this.recoil - dt * 6.2);
    this.muzzleT = Math.max(0, this.muzzleT - dt);
  }

  private updatePlayer(dt: number): void {
    let inputX = 0;
    let inputForward = 0;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) inputForward += 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) inputForward -= 1;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) inputX -= 1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) inputX += 1;
    inputX += this.touchMoveVector.x;
    inputForward += this.touchMoveVector.y;

    const magnitude = Math.hypot(inputX, inputForward);
    if (magnitude > 1) {
      inputX /= magnitude;
      inputForward /= magnitude;
    }

    const sprintHeld = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") || this.touchSprint;
    const wantsSprint = sprintHeld && inputForward > 0.15 && this.player.stamina > 1 && this.adsBlend < 0.35;
    const speed = wantsSprint ? 5.25 : this.adsBlend > 0.45 ? 1.9 : 3.35;
    const moving = magnitude > 0.08;

    if (wantsSprint && moving) this.player.stamina = Math.max(0, this.player.stamina - 21 * dt);
    else this.player.stamina = Math.min(100, this.player.stamina + 17 * dt);

    const cos = Math.cos(this.player.angle);
    const sin = Math.sin(this.player.angle);
    const dx = (cos * inputForward + -sin * inputX) * speed * dt;
    const dy = (sin * inputForward + cos * inputX) * speed * dt;

    if (canOccupy(this.world, this.player.x + dx, this.player.y, this.player.radius)) this.player.x += dx;
    if (canOccupy(this.world, this.player.x, this.player.y + dy, this.player.radius)) this.player.y += dy;

    const targetMove = moving ? (wantsSprint ? 1.2 : this.adsBlend > 0.45 ? 0.34 : 0.78) : 0;
    this.moveAmount += (targetMove - this.moveAmount) * Math.min(1, dt * 10);
    if (moving) this.bobTime += dt * (wantsSprint ? 13.5 : this.adsBlend > 0.45 ? 5.2 : 9.2);
  }

  private updateSpawning(dt: number): void {
    if (this.spawned >= this.level.quota) return;
    this.spawnTimer -= dt;
    const aliveCount = this.enemies.filter((enemy) => enemy.state === "alive").length;
    if (this.spawnTimer <= 0 && aliveCount < this.level.maxAlive) {
      this.spawnEnemy();
      this.spawnTimer = this.level.spawnInterval * (0.72 + Math.random() * 0.55);
    }
  }

  private updateEnemies(dt: number): void {
    for (const enemy of this.enemies) {
      enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
      enemy.muzzleT = Math.max(0, enemy.muzzleT - dt);

      if (enemy.state === "dying") {
        enemy.deathT -= dt;
        if (enemy.deathT <= 0) enemy.state = "dead";
        continue;
      }
      if (enemy.state === "dead") continue;

      const dx = this.player.x - enemy.x;
      const dy = this.player.y - enemy.y;
      const distance = Math.max(0.001, Math.hypot(dx, dy));
      const nx = dx / distance;
      const ny = dy / distance;

      enemy.strafeT -= dt;
      if (enemy.strafeT <= 0) {
        enemy.strafe = Math.random() < 0.5 ? -1 : 1;
        enemy.strafeT = 1.1 + Math.random() * 1.9;
      }

      const preferred = enemy.kind === "rusher" ? 1.35 : enemy.kind === "heavy" ? 3.4 : 4.35;
      let moveX = 0;
      let moveY = 0;

      if (distance > preferred + 0.45) {
        moveX += nx;
        moveY += ny;
      } else if (distance < preferred - 0.85) {
        moveX -= nx;
        moveY -= ny;
      }

      if (distance < 10.5) {
        moveX += -ny * enemy.strafe * 0.48;
        moveY += nx * enemy.strafe * 0.48;
      }

      const moveLength = Math.hypot(moveX, moveY);
      if (moveLength > 0.05) {
        moveX /= moveLength;
        moveY /= moveLength;
        const step = enemy.speed * dt;
        const nextX = enemy.x + moveX * step;
        const nextY = enemy.y + moveY * step;
        let moved = false;
        if (canOccupy(this.world, nextX, enemy.y, enemy.radius)) {
          enemy.x = nextX;
          moved = true;
        }
        if (canOccupy(this.world, enemy.x, nextY, enemy.radius)) {
          enemy.y = nextY;
          moved = true;
        }
        if (!moved) {
          const tangentX = -ny * enemy.strafe;
          const tangentY = nx * enemy.strafe;
          if (canOccupy(this.world, enemy.x + tangentX * step, enemy.y + tangentY * step, enemy.radius)) {
            enemy.x += tangentX * step;
            enemy.y += tangentY * step;
            moved = true;
          }
        }
        if (moved) enemy.walkPhase += dt * enemy.speed * 2.7;
      }

      enemy.attackCd -= dt;
      const attackRange = enemy.kind === "rusher" ? 2.15 : enemy.kind === "heavy" ? 8.8 : 7.6;
      if (enemy.attackCd <= 0 && distance < attackRange && this.hasLineOfSight(enemy.x, enemy.y, this.player.x, this.player.y)) {
        this.enemyAttack(enemy, distance);
        enemy.attackCd =
          enemy.kind === "heavy" ? 1.18 + Math.random() * 0.45 : enemy.kind === "rusher" ? 0.68 + Math.random() * 0.28 : 0.82 + Math.random() * 0.55;
      }
    }

    this.enemies = this.enemies.filter((enemy) => enemy.state !== "dead");
  }

  private updateSeparation(): void {
    const alive = this.enemies.filter((enemy) => enemy.state === "alive");
    for (let i = 0; i < alive.length; i += 1) {
      for (let j = i + 1; j < alive.length; j += 1) {
        const a = alive[i];
        const b = alive[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distance = Math.hypot(dx, dy);
        const minimum = a.radius + b.radius + 0.08;
        if (distance > 0.001 && distance < minimum) {
          const push = (minimum - distance) * 0.5;
          const nx = dx / distance;
          const ny = dy / distance;
          if (canOccupy(this.world, a.x - nx * push, a.y - ny * push, a.radius)) {
            a.x -= nx * push;
            a.y -= ny * push;
          }
          if (canOccupy(this.world, b.x + nx * push, b.y + ny * push, b.radius)) {
            b.x += nx * push;
            b.y += ny * push;
          }
        }
      }
    }
  }

  private hasLineOfSight(x1: number, y1: number, x2: number, y2: number): boolean {
    const distance = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.max(2, Math.ceil(distance / 0.24));
    for (let i = 1; i < steps; i += 1) {
      const t = i / steps;
      if (tileAt(this.world, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t) !== 0) return false;
    }
    return true;
  }

  private enemyAttack(enemy: Enemy, distance: number): void {
    enemy.muzzleT = 0.075;
    this.audio.enemyShot(distance);

    const hitChance =
      this.level.accuracy *
      (enemy.kind === "heavy" ? 1.04 : enemy.kind === "rusher" ? 0.9 : 0.98) *
      (this.moveAmount > 0.9 ? 0.72 : 1) *
      (this.adsBlend > 0.5 ? 1.08 : 1) *
      clamp(1.08 - distance / 24, 0.34, 1.04);

    const hit = Math.random() < hitChance;
    const source = this.project(enemy.x, enemy.y, 1.28);
    const fromX = source?.x ?? this.width / 2;
    const fromY = source?.y ?? this.height * 0.42;
    const targetX = hit ? this.width / 2 : this.width / 2 + (Math.random() - 0.5) * 72;
    const targetY = hit ? this.height / 2 : this.height / 2 + (Math.random() - 0.5) * 54;

    this.tracers.push({
      x1: fromX,
      y1: fromY,
      x2: targetX,
      y2: targetY,
      life: 0.09,
      maxLife: 0.09,
      color: "rgba(255, 184, 76, .72)",
      width: 2,
    });

    if (hit) {
      const damage = Math.round(
        this.level.damage *
          (enemy.kind === "heavy" ? 1.45 : enemy.kind === "rusher" ? 0.82 : 1) *
          (0.86 + Math.random() * 0.28),
      );
      this.damagePlayer(damage, Math.atan2(enemy.y - this.player.y, enemy.x - this.player.x));
    }
  }

  private damagePlayer(amount: number, sourceAngle: number): void {
    if (this.player.dead || this.phase !== "playing") return;
    let remaining = amount;
    if (this.player.armor > 0) {
      const absorbed = Math.min(this.player.armor, amount * 0.56);
      this.player.armor = Math.max(0, this.player.armor - absorbed);
      remaining -= absorbed;
    }
    this.player.health = Math.max(0, this.player.health - Math.max(1, Math.round(remaining)));
    this.damageToken += 1;
    this.damageFlashT = 0.55;
    this.damageArcs.push({ angle: sourceAngle, life: 0.72, maxLife: 0.72 });
    this.audio.hurt();

    if (this.player.health <= 0) {
      this.player.dead = true;
      this.player.deathT = 1.45;
      this.clearInput();
    }
    this.emitHud(true);
  }

  private updatePickups(dt: number): void {
    for (const pickup of this.pickups) {
      pickup.bob += dt * 3;
      const distance = Math.hypot(pickup.x - this.player.x, pickup.y - this.player.y);
      if (distance < 0.78) {
        if (pickup.kind === "health") {
          if (this.player.health >= this.player.maxHealth) continue;
          this.player.health = Math.min(this.player.maxHealth, this.player.health + 38);
          this.showMessage("FIELD MED KIT", "+38 HEALTH");
        } else {
          this.ammo.rifle.reserve += 60;
          this.ammo.pistol.reserve += 24;
          this.showMessage("AMMUNITION RESUPPLY", "+60 RIFLE / +24 PISTOL");
        }
        pickup.bob = -999;
        this.audio.uiClick();
        this.emitHud(true);
      }
    }
    this.pickups = this.pickups.filter((pickup) => pickup.bob > -100);
  }

  private updateParticles(dt: number): void {
    for (const particle of this.particles) {
      particle.life -= dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.z += particle.vz * dt;
      particle.vz -= particle.gravity * dt;
      if (particle.z < 0.03) {
        particle.z = 0.03;
        particle.vz *= -0.28;
        particle.vx *= 0.72;
        particle.vy *= 0.72;
      }
    }
    this.particles = this.particles.filter((particle) => particle.life > 0);
  }

  private updateTracers(dt: number): void {
    for (const tracer of this.tracers) tracer.life -= dt;
    this.tracers = this.tracers.filter((tracer) => tracer.life > 0);
  }

  private updateDamageArcs(dt: number): void {
    for (const arc of this.damageArcs) arc.life -= dt;
    this.damageArcs = this.damageArcs.filter((arc) => arc.life > 0);
  }

  private updateCompletion(dt: number): void {
    const aliveCount = this.enemies.filter((enemy) => enemy.state === "alive").length;
    if (this.completionT < 0 && this.kills >= this.level.quota && aliveCount === 0) {
      this.completionBonus = 420 + this.level.id * 160 + Math.round(this.player.health * 4) + Math.round(this.player.armor * 2);
      this.score += this.completionBonus;
      this.best = Math.max(this.best, this.score);
      this.saveBest();
      this.completionT = 1.65;
      this.audio.objective();
      this.showMessage("AREA SECURED", `MISSION BONUS +${this.completionBonus}`);
      this.emitHud(true);
    }

    if (this.completionT >= 0) {
      this.completionT -= dt;
      if (this.completionT <= 0 && this.phase === "playing") {
        if (this.levelIndex >= LEVELS.length - 1) this.finishVictory();
        else {
          this.phase = "levelComplete";
          this.clearInput();
          if (document.pointerLockElement === this.canvas) document.exitPointerLock();
          this.callbacks.onPhase("levelComplete", this.buildResult(false));
        }
      }
    }
  }

  private finishGameOver(): void {
    if (this.phase === "gameOver") return;
    this.phase = "gameOver";
    this.best = Math.max(this.best, this.score);
    this.saveBest();
    this.clearInput();
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.callbacks.onPhase("gameOver", this.buildResult(false));
    this.emitHud(true);
  }

  private finishVictory(): void {
    this.phase = "victory";
    this.best = Math.max(this.best, this.score);
    this.saveBest();
    this.clearInput();
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.callbacks.onPhase("victory", this.buildResult(true));
    this.emitHud(true);
  }

  private buildResult(isVictory: boolean) {
    return {
      phase: this.phase,
      level: this.level.id,
      levelName: this.level.name,
      score: this.score,
      kills: this.kills,
      bonus: this.completionBonus,
      best: this.best,
      isVictory,
    };
  }

  private saveBest(): void {
    try {
      window.localStorage.setItem(BEST_KEY, String(this.best));
    } catch {
      // Storage can be unavailable in private or embedded modes.
    }
  }

  private showMessage(title: string, sub: string): void {
    this.messageTitle = title;
    this.messageSub = sub;
    this.messageToken += 1;
    this.messageT = 2.4;
    this.emitHud(true);
  }

  // ---------- Combat ----------

  private startReload(): void {
    if (this.phase !== "playing" || this.reloading || this.player.dead) return;
    const weapon = WEAPONS[this.weaponId];
    const state = this.ammo[this.weaponId];
    if (state.mag >= weapon.magSize) return;
    if (state.reserve <= 0) {
      this.audio.dry();
      this.showMessage("NO RESERVE AMMUNITION", "FIND AN AMMO SUPPLY");
      return;
    }
    this.reloading = true;
    this.reloadT = weapon.reloadTime;
    this.reloadDuration = weapon.reloadTime;
    this.reloadToken += 1;
    this.reloadSoundStage = false;
    this.audio.reloadStage();
    this.emitHud(true);
  }

  private finishReload(): void {
    const weapon = WEAPONS[this.weaponId];
    const state = this.ammo[this.weaponId];
    const needed = weapon.magSize - state.mag;
    const loaded = Math.min(needed, state.reserve);
    state.mag += loaded;
    state.reserve -= loaded;
    this.reloading = false;
    this.reloadT = 0;
    this.audio.reloadStage();
    this.emitHud(true);
  }

  private tryFire(): void {
    if (this.phase !== "playing" || this.player.dead || this.reloading) return;
    const weapon = WEAPONS[this.weaponId];
    const state = this.ammo[this.weaponId];
    if (this.fireCooldown > 0) return;

    if (state.mag <= 0) {
      this.fireCooldown = 0.22;
      this.audio.dry();
      this.startReload();
      return;
    }

    state.mag -= 1;
    this.fireCooldown = weapon.fireDelay;
    this.recoil = Math.min(1.45, this.recoil + weapon.recoil * 0.74);
    this.muzzleT = 0.055;
    this.shootToken += 1;
    this.audio.shot(this.weaponId);

    const movementSpread = this.moveAmount * weapon.spread * 1.8;
    const spread =
      (this.adsBlend > 0.45 ? weapon.spread * 0.32 : weapon.spread) +
      movementSpread +
      this.recoil * 0.0045;
    const shotAngle = this.player.angle + (Math.random() - 0.5) * spread * 2;
    const wall = this.castRay(shotAngle);
    const hit = this.resolveShot(shotAngle, wall.dist);

    let endX = this.width / 2 + this.focal * Math.tan(angleDelta(shotAngle, this.player.angle));
    let endZ = clamp(0.5 + this.player.pitch * wall.dist, 0.08, 1.72);
    let endY = this.horizon - (endZ - 0.5) * this.focal / wall.dist;

    if (hit) {
      const enemy = hit.enemy;
      this.applyDamage(enemy, weapon.damage * (1 - Math.min(0.3, hit.distance / 75)) * (hit.headshot ? 2.15 : 1), hit.headshot);
      endZ = hit.z;
      endX = this.width / 2 + this.focal * Math.tan(angleDelta(Math.atan2(enemy.y - this.player.y, enemy.x - this.player.x), this.player.angle));
      endY = this.horizon - (hit.z - 0.5) * this.focal / hit.distance;
      this.spawnImpact(enemy.x, enemy.y, hit.z, hit.headshot ? "#c9362e" : "#a9231e", 8);
      if (enemy.state === "dying") this.spawnImpact(enemy.x, enemy.y, 0.75, "#7e1714", 10);
    } else {
      const wallX = this.player.x + Math.cos(shotAngle) * wall.dist;
      const wallY = this.player.y + Math.sin(shotAngle) * wall.dist;
      this.spawnImpact(wallX, wallY, endZ, "rgba(218, 205, 174, .9)", 8);
    }

    this.tracers.push({
      x1: this.muzzleScreen.x || this.width * 0.34,
      y1: this.muzzleScreen.y || this.height * 0.72,
      x2: endX,
      y2: endY,
      life: 0.065,
      maxLife: 0.065,
      color: "rgba(255, 236, 174, .9)",
      width: this.quality === "performance" ? 1.6 : 2.2,
    });

    this.emitHud(true);
  }

  private resolveShot(angle: number, wallDistance: number): ShotHit | null {
    const rayX = Math.cos(angle);
    const rayY = Math.sin(angle);
    let best: ShotHit | null = null;

    for (const enemy of this.enemies) {
      if (enemy.state !== "alive") continue;
      const dx = enemy.x - this.player.x;
      const dy = enemy.y - this.player.y;
      const along = dx * rayX + dy * rayY;
      if (along < 0.15 || along > wallDistance) continue;
      const perpendicular = Math.abs(dx * rayY - dy * rayX);
      const aimZ = 0.5 + this.player.pitch * along;

      let headshot = false;
      let hitZ = 1.05;
      if (aimZ >= 1.42 && aimZ <= 1.78 && perpendicular < enemy.radius * 0.72) {
        headshot = true;
        hitZ = 1.58;
      } else if (aimZ >= 0.22 && aimZ < 1.46 && perpendicular < enemy.radius + 0.17) {
        hitZ = clamp(aimZ, 0.42, 1.32);
      } else {
        continue;
      }

      if (!best || along < best.distance) {
        best = { enemy, distance: along, headshot, z: hitZ };
      }
    }
    return best;
  }

  private applyDamage(enemy: Enemy, damage: number, headshot: boolean): void {
    if (enemy.state !== "alive") return;
    enemy.hp -= damage;
    enemy.hitFlash = 0.13;
    this.hitToken += 1;
    this.hitKill = enemy.hp <= 0;
    this.audio.hit(headshot);

    if (enemy.hp <= 0) {
      enemy.state = "dying";
      enemy.deathT = 0.68;
      enemy.hitFlash = 0.22;
      this.kills += 1;
      const killScore = enemy.kind === "heavy" ? 250 : enemy.kind === "rusher" ? 150 : 100;
      this.score += killScore + (headshot ? 50 : 0);
      this.best = Math.max(this.best, this.score);
      this.audio.kill();

      const dropRoll = Math.random();
      if (enemy.kind === "heavy" || dropRoll < 0.24) {
        this.pickups.push({
          x: enemy.x,
          y: enemy.y,
          kind: dropRoll < 0.48 ? "health" : "ammo",
          bob: Math.random() * TAU,
        });
      }
      this.saveBest();
    }
  }

  private spawnImpact(x: number, y: number, z: number, color: string, count: number): void {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * TAU;
      const speed = 0.6 + Math.random() * 2.4;
      this.particles.push({
        x,
        y,
        z,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        vz: 0.4 + Math.random() * 2.2,
        life: 0.28 + Math.random() * 0.42,
        maxLife: 0.7,
        size: 1.4 + Math.random() * 2.8,
        color,
        gravity: 7.5,
      });
    }
  }

  private castRay(angle: number): RayHit {
    const rayX = Math.cos(angle);
    const rayY = Math.sin(angle);
    let mapX = Math.floor(this.player.x);
    let mapY = Math.floor(this.player.y);
    const deltaX = Math.abs(1 / (Math.abs(rayX) < 1e-9 ? 1e-9 : rayX));
    const deltaY = Math.abs(1 / (Math.abs(rayY) < 1e-9 ? 1e-9 : rayY));

    let stepX: number;
    let stepY: number;
    let sideX: number;
    let sideY: number;

    if (rayX < 0) {
      stepX = -1;
      sideX = (this.player.x - mapX) * deltaX;
    } else {
      stepX = 1;
      sideX = (mapX + 1 - this.player.x) * deltaX;
    }
    if (rayY < 0) {
      stepY = -1;
      sideY = (this.player.y - mapY) * deltaY;
    } else {
      stepY = 1;
      sideY = (mapY + 1 - this.player.y) * deltaY;
    }

    let side = 0;
    let tile = 1;
    let distance = 0;

    for (let i = 0; i < 64; i += 1) {
      if (sideX < sideY) {
        distance = sideX;
        sideX += deltaX;
        mapX += stepX;
        side = 0;
      } else {
        distance = sideY;
        sideY += deltaY;
        mapY += stepY;
        side = 1;
      }
      if (mapX < 0 || mapY < 0 || mapX >= this.world.width || mapY >= this.world.height) {
        tile = 1;
        distance = Math.min(distance, 28);
        break;
      }
      tile = this.world.grid[mapY * this.world.width + mapX];
      if (tile > 0) break;
    }

    const wallX = side === 0 ? this.player.y + distance * rayY : this.player.x + distance * rayX;
    return {
      dist: Math.max(0.05, distance),
      tile,
      side,
      wallX: wallX - Math.floor(wallX),
    };
  }

  // ---------- Rendering ----------

  private currentFov(): number {
    const aspect = this.width / Math.max(1, this.height);
    const hipVertical = (64 * Math.PI) / 180;
    const adsVertical = (43 * Math.PI) / 180;
    const hip = clamp(2 * Math.atan(Math.tan(hipVertical / 2) * aspect), (48 * Math.PI) / 180, (84 * Math.PI) / 180);
    const aim = clamp(2 * Math.atan(Math.tan(adsVertical / 2) * aspect), (34 * Math.PI) / 180, (54 * Math.PI) / 180);
    return hip + (aim - hip) * this.adsBlend;
  }

  private project(x: number, y: number, z: number): Projection | null {
    const dx = x - this.player.x;
    const dy = y - this.player.y;
    const cos = Math.cos(this.player.angle);
    const sin = Math.sin(this.player.angle);
    const depth = dx * cos + dy * sin;
    if (depth <= 0.08) return null;
    const side = dx * -sin + dy * cos;
    return {
      x: this.width / 2 + (side / depth) * this.focal,
      y: this.horizon - ((z - 0.5) * this.focal) / depth,
      depth,
    };
  }

  private render(): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    if (w < 2 || h < 2) return;

    const fov = this.currentFov();
    this.focal = w / 2 / Math.tan(fov / 2);
    this.horizon = Math.round(h * 0.5 + this.player.pitch * h);

    this.renderSkyAndFloor(ctx, w, h);
    this.renderWalls(ctx, w);
    this.renderWorldSprites(ctx);
    this.renderParticles(ctx);
    this.renderTracers(ctx);
    this.renderDamageArcs(ctx);

    if (this.phase !== "menu") {
      const reloadProgress = this.reloading ? 1 - this.reloadT / this.reloadDuration : null;
      this.muzzleScreen = drawViewWeapon(ctx, {
        weapon: this.weaponId,
        w,
        h,
        time: this.elapsed,
        moveAmount: this.moveAmount,
        recoil: this.recoil,
        adsBlend: this.adsBlend,
        reloadProgress,
        muzzle: this.muzzleT,
      });
    }

    this.renderPost(ctx, w, h);
  }

  private renderSkyAndFloor(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const sky = ctx.createLinearGradient(0, 0, 0, Math.max(1, this.horizon));
    sky.addColorStop(0, this.level.skyTop);
    sky.addColorStop(1, this.level.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, Math.max(1, this.horizon + 1));

    const glow = ctx.createRadialGradient(w * 0.72, this.horizon * 0.28, 4, w * 0.72, this.horizon * 0.28, w * 0.34);
    glow.addColorStop(0, "rgba(255, 226, 168, .34)");
    glow.addColorStop(1, "rgba(255, 226, 168, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, Math.max(1, this.horizon));

    // Distant skyline parallax.
    ctx.save();
    const offset = ((this.player.angle - this.world.playerAngle) * this.focal * 0.18) % 96;
    ctx.fillStyle = "rgba(34, 40, 39, .34)";
    for (let i = -1; i < Math.ceil(w / 72) + 2; i += 1) {
      const baseX = i * 72 - offset;
      const buildingH = 24 + ((i * 37 + 91) % 46);
      ctx.fillRect(baseX, this.horizon - buildingH, 46 + ((i * 13) % 22), buildingH);
      ctx.fillStyle = "rgba(230, 205, 145, .16)";
      for (let wy = this.horizon - buildingH + 8; wy < this.horizon - 6; wy += 12) {
        ctx.fillRect(baseX + 8, wy, 4, 5);
        ctx.fillRect(baseX + 24, wy, 4, 5);
      }
      ctx.fillStyle = "rgba(34, 40, 39, .34)";
    }
    ctx.restore();

    const floor = ctx.createLinearGradient(0, this.horizon, 0, h);
    floor.addColorStop(0, "#777264");
    floor.addColorStop(0.28, "#55534a");
    floor.addColorStop(1, "#252824");
    ctx.fillStyle = floor;
    ctx.fillRect(0, this.horizon, w, h - this.horizon);

    if (this.floorPattern) {
      ctx.save();
      ctx.globalAlpha = this.quality === "performance" ? 0.12 : 0.18;
      ctx.fillStyle = this.floorPattern;
      ctx.fillRect(0, this.horizon, w, h - this.horizon);
      ctx.restore();
    }

    this.drawWorldLine({ x: 16, y: 1.4 }, { x: 16, y: 18.7 }, "rgba(214, 184, 83, .22)", 0.09);
    for (let y = 2.1; y < 18.2; y += 2.35) {
      this.drawWorldLine({ x: 16, y }, { x: 16, y: y + 1.05 }, "rgba(226, 196, 91, .34)", 0.075);
    }
    this.drawWorldLine({ x: 12.7, y: 1.2 }, { x: 12.7, y: 18.8 }, "rgba(18, 22, 20, .18)", 0.22);
    this.drawWorldLine({ x: 19.3, y: 1.2 }, { x: 19.3, y: 18.8 }, "rgba(18, 22, 20, .18)", 0.22);
  }

  private drawWorldLine(a: { x: number; y: number }, b: { x: number; y: number }, color: string, widthWorld: number): void {
    const p1 = this.project(a.x, a.y, 0.025);
    const p2 = this.project(b.x, b.y, 0.025);
    if (!p1 || !p2) return;
    ctxLine(this.ctx, p1.x, p1.y, p2.x, p2.y, color, Math.max(1, (widthWorld * this.focal) / ((p1.depth + p2.depth) / 2)));
  }

  private renderWalls(ctx: CanvasRenderingContext2D, w: number): void {
    for (let i = 0; i < this.rayCount; i += 1) {
      const screenX = (i + 0.5) * this.columnWidth;
      const rayAngle = this.player.angle + Math.atan((screenX - w / 2) / this.focal);
      const hit = this.castRay(rayAngle);
      const corrected = Math.max(0.08, hit.dist * Math.cos(angleDelta(rayAngle, this.player.angle)));
      this.depthBuffer[i] = corrected;

      const lineHeight = this.focal / corrected;
      const x = i * this.columnWidth;
      const top = this.horizon - lineHeight / 2;
      const texture = this.textures.walls[clamp(hit.tile - 1, 0, this.textures.walls.length - 1)];

      let textureX = Math.floor(hit.wallX * 64) & 63;
      if ((hit.side === 0 && Math.cos(rayAngle) > 0) || (hit.side === 1 && Math.sin(rayAngle) < 0)) {
        textureX = 63 - textureX;
      }

      ctx.drawImage(texture, textureX, 0, 1, 64, x, top, this.columnWidth + 1.1, lineHeight);

      const fogAlpha = clamp((corrected - 3.1) / 21, 0, 0.8) * 0.84 + (hit.side === 1 ? 0.045 : 0);
      if (fogAlpha > 0.01) {
        ctx.fillStyle = `rgba(7, 10, 12, ${fogAlpha})`;
        ctx.fillRect(x, top, this.columnWidth + 1.1, lineHeight);
      }

      if (corrected < 2.2) {
        ctx.fillStyle = `rgba(255, 238, 200, ${(2.2 - corrected) * 0.025})`;
        ctx.fillRect(x, top, this.columnWidth + 1.1, lineHeight);
      }
    }
  }

  private renderWorldSprites(ctx: CanvasRenderingContext2D): void {
    type RenderItem = { depth: number; render: () => void };
    const items: RenderItem[] = [];

    for (const pickup of this.pickups) {
      const depth = Math.hypot(pickup.x - this.player.x, pickup.y - this.player.y);
      items.push({ depth, render: () => this.drawPickup(ctx, pickup) });
    }
    for (const enemy of this.enemies) {
      const depth = Math.hypot(enemy.x - this.player.x, enemy.y - this.player.y);
      items.push({ depth, render: () => this.drawEnemy(ctx, enemy) });
    }

    items.sort((a, b) => b.depth - a.depth);
    for (const item of items) item.render();
  }

  private columnVisible(screenX: number, width: number, depth: number): Path2D | null {
    const clip = new Path2D();
    const i0 = Math.max(0, Math.floor((screenX - width / 2) / this.columnWidth) - 1);
    const i1 = Math.min(this.rayCount - 1, Math.ceil((screenX + width / 2) / this.columnWidth) + 1);
    let visible = false;
    for (let i = i0; i <= i1; i += 1) {
      const x = i * this.columnWidth;
      const centerX = x + this.columnWidth / 2;
      if (centerX < screenX - width / 2 - 2 || centerX > screenX + width / 2 + 2) continue;
      if (depth < this.depthBuffer[i] + 0.16) {
        clip.rect(x, -this.height, this.columnWidth + 1.2, this.height * 3);
        visible = true;
      }
    }
    return visible ? clip : null;
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, enemy: Enemy): void {
    const projected = this.project(enemy.x, enemy.y, 0);
    if (!projected) return;
    const spriteHeight = (1.78 * this.focal) / projected.depth;
    const spriteWidth = spriteHeight * 0.42 * (enemy.kind === "heavy" ? 1.22 : enemy.kind === "rusher" ? 0.94 : 1);
    const clip = this.columnVisible(projected.x, spriteWidth, projected.depth);
    if (!clip) return;

    ctx.save();
    ctx.clip(clip);

    if (enemy.state === "dying") {
      const fall = clamp(1 - enemy.deathT / 0.68, 0, 1);
      ctx.save();
      ctx.translate(projected.x, projected.y);
      ctx.rotate(fall * 1.42 * (enemy.id % 2 === 0 ? 1 : -1));
      ctx.translate(-projected.x, -projected.y);
      ctx.globalAlpha = clamp(enemy.deathT / 0.28, 0.15, 1);
      drawSoldier(ctx, projected.x, projected.y, spriteHeight, {
        kind: enemy.kind,
        walkPhase: enemy.walkPhase,
        hitFlash: enemy.hitFlash,
        muzzleT: enemy.muzzleT,
        isDying: true,
      });
      ctx.restore();
    } else {
      drawSoldier(ctx, projected.x, projected.y, spriteHeight, {
        kind: enemy.kind,
        walkPhase: enemy.walkPhase,
        hitFlash: enemy.hitFlash,
        muzzleT: enemy.muzzleT,
      });

      if (enemy.hp < enemy.maxHp) {
        const barWidth = Math.max(28, spriteWidth * 0.95);
        const barHeight = Math.max(4, spriteHeight * 0.025);
        const x = projected.x - barWidth / 2;
        const y = projected.y - spriteHeight - Math.max(8, spriteHeight * 0.07);
        ctx.fillStyle = "rgba(5, 8, 7, .72)";
        ctx.fillRect(x - 1, y - 1, barWidth + 2, barHeight + 2);
        ctx.fillStyle = enemy.hp / enemy.maxHp > 0.38 ? "#7ed957" : "#e05243";
        ctx.fillRect(x, y, barWidth * clamp(enemy.hp / enemy.maxHp, 0, 1), barHeight);
      }
    }
    ctx.restore();
  }

  private drawPickup(ctx: CanvasRenderingContext2D, pickup: Pickup): void {
    const z = 0.28 + Math.sin(pickup.bob) * 0.08;
    const projected = this.project(pickup.x, pickup.y, z);
    if (!projected) return;
    const size = (0.48 * this.focal) / projected.depth;
    const clip = this.columnVisible(projected.x, size * 1.25, projected.depth);
    if (!clip) return;

    ctx.save();
    ctx.clip(clip);
    ctx.translate(projected.x, projected.y);
    const pulse = 0.72 + Math.sin(pickup.bob * 1.7) * 0.18;
    ctx.fillStyle = pickup.kind === "health" ? `rgba(255, 72, 61, ${0.2 * pulse})` : `rgba(224, 181, 74, ${0.2 * pulse})`;
    ctx.beginPath();
    ctx.arc(0, -size * 0.35, size * 0.72, 0, TAU);
    ctx.fill();

    if (pickup.kind === "health") {
      ctx.fillStyle = "#e8e4d8";
      ctx.fillRect(-size * 0.42, -size * 0.72, size * 0.84, size * 0.72);
      ctx.fillStyle = "#c9362e";
      ctx.fillRect(-size * 0.09, -size * 0.58, size * 0.18, size * 0.44);
      ctx.fillRect(-size * 0.24, -size * 0.45, size * 0.48, size * 0.18);
    } else {
      ctx.fillStyle = "#59634b";
      ctx.fillRect(-size * 0.48, -size * 0.55, size * 0.96, size * 0.58);
      ctx.strokeStyle = "#20281f";
      ctx.lineWidth = Math.max(1, size * 0.06);
      ctx.strokeRect(-size * 0.48, -size * 0.55, size * 0.96, size * 0.58);
      ctx.fillStyle = "#d6b45b";
      for (let i = -1; i <= 1; i += 1) ctx.fillRect(i * size * 0.2 - size * 0.04, -size * 0.43, size * 0.08, size * 0.34);
    }
    ctx.restore();
  }

  private renderParticles(ctx: CanvasRenderingContext2D): void {
    for (const particle of this.particles) {
      const projected = this.project(particle.x, particle.y, particle.z);
      if (!projected) continue;
      const alpha = clamp(particle.life / particle.maxLife, 0, 1);
      const size = clamp((particle.size * this.focal) / projected.depth * 0.018, 1, 5.5);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = particle.color;
      ctx.beginPath();
      ctx.arc(projected.x, projected.y, size, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private renderTracers(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.lineCap = "round";
    for (const tracer of this.tracers) {
      const alpha = clamp(tracer.life / tracer.maxLife, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = tracer.color;
      ctx.lineWidth = tracer.width;
      ctx.beginPath();
      ctx.moveTo(tracer.x1, tracer.y1);
      ctx.lineTo(tracer.x2, tracer.y2);
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  private renderDamageArcs(ctx: CanvasRenderingContext2D): void {
    if (this.damageArcs.length === 0) return;
    const radius = Math.min(this.width, this.height) * 0.23;
    ctx.save();
    ctx.lineCap = "round";
    for (const arc of this.damageArcs) {
      const alpha = clamp(arc.life / arc.maxLife, 0, 1);
      const relative = angleDelta(arc.angle, this.player.angle);
      ctx.strokeStyle = `rgba(224, 54, 42, ${alpha * 0.78})`;
      ctx.lineWidth = Math.max(5, this.width / 180);
      ctx.beginPath();
      ctx.arc(this.width / 2, this.height / 2, radius, -Math.PI / 2 + relative - 0.34, -Math.PI / 2 + relative + 0.34);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderPost(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    if (this.vignetteGradient) {
      ctx.fillStyle = this.vignetteGradient;
      ctx.fillRect(0, 0, w, h);
    }

    if (this.damageFlashT > 0) {
      const damageGradient = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.18, w / 2, h / 2, Math.max(w, h) * 0.7);
      damageGradient.addColorStop(0, "rgba(190,20,14,0)");
      damageGradient.addColorStop(1, `rgba(190,20,14,${0.42 * clamp(this.damageFlashT / 0.55, 0, 1)})`);
      ctx.fillStyle = damageGradient;
      ctx.fillRect(0, 0, w, h);
    }

    if (this.player.health < 32 && !this.player.dead) {
      const pulse = 0.12 + Math.sin(this.elapsed * 6) * 0.05;
      const lowHealth = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.68);
      lowHealth.addColorStop(0, "rgba(150,0,0,0)");
      lowHealth.addColorStop(1, `rgba(150,0,0,${pulse})`);
      ctx.fillStyle = lowHealth;
      ctx.fillRect(0, 0, w, h);
    }

    if (this.player.dead) {
      ctx.fillStyle = `rgba(54, 4, 3, ${clamp(1 - this.player.deathT / 1.45, 0, 0.58)})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  // ---------- HUD state ----------

  private snapshot(): HudSnapshot {
    const ammo = this.ammo[this.weaponId];
    const weapon = WEAPONS[this.weaponId];
    return {
      phase: this.phase,
      level: this.level.id,
      levelName: this.level.name,
      location: this.level.location,
      score: this.score,
      best: this.best,
      kills: this.kills,
      quota: this.level.quota,
      remaining: Math.max(0, this.level.quota - this.kills),
      alive: this.enemies.filter((enemy) => enemy.state === "alive").length,
      health: Math.ceil(this.player.health),
      maxHealth: this.player.maxHealth,
      armor: Math.round(this.player.armor),
      stamina: Math.round(this.player.stamina),
      weaponId: this.weaponId,
      weaponName: weapon.name,
      mag: ammo.mag,
      magSize: weapon.magSize,
      reserve: ammo.reserve,
      reloading: this.reloading,
      reloadToken: this.reloadToken,
      reloadDuration: this.reloadDuration,
      ads: this.adsBlend > 0.55,
      sprinting: this.moveAmount > 1,
      heading: Math.round((((this.player.angle * 180) / Math.PI + 90) % 360 + 360) % 360),
      fps: this.fps,
      quality: this.quality,
      muted: this.audio.muted,
      hitToken: this.hitToken,
      hitKill: this.hitKill,
      damageToken: this.damageToken,
      messageToken: this.messageToken,
      messageTitle: this.messageTitle,
      messageSub: this.messageSub,
      shootToken: this.shootToken,
    };
  }

  private emitHud(force = false): void {
    const snapshot = this.snapshot();
    const key = JSON.stringify(snapshot);
    if (force || key !== this.lastHudKey) {
      this.lastHudKey = key;
      this.callbacks.onHud(snapshot);
    }
  }
}

function ctxLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width: number,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}
