export type MeterProps = {
  /** 0–100 */
  value: number;
  label?: string;
};

export function Meter({ value, label }: MeterProps) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      className="meter"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      aria-label={label}
    >
      <div className="meter__fill" style={{ width: `${clamped}%` }} />
    </div>
  );
}
