import { defineConfig, type Plugin } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { existsSync, readFileSync } from 'node:fs';

// Dev only: serves the private timetables to the local (no-account) mode.
const devSeed = (): Plugin => ({
  name: 'binome-dev-seed',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/__seed', (_req, res) => {
      const file = new URL('./private/seed.json', import.meta.url);
      if (!existsSync(file)) {
        res.statusCode = 404;
        return res.end();
      }
      res.setHeader('content-type', 'application/json');
      res.end(readFileSync(file));
    });
  },
});

export default defineConfig({
  base: process.env.BINOME_BASE ?? '/',
  plugins: [svelte(), devSeed()],
  // which version is running: set by tools/deploy.sh, "dev" otherwise
  define: {
    __BUILD__: JSON.stringify(process.env.BINOME_BUILD ?? 'dev'),
    __BUILT_AT__: JSON.stringify(process.env.BINOME_BUILT_AT ?? ''),
  },
  server: { port: 5199 },
  test: { include: ['src/**/*.test.ts'] },
});
