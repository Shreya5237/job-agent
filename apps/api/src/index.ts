import { createApp } from './app.js';
import { getEnv } from './config/env.js';

const env = getEnv();
const app = createApp(undefined, { corsOrigin: env.CORS_ORIGIN });

app.listen(env.PORT, () => {
  console.log(`[job-agent-api] Listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
});
