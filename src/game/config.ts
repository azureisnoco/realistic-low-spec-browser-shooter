import type { LevelDef, Vec2, WeaponDef, WeaponId } from "./types";

export const WORLD_WIDTH = 32;
export const WORLD_HEIGHT = 20;

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  rifle: {
    id: "rifle",
    name: "M4A1 TACTICAL",
    shortName: "M4A1",
    magSize: 30,
    startReserve: 120,
    damage: 34,
    fireDelay: 0.105,
    reloadTime: 1.65,
    spread: 0.018,
    automatic: true,
    recoil: 1,
    range: 28,
  },
  pistol: {
    id: "pistol",
    name: "M9 SERVICE",
    shortName: "M9",
    magSize: 12,
    startReserve: 72,
    damage: 42,
    fireDelay: 0.22,
    reloadTime: 1.15,
    spread: 0.011,
    automatic: false,
    recoil: 0.72,
    range: 20,
  },
};

export const LEVELS: LevelDef[] = [
  {
    id: 1,
    code: "OP 01",
    name: "FIRST LIGHT",
    location: "HARBOR DISTRICT",
    brief:
      "Hostile infantry is holding the old customs court. Use the concrete barriers, eliminate the patrol, and secure the extraction lane.",
    quota: 8,
    maxAlive: 3,
    spawnInterval: 2.35,
    speed: 1.18,
    health: 62,
    damage: 7,
    accuracy: 0.48,
    heavyChance: 0,
    rusherChance: 0.18,
    fog: "rgba(18, 22, 20, 0.82)",
    skyTop: "#8b9a91",
    skyBottom: "#d2c4a4",
    ambient: "#c8b98f",
  },
  {
    id: 2,
    code: "OP 02",
    name: "STREET SWEEP",
    location: "OLD QUARTER",
    brief:
      "Reinforcements are moving through the market. Push from cover to cover. Expect faster riflemen and close-range rushers.",
    quota: 12,
    maxAlive: 4,
    spawnInterval: 1.9,
    speed: 1.32,
    health: 72,
    damage: 9,
    accuracy: 0.55,
    heavyChance: 0.08,
    rusherChance: 0.24,
    fog: "rgba(20, 22, 21, 0.84)",
    skyTop: "#7d8b88",
    skyBottom: "#c9b792",
    ambient: "#bda978",
  },
  {
    id: 3,
    code: "OP 03",
    name: "IRON MARKET",
    location: "CENTRAL SOUK",
    brief:
      "Armored hostiles have fortified the market. Aim high for headshots, reload behind cover, and watch both flanks.",
    quota: 16,
    maxAlive: 5,
    spawnInterval: 1.55,
    speed: 1.43,
    health: 86,
    damage: 11,
    accuracy: 0.62,
    heavyChance: 0.2,
    rusherChance: 0.28,
    fog: "rgba(19, 21, 24, 0.87)",
    skyTop: "#66747c",
    skyBottom: "#b6a584",
    ambient: "#a99568",
  },
  {
    id: 4,
    code: "OP 04",
    name: "NIGHT CROSSING",
    location: "RAIL YARD",
    brief:
      "The enemy is deploying heavy gunners near the rail crossing. Keep moving, use containers for cover, and clear the landing zone.",
    quota: 21,
    maxAlive: 6,
    spawnInterval: 1.25,
    speed: 1.55,
    health: 102,
    damage: 13,
    accuracy: 0.69,
    heavyChance: 0.3,
    rusherChance: 0.32,
    fog: "rgba(10, 14, 20, 0.91)",
    skyTop: "#263447",
    skyBottom: "#6f716b",
    ambient: "#7f93a5",
  },
  {
    id: 5,
    code: "OP 05",
    name: "LAST STRONGHOLD",
    location: "COMMAND COMPOUND",
    brief:
      "Final assault. The compound commander's guard is dug in with heavy armor and no retreat. Finish the operation.",
    quota: 27,
    maxAlive: 7,
    spawnInterval: 0.98,
    speed: 1.68,
    health: 122,
    damage: 15,
    accuracy: 0.76,
    heavyChance: 0.42,
    rusherChance: 0.36,
    fog: "rgba(12, 15, 17, 0.93)",
    skyTop: "#3e4648",
    skyBottom: "#9e8060",
    ambient: "#c08a58",
  },
];

