// src/components/common/ReadingRuler.jsx
// Reusable horizontal Reading Ruler guide following mouse and touch movement.
// Non-blocking overlay (pointer-events: none, user-select: none) so text selection and buttons remain unobstructed.

import React, { useEffect, useRef, useState } from 'react';
import { useAccessibility } from '../../context/AccessibilityContext.jsx';

export function ReadingRuler({ enabled, height }) {
  const { isReadXMode, settings } = useAccessibility();
  const isActive = enabled !== undefined
    ? Boolean(enabled)
    : Boolean(isReadXMode && settings.rulerEnabled);

  const bandRef = useRef(null);
  const [initialY] = useState(() => (
    typeof window !== 'undefined' ? Math.round(window.innerHeight / 2) : 320
  ));

  useEffect(() => {
    if (!isActive || typeof window === 'undefined') return undefined;

    let frameId = null;

    const updateBandPosition = (clientY) => {
      if (typeof clientY !== 'number' || Number.isNaN(clientY)) return;
      const maxY = window.innerHeight || 0;
      const clampedY = Math.max(0, Math.min(maxY, clientY));

      if (frameId !== null) {
        cancelAnimationFrame(frameId);
      }

      frameId = requestAnimationFrame(() => {
        if (bandRef.current) {
          bandRef.current.style.top = `${clampedY}px`;
        }
      });
    };

    const handleMouseMove = (e) => {
      updateBandPosition(e.clientY);
    };

    const handleTouchMove = (e) => {
      if (e.touches && e.touches[0]) {
        updateBandPosition(e.touches[0].clientY);
      }
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('touchstart', handleTouchMove, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });

    return () => {
      if (frameId !== null) {
        cancelAnimationFrame(frameId);
      }
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('touchstart', handleTouchMove);
      window.removeEventListener('touchmove', handleTouchMove);
    };
  }, [isActive]);

  if (!isActive) {
    return null;
  }

  return (
    <div
      id="global-reading-ruler"
      className="reading-ruler"
      data-reading-ruler="global"
      aria-hidden="true"
      style={{ pointerEvents: 'none', userSelect: 'none' }}
    >
      <div
        ref={bandRef}
        className="ruler-band"
        style={{
          top: `${initialY}px`,
          pointerEvents: 'none',
          userSelect: 'none',
          ...(height ? { height } : {})
        }}
      />
    </div>
  );
}
