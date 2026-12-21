import { createApiApp } from "../server/app.js";

// Reuse the warm Express + PhantomSwarm instance across invocations within a single container
const { app } = createApiApp({ realtimeWs: false });

export default app;
