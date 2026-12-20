import { useState } from "react";
import { BrowserRouter, Link, Route, Routes, useLocation } from "react-router-dom";
import { ChevronDown, Info, Languages, LayoutDashboard, LogIn, LogOut, Menu, MessageSquarePlus, PenLine, UserCog, X } from "lucide-react";
import { signOut } from "@/lib/auth-client";
import { useCurrentUser } from "@/lib/use-current-user";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PageContainer } from "@/components/ui/page-container";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { BackgroundAccent } from "@/components/ui/bg-accent";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { ToastViewport } from "@/components/ui/toast";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { LandingPage } from "@/pages/LandingPage";
import { AboutPage } from "@/pages/AboutPage";
import { FeedbackPage } from "@/pages/FeedbackPage";
import { FeedbackDashboardPage } from "@/pages/FeedbackDashboardPage";
import { DictionaryPage } from "@/pages/DictionaryPage";
import { QuickDictionaryEditPage } from "@/pages/QuickDictionaryEditPage";
import { ContributePage } from "@/pages/ContributePage";
import { TranslatePage } from "@/pages/TranslatePage";
import { LoginPage } from "@/pages/LoginPage";
import { RegisterPage } from "@/pages/RegisterPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { PromptDetailPage } from "@/pages/PromptDetailPage";
import { ContributorsPage } from "@/pages/ContributorsPage";
import { ContributorDetailPage } from "@/pages/ContributorDetailPage";
import { LanguageDetailPage } from "@/pages/LanguageDetailPage";
import { BulkContributePage } from "@/pages/BulkContributePage";
import { QuickCurationPage } from "@/pages/QuickCurationPage";
import { SystemTestPage } from "@/pages/SystemTestPage";
import { AiSettingsPage } from "@/pages/AiSettingsPage";
import { AccountSettingsPage } from "@/pages/AccountSettingsPage";
import { OAuthCallbackPage } from "@/pages/OAuthCallbackPage";
import { ErrorPage } from "@/pages/ErrorPage";

const APP_NAME = import.meta.env.VITE_APP_NAME || "Sencarang";

