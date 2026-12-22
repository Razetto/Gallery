import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

export default defineConfig({
  output: 'server',
  // Logins live in D1, so Astro's KV-backed sessions are not needed.
  session: false,
  adapter: cloudflare({ imageService: 'passthrough' }),
  // Never inline scripts: the CSP in src/middleware.ts only allows files.
  vite: { build: { assetsInlineLimit: 0 } },
});
