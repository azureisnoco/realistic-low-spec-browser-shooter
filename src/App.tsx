import { useEffect, useRef, useState } from "react";
import Hud from "./components/Hud";
import TouchControls from "./components/TouchControls";
import { formatScore, LEVELS } from "./game/config";
import { detectQuality, GameEngine, initialHud } from "./game/GameEngine";
import type { HudSnapshot, Phase, PhaseResult, Quality } from "./game/types";

const QUALITY_LABELS: Record<Quality, string> = {
  performance: "PERF",
  balanced: "BAL",
  high: "HIGH",
};

function KeyCap({ children }: { children: string }) {
  return <kbd className="key-cap">{children}</kbd>;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(initialHud);
  const [phase, setPhase] = useState<Phase>("menu");
  const [result, setResult] = useState<PhaseResult | null>(null);
  const [quality, setQuality] = useState<Quality>(detectQuality);
  const [touchEnabled, setTouchEnabled] = useState<boolean>(
    () =>
      typeof window !== "undefined" &&
      (window.matchMedia?.("(pointer: coarse)").matches || "ontouchstart" in window),
  );

  useEffect(() => {
    if (!canvasRef.current) return undefined;
    const engine = new GameEngine(
      canvasRef.current,
      {
        onHud: setHud,
        onPhase: (nextPhase, phaseResult) => {
          setPhase(nextPhase);
          setResult(phaseResult ?? null);
        },
      },
      detectQuality(),
    );
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const changeQuality = (next: Quality) => {
    setQuality(next);
    engineRef.current?.setQuality(next);
  };

  const toggleMute = () => {
    engineRef.current?.setMuted(!hud.muted);
  };

  const blurAnd = (action: () => void) => (event: React.MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    action();
  };

  const level = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, hud.level - 1))];
  const inGameHud = phase === "playing" || phase === "paused";

  return (
    <div className={`app-root ${touchEnabled ? "touch-enabled" : ""}`}>
      <canvas ref={canvasRef} className="game-canvas" aria-label="Browser Duty first-person tactical game" />

      {inGameHud && <Hud hud={hud} touch={touchEnabled} onPause={() => engineRef.current?.pause()} onMute={toggleMute} />}

      {phase === "playing" && touchEnabled && (
        <TouchControls
          onMove={(x, forward) => engineRef.current?.setTouchMove(x, forward)}
          onLook={(dx, dy) => engineRef.current?.look(dx, dy, true)}
          onFire={(down) => engineRef.current?.setTouchFiring(down)}
          onAds={(down) => engineRef.current?.setTouchAds(down)}
          onSprint={(down) => engineRef.current?.setTouchSprint(down)}
          onReload={() => engineRef.current?.reload()}
          onSwitchWeapon={() => engineRef.current?.cycleWeapon()}
        />
      )}

      {phase === "menu" && (
        <div className="screen-overlay menu-screen">
          <div className="menu-photo" />
          <div className="menu-scrim" />
          <header className="app-header">
            <div className="brand-lockup">
              <div className="brand-emblem">
                <svg viewBox="0 0 48 48" aria-hidden="true">
                  <path d="M24 3 6 10v13c0 10.8 7.4 18.7 18 22 10.6-3.3 18-11.2 18-22V10L24 3Zm0 8 11 4.2v8.1c0 7.5-4.7 13.4-11 16.1-6.3-2.7-11-8.6-11-16.1v-8.1L24 11Z" />
                  <path d="m16 25 6 6 11-13-3.4-2.8L22 24.6l-2.7-2.7L16 25Z" />
                </svg>
              </div>
              <div>
                <div className="brand-eyebrow">BROWSER TACTICAL OPERATIONS</div>
                <h1 className="brand-wordmark">
                  CALL OF DUTY <span>BROWSER OPS</span>
                </h1>
              </div>
            </div>
            <div className="header-status">
              <span className="live-dot" />
              LOCAL BUILD // NO DOWNLOAD
            </div>
          </header>

          <main className="menu-layout">
            <section className="menu-hero">
              <div className="hero-kicker">CAMPAIGN MODE · 5 OPERATIONS · ADAPTIVE THREAT</div>
              <h2>
                ZERO DOWNLOAD.
                <br />
                <span>ALL BUSINESS.</span>
              </h2>
              <p>
                A compact, high-performance first-person street operation built for browsers and older laptops. Clear
                escalating hostile sectors, chain headshot score bonuses, scavenge supplies, and survive five missions.
              </p>
              <div className="menu-actions">
                <button type="button" className="btn btn-primary btn-deploy" onClick={blurAnd(() => engineRef.current?.startCampaign())}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M8 5v14l11-7L8 5Z" />
                  </svg>
                  START CAMPAIGN
                </button>
                <button
                  type="button"
                  className={`btn btn-secondary ${touchEnabled ? "is-selected" : ""}`}
                  onClick={blurAnd(() => setTouchEnabled((value) => !value))}
                >
                  {touchEnabled ? "TOUCH CONTROLS: ON" : "ENABLE TOUCH CONTROLS"}
                </button>
              </div>

              <div className="feature-strip">
                <article>
                  <span>01</span>
                  <h3>OLD-LAPTOP READY</h3>
                  <p>Canvas raycast renderer, procedural textures, and PERF mode tuned for integrated graphics.</p>
                </article>
                <article>
                  <span>02</span>
                  <h3>HARDER EVERY OP</h3>
                  <p>More hostiles, heavier armor, faster pushes, and tighter accuracy across five levels.</p>
                </article>
                <article>
                  <span>03</span>
                  <h3>KEYBOARD + TOUCH</h3>
                  <p>Mouse-lock aiming, WASD movement, virtual stick, drag-look, and multi-touch fire/ADS.</p>
                </article>
              </div>
            </section>

            <aside className="brief-card menu-brief-card tactical-panel">
              <div className="panel-kicker">DEPLOYMENT BRIEF</div>
              <h3>
                {LEVELS[0].code}: {LEVELS[0].name}
              </h3>
              <p>{LEVELS[0].brief}</p>

              <div className="brief-stats">
                <div>
                  <span>HOSTILES</span>
                  <strong>{LEVELS[0].quota}</strong>
                </div>
                <div>
                  <span>OPS</span>
                  <strong>{LEVELS.length}</strong>
                </div>
                <div>
                  <span>BEST SCORE</span>
                  <strong>{formatScore(hud.best)}</strong>
                </div>
              </div>

              <div className="settings-group">
                <div className="settings-label">RENDER PRESET</div>
                <div className="segmented-control" aria-label="Graphics quality">
                  {(Object.keys(QUALITY_LABELS) as Quality[]).map((option) => (
                    <button
                      key={option}
                      type="button"
                      className={quality === option ? "active" : ""}
                      onClick={blurAnd(() => changeQuality(option))}
                    >
                      {QUALITY_LABELS[option]}
                    </button>
                  ))}
                </div>
                <label className="checkbox-row">
                  <input type="checkbox" checked={touchEnabled} onChange={(event) => setTouchEnabled(event.target.checked)} />
                  <span>Show touch controls</span>
                </label>
              </div>

              <div className="controls-grid">
                <div><KeyCap>WASD</KeyCap><span>Move</span></div>
                <div><KeyCap>MOUSE</KeyCap><span>Look / Fire</span></div>
                <div><KeyCap>SHIFT</KeyCap><span>Sprint</span></div>
                <div><KeyCap>RMB</KeyCap><span>Aim</span></div>
                <div><KeyCap>R</KeyCap><span>Reload</span></div>
                <div><KeyCap>1/2</KeyCap><span>Weapons</span></div>
                <div><KeyCap>P</KeyCap><span>Pause</span></div>
                <div><KeyCap>TOUCH</KeyCap><span>Supported</span></div>
              </div>
            </aside>
          </main>

          <footer className="menu-footer">
            <span>UNOFFICIAL FAN-MADE BROWSER TRIBUTE</span>
            <span>PROCEDURAL ART + SYNTH AUDIO · PROGRESS SAVED LOCALLY</span>
          </footer>
        </div>
      )}

      {phase === "briefing" && (
        <div className="screen-overlay modal-screen">
          <section className="tactical-panel mission-modal briefing-modal">
            <div className="modal-eyebrow">{level.code} // {level.location}</div>
            <h2>{level.name}</h2>
            <p className="briefing-copy">{level.brief}</p>
            <div className="brief-stats briefing-stats">
              <div><span>HOSTILES</span><strong>{level.quota}</strong></div>
              <div><span>MAX CONTACTS</span><strong>{level.maxAlive}</strong></div>
              <div><span>THREAT</span><strong>{level.id >= 4 ? "SEVERE" : level.id >= 3 ? "HIGH" : "ELEVATED"}</strong></div>
              <div><span>BEST</span><strong>{formatScore(hud.best)}</strong></div>
            </div>
            <div className="briefing-control-strip">
              <span><KeyCap>WASD</KeyCap> MOVE</span>
              <span><KeyCap>MOUSE</KeyCap> AIM</span>
              <span><KeyCap>LMB</KeyCap> FIRE</span>
              <span><KeyCap>R</KeyCap> RELOAD</span>
              <span><KeyCap>P</KeyCap> PAUSE</span>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={blurAnd(() => engineRef.current?.toMenu())}>
                BACK
              </button>
              <button type="button" className="btn btn-primary" onClick={blurAnd(() => engineRef.current?.deploy())}>
                DEPLOY <KeyCap>ENTER</KeyCap>
              </button>
            </div>
          </section>
        </div>
      )}

      {phase === "paused" && (
        <div className="screen-overlay modal-screen">
          <section className="tactical-panel mission-modal pause-modal">
            <div className="modal-eyebrow">TACTICAL PAUSE // OP 0{hud.level}</div>
            <h2>PAUSED</h2>
            <p className="briefing-copy">{hud.levelName} — {hud.location}. The operation is frozen.</p>

            <div className="settings-group pause-settings">
              <div className="settings-label">RENDER PRESET</div>
              <div className="segmented-control">
                {(Object.keys(QUALITY_LABELS) as Quality[]).map((option) => (
                  <button key={option} type="button" className={quality === option ? "active" : ""} onClick={blurAnd(() => changeQuality(option))}>
                    {QUALITY_LABELS[option]}
                  </button>
                ))}
              </div>
              <label className="checkbox-row">
                <input type="checkbox" checked={touchEnabled} onChange={(event) => setTouchEnabled(event.target.checked)} />
                <span>Show touch controls</span>
              </label>
              <button type="button" className="btn btn-secondary full-width" onClick={blurAnd(toggleMute)}>
                SOUND: {hud.muted ? "MUTED" : "ENABLED"}
              </button>
            </div>

            <div className="modal-actions vertical-actions">
              <button type="button" className="btn btn-primary full-width" onClick={blurAnd(() => engineRef.current?.resume())}>
                RESUME OPERATION
              </button>
              <button type="button" className="btn btn-secondary full-width" onClick={blurAnd(() => engineRef.current?.restartLevel())}>
                RESTART CURRENT OP
              </button>
              <button type="button" className="btn btn-ghost full-width" onClick={blurAnd(() => engineRef.current?.toMenu())}>
                ABANDON TO MAIN MENU
              </button>
            </div>
          </section>
        </div>
      )}

      {phase === "levelComplete" && result && (
        <div className="screen-overlay modal-screen">
          <section className="tactical-panel mission-modal result-modal">
            <div className="result-stamp success">AREA SECURED</div>
            <div className="modal-eyebrow">OP 0{result.level} COMPLETE // {result.levelName}</div>
            <h2>OBJECTIVE COMPLETE</h2>
            <div className="result-grid">
              <div><span>SCORE</span><strong>{formatScore(result.score)}</strong></div>
              <div><span>HOSTILES</span><strong>{result.kills}</strong></div>
              <div><span>BONUS</span><strong>+{formatScore(result.bonus)}</strong></div>
              <div><span>BEST</span><strong>{formatScore(result.best)}</strong></div>
            </div>
            <p className="briefing-copy">Next operation is unlocked. Expect more contacts, heavier armor, and faster enemy pressure.</p>
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={blurAnd(() => engineRef.current?.toMenu())}>
                MENU
              </button>
              <button type="button" className="btn btn-primary" onClick={blurAnd(() => engineRef.current?.nextLevel())}>
                NEXT OPERATION →
              </button>
            </div>
          </section>
        </div>
      )}

      {phase === "gameOver" && (
        <div className="screen-overlay modal-screen">
          <section className="tactical-panel mission-modal result-modal death-modal">
            <div className="result-stamp failure">KILLED IN ACTION</div>
            <div className="modal-eyebrow">OP 0{result?.level ?? hud.level} // SIGNAL LOST</div>
            <h2>OPERATION FAILED</h2>
            <div className="result-grid">
              <div><span>SCORE</span><strong>{formatScore(result?.score ?? hud.score)}</strong></div>
              <div><span>HOSTILES</span><strong>{result?.kills ?? hud.kills}</strong></div>
              <div><span>BEST</span><strong>{formatScore(result?.best ?? hud.best)}</strong></div>
            </div>
            <p className="briefing-copy">Use shorter bursts, aim for the helmet line, reload behind cover, and keep moving against rushers.</p>
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={blurAnd(() => engineRef.current?.toMenu())}>
                MAIN MENU
              </button>
              <button type="button" className="btn btn-primary" onClick={blurAnd(() => engineRef.current?.restartLevel())}>
                RETRY OPERATION
              </button>
            </div>
          </section>
        </div>
      )}

      {phase === "victory" && (
        <div className="screen-overlay modal-screen">
          <section className="tactical-panel mission-modal result-modal victory-modal">
            <div className="result-stamp success">CAMPAIGN COMPLETE</div>
            <div className="modal-eyebrow">ALL FIVE OPERATIONS SECURED</div>
            <h2>OUTSTANDING, OPERATOR.</h2>
            <div className="result-grid">
              <div><span>FINAL SCORE</span><strong>{formatScore(result?.score ?? hud.score)}</strong></div>
              <div><span>HOSTILES</span><strong>{result?.kills ?? hud.kills}</strong></div>
              <div><span>BEST</span><strong>{formatScore(result?.best ?? hud.best)}</strong></div>
            </div>
            <p className="briefing-copy">The compound is clear and the extraction lane is open. Your score is saved on this device.</p>
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={blurAnd(() => engineRef.current?.toMenu())}>
                MAIN MENU
              </button>
              <button type="button" className="btn btn-primary" onClick={blurAnd(() => engineRef.current?.startCampaign())}>
                RUN IT BACK
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
