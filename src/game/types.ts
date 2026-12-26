export type Phase =
  | "menu"
  | "briefing"
  | "playing"
  | "paused"
  | "levelComplete"
  | "gameOver"
  | "victory";

export type Quality = "performance" | "balanced" | "high";
export type WeaponId = "rifle" | "pistol";
export type EnemyKind = "rifleman" | "rusher" | "heavy";

export interface Vec2 {
  x: number;
  y: number;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  shortName: string;
  magSize: number;
  startReserve: number;
  damage: number;
  fireDelay: number;
  reloadTime: number;
  spread: number;
  automatic: boolean;
  recoil: number;
  range: number;
}

export interface LevelDef {
  id: number;
  code: string;
  name: string;
  location: string;
  brief: string;
  quota: number;
  maxAlive: number;
  spawnInterval: number;
  speed: number;
  health: number;
  damage: number;
  accuracy: number;
  heavyChance: number;
  rusherChance: number;
  fog: string;
  skyTop: string;
  skyBottom: string;
  ambient: string;
}

export interface HudSnapshot {
  phase: Phase;
  level: number;
  levelName: string;
  location: string;
  score: number;
  best: number;
  kills: number;
  quota: number;
  remaining: number;
  alive: number;
  health: number;
  maxHealth: number;
  armor: number;
  stamina: number;
  weaponId: WeaponId;
  weaponName: string;
  mag: number;
  magSize: number;
  reserve: number;
  reloading: boolean;
  reloadToken: number;
  reloadDuration: number;
  ads: boolean;
  sprinting: boolean;
  heading: number;
  fps: number;
  quality: Quality;
  muted: boolean;
  hitToken: number;
  hitKill: boolean;
  damageToken: number;
  messageToken: number;
  messageTitle: string;
  messageSub: string;
  shootToken: number;
}

export interface PhaseResult {
  phase: Phase;
  level: number;
  levelName: string;
  score: number;
  kills: number;
  bonus: number;
  best: number;
  isVictory?: boolean;
}

export interface EngineCallbacks {
  onHud: (hud: HudSnapshot) => void;
  onPhase: (phase: Phase, result?: PhaseResult) => void;
}
