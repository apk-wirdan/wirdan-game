// Membungkus dev/showcase.html menjadi satu file HTML yang bisa dibuka / dibagikan langsung:
//   npx vite build -c dev/vite.showcase.ts      → dist-prototipe/index.html
import { defineConfig } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';

export default defineConfig({
  root: 'dev',
  logLevel: 'warn',
  build: { target: 'es2022', write: false, assetsInlineLimit: 1e8, cssCodeSplit: false, modulePreload: false, chunkSizeWarningLimit: 1e5, rolldownOptions: { input: 'dev/showcase.html' } },
  plugins: [{
    name: 'satu-file',
    enforce: 'post',
    generateBundle(_o, bundle) {
      const all = Object.values(bundle);
      let html = String((all.find((f) => f.fileName.endsWith('.html')) as { source: string }).source);
      html = html.replace(/<script type="module"[^>]*><\/script>|<link rel="(stylesheet|modulepreload)"[^>]*>/g, '');
      const css = all.filter((f) => f.fileName.endsWith('.css')).map((f) => (f as { source: string }).source).join('');
      const js = all.filter((f) => f.type === 'chunk').map((f) => (f as { code: string }).code).join('\n').replace(/<\/script/g, '<\\/script');
      if (css) html = html.replace('</head>', () => `<style>${css}</style></head>`);
      html = html.replace('</body>', () => `<script type="module">${js}</script></body>`);
      mkdirSync('dist-prototipe', { recursive: true });
      writeFileSync('dist-prototipe/index.html', html.replace(/^<!doctype/i, '<!DOCTYPE'));
    },
  }],
});
