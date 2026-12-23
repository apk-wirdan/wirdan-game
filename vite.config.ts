import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

// base './' agar hasil build bisa di-hosting dari sub-folder mana pun
// (Cloudflare Pages, artifact, atau server statis biasa).
export default defineConfig({
  base: './',
  plugins: [tailwindcss()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
    assetsInlineLimit: 0,
    rolldownOptions: { input: { game: 'index.html', admin: 'admin.html' } },
  },
});
