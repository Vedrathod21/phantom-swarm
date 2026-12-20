import { createApiApp } from "../server/app.ts";

// Reuse the warm Express + PhantomSwarm instance across invocations within a single container
const { app } = createApiApp({ realtimeWs: false });

export default app;