export interface WorldData {
  width: number;
  height: number;
  grid: Uint8Array;
  spawns: Vec2[];
  playerStart: Vec2;
  playerAngle: number;
}

export function createWorld(): WorldData {
  const width = WORLD_WIDTH;
  const height = WORLD_HEIGHT;
  const grid = new Uint8Array(width * height);

  const setTile = (x: number, y: number, tile: number) => {
    if (x >= 0 && y >= 0 && x < width && y < height) {
      grid[y * width + x] = tile;
    }
  };

  const rect = (x: number, y: number, w: number, h: number, tile: number) => {
    for (let yy = y; yy < y + h; yy += 1) {
      for (let xx = x; xx < x + w; xx += 1) {
        setTile(xx, yy, tile);
      }
    }
  };

  // Perimeter walls.
  rect(0, 0, width, 1, 1);
  rect(0, height - 1, width, 1, 1);
  rect(0, 0, 1, height, 1);
  rect(width - 1, 0, 1, height, 1);

  // Left courtyard building with a doorway.
  rect(3, 3, 5, 1, 2);
  rect(3, 3, 1, 5, 2);
  rect(7, 3, 1, 5, 2);
  rect(3, 7, 2, 1, 2);
  rect(6, 7, 2, 1, 2);

  // Right courtyard building with a doorway.
  rect(24, 3, 5, 1, 2);
  rect(24, 3, 1, 5, 2);
  rect(28, 3, 1, 5, 2);
  rect(24, 7, 2, 1, 2);
  rect(27, 7, 2, 1, 2);

  // Central concrete spine and market cover.
  rect(15, 2, 2, 5, 1);
  rect(14, 8, 4, 1, 3);
  rect(10, 10, 4, 1, 4);
  rect(18, 10, 4, 1, 4);
  rect(6, 12, 3, 1, 3);
  rect(23, 12, 3, 1, 3);
  rect(10, 15, 2, 1, 4);
  rect(20, 15, 2, 1, 4);
  rect(9, 6, 1, 2, 4);
  rect(22, 6, 1, 2, 4);
  rect(15, 13, 2, 1, 3);
  rect(2, 14, 2, 1, 4);
  rect(28, 14, 2, 1, 4);

  const spawns: Vec2[] = [
    { x: 2.5, y: 2.5 },
    { x: 8.5, y: 2.5 },
    { x: 12.5, y: 2.5 },
    { x: 19.5, y: 2.5 },
    { x: 23.5, y: 2.5 },
    { x: 29.5, y: 2.5 },
    { x: 2.5, y: 9.5 },
    { x: 29.5, y: 9.5 },
    { x: 5.5, y: 17.5 },
    { x: 26.5, y: 17.5 },
    { x: 11.5, y: 8.5 },
    { x: 20.5, y: 8.5 },
    { x: 16.5, y: 11.5 },
    { x: 9.5, y: 15.5 },
    { x: 22.5, y: 15.5 },
    { x: 16.5, y: 5.5 },
    { x: 2.5, y: 17.5 },
    { x: 29.5, y: 17.5 },
    { x: 13.2, y: 12.4 },
    { x: 18.8, y: 12.4 },
  ];

  return {
    width,
    height,
    grid,
    spawns,
    playerStart: { x: 16, y: 18.1 },
    playerAngle: -Math.PI / 2,
  };
}

export function tileAt(world: WorldData, x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  if (ix < 0 || iy < 0 || ix >= world.width || iy >= world.height) return 1;
  return world.grid[iy * world.width + ix];
}

export function canOccupy(world: WorldData, x: number, y: number, radius: number): boolean {
  const minX = Math.floor(x - radius);
  const maxX = Math.floor(x + radius);
  const minY = Math.floor(y - radius);
  const maxY = Math.floor(y + radius);
  for (let yy = minY; yy <= maxY; yy += 1) {
    for (let xx = minX; xx <= maxX; xx += 1) {
      if (xx < 0 || yy < 0 || xx >= world.width || yy >= world.height) return false;
      if (world.grid[yy * world.width + xx] !== 0) return false;
    }
  }
  return true;
}

export function formatScore(value: number): string {
  return value.toLocaleString("en-US", { maximumFractionDigits: 0 });
}
