import { useState, type ReactNode } from "react";
import { RotateCcw, Search, SlidersHorizontal } from "lucide-react";
import { Button } from "./button";
import { Input } from "./primitives";

interface FilterBarProps {
  searchValue: string;
  onSearchChange: (value: string) => void;
  onSearchSubmit: () => void;
  searchPlaceholder?: string;
  /** Jumlah filter aktif selain pencarian (untuk badge angka di tombol Filter mobile). */
  activeFilterCount?: number;
  /** Opsional: tombol reset filter saat ada filter aktif. */
  onResetFilters?: () => void;
  /** Elemen filter (<select>, dll.) yang tampil inline di desktop dan collapsible grid di mobile. */
  children?: ReactNode;
}

/**
 * Reusable FilterBar responsif untuk DataTable:
 * - Desktop (`sm:`): Input pencarian + seluruh filter tampil sejajar 1 baris.
 * - Mobile (`< sm`): Baris atas hanya Input pencarian + tombol ikon Filter (dengan badge jumlah aktif);
 *   opsi filter lain dibuka/tutup halus di dalam panel grid 2 kolom agar tidak bertumpuk acak.
 */
export function FilterBar({
  searchValue,
  onSearchChange,
  onSearchSubmit,
  searchPlaceholder = "Cari...",
  activeFilterCount = 0,
  onResetFilters,
  children,
}: FilterBarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="w-full space-y-2">
      {/* Baris Utama: Search + Tombol Filter (mobile) + Filter inline (desktop) */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSearchSubmit();
        }}
        className="flex flex-wrap items-center gap-2"
      >
        <div className="relative flex-1 sm:w-56 sm:flex-initial">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder={searchPlaceholder}
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            className="h-9 w-full pl-8 text-sm"
          />
        </div>

        {/* Mobile-only toggle tombol Filter */}
        {children && (
          <Button
            type="button"
            size="sm"
            variant={mobileOpen || activeFilterCount > 0 ? "secondary" : "outline"}
            onClick={() => setMobileOpen((v) => !v)}
            className="h-9 shrink-0 gap-1.5 rounded-md px-2.5 text-xs sm:hidden"
            aria-expanded={mobileOpen}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Filter</span>
            {activeFilterCount > 0 && (
              <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                {activeFilterCount}
              </span>
            )}
          </Button>
        )}

        {/* Desktop-only inline filters */}
        {children && <div className="hidden flex-wrap items-center gap-2 sm:flex">{children}</div>}

        <Button type="submit" size="sm" variant="outline" className="h-9 shrink-0 px-2.5" aria-label="Cari">
          <Search className="h-4 w-4" />
        </Button>

        {onResetFilters && activeFilterCount > 0 && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={onResetFilters}
            className="hidden h-9 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground sm:inline-flex"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </Button>
        )}
      </form>

      {/* Mobile-only collapsible filter panel (grid 2 kolom rapi) */}
      {children && (
        <div
          className={`grid transition-all duration-200 ease-out sm:hidden ${
            mobileOpen ? "grid-rows-[1fr] opacity-100" : "pointer-events-none grid-rows-[0fr] opacity-0"
          }`}
          aria-hidden={!mobileOpen}
        >
          <div className="overflow-hidden">
            <div className="space-y-2 rounded-xl border bg-muted/30 p-2.5">
              <div className="grid grid-cols-2 gap-2 [&>*]:w-full">{children}</div>
              {onResetFilters && activeFilterCount > 0 && (
                <div className="flex justify-end pt-0.5">
                  <button
                    type="button"
                    onClick={onResetFilters}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset filter
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
