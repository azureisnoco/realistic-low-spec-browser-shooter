import { formatScore } from "../game/config";
import type { HudSnapshot } from "../game/types";

interface HudProps {
  hud: HudSnapshot;
  touch: boolean;
  onPause: () => void;
  onMute: () => void;
}

function cardinal(heading: number): string {
  const directions = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return directions[Math.round(heading / 45) % 8];
}

function HitMarker({ kill }: { kill: boolean }) {
  return (
    <div className={`hit-marker ${kill ? "is-kill" : ""}`} aria-hidden="true">
      <span className="hm-line hm-tl" />
      <span className="hm-line hm-tr" />
      <span className="hm-line hm-bl" />
      <span className="hm-line hm-br" />
    </div>
  );
}

export default function Hud({ hud, touch, onPause, onMute }: HudProps) {
  const healthPercent = Math.max(0, Math.min(100, (hud.health / hud.maxHealth) * 100));
  const armorPercent = Math.max(0, Math.min(100, hud.armor));
  const staminaPercent = Math.max(0, Math.min(100, hud.stamina));
  const missionPercent = Math.max(0, Math.min(100, (hud.kills / hud.quota) * 100));
  const ammoPercent = Math.max(0, Math.min(100, (hud.mag / hud.magSize) * 100));
  const lowAmmo = hud.mag <= Math.max(5, hud.magSize * 0.2);

  return (
    <div className="hud-layer">
      <div className="hud-top-left hud-panel">
        <div className="hud-eyebrow">
          <span className="live-dot" />
          OP 0{hud.level} // {hud.location}
        </div>
        <div className="hud-mission-name">{hud.levelName}</div>
        <div className="objective-row">
          <div className="objective-label">
            <span>HOSTILES REMAINING</span>
            <strong>{String(hud.remaining).padStart(2, "0")}</strong>
          </div>
          <div className="thin-bar objective-bar">
            <i style={{ width: `${missionPercent}%` }} />
          </div>
          <div className="objective-count">
            {hud.kills}/{hud.quota} NEUTRALIZED • {hud.alive} ACTIVE
          </div>
        </div>
      </div>

      <div className="compass" aria-label={`Heading ${hud.heading} degrees ${cardinal(hud.heading)}`}>
        <div className="compass-cardinal">{cardinal(hud.heading)}</div>
        <div className="compass-degree">{String(hud.heading).padStart(3, "0")}°</div>
        <div className="compass-ticks">
          <span>│</span>
          <span>╵</span>
          <span className="compass-center">│</span>
          <span>╵</span>
          <span>│</span>
        </div>
      </div>

      <div className="hud-top-right">
        <div className="score-panel hud-panel">
          <span>SCORE</span>
          <strong>{formatScore(hud.score)}</strong>
          <small>BEST {formatScore(hud.best)}</small>
        </div>
        <div className="hud-top-buttons">
          <button type="button" className="hud-icon-button" onClick={onMute} aria-label={hud.muted ? "Unmute audio" : "Mute audio"}>
            {hud.muted ? (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 9v6h4l5 5V4L8 9H4Zm14.3 3 2.1-2.1-1.4-1.4-2.1 2.1-2.1-2.1-1.4 1.4 2.1 2.1-2.1 2.1 1.4 1.4 2.1-2.1 2.1 2.1 1.4-1.4-2.1-2.1Z" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 9v6h4l5 5V4L8 9H4Zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4ZM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6Z" />
              </svg>
            )}
          </button>
          <button type="button" className="hud-icon-button pause-button" onClick={onPause} aria-label="Pause game">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7 5h4v14H7V5Zm6 0h4v14h-4V5Z" />
            </svg>
            <span>PAUSE</span>
          </button>
        </div>
      </div>

      <div className="crosshair" aria-hidden="true">
        <span className="cross-line cross-top" />
        <span className="cross-line cross-bottom" />
        <span className="cross-line cross-left" />
        <span className="cross-line cross-right" />
        <span className="cross-dot" />
        {hud.hitToken > 0 && <HitMarker key={hud.hitToken} kill={hud.hitKill} />}
      </div>

      {hud.messageToken > 0 && (
        <div key={`message-${hud.messageToken}`} className="mission-toast" role="status">
          <strong>{hud.messageTitle}</strong>
          <span>{hud.messageSub}</span>
        </div>
      )}

      <div className="hud-vitals hud-panel">
        <div className="health-line">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3Z" />
          </svg>
          <strong className={hud.health < 32 ? "critical" : ""}>{hud.health}</strong>
          <span>HEALTH</span>
        </div>
        <div className="bar health-bar">
          <i style={{ width: `${healthPercent}%` }} className={hud.health < 32 ? "critical-fill" : ""} />
        </div>
        <div className="armor-line">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3Zm0 4.2 5 1.9v3.1c0 3.6-2.1 6.8-5 8.1-2.9-1.3-5-4.5-5-8.1V8.1l5-1.9Z" />
          </svg>
          <div className="bar armor-bar">
            <i style={{ width: `${armorPercent}%` }} />
          </div>
          <b>{hud.armor}</b>
        </div>
        <div className="bar stamina-bar">
          <i style={{ width: `${staminaPercent}%` }} />
        </div>
      </div>

      <div className="hud-weapon hud-panel">
        <div className="weapon-name">{hud.weaponName}</div>
        <div className="ammo-line">
          <strong className={lowAmmo ? "low-ammo" : ""}>{String(hud.mag).padStart(2, "0")}</strong>
          <span>/ {String(hud.reserve).padStart(3, "0")}</span>
        </div>
        <div className="bar ammo-bar">
          <i style={{ width: `${ammoPercent}%` }} className={lowAmmo ? "low-fill" : ""} />
        </div>
        {hud.reloading ? (
          <div key={hud.reloadToken} className="reload-status">
            <span>RELOADING</span>
            <div className="reload-track">
              <i style={{ animationDuration: `${hud.reloadDuration}s` }} />
            </div>
          </div>
        ) : (
          <div className="weapon-hint">{hud.weaponId === "rifle" ? "AUTO • R RELOAD • 2 PISTOL" : "SEMI • R RELOAD • 1 RIFLE"}</div>
        )}
      </div>

      {!touch && <div className="desktop-control-hint">WASD MOVE · SHIFT SPRINT · MOUSE LOOK · LMB FIRE · RMB AIM · R RELOAD · P PAUSE</div>}
    </div>
  );
}
