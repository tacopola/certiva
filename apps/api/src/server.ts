import { env } from "./config/env";
import { createApp } from "./app";
import { startExpiryCron } from "./modules/notifications/expiry.job";

const app = createApp();

app.listen(env.PORT, () => {
  console.log(`[server] Listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
});

startExpiryCron();
