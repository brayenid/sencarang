import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Container full-width reusable untuk halaman publik/utama.
 * Memanfaatkan lebar layar secara penuh dengan padding horizontal responsif yang rapi.
 */
export function PageContainer({
  children,
  className,
  ...props
}: HTMLAttributes<HTMLDivElement> & { children: ReactNode }) {
  return (
    <div className={cn("w-full px-4 sm:px-6 lg:px-8", className)} {...props}>
      {children}
    </div>
  );
}

/**
 * Panel permukaan reusable dengan sudut membulat modern, border tipis, dan shadow halus bernuansa navy.
 */
export function SurfacePanel({
  children,
  className,
  ...props
}: HTMLAttributes<HTMLDivElement> & { children: ReactNode }) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-border/80 bg-card text-card-foreground shadow-[0_2px_14px_-4px_rgba(20,40,91,0.08)]",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
