import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";

type ToastVariant = "success" | "error";

interface ToastItem {
  id: number;
  message: string;
  variant: ToastVariant;
  leaving: boolean;
}

type Listener = (toast: { message: string; variant: ToastVariant }) => void;
const listeners = new Set<Listener>();

/**
 * Helper global untuk memunculkan toast pop-up di bagian atas layar.
 */
export const toast = {
  success(message: string) {
    listeners.forEach((fn) => fn({ message, variant: "success" }));
  },
  error(message: string) {
    listeners.forEach((fn) => fn({ message, variant: "error" }));
  },
};

/**
 * Viewport toast di atas tengah layar dengan animasi pop-in "cling" lalu mengecil dan hilang.
 */
export function ToastViewport() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    const onToast: Listener = ({ message, variant }) => {
      const id = Date.now() + Math.random();
      setItems((prev) => [...prev.slice(-2), { id, message, variant, leaving: false }]);

      // Mulai animasi mengecil setelah 2.4 detik
      window.setTimeout(() => {
        setItems((prev) => prev.map((it) => (it.id === id ? { ...it, leaving: true } : it)));
      }, 2400);

      // Hapus dari DOM setelah animasi keluar selesai
      window.setTimeout(() => {
        setItems((prev) => prev.filter((it) => it.id !== id));
      }, 2680);
    };

    listeners.add(onToast);
    return () => {
      listeners.delete(onToast);
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-[100] flex flex-col items-center gap-2 px-4">
      {items.map((item) => (
        <div
          key={item.id}
          role="status"
          aria-live="polite"
          className={`pointer-events-auto flex max-w-md items-center gap-2.5 rounded-full border px-4 py-2.5 text-xs font-medium shadow-lg backdrop-blur sm:text-sm ${
            item.leaving ? "animate-toast-out" : "animate-toast-in"
          } ${
            item.variant === "error"
              ? "border-destructive/30 bg-destructive text-destructive-foreground"
              : "border-emerald-500/30 bg-card/95 text-foreground"
          }`}
        >
          {item.variant === "error" ? (
            <AlertCircle className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
          )}
          <span>{item.message}</span>
        </div>
      ))}
    </div>
  );
}
