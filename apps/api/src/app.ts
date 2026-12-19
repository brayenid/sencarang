import cors from "cors";
import express from "express";
import { toNodeHandler } from "better-auth/node";
import { env } from "./config/env.js";
import { auth } from "./config/auth.js";
import { apiRouter } from "./routes/index.js";
import { errorHandler } from "./middleware/error.middleware.js";

/**
 * Instance Express utama yang dipisahkan dari `app.listen()`
 * agar dapat dijalankan baik di server lokal (`src/index.ts`) maupun Vercel Serverless (`api/index.ts`).
 */
export const app = express();

app.use(
  cors({
    origin: env.TRUSTED_ORIGINS,
    credentials: true,
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
  })
);

// Better Auth handler HARUS dipasang sebelum express.json() agar stream body tidak dikonsumsi duluan
app.all("/api/auth/*splat", toNodeHandler(auth));

app.use(express.json({ limit: "1mb" }));
app.use("/api", apiRouter);
app.use(errorHandler);

export default app;
