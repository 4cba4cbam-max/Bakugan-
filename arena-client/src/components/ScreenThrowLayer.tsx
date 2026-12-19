import React, { useRef } from 'react';
import type { PlayerSeat } from '../shared/types.ts';

interface Props {
  active: boolean;
  mode: 'gate' | 'ball';
  seat: PlayerSeat;
  onAimChange: (visible: boolean, aimX: number, aimZ: number) => void;
  onReleaseThrow: (aimX: number, aimZ: number, power: number) => void;
}

/**
 * Full-screen transparent gesture surface for direct screen-swipe throwing.
 * Supports both pull-backward-and-release and swipe-forward-onto-arena gestures
 * with zero obtrusive launcher UI widgets.
 */
export const ScreenThrowLayer: React.FC<Props> = ({
  active,
  seat,
  onAimChange,
  onReleaseThrow,
}) => {
  const anchor = useRef<{ x: number; y: number } | null>(null);
  const lastDelta = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const zSign = seat === 'p1' ? 1 : -1;

  if (!active) return null;

  const computeAim = (dx: number, dy: number) => {
    const isForwardSwipe = dy < 0;
    const rawHoriz = isForwardSwipe ? dx : -dx;
    const normX = Math.max(-1, Math.min(1, rawHoriz / 130));
    const power = Math.max(0.25, Math.min(1, Math.abs(dy) / 150));
    const aimX = normX * 5.0;
    const aimZ = zSign * (8.2 - power * 3.7);
    return { aimX, aimZ, power };
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button === 2) return; // Allow right-click camera controls if desired
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    anchor.current = { x: e.clientX, y: e.clientY };
    lastDelta.current = { dx: 0, dy: 0 };
    const { aimX, aimZ } = computeAim(0, 65);
    onAimChange(true, aimX, aimZ);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!anchor.current) return;
    const dx = e.clientX - anchor.current.x;
    const dy = e.clientY - anchor.current.y;
    lastDelta.current = { dx, dy };
    const { aimX, aimZ } = computeAim(dx, dy);
    onAimChange(true, aimX, aimZ);
  };

  const handlePointerUp = () => {
    if (!anchor.current) return;
    const { dx, dy } = lastDelta.current;
    anchor.current = null;
    onAimChange(false, 0, 0);

    if (Math.hypot(dx, dy) >= 24) {
      const { aimX, aimZ, power } = computeAim(dx, dy);
      onReleaseThrow(aimX, aimZ, power);
    }
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      style={{ touchAction: 'none' }}
      className="fixed inset-0 z-10 cursor-crosshair"
      aria-label="Swipe or drag on screen to throw into the 3D arena"
    />
  );
};
