import { useEffect, useState } from "react";
import type { UserRole } from "@dayak/shared";
import { useSession } from "./auth-client";
import { apiFetch } from "./api";

export interface CurrentUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

/**
 * Hook untuk mengambil profil & role RBAC terbaru dari `/api/me` setiap kali sesi aktif.
 */
export function useCurrentUser() {
  const { data: session, isPending: sessionLoading } = useSession();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (sessionLoading) return;
    if (!session?.user) {
      setUser(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    apiFetch<{ data: CurrentUser }>("/api/me")
      .then((res) => {
        if (!cancelled) setUser(res.data);
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [session?.user?.id, sessionLoading]);

  return { user, loading: sessionLoading || loading };
}
