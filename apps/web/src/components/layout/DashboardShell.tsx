import { useEffect, useState, type ReactNode } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import {
  Activity,
  Award,
  BookMarked,
  BookOpen,
  ClipboardCheck,
  Globe2,
  History,
  Languages,
  LayoutDashboard,
  LogOut,
  MessageSquareText,
  PanelLeft,
  PlusCircle,
  Sheet,
  Sliders,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { signOut } from "@/lib/auth-client";
import { useCurrentUser } from "@/lib/use-current-user";
import { Button } from "@/components/ui/button";
import { SiteFooter } from "@/components/layout/SiteFooter";

const APP_NAME = import.meta.env.VITE_APP_NAME || "Sencarang";

const PAGE_TITLES: Record<string, string> = {
  "/dashboard": "Ringkasan",
  "/dashboard/history": "Riwayat Kontribusi Saya",
  "/dashboard/curation": "Antrean Kurasi",
  "/dashboard/curation/bulk": "Tambah Banyak Sekaligus",
  "/dashboard/curation/quick": "Kurasi Cepat",
  "/dashboard/dictionary": "Kamus",
  "/dashboard/dictionary/quick": "Edit Cepat Kamus",
  "/dashboard/prompts": "Bank Soal",
  "/dashboard/contributors": "Kontributor",
  "/dashboard/feedback": "Saran & Masukan",
  "/dashboard/translate": "Uji Penerjemah",
  "/dashboard/languages": "Master Bahasa",
  "/dashboard/users": "Pengguna & Role",
  "/dashboard/ai-settings": "Pengaturan AI",
  "/dashboard/system-status": "Status Sistem",
};

/**
 * Shell Dashboard bergaya `shadcn/ui dashboard-01`:
 * - Inset sidebar di kiri (dapat di-collapse di desktop & menjadi drawer di mobile)
 * - Tombol Quick Create ("Kontribusi Cepat") di bagian atas sidebar
 * - Grup navigasi terstruktur berbasis role (`sudo` | `curator` | `contributor`)
 * - Footer profil pengguna + tombol keluar
 * - Panel utama putih membulat (`rounded-xl border bg-card`) dengan header tipis & toggle sidebar
 */
export function DashboardShell({ children }: { children: ReactNode }) {
  const { user, loading } = useCurrentUser();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Shortcut Ctrl+B (atau Cmd+B di macOS) untuk buka/tutup sidebar
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        if (window.innerWidth < 1024) setMobileOpen((v) => !v);
        else setSidebarOpen((v) => !v);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/40 text-sm text-muted-foreground">
        Memuat dashboard...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const isSudo = user.role === "sudo";
  const isAdmin = user.role === "admin" || isSudo;
  const isCurator = user.role === "curator" || isAdmin;

  const pageTitle = location.pathname.startsWith("/dashboard/prompts/")
    ? "Detail & Keterkaitan Soal"
    : location.pathname.startsWith("/dashboard/contributors/")
      ? "Detail Kontributor"
      : location.pathname.startsWith("/dashboard/languages/")
        ? "Detail Bahasa & Ruang Sekolah"
        : location.pathname === "/dashboard/history" && isAdmin
          ? "Semua Riwayat Kontribusi"
          : (PAGE_TITLES[location.pathname] ?? "Dashboard");

  const mainNav = [
    { to: "/dashboard", label: "Ringkasan", icon: LayoutDashboard, show: true },
    {
      to: "/dashboard/history",
      label: isAdmin ? "Semua Riwayat" : "Riwayat Saya",
      icon: History,
      show: true,
    },
    { to: "/dashboard/curation", label: "Antrean Kurasi", icon: ClipboardCheck, show: isCurator },
    { to: "/dashboard/dictionary", label: "Kamus", icon: BookMarked, show: isCurator },
    { to: "/dashboard/prompts", label: "Bank Soal", icon: BookOpen, show: isCurator },
    { to: "/dashboard/contributors", label: "Kontributor", icon: Award, show: isCurator },
    { to: "/dashboard/feedback", label: "Saran & Masukan", icon: MessageSquareText, show: isCurator },
    { to: "/dashboard/translate", label: "Uji Penerjemah", icon: Languages, show: isCurator },
  ].filter((i) => i.show);

  const manageNav = [
    { to: "/dashboard/languages", label: "Master Bahasa", icon: Globe2, show: isAdmin },
    { to: "/dashboard/users", label: "Pengguna & Role", icon: Users, show: isAdmin },
    { to: "/dashboard/ai-settings", label: "Pengaturan AI", icon: Sliders, show: isSudo },
    { to: "/dashboard/system-status", label: "Status Sistem", icon: Activity, show: isSudo },
  ].filter((i) => i.show);

  const isActive = (path: string) =>
    path === "/dashboard"
      ? location.pathname === "/dashboard"
      : location.pathname.startsWith(path);

  const SidebarContent = (
    <div className="flex h-full flex-col overflow-hidden px-3 py-4">
      <div className="flex-1 space-y-5 overflow-y-auto pr-1">
        {/* Brand Header */}
        <div className="flex items-center justify-between px-2">
          <Link to="/" className="flex items-center" aria-label="Sencarang">
            <img
              src="/sencarang.png"
              alt="Sencarang"
              className="h-9 w-auto object-contain dark:grayscale dark:invert dark:brightness-110"
            />
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-md p-1 text-muted-foreground hover:bg-muted lg:hidden"
            aria-label="Tutup menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Quick Create CTA (dashboard-01 style) */}
        <div className="flex items-center gap-1.5 px-1">
          <Button
            asChild
            size="sm"
            className="h-9 flex-1 justify-start gap-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <Link to="/contribute">
              <PlusCircle className="h-4 w-4" />
              Kontribusi Cepat
            </Link>
          </Button>
          {isSudo && (
            <Button asChild size="sm" variant="outline" className="h-9 w-9 shrink-0 rounded-lg p-0" title="Penerjemah (Tab Baru)">
              <a href="/translate" target="_blank" rel="noopener noreferrer">
                <Languages className="h-4 w-4" />
              </a>
            </Button>
          )}
        </div>

        {/* Main Navigation */}
        <div className="space-y-1">
          {mainNav.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-card text-foreground shadow-sm ring-1 ring-border/70"
                    : "text-muted-foreground hover:bg-muted/80 hover:text-foreground"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>

        {/* Secondary / Management Group */}
        {manageNav.length > 0 && (
          <div className="space-y-1">
            <p className="px-2.5 pb-1 text-xs font-medium text-muted-foreground">Manajemen</p>
            {manageNav.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition ${
                    active
                      ? "bg-card text-foreground shadow-sm ring-1 ring-border/70"
                      : "text-muted-foreground hover:bg-muted/80 hover:text-foreground"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom User Footer (selalu menempel di bawah, tidak ikut scroll) */}
      <div className="mt-3 shrink-0 border-t pt-3">
        <div className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5">
          <Link
            to="/account"
            onClick={() => setMobileOpen(false)}
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md transition hover:opacity-80"
            title="Atur Akun"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold uppercase text-primary">
              {user.name.slice(0, 2)}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold">{user.name}</p>
              <p className="truncate text-[11px] text-muted-foreground">{user.email}</p>
            </div>
          </Link>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 shrink-0 p-0 text-muted-foreground hover:text-foreground"
            onClick={() => signOut()}
            title="Keluar"
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="dashboard-scope flex min-h-screen bg-muted/40">
      {/* Desktop Sidebar sticky setinggi layar (max-h-screen), menu scroll sendiri, footer tetap di bawah */}
      <aside
        className={`sticky top-0 hidden h-screen max-h-screen shrink-0 overflow-hidden transition-all duration-200 ease-out lg:block ${
          sidebarOpen ? "w-64 opacity-100" : "w-0 opacity-0"
        }`}
      >
        <div className="h-full w-64">{SidebarContent}</div>
      </aside>

      {/* Mobile Drawer: backdrop penuh + container drawer & isinya slide in bersamaan */}
      <div
        className={`fixed inset-0 z-50 lg:hidden ${
          mobileOpen ? "pointer-events-auto" : "pointer-events-none"
        }`}
        aria-hidden={!mobileOpen}
      >
        <div
          className={`fixed inset-0 bg-black/40 transition-opacity duration-300 ease-out ${
            mobileOpen ? "opacity-100" : "opacity-0"
          }`}
          onClick={() => setMobileOpen(false)}
        />
        <div
          className={`fixed inset-y-0 left-0 z-10 w-64 bg-background shadow-xl transition-transform duration-300 ease-out will-change-transform ${
            mobileOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          {SidebarContent}
        </div>
      </div>

      {/* Inset Main Container (edge-to-edge di mobile, inset rounded di desktop) */}
      <div className="flex min-w-0 flex-1 flex-col p-0 lg:p-3">
        <div className="flex min-h-screen flex-1 flex-col overflow-hidden bg-card lg:min-h-[calc(100vh-1.5rem)] lg:rounded-xl lg:border lg:shadow-sm">
          {/* Site Header */}
          <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between border-b bg-card/95 px-3 backdrop-blur sm:px-4 lg:h-12">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  if (window.innerWidth < 1024) setMobileOpen(true);
                  else setSidebarOpen((v) => !v);
                }}
                className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground lg:p-1.5"
                aria-label="Toggle Sidebar"
                title="Buka / Tutup Sidebar (Ctrl+B)"
              >
                <PanelLeft className="h-4 w-4" />
              </button>
              <span className="h-4 w-px bg-border" />
              <h1 className="truncate text-sm font-semibold tracking-tight">{pageTitle}</h1>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {location.pathname === "/dashboard/users" && isAdmin && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => window.dispatchEvent(new CustomEvent("sencarang:open-create-user"))}
                  className="h-8 gap-1.5 rounded-lg bg-primary px-2.5 text-xs text-primary-foreground hover:bg-primary/90 sm:px-3 sm:text-sm"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  <span className="sm:hidden">Akun</span>
                  <span className="hidden sm:inline">Buat Akun Baru</span>
                </Button>
              )}
              {location.pathname === "/dashboard/languages" && isAdmin && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    window.dispatchEvent(new CustomEvent("sencarang:open-create-language"))
                  }
                  className="h-8 gap-1.5 rounded-lg bg-primary px-2.5 text-xs text-primary-foreground hover:bg-primary/90 sm:px-3 sm:text-sm"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  <span className="sm:hidden">Bahasa</span>
                  <span className="hidden sm:inline">Tambah Bahasa</span>
                </Button>
              )}
              {location.pathname === "/dashboard/prompts" && isCurator && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    window.dispatchEvent(new CustomEvent("sencarang:open-create-prompt"))
                  }
                  className="h-8 gap-1.5 rounded-lg bg-primary px-2.5 text-xs text-primary-foreground hover:bg-primary/90 sm:px-3 sm:text-sm"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  <span className="sm:hidden">Soal</span>
                  <span className="hidden sm:inline">Tambah Soal</span>
                </Button>
              )}
              {location.pathname === "/dashboard/dictionary" && isCurator && (
                <Button
                  asChild
                  size="sm"
                  variant="outline"
                  className="h-8 gap-1 rounded-lg px-2 text-xs sm:gap-1.5 sm:px-3 sm:text-sm"
                >
                  <Link to="/dashboard/dictionary/quick">
                    <Sheet className="h-3.5 w-3.5" />
                    <span className="sm:hidden">Edit Cepat</span>
                    <span className="hidden sm:inline">Edit Cepat Kamus</span>
                  </Link>
                </Button>
              )}
              {location.pathname === "/dashboard/curation" && isCurator && (
                <>
                  <Button
                    asChild
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1 rounded-lg px-2 text-xs sm:gap-1.5 sm:px-3 sm:text-sm"
                  >
                    <Link to="/dashboard/curation/quick">
                      <ClipboardCheck className="h-3.5 w-3.5" />
                      <span className="sm:hidden">Kurasi</span>
                      <span className="hidden sm:inline">Kurasi Cepat</span>
                    </Link>
                  </Button>
                  <Button
                    asChild
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1 rounded-lg px-2 text-xs sm:gap-1.5 sm:px-3 sm:text-sm"
                  >
                    <Link to="/dashboard/curation/bulk">
                      <Sheet className="h-3.5 w-3.5" />
                      <span className="sm:hidden">Massal</span>
                      <span className="hidden sm:inline">Tambah Banyak</span>
                    </Link>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() =>
                      window.dispatchEvent(new CustomEvent("sencarang:open-quick-contribute"))
                    }
                    className="h-8 gap-1 rounded-lg bg-primary px-2 text-xs text-primary-foreground hover:bg-primary/90 sm:gap-1.5 sm:px-3 sm:text-sm"
                  >
                    <PlusCircle className="h-3.5 w-3.5" />
                    <span className="sm:hidden">Tambah</span>
                    <span className="hidden sm:inline">Kontribusi Cepat</span>
                  </Button>
                </>
              )}
              {user.role === "contributor" && (
                <Button
                  asChild
                  size="sm"
                  className="h-8 gap-1.5 rounded-lg bg-primary px-2.5 text-xs text-primary-foreground hover:bg-primary/90 sm:px-3 sm:text-sm"
                >
                  <Link to="/contribute">
                    <PlusCircle className="h-3.5 w-3.5" />
                    <span className="sm:hidden">Tambah</span>
                    <span className="hidden sm:inline">Kontribusi</span>
                  </Link>
                </Button>
              )}
            </div>
          </header>

          {/* Main View Content */}
          <main className="flex-1 p-4 sm:p-5 lg:p-6">{children}</main>
          <SiteFooter />
        </div>
      </div>
    </div>
  );
}
