export interface TextureSet {
  walls: HTMLCanvasElement[];
  floor: HTMLCanvasElement;
}

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas context is unavailable");
  return [canvas, ctx];
}

function seededRandom(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function addNoise(ctx: CanvasRenderingContext2D, size: number, count: number, seed: number, alpha = 0.16): void {
  const rand = seededRandom(seed);
  for (let i = 0; i < count; i += 1) {
    const light = rand() > 0.52;
    ctx.fillStyle = light ? `rgba(255,248,226,${alpha * rand()})` : `rgba(12,15,14,${alpha * rand()})`;
    const s = 1 + Math.floor(rand() * 2);
    ctx.fillRect(Math.floor(rand() * size), Math.floor(rand() * size), s, s);
  }
}

function concreteTexture(): HTMLCanvasElement {
  const [canvas, ctx] = createCanvas(64);
  const grad = ctx.createLinearGradient(0, 0, 64, 64);
  grad.addColorStop(0, "#9a9588");
  grad.addColorStop(0.55, "#827d71");
  grad.addColorStop(1, "#6f6b62");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  addNoise(ctx, 64, 720, 11, 0.2);

  ctx.strokeStyle = "rgba(30,29,26,.34)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(10, 18);
  ctx.lineTo(6, 31);
  ctx.lineTo(13, 47);
  ctx.lineTo(11, 64);
  ctx.moveTo(43, 3);
  ctx.lineTo(39, 19);
  ctx.lineTo(45, 34);
  ctx.lineTo(42, 58);
  ctx.stroke();

  const stain = ctx.createRadialGradient(20, 50, 2, 20, 50, 24);
  stain.addColorStop(0, "rgba(34,31,25,.28)");
  stain.addColorStop(1, "rgba(34,31,25,0)");
  ctx.fillStyle = stain;
  ctx.fillRect(0, 24, 64, 40);

  ctx.fillStyle = "rgba(255,255,255,.08)";
  ctx.fillRect(0, 0, 64, 2);
  ctx.fillStyle = "rgba(0,0,0,.22)";
  ctx.fillRect(0, 62, 64, 2);
  return canvas;
}

function brickTexture(): HTMLCanvasElement {
  const [canvas, ctx] = createCanvas(64);
  ctx.fillStyle = "#655d52";
  ctx.fillRect(0, 0, 64, 64);
  const rand = seededRandom(29);
  const brickH = 11;
  const brickW = 27;
  for (let row = 0; row < 7; row += 1) {
    const y = row * brickH;
    const offset = row % 2 ? -brickW / 2 : 0;
    for (let x = offset; x < 64; x += brickW) {
      const r = 112 + Math.floor(rand() * 34);
      const g = 67 + Math.floor(rand() * 24);
      const b = 48 + Math.floor(rand() * 18);
      const grad = ctx.createLinearGradient(x, y, x, y + brickH);
      grad.addColorStop(0, `rgb(${r + 18},${g + 12},${b + 8})`);
      grad.addColorStop(1, `rgb(${r - 8},${g - 5},${b - 4})`);
      ctx.fillStyle = grad;
      ctx.fillRect(x + 1, y + 1, brickW - 2, brickH - 2);
      ctx.fillStyle = "rgba(255,220,180,.08)";
      ctx.fillRect(x + 2, y + 2, brickW - 4, 1);
      ctx.fillStyle = "rgba(20,12,9,.16)";
      ctx.fillRect(x + 1, y + brickH - 2, brickW - 2, 1);
    }
  }
  addNoise(ctx, 64, 420, 31, 0.13);
  return canvas;
}

function containerTexture(): HTMLCanvasElement {
  const [canvas, ctx] = createCanvas(64);
  const grad = ctx.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, "#667164");
  grad.addColorStop(0.5, "#4f5c52");
  grad.addColorStop(1, "#38443d");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  for (let x = 0; x < 64; x += 8) {
    ctx.fillStyle = "rgba(255,255,255,.10)";
    ctx.fillRect(x + 1, 0, 2, 64);
    ctx.fillStyle = "rgba(0,0,0,.24)";
    ctx.fillRect(x + 5, 0, 2, 64);
  }

  ctx.strokeStyle = "rgba(18,24,21,.7)";
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 60, 60);

  ctx.fillStyle = "rgba(214,176,74,.72)";
  for (let x = -16; x < 80; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 8, 52);
    ctx.lineTo(x + 16, 52);
    ctx.lineTo(x + 8, 64);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "rgba(235,232,210,.34)";
  ctx.fillRect(12, 24, 40, 3);
  ctx.fillRect(18, 31, 28, 2);
  ctx.fillStyle = "rgba(20,26,22,.38)";
  ctx.fillRect(15, 37, 34, 8);
  addNoise(ctx, 64, 360, 47, 0.12);
  return canvas;
}

function sandbagTexture(): HTMLCanvasElement {
  const [canvas, ctx] = createCanvas(64);
  ctx.fillStyle = "#766d50";
  ctx.fillRect(0, 0, 64, 64);
  const rand = seededRandom(71);
  for (let row = 0; row < 5; row += 1) {
    const y = row * 14 - 2;
    const offset = row % 2 ? -15 : 0;
    for (let x = offset; x < 70; x += 30) {
      const tone = 126 + Math.floor(rand() * 24);
      const grad = ctx.createRadialGradient(x + 12, y + 5, 2, x + 14, y + 8, 18);
      grad.addColorStop(0, `rgb(${tone + 22},${tone + 14},${tone - 10})`);
      grad.addColorStop(1, `rgb(${tone - 24},${tone - 29},${tone - 45})`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(x + 14, y + 8, 16, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(48,42,29,.38)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.strokeStyle = "rgba(235,222,176,.16)";
      ctx.beginPath();
      ctx.moveTo(x + 4, y + 5);
      ctx.quadraticCurveTo(x + 14, y + 1, x + 25, y + 5);
      ctx.stroke();
    }
  }
  addNoise(ctx, 64, 500, 83, 0.16);
  return canvas;
}

function floorTexture(): HTMLCanvasElement {
  const [canvas, ctx] = createCanvas(128);
  const image = ctx.createImageData(128, 128);
  const rand = seededRandom(101);
  for (let i = 0; i < image.data.length; i += 4) {
    const n = 54 + Math.floor(rand() * 34);
    image.data[i] = n + 8;
    image.data[i + 1] = n + 6;
    image.data[i + 2] = n;
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  ctx.strokeStyle = "rgba(18,18,16,.34)";
  ctx.lineWidth = 1;
  for (let i = 0; i < 12; i += 1) {
    const x = rand() * 128;
    const y = rand() * 128;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 34, y + rand() * 28);
    ctx.lineTo(x + (rand() - 0.5) * 46, y + 20 + rand() * 36);
    ctx.stroke();
  }
  return canvas;
}

export function createTextures(): TextureSet {
  return {
    walls: [concreteTexture(), brickTexture(), containerTexture(), sandbagTexture()],
    floor: floorTexture(),
  };
}
