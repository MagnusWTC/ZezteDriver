import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function bilibiliToyHtmlPlugin(enabled: boolean): Plugin {
  return {
    name: 'bilibili-toy-html-transform',
    transformIndexHtml(html) {
      if (!enabled) return html;
      return html
        .replace(/<link[^>]*fonts\.(?:googleapis|gstatic)\.com[^>]*>\s*/gi, '')
        .replace(/<script>\s*var _hmt[\s\S]*?<\/script>\s*/i, '')
        .replace(
          '</head>',
          '    <script src="//s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js"></script>\n  </head>'
        );
    },
    closeBundle() {
      if (!enabled) return;
      // Remove Cloudflare Pages `_headers` from Toy build (not in Bilibili Toy extension whitelist)
      const headersFile = path.resolve(process.cwd(), 'dist-bilibili', '_headers');
      if (fs.existsSync(headersFile)) {
        fs.unlinkSync(headersFile);
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const isBilibiliToy = mode === 'bilibili' || process.env.VITE_BILIBILI_TOY === 'true';

  return {
    base: './',
    define: {
      'import.meta.env.VITE_BILIBILI_TOY': JSON.stringify(isBilibiliToy ? 'true' : 'false'),
    },
    plugins: [react(), bilibiliToyHtmlPlugin(isBilibiliToy)],
    build: {
      outDir: isBilibiliToy ? 'dist-bilibili' : 'dist',
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks: {
            three: ['three'],
            react: ['react', 'react-dom'],
          },
        },
      },
    },
  };
});
