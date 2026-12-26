import { resolve } from 'node:path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { createHandler } from './server/handler';

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env };
  const demo = mode === 'demo' ? resolve(env.DEMO_DATA_PATH || '.demo/state.json') : undefined;
  const api: Plugin = {
    name: 'bodrock-local-api',
    configureServer(server) { server.middlewares.use('/api/connect', createHandler(env, demo)); },
    configurePreviewServer(server) { server.middlewares.use('/api/connect', createHandler(env, demo)); },
  };
  return { plugins: [api, react(), tailwindcss()], server: { allowedHosts: env.CODEX_PREVIEW_HOST ? [env.CODEX_PREVIEW_HOST] : [] } };
});
