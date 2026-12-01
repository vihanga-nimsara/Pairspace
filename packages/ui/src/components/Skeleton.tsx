export type SkeletonProps = {
  width?: number | string;
  height?: number | string;
  radius?: number | string;
};

export function Skeleton({ width = "100%", height = 16, radius = 4 }: SkeletonProps) {
  return <div className="skeleton" style={{ width, height, borderRadius: radius }} aria-hidden="true" />;
}
