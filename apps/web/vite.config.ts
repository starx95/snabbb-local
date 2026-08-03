import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Fix for __dirname in ESM modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig(({ mode }) => {

  // Load env variables from the root directory
  const env = loadEnv(mode, '.', '');

  const isDev = mode === "development";

  return {
    server: {
      port: 3000,
      host: '0.0.0.0',
      strictPort: false,
      allowedHosts: true,
      hmr: {
        clientPort: 3000,
      },
      proxy: isDev ? {
        '/auth/verify': {
          target: 'http://localhost:8787',
          changeOrigin: true,
          secure: false,
        },
        // ── /v1/* → Worker (rewrite to /api/v1/*) ──────────
        '/v1': {
          target: 'http://localhost:8787',  // ← was 127.0.0.1
          changeOrigin: true,
          secure: false,
          rewrite: (p) => `/api${p}`,
        },

        '/api': {
          target: 'http://localhost:8787',  // ← was 127.0.0.1
          changeOrigin: true,
          secure: false,
        },

        // ── Direct local Odoo (bypasses Worker) ────────────
        '/web': {
          target: 'http://localhost:8069',
          changeOrigin: true,
          secure: false,
        },
        '/jsonrpc': {
          target: 'http://localhost:8069',
          changeOrigin: true,
          secure: false,
        },
        '/auth_saml': {
          target: 'http://localhost:8069',
          changeOrigin: true,
          secure: false,
        },
        '/event': {
          target: 'http://localhost:8069',
          changeOrigin: true,
          secure: false,
        },

        // ── Mini apps ───────────────────────────────────────
        '/mini': {
          target: 'http://localhost:3001',
          changeOrigin: true,
          secure: false,
          ws: true,
          rewrite: (p) => p.replace(/^\/mini/, ''),
        },

      } : undefined,
    },

    plugins: [react()],

    define: {
      // Expose process.env.API_KEY to the frontend as required by Google GenAI guidelines
      'process.env.API_KEY': JSON.stringify(env.API_KEY || env.GEMINI_API_KEY),
    },

    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
  };
});