import { useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";

interface TouchControlsProps {
  onMove: (x: number, forward: number) => void;
  onLook: (dx: number, dy: number) => void;
  onFire: (down: boolean) => void;
  onAds: (down: boolean) => void;
  onSprint: (down: boolean) => void;
  onReload: () => void;
  onSwitchWeapon: () => void;
}

const STOP = (event: ReactPointerEvent) => {
  event.preventDefault();
  event.stopPropagation();
};

const capturePointer = (event: ReactPointerEvent<Element>) => {
  try {
    event.currentTarget.setPointerCapture(event.pointerId);
  } catch {
    // Pointer capture is unavailable for some synthetic or cancelled touches.
  }
};

function LookLayer({ onLook }: { onLook: (dx: number, dy: number) => void }) {
  const last = useRef<{ id: number; x: number; y: number } | null>(null);

  const handleDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "touch") return;
    event.preventDefault();
    capturePointer(event);
    last.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  };

  const handleMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = last.current;
    if (!state || state.id !== event.pointerId) return;
    const dx = event.clientX - state.x;
    const dy = event.clientY - state.y;
    state.x = event.clientX;
    state.y = event.clientY;
    onLook(dx, dy);
  };

  const handleEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (last.current?.id === event.pointerId) last.current = null;
  };

  return (
    <div
      className="touch-look-layer"
      aria-label="Touch look area"
      onPointerDown={handleDown}
      onPointerMove={handleMove}
      onPointerUp={handleEnd}
      onPointerCancel={handleEnd}
    />
  );
}

function Joystick({ onMove }: { onMove: (x: number, forward: number) => void }) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerId = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const radius = 48;

  const update = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (pointerId.current !== event.pointerId || !baseRef.current) return;
    const rect = baseRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    let dx = event.clientX - centerX;
    let dy = event.clientY - centerY;
    const distance = Math.hypot(dx, dy);
    if (distance > radius) {
      dx = (dx / distance) * radius;
      dy = (dy / distance) * radius;
    }
    setKnob({ x: dx, y: dy });
    onMove(dx / radius, -dy / radius);
  };

  const handleDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    STOP(event);
    pointerId.current = event.pointerId;
    capturePointer(event);
    update(event);
  };

  const handleEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (pointerId.current !== event.pointerId) return;
    pointerId.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  return (
    <div className="touch-joystick-wrap">
      <div
        ref={baseRef}
        className="touch-joystick"
        onPointerDown={handleDown}
        onPointerMove={update}
        onPointerUp={handleEnd}
        onPointerCancel={handleEnd}
      >
        <div className="touch-joystick-cross" />
        <div className="touch-joystick-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}>
          <span />
        </div>
      </div>
      <span className="touch-control-label">MOVE</span>
    </div>
  );
}

interface HoldButtonProps {
  children: ReactNode;
  className?: string;
  label: string;
  onDown: () => void;
  onUp?: () => void;
}

function HoldButton({ children, className = "", label, onDown, onUp }: HoldButtonProps) {
  const [active, setActive] = useState(false);
  return (
    <button
      type="button"
      aria-label={label}
      className={`touch-button ${active ? "is-active" : ""} ${className}`}
      onPointerDown={(event) => {
        STOP(event);
        capturePointer(event);
        setActive(true);
        onDown();
      }}
      onPointerUp={(event) => {
        STOP(event);
        setActive(false);
        onUp?.();
      }}
      onPointerCancel={(event) => {
        STOP(event);
        setActive(false);
        onUp?.();
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
      {children}
    </button>
  );
}

function TapButton({ children, label, action, className = "" }: { children: ReactNode; label: string; action: () => void; className?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      className={`touch-button touch-tap ${className}`}
      onPointerDown={(event) => {
        STOP(event);
        action();
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
      {children}
    </button>
  );
}

export default function TouchControls(props: TouchControlsProps) {
  return (
    <div className="touch-controls" aria-label="Touch game controls">
      <LookLayer onLook={props.onLook} />

      <div className="touch-left-cluster">
        <HoldButton label="Sprint" className="touch-sprint" onDown={() => props.onSprint(true)} onUp={() => props.onSprint(false)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M13 4a2 2 0 1 1 0 4 2 2 0 0 1 0-4Zm-2.2 5.1 3.5 1.8 2.7 2.4 2.8-.7-.6-2-2.1.5-2.2-2.1c-1.2-1.1-2.9-1.4-4.4-.8L7 9.7l.8 2 3-1.2v3.1l-2.2 2.1-1.4 4.7 2 .6 1.3-4.2 3.1-2.4.7 3-2.5 2.2 1.3 1.7 3.1-2.8c.6-.5.8-1.3.6-2l-.7-2.5-2.3-1.2-1.2-2.1Z" />
          </svg>
          <span>SPRINT</span>
        </HoldButton>
        <Joystick onMove={props.onMove} />
      </div>

      <div className="touch-right-cluster">
        <div className="touch-utility-row">
          <TapButton label="Switch weapon" action={props.onSwitchWeapon} className="touch-weapon">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7 7h11l-2-2h3l3 3-3 3h-3l2-2H7a3 3 0 0 1-3-3V4h2v2a1 1 0 0 0 1 1Zm10 10H6l2 2H5l-3-3 3-3h3l-2 2h11a1 1 0 0 0 1-1v-2h2v3a3 3 0 0 1-3 3Z" />
            </svg>
            <span>WPN</span>
          </TapButton>
          <TapButton label="Reload" action={props.onReload} className="touch-reload">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 5V2L7 6l5 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7Z" />
            </svg>
            <span>R</span>
          </TapButton>
        </div>

        <div className="touch-fire-row">
          <HoldButton label="Aim down sights" className="touch-ads" onDown={() => props.onAds(true)} onUp={() => props.onAds(false)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 3a9 9 0 1 0 9 9h-2a7 7 0 1 1-7-7V3Zm0 5a4 4 0 1 0 4 4h-2a2 2 0 1 1-2-2V8Z" />
            </svg>
            <span>ADS</span>
          </HoldButton>
          <HoldButton label="Fire weapon" className="touch-fire" onDown={() => props.onFire(true)} onUp={() => props.onFire(false)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm1 15h-2v-2h2Zm0-4h-2V7h2Z" />
            </svg>
            <span>FIRE</span>
          </HoldButton>
        </div>
      </div>
    </div>
  );
}
