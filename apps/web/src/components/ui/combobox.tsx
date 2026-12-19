import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Input } from "./primitives";

export interface ComboboxProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
  placeholder?: string;
  required?: boolean;
  emptyHint?: string;
}

/**
 * Komponen Combobox reusable yang mendukung:
 * - Pencarian cepat dari daftar opsi (misal `"Kampung, Kecamatan"`)
 * - Input manual bebas jika pilihan belum tersedia di daftar
 */
export function Combobox({
  id,
  value,
  onChange,
  options,
  placeholder = "Cari atau ketik manual...",
  required = false,
  emptyHint = "Tidak ada di daftar, tetap gunakan teks yang Anda ketik.",
}: ComboboxProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const query = value.trim().toLowerCase();
  const filtered = query
    ? options.filter((opt) => opt.toLowerCase().includes(query)).slice(0, 30)
    : options.slice(0, 30);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <Input
          id={id}
          required={required}
          value={value}
          autoComplete="off"
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
          }}
          className="pr-8"
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={() => setOpen((v) => !v)}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          aria-label="Tampilkan pilihan"
        >
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      </div>

      {open && (
        <div className="animate-scale-in absolute z-40 mt-1.5 max-h-56 w-full overflow-y-auto rounded-xl border bg-card p-1 shadow-lg">
          {filtered.length > 0 ? (
            filtered.map((opt) => (
              <button
                key={opt}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(opt);
                  setOpen(false);
                }}
                className={`flex w-full items-center rounded-lg px-2.5 py-2 text-left text-xs transition hover:bg-accent hover:text-accent-foreground ${
                  opt === value ? "bg-secondary font-semibold text-primary" : "text-foreground"
                }`}
              >
                {opt}
              </button>
            ))
          ) : (
            <p className="px-2.5 py-2 text-xs text-muted-foreground">{emptyHint}</p>
          )}
        </div>
      )}
    </div>
  );
}
