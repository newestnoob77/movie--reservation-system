import { defineConfig } from "vite";

// Same-origin /api calls in dev, so the backend needs no CORS setup.
export default defineConfig({
  server: { proxy: { "/api": "http://localhost:3000" } },
});
