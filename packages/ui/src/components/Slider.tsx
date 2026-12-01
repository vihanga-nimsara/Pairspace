import { useCallback, useRef, type KeyboardEvent, type PointerEvent } from "react";
import { cn } from "../utils";

export type SliderProps = {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
  label: string;
  className?: string;
};

/**
 * Custom range control. The native input range is never rendered, so the track
 * and thumb match the rest of the interface on every platform.
 */
export function Slider({
  value,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  label,
  className,
}: SliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);

  const clamp = useCallback(
    (next: number) => Math.min(max, Math.max(min, Math.round(next / step) * step)),
    [min, max, step],
  );

  const setFromClientX = useCallback(
    (clientX: number) => {
      const track = trackRef.current;
      if (!track) return;
      const rect = track.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      onChange(clamp(min + ratio * (max - min)));
    },
    [clamp, max, min, onChange],
  );

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setFromClientX(event.clientX);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      setFromClientX(event.clientX);
    }
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null;
    if (event.key === "ArrowLeft" || event.key === "ArrowDown") next = value - step;
    else if (event.key === "ArrowRight" || event.key === "ArrowUp") next = value + step;
    else if (event.key === "Home") next = min;
    else if (event.key === "End") next = max;
    if (next === null) return;
    event.preventDefault();
    onChange(clamp(next));
  };

  const percent = max === min ? 0 : ((value - min) / (max - min)) * 100;

  return (
    <div
      className={cn("slider", className)}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={`${value}`}
      onKeyDown={onKeyDown}
    >
      <div
        ref={trackRef}
        className="slider__track"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div className="slider__fill" style={{ width: `${percent}%` }} />
        <div className="slider__thumb" style={{ left: `${percent}%` }} />
      </div>
    </div>
  );
}
