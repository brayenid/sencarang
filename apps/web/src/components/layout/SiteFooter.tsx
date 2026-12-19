import { ThemeToggle } from "@/components/ui/theme-toggle";

const APP_NAME = import.meta.env.VITE_APP_NAME || "Sencarang";

/** Footer bersama: kredit di kiri, pemilih tema terang/gelap di kanan. */
export function SiteFooter({ className = "" }: { className?: string }) {
  return (
    <footer className={`flex items-center justify-between gap-3 border-t px-4 py-3 text-xs text-muted-foreground ${className}`}>
      <span>
        &copy; {APP_NAME} {new Date().getFullYear()}
      </span>
      <ThemeToggle />
    </footer>
  );
}
