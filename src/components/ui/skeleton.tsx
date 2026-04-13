import { cn } from "@/lib/cn";

type SkeletonProps = {
  className?: string;
  "aria-hidden"?: boolean;
};

export function Skeleton({ className, ...rest }: SkeletonProps) {
  return (
    <div
      className={cn(
        "bg-surface-container-highest/80 animate-pulse rounded-md",
        className,
      )}
      {...rest}
    />
  );
}
