import { createAuthClient } from "better-auth/react";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000";

/**
 * Client Better Auth untuk React.
 * Mendukung Email/Password (login & registrasi kontributor) serta SSO sosial (Google).
 */
export const authClient = createAuthClient({
  baseURL: API_URL,
  fetchOptions: {
    credentials: "include",
  },
});

export const { useSession, signIn, signUp, signOut } = authClient;
