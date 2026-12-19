import { app } from "./app.js";
import { env } from "./config/env.js";

app.listen(env.PORT, () => {
  console.log(`[API] Server berjalan di http://localhost:${env.PORT} (${env.NODE_ENV})`);
  console.log(`[API] Trusted origins: ${env.TRUSTED_ORIGINS.join(", ")}`);
});