function PublicLayout({ children }: { children: React.ReactNode }) {
  const { user } = useCurrentUser();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const hasMobileStickyBar = location.pathname === "/contribute";

  return (
    <div className="relative flex min-h-screen flex-col bg-background">
      <BackgroundAccent />
      <header className="sticky top-0 z-20 border-b border-border/70 bg-background/95 shadow-none backdrop-blur">
        <PageContainer className="flex h-16 items-center justify-between">
          <Link
            to="/"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center"
            aria-label="Sencarang"
          >
            <img
              src="/sencarang.png"
              alt="Sencarang"
              className="h-9 w-auto object-contain dark:grayscale dark:invert dark:brightness-110"
            />
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden items-center gap-2 sm:flex">
            <Button asChild variant="ghost" size="sm" className="rounded-full">
              <Link to="/about">
                <Info className="h-4 w-4" />
                Tentang
              </Link>
            </Button>
            <Button asChild variant="ghost" size="sm" className="rounded-full">
              <Link to="/feedback">
                <MessageSquarePlus className="h-4 w-4" />
                Saran
              </Link>
            </Button>
            <Button asChild variant="ghost" size="sm" className="rounded-full">
              <Link to="/contribute">
                <PenLine className="h-4 w-4" />
                Kontribusi
              </Link>
            </Button>
            {user?.role === "sudo" && (
              <Button asChild variant="ghost" size="sm" className="rounded-full">
                <Link to="/translate">
                  <Languages className="h-4 w-4" />
                  Penerjemah
                </Link>
              </Button>
            )}
            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="gap-2 rounded-full pl-2 pr-3">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-[11px] font-bold uppercase text-primary-foreground">
                      {user.name.slice(0, 2)}
                    </span>
                    <span className="max-w-[120px] truncate text-xs font-semibold">
                      {user.name}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel className="font-normal">
                    <p className="text-xs font-semibold text-foreground">{user.name}</p>
                    <p className="truncate text-[11px] text-muted-foreground">{user.email}</p>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link to="/dashboard">
                      <LayoutDashboard className="h-4 w-4" />
                      Dashboard
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/account">
                      <UserCog className="h-4 w-4" />
                      Atur Akun
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => signOut()}
                    className="text-destructive focus:text-destructive"
                  >
                    <LogOut className="h-4 w-4" />
                    Keluar
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button asChild size="sm" className="h-8 gap-1.5 rounded-lg px-3 text-xs">
                <Link to="/login">
                  <LogIn className="h-3.5 w-3.5" />
                  Masuk
                </Link>
              </Button>
            )}
          </nav>

          {/* Mobile Hamburger Button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="inline-flex items-center justify-center rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground sm:hidden"
            aria-label="Buka menu navigasi"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </PageContainer>

        {/* Mobile Combined Menu (Transisi buka & tutup halus via CSS grid-rows) */}
        <div
          className={`grid transition-all duration-200 ease-out sm:hidden ${
            mobileMenuOpen ? "grid-rows-[1fr] border-t opacity-100" : "grid-rows-[0fr] opacity-0"
          }`}
        >
          <div className="overflow-hidden bg-card">
            <PageContainer className="space-y-3 py-4">
              {user && (
                <div className="flex items-center gap-3 rounded-xl bg-muted/50 p-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold uppercase text-primary-foreground">
                    {user.name.slice(0, 2)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{user.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-1">
                <Link
                  to="/about"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
                >
                  <Info className="h-4 w-4 text-primary" />
                  Tentang
                </Link>
                <Link
                  to="/feedback"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
                >
                  <MessageSquarePlus className="h-4 w-4 text-primary" />
                  Saran &amp; Masukan
                </Link>
                <Link
                  to="/contribute"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
                >
                  <PenLine className="h-4 w-4 text-primary" />
                  Kontribusi
                </Link>
                {user?.role === "sudo" && (
                  <Link
                    to="/translate"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
                  >
                    <Languages className="h-4 w-4 text-primary" />
                    Penerjemah
                  </Link>
                )}
                {user && (
                  <>
                    <Link
                      to="/dashboard"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
                    >
                      <LayoutDashboard className="h-4 w-4 text-primary" />
                      Dashboard
                    </Link>
                    <Link
                      to="/account"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
                    >
                      <UserCog className="h-4 w-4 text-primary" />
                      Atur Akun
                    </Link>
                  </>
                )}
              </div>

              <div className="flex items-center justify-between border-t pt-3">
                <span className="text-xs font-medium text-muted-foreground">Tema</span>
                <ThemeToggle />
              </div>

              <div className="border-t pt-3">
                {user ? (
                  <Button
                    variant="outline"
                    className="h-10 w-full justify-center gap-2 rounded-xl text-destructive hover:text-destructive"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      signOut();
                    }}
                  >
                    <LogOut className="h-4 w-4" />
                    Keluar
                  </Button>
                ) : (
                  <Button asChild size="sm" className="h-9 w-full rounded-lg text-xs">
                    <Link to="/login" onClick={() => setMobileMenuOpen(false)}>
                      <LogIn className="h-3.5 w-3.5" />
                      Masuk
                    </Link>
                  </Button>
                )}
              </div>
            </PageContainer>
          </div>
        </div>
      </header>
      <main className="flex-1 py-6">
        <PageContainer>{children}</PageContainer>
      </main>
      {!hasMobileStickyBar && <SiteFooter className="mt-auto" />}
    </div>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <ToastViewport />
      <BrowserRouter>
        <Routes>
        <Route
          path="/"
          element={
            <PublicLayout>
              <LandingPage />
            </PublicLayout>
          }
        />
        <Route
          path="/about"
          element={
            <PublicLayout>
              <AboutPage />
            </PublicLayout>
          }
        />
        <Route
          path="/feedback"
          element={
            <PublicLayout>
              <FeedbackPage />
            </PublicLayout>
          }
        />
        <Route
          path="/contribute"
          element={
            <PublicLayout>
              <ContributePage />
            </PublicLayout>
          }
        />
        <Route
          path="/translate"
          element={
            <PublicLayout>
              <TranslatePage />
            </PublicLayout>
          }
        />
        <Route
          path="/login"
          element={
            <PublicLayout>
              <LoginPage />
            </PublicLayout>
          }
        />
        <Route
          path="/register"
          element={
            <PublicLayout>
              <RegisterPage />
            </PublicLayout>
          }
        />
        <Route
          path="/account"
          element={
            <PublicLayout>
              <AccountSettingsPage />
            </PublicLayout>
          }
        />
        <Route path="/auth/callback" element={<OAuthCallbackPage />} />

        {/* Semua halaman Dashboard memakai shadcn dashboard-01 Shell */}
        <Route
          path="/dashboard"
          element={
            <DashboardShell>
              <DashboardPage section="overview" />
            </DashboardShell>
          }
        />
        <Route
          path="/dashboard/history"
          element={
            <DashboardShell>
              <DashboardPage section="my-history" />
            </DashboardShell>
          }
        />
        <Route
          path="/dashboard/curation"
          element={
            <DashboardShell>
              <DashboardPage section="curation" />
            </DashboardShell>
          }
        />
        <Route
          path="/dashboard/curation/bulk"
          element={
            <DashboardShell>
              <BulkContributePage />
            </DashboardShell>
          }
        />
        <Route
          path="/dashboard/curation/quick"
          element={
            <DashboardShell>
              <QuickCurationPage />
            </DashboardShell>
          }
        />
        <Route
          path="/dashboard/dictionary"
          element={
            <DashboardShell>
              <DictionaryPage />
            </DashboardShell>
          }
        />
        <Route
          path="/dashboard/dictionary/quick"
          element={
            <DashboardShell>
              <QuickDictionaryEditPage />
            </DashboardShell>
          }
        />
        <Route
          path="/dashboard/prompts"
          element={
            <DashboardShell>
              <DashboardPage section="prompts" />
            </DashboardShell>
          }
        />
        <Route
          path="/dashboard/prompts/:id"
          element={
            <DashboardShell>
              <PromptDetailPage />
            </DashboardShell>
          }
        />
        <Route
          path="/dashboard/contributors"
          element={
            <DashboardShell>
              <ContributorsPage />
            </DashboardShell>
          }
        />
        <Route
          path="/dashboard/contributors/:id"
          element={
            <DashboardShell>
              <ContributorDetailPage />
            </DashboardShell>
          }
        />
        <Route
          path="/dashboard/feedback"
          element={
            <DashboardShell>
              <FeedbackDashboardPage />
            </DashboardShell>
          }
        />
        <Route
          path="/dashboard/translate"
          element={
            <DashboardShell>
              <TranslatePage mode="technical" />
            </DashboardShell>
          }
        />
        <Route
          path="/dashboard/languages"
          element={
            <DashboardShell>
              <DashboardPage section="languages" />
            </DashboardShell>
          }
        />
        <Route
          path="/dashboard/languages/:code"
          element={
            <DashboardShell>
              <LanguageDetailPage />
            </DashboardShell>
          }
        />
        <Route
          path="/dashboard/users"
          element={
            <DashboardShell>
              <DashboardPage section="users" />
            </DashboardShell>
          }
        />
        <Route
          path="/dashboard/system-status"
          element={
            <DashboardShell>
              <SystemTestPage />
            </DashboardShell>
          }
        />
        <Route
          path="/dashboard/ai-settings"
          element={
            <DashboardShell>
              <AiSettingsPage />
            </DashboardShell>
          }
        />

        {/* Halaman Error Expected (400, 403, 500, 503) & Catch-all 404 */}
        <Route
          path="/error/400"
          element={
            <PublicLayout>
              <ErrorPage code={400} />
            </PublicLayout>
          }
        />
        <Route
          path="/error/403"
          element={
            <PublicLayout>
              <ErrorPage code={403} />
            </PublicLayout>
          }
        />
        <Route
          path="/error/500"
          element={
            <PublicLayout>
              <ErrorPage code={500} />
            </PublicLayout>
          }
        />
        <Route
          path="/error/503"
          element={
            <PublicLayout>
              <ErrorPage code={503} />
            </PublicLayout>
          }
        />
        <Route
          path="*"
          element={
            <PublicLayout>
              <ErrorPage code={404} />
            </PublicLayout>
          }
        />
      </Routes>
    </BrowserRouter>
    </ErrorBoundary>
  );
}
