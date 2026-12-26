import type { EnemyKind } from "./types";

export interface SoldierVisual {
  kind: EnemyKind;
  walkPhase: number;
  hitFlash: number;
  muzzleT: number;
  isDying?: boolean;
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fillRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  color: string,
): void {
  roundedRect(ctx, x, y, w, h, r);
  ctx.fillStyle = color;
  ctx.fill();
}

export function drawSoldier(
  ctx: CanvasRenderingContext2D,
  cx: number,
  feetY: number,
  height: number,
  visual: SoldierVisual,
): void {
  const u = Math.max(0.01, height / 176);
  const swing = Math.sin(visual.walkPhase) * 9;
  const heavy = visual.kind === "heavy";
  const rusher = visual.kind === "rusher";

  const uniform = heavy ? "#555b52" : rusher ? "#485047" : "#68684f";
  const uniformDark = heavy ? "#343b35" : rusher ? "#2f3731" : "#464a39";
  const vest = heavy ? "#202823" : rusher ? "#252d27" : "#343b2f";
  const helmet = heavy ? "#303a34" : rusher ? "#3c463d" : "#4d5543";
  const skin = "#9b7456";

  ctx.save();
  ctx.translate(cx, feetY);
  ctx.scale(u, u);

  // Ground shadow.
  ctx.fillStyle = "rgba(5, 8, 7, .42)";
  ctx.beginPath();
  ctx.ellipse(0, -2, heavy ? 34 : 27, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rear leg and boot.
  ctx.save();
  ctx.translate(-10 + swing * 0.35, -72);
  ctx.rotate(swing * 0.006);
  fillRectPath(ctx, -8, 0, 16, 62, 6, uniformDark);
  fillRectPath(ctx, -10, 54, 22, 12, 4, "#171c19");
  ctx.restore();

  // Front leg and boot.
  ctx.save();
  ctx.translate(9 - swing * 0.42, -72);
  ctx.rotate(-swing * 0.006);
  fillRectPath(ctx, -8, 0, 17, 62, 6, uniform);
  fillRectPath(ctx, -10, 54, 23, 12, 4, "#111613");
  ctx.restore();

  // Backpack.
  fillRectPath(ctx, heavy ? -34 : -27, -132, heavy ? 23 : 18, 52, 7, "#242d27");
  fillRectPath(ctx, heavy ? -32 : -25, -124, heavy ? 18 : 14, 8, 3, "#3d473d");

  // Torso / combat blouse.
  ctx.beginPath();
  ctx.moveTo(-25, -130);
  ctx.quadraticCurveTo(0, -143, 25, -130);
  ctx.lineTo(22, -72);
  ctx.quadraticCurveTo(0, -63, -22, -72);
  ctx.closePath();
  const torsoGrad = ctx.createLinearGradient(-25, -130, 25, -70);
  torsoGrad.addColorStop(0, uniform);
  torsoGrad.addColorStop(1, uniformDark);
  ctx.fillStyle = torsoGrad;
  ctx.fill();

  // Plate carrier.
  fillRectPath(ctx, heavy ? -27 : -23, -128, heavy ? 54 : 46, 49, 8, vest);
  ctx.fillStyle = "rgba(255,255,255,.07)";
  roundedRect(ctx, heavy ? -24 : -20, -125, heavy ? 48 : 40, 13, 5);
  ctx.fill();

  // Magazine pouches.
  for (let i = -1; i <= 1; i += 1) {
    fillRectPath(ctx, i * 13 - 5, -94, 10, 18, 2, "#151c18");
    ctx.fillStyle = "rgba(210,205,170,.18)";
    ctx.fillRect(i * 13 - 3, -91, 6, 2);
  }

  // Belt and buckle.
  fillRectPath(ctx, -23, -76, 46, 8, 2, "#171c18");
  fillRectPath(ctx, -4, -75, 8, 6, 1, "#8d8464");

  // Arms.
  ctx.strokeStyle = uniform;
  ctx.lineWidth = heavy ? 15 : 13;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-21, -122);
  ctx.quadraticCurveTo(-17, -111, -7, -103);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(21, -122);
  ctx.quadraticCurveTo(17, -111, 8, -103);
  ctx.stroke();

  // Gloves.
  ctx.fillStyle = "#151a17";
  ctx.beginPath();
  ctx.arc(-6, -103, 6, 0, Math.PI * 2);
  ctx.arc(8, -103, 6, 0, Math.PI * 2);
  ctx.fill();

  // Forward rifle, foreshortened toward the player.
  ctx.save();
  ctx.translate(1, -112);
  ctx.rotate(rusher ? -0.08 : 0.03);
  fillRectPath(ctx, -8, -22, 17, 27, 4, "#202722"); // receiver
  fillRectPath(ctx, -9, -3, 18, 27, 4, "#2c342e"); // handguard
  fillRectPath(ctx, -3, 20, 7, 42, 3, "#111713"); // barrel
  fillRectPath(ctx, -7, 36, 15, 9, 2, "#0c110e"); // muzzle
  ctx.save();
  ctx.rotate(-0.16);
  fillRectPath(ctx, -5, 13, 11, 24, 3, "#171e19"); // magazine
  ctx.restore();
  fillRectPath(ctx, -4, -29, 9, 8, 2, "#0e1411"); // optic
  ctx.fillStyle = "rgba(126, 184, 166, .45)";
  ctx.fillRect(-2, -27, 5, 3);
  ctx.restore();

  // Head and helmet.
  fillRectPath(ctx, -6, -143, 12, 12, 4, skin);
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(0, -151, 12.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = helmet;
  ctx.beginPath();
  ctx.arc(0, -154, 15, Math.PI * 1.02, Math.PI * 1.98);
  ctx.quadraticCurveTo(14, -145, 12, -143);
  ctx.lineTo(-12, -143);
  ctx.quadraticCurveTo(-14, -146, -15, -154);
  ctx.fill();
  fillRectPath(ctx, -15, -146, 30, 5, 2, helmet);

  // Goggles and face covering.
  fillRectPath(ctx, -11, -154, 22, 7, 3, "#101815");
  ctx.fillStyle = "rgba(154, 190, 177, .34)";
  ctx.fillRect(-8, -152, 6, 2);
  ctx.fillRect(2, -152, 6, 2);
  fillRectPath(ctx, -10, -146, 20, 8, 3, rusher ? "#202722" : "#30382f");

  if (heavy) {
    fillRectPath(ctx, -18, -137, 36, 8, 3, "#1a211d");
    ctx.fillStyle = "rgba(196, 166, 83, .75)";
    ctx.fillRect(-2, -126, 4, 24);
  }

  // Muzzle flash.
  if (visual.muzzleT > 0) {
    const power = Math.min(1, visual.muzzleT / 0.055);
    ctx.save();
    ctx.translate(1, -66);
    ctx.fillStyle = `rgba(255, 226, 116, ${0.92 * power})`;
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2;
      const radius = (i % 2 === 0 ? 19 : 8) * power;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = `rgba(255, 248, 196, ${power})`;
    ctx.beginPath();
    ctx.arc(0, 0, 5 * power, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Hit flash overlays follow the body shapes.
  if (visual.hitFlash > 0) {
    const alpha = Math.min(0.72, visual.hitFlash * 4.8);
    ctx.fillStyle = `rgba(255, 236, 220, ${alpha})`;
    ctx.beginPath();
    ctx.ellipse(0, -151, 13, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    roundedRect(ctx, -25, -130, 50, 58, 9);
    ctx.fill();
    roundedRect(ctx, -17, -72, 17, 64, 7);
    ctx.fill();
    roundedRect(ctx, 1, -72, 17, 64, 7);
    ctx.fill();
    roundedRect(ctx, -10, -132, 20, 42, 5);
    ctx.fill();
  }

  ctx.restore();
}
