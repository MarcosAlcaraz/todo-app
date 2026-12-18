import { cx } from '@ds/ui';
import { useEffect, useState, type ReactNode } from 'react';

const SIZE = 280;
/** Grey track and, on top, a slightly thicker arc (change pomodoro). */
const TRACK = 10;
const ARC = 14;
const R = (SIZE - ARC) / 2;
const C = 2 * Math.PI * R;

interface PomodoroRingProps {
  /** Share of the phase left, 0…1. */
  progress: number;
  /** A phase is under way (running or paused): the arc is shown. */
  active: boolean;
  label: string;
  valueText: string;
  children?: ReactNode;
}

/**
 * Pomodoro ring: a full grey track and an arc whose length is the time left. When the Pomodoro starts
 * the arc draws itself from 0 with the spring curve; afterwards it follows the time with a short linear
 * transition. `prefers-reduced-motion` turns both off (CSS).
 *
 * @ds/ui `ProgressRing` draws track and arc with one stroke width and no draw-in: candidate for the
 * design system (a ring with separate track/arc widths and an entrance animation).
 */
export function PomodoroRing({ progress, active, label, valueText, children }: PomodoroRingProps) {
  // `drawn` turns on one frame after the arc appears, so the first paint is an empty arc that grows.
  const [drawn, setDrawn] = useState(active);
  const [drawing, setDrawing] = useState(false);
  if (!active && drawn) setDrawn(false);

  useEffect(() => {
    if (!active || drawn) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        setDrawing(true);
        setDrawn(true);
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [active, drawn]);

  // Safety net in case `transitionend` never arrives (hidden tab).
  useEffect(() => {
    if (!drawing) return;
    const timer = setTimeout(() => setDrawing(false), 800);
    return () => clearTimeout(timer);
  }, [drawing]);

  const shown = active && drawn ? Math.min(1, Math.max(0, progress)) : 0;
  return (
    <div
      className="pomodoro-ring"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(Math.min(1, Math.max(0, progress)) * 100)}
      aria-valuetext={valueText}
    >
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true" className="pomodoro-ring__svg">
        <circle
          className="pomodoro-ring__track"
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={R}
          fill="none"
          strokeWidth={TRACK}
        />
        <circle
          className={cx('pomodoro-ring__arc', drawing && 'pomodoro-ring__arc--drawing')}
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={R}
          fill="none"
          strokeWidth={ARC}
          strokeDasharray={C}
          strokeDashoffset={C * (1 - shown)}
          // A round cap would leave a dot at length 0: hide the arc then.
          data-visible={shown > 0 || undefined}
          onTransitionEnd={() => setDrawing(false)}
        />
      </svg>
      <div className="pomodoro-ring__center">{children}</div>
    </div>
  );
}
