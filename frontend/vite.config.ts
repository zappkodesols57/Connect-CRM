import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// The browser only talks to Vite (dev) or nginx (prod); /api goes to Django.
// Same origin → Django session + CSRF cookies work without CORS.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const proxy = { "/api": { target: env.DJANGO_URL || "http://127.0.0.1:8000", changeOrigin: true } };
  return { plugins: [react()], server: { port: 5173, proxy }, preview: { port: 4173, proxy } };
});
