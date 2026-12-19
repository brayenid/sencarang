import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "./button";

/** Definisi satu kolom pada komponen `DataTable` reusable. */
export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: "left" | "center" | "right";
  className?: string;
  render: (row: T) => ReactNode;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  rowKey: (row: T) => string;
  total?: number;
  hasMore?: boolean;
  loading?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  toolbar?: ReactNode;
  emptyMessage?: string;
}

/**
 * Komponen tabel reusable bergaya Material 3 modern dengan:
 * - Slot toolbar untuk pencarian & filter
 * - Tampilan tabel responsif dengan horizontal scroll
 * - Paginasi **Load More** beserta indikator jumlah data ("Menampilkan X dari Y data")
 */
export function DataTable<T>({
  columns,
  data,
  rowKey,
  total,
  hasMore = false,
  loading = false,
  loadingMore = false,
  onLoadMore,
  toolbar,
  emptyMessage = "Tidak ada data yang sesuai filter.",
}: DataTableProps<T>) {
  const totalCount = total ?? data.length;

  return (
    <div className="space-y-3">
      {toolbar && <div className="flex flex-wrap items-center gap-2">{toolbar}</div>}

      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className={`px-4 py-3 ${
                      col.align === "right"
                        ? "text-right"
                        : col.align === "center"
                          ? "text-center"
                          : "text-left"
                    } ${col.className ?? ""}`}
                  >
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {loading ? (
                <tr>
                  <td colSpan={columns.length} className="px-4 py-10 text-center text-muted-foreground">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Memuat data...
                    </span>
                  </td>
                </tr>
              ) : data.length === 0 ? (
                <tr>
                  <td colSpan={columns.length} className="px-4 py-10 text-center text-muted-foreground">
                    {emptyMessage}
                  </td>
                </tr>
              ) : (
                data.map((row) => (
                  <tr key={rowKey(row)} className="transition-colors hover:bg-muted/30">
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={`px-4 py-3 align-middle ${
                          col.align === "right"
                            ? "text-right"
                            : col.align === "center"
                              ? "text-center"
                              : "text-left"
                        } ${col.className ?? ""}`}
                      >
                        {col.render(row)}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Footer: Jumlah data & tombol Load More */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
          <span className="tabular-nums">
            Menampilkan <strong className="text-foreground">{data.length}</strong> dari{" "}
            <strong className="text-foreground">{totalCount}</strong> data
          </span>
          {hasMore && onLoadMore && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              disabled={loadingMore}
              onClick={onLoadMore}
            >
              {loadingMore ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Memuat...
                </>
              ) : (
                "Muat Lebih Banyak (Load More)"
              )}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
