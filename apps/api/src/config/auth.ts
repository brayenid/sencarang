import { betterAuth } from "better-auth";
import { pool } from "./db.js";
import { env } from "./env.js";

/**
 * Instance Better Auth yang terhubung langsung ke PostgreSQL pool aplikasi.
 * Mendukung:
 * - Email & Password untuk kontributor, kurator, dan sudo.
 * - Role RBAC (`sudo` | `curator` | `contributor`) pada field tambahan user.
 * - Kesiapan integrasi SSO (Google OAuth2 aktif otomatis bila `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` diisi).
 */
export const auth = betterAuth({
  database: pool,
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  trustedOrigins: env.TRUSTED_ORIGINS,
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "contributor",
        input: false, // Mencegah user mengubah role sendiri saat signUp
      },
      phone: {
        type: "string",
        required: false,
        input: true,
      },
      village: {
        type: "string",
        required: false,
        input: true,
      },
    },
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
  },
  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: ["google"],
      allowDifferentEmails: true,
    },
  },
  ...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
    ? {
        socialProviders: {
          google: {
            clientId: env.GOOGLE_CLIENT_ID,
            clientSecret: env.GOOGLE_CLIENT_SECRET,
          },
        },
      }
    : {}),
  advanced: {
    useSecureCookies: env.COOKIE_SECURE,
    defaultCookieAttributes: {
      sameSite: env.COOKIE_SECURE ? "none" : "lax",
      secure: env.COOKIE_SECURE,
      ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
    },
  },
});
