import type { WeaponId } from "./types";

export interface WeaponViewState {
  weapon: WeaponId;
  w: number;
  h: number;
  time: number;
  moveAmount: number;
  recoil: number;
  adsBlend: number;
  reloadProgress: number | null;
  muzzle: number;
}

export interface ScreenPoint {
  x: number;
  y: number;
}

function rr(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient,
): void {
  const radius = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawMuzzleFlash(ctx: CanvasRenderingContext2D, x: number, y: number, power: number): void {
  if (power <= 0) return;
  const p = Math.min(1, power / 0.055);
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = `rgba(255, 205, 82, ${0.95 * p})`;
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2;
    const radius = (i % 2 === 0 ? 31 : 11) * p;
    const px = Math.cos(a) * radius;
    const py = Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = `rgba(255, 250, 210, ${p})`;
  ctx.beginPath();
  ctx.arc(0, 0, 8 * p, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawRifle(ctx: CanvasRenderingContext2D, state: WeaponViewState): ScreenPoint {
  // Sling.
  ctx.strokeStyle = "rgba(28, 34, 29, .72)";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(55, 8);
  ctx.quadraticCurveTo(-20, -72, -92, -112);
  ctx.stroke();

  // Support sleeve, tapered from the bottom edge to the foregrip.
  const supportSleeve = ctx.createLinearGradient(-150, 35, -78, -112);
  supportSleeve.addColorStop(0, "#20281f");
  supportSleeve.addColorStop(0.55, "#394437");
  supportSleeve.addColorStop(1, "#2b352b");
  ctx.fillStyle = supportSleeve;
  ctx.beginPath();
  ctx.moveTo(-178, 48);
  ctx.lineTo(-118, 38);
  ctx.lineTo(-70, -101);
  ctx.lineTo(-94, -114);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#151b17";
  ctx.beginPath();
  ctx.arc(-80, -111, 14, 0, Math.PI * 2);
  ctx.fill();

  // Firing sleeve and glove at the pistol grip.
  const firingSleeve = ctx.createLinearGradient(118, 48, 38, -76);
  firingSleeve.addColorStop(0, "#1f271f");
  firingSleeve.addColorStop(0.6, "#374135");
  firingSleeve.addColorStop(1, "#293329");
  ctx.fillStyle = firingSleeve;
  ctx.beginPath();
  ctx.moveTo(126, 48);
  ctx.lineTo(68, 38);
  ctx.lineTo(48, -70);
  ctx.lineTo(24, -82);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#111713";
  ctx.beginPath();
  ctx.arc(36, -77, 14, 0, Math.PI * 2);
  ctx.fill();

  const metal = ctx.createLinearGradient(-40, -170, 50, -120);
  metal.addColorStop(0, "#454e47");
  metal.addColorStop(0.45, "#252d28");
  metal.addColorStop(1, "#111814");

  // Stock.
  rr(ctx, 38, -158, 72, 29, 9, "#202822");
  rr(ctx, 96, -162, 25, 37, 8, "#151c18");
  rr(ctx, 47, -151, 42, 5, 2, "rgba(255,255,255,.08)");

  // Receiver and rail.
  rr(ctx, -39, -164, 89, 39, 8, metal);
  rr(ctx, -43, -172, 98, 8, 3, "#121915");
  for (let x = -36; x <= 48; x += 10) rr(ctx, x, -176, 5, 7, 1, "#2b342e");

  // Optic.
  rr(ctx, -23, -195, 44, 25, 6, "#0e1511");
  rr(ctx, -16, -189, 30, 13, 3, "rgba(103, 157, 145, .48)");
  rr(ctx, -13, -187, 10, 3, 1, "rgba(220,255,242,.45)");

  // Handguard.
  const guard = ctx.createLinearGradient(-112, -158, -30, -128);
  guard.addColorStop(0, "#364039");
  guard.addColorStop(1, "#202822");
  rr(ctx, -113, -159, 83, 31, 8, guard);
  for (let x = -104; x < -42; x += 13) rr(ctx, x, -151, 7, 15, 3, "rgba(8,12,10,.55)");

  // Barrel, gas block and front sight.
  rr(ctx, -166, -150, 57, 9, 4, "#141b17");
  rr(ctx, -174, -153, 13, 15, 3, "#0b110e");
  rr(ctx, -143, -177, 7, 24, 2, "#151c18");
  rr(ctx, -150, -181, 21, 6, 2, "#101713");

  // Curved magazine.
  ctx.save();
  ctx.translate(-9, -131);
  ctx.rotate(0.11);
  rr(ctx, -12, 0, 24, 45, 4, "#1a221d");
  rr(ctx, -8, 5, 4, 34, 2, "rgba(255,255,255,.08)");
  ctx.restore();

  // Pistol grip and trigger.
  ctx.save();
  ctx.translate(29, -131);
  ctx.rotate(0.2);
  rr(ctx, -9, 0, 18, 43, 6, "#151c18");
  ctx.restore();
  ctx.strokeStyle = "#0b100d";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(14, -121, 11, 0.1, Math.PI * 1.5);
  ctx.stroke();

  // Ejection port and selector details.
  rr(ctx, -18, -156, 25, 11, 2, "rgba(8,12,10,.72)");
  rr(ctx, 26, -145, 8, 5, 2, "#8b805e");

  drawMuzzleFlash(ctx, -178, -145, state.muzzle);
  return { x: -178, y: -145 };
}

function drawPistol(ctx: CanvasRenderingContext2D, state: WeaponViewState): ScreenPoint {
  ctx.strokeStyle = "#465144";
  ctx.lineWidth = 34;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(82, 25);
  ctx.lineTo(14, -91);
  ctx.stroke();

  ctx.strokeStyle = "#3d483c";
  ctx.lineWidth = 27;
  ctx.beginPath();
  ctx.moveTo(-62, 24);
  ctx.lineTo(-13, -98);
  ctx.stroke();

  ctx.fillStyle = "#111713";
  ctx.beginPath();
  ctx.arc(12, -94, 17, 0, Math.PI * 2);
  ctx.arc(-12, -99, 15, 0, Math.PI * 2);
  ctx.fill();

  const slide = ctx.createLinearGradient(-40, -154, 45, -124);
  slide.addColorStop(0, "#48524b");
  slide.addColorStop(0.5, "#222b26");
  slide.addColorStop(1, "#101713");
  rr(ctx, -37, -153, 82, 27, 6, slide);
  rr(ctx, -44, -149, 11, 18, 3, "#0c120f");
  rr(ctx, -8, -158, 13, 7, 2, "#111814");
  rr(ctx, 29, -158, 9, 6, 2, "#111814");
  rr(ctx, -25, -128, 60, 18, 5, "#1a221d");

  ctx.save();
  ctx.translate(10, -113);
  ctx.rotate(0.17);
  rr(ctx, -11, 0, 23, 53, 7, "#151c18");
  rr(ctx, -7, 8, 5, 34, 2, "rgba(255,255,255,.08)");
  ctx.restore();

  ctx.strokeStyle = "#0a0f0c";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(1, -120, 12, 0.1, Math.PI * 1.55);
  ctx.stroke();

  rr(ctx, -17, -145, 20, 9, 2, "rgba(126, 184, 166, .28)");
  drawMuzzleFlash(ctx, -49, -140, state.muzzle);
  return { x: -49, y: -140 };
}

export function drawViewWeapon(ctx: CanvasRenderingContext2D, state: WeaponViewState): ScreenPoint {
  const u = Math.min(state.h / 620, state.w / 520);
  const move = state.moveAmount;
  const bobX = Math.cos(state.time * 4.7) * 4.5 * move * u;
  const bobY = Math.abs(Math.sin(state.time * 9.4)) * 5.5 * move * u;
  const reload = state.reloadProgress ?? 0;
  const reloadDip = state.reloadProgress === null ? 0 : Math.sin(reload * Math.PI);
  const reloadTilt = state.reloadProgress === null ? 0 : -Math.sin(reload * Math.PI) * 0.22;

  const baseX = state.w / 2 + (0.17 - state.adsBlend * 0.17) * state.w + bobX;
  const baseY =
    state.h -
    34 * u -
    state.adsBlend * 58 * u +
    bobY +
    reloadDip * 92 * u +
    state.recoil * 8 * u;

  ctx.save();
  ctx.translate(baseX, baseY);
  ctx.rotate(reloadTilt + state.recoil * 0.032);
  ctx.scale(u * (1 + state.adsBlend * 0.08), u * (1 + state.adsBlend * 0.08));

  const localMuzzle = state.weapon === "rifle" ? drawRifle(ctx, state) : drawPistol(ctx, state);
  const transform = ctx.getTransform();
  const screenMuzzle = new DOMPoint(localMuzzle.x, localMuzzle.y).matrixTransform(transform);
  ctx.restore();

  return { x: screenMuzzle.x, y: screenMuzzle.y };
}
