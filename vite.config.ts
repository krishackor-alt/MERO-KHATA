import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Allows root `index.html` on disk to point to prebuilt `./dist/assets/index.js` & `./dist/assets/index.css`
 * so static servers (GitHub Pages from `main` branch root, VS Code Live Server, etc.) never request raw `.tsx`
 * (which causes the "MIME type of application/octet-stream" error), while `vite` and `vite build`
 * still compile from `./src/main.tsx`.
 */
function staticFallbackEntryPlugin(): Plugin {
  return {
    name: 'mero-khata-static-entry',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return html
          .replace(/<link[^>]*data-static-bundle[^>]*>\s*/g, '')
          .replace(
            /<script[^>]*data-static-bundle[^>]*><\/script>/,
            '<script type="module" src="./src/main.tsx"></script>'
          );
      },
    },
  };
}

/**
 * Keeps PWA manifest and icon paths root-relative (`./manifest.webmanifest`, `./icon-192.png`, `./favicon.svg`)
 * in the final `dist/index.html` so `start_url: "./"` and icons resolve identically in both `dist/` and repo root.
 */
function preservePublicPwaPathsPlugin(): Plugin {
  return {
    name: 'mero-khata-preserve-public-pwa-paths',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const htmlAsset = bundle['index.html'];
      if (htmlAsset && htmlAsset.type === 'asset' && typeof htmlAsset.source === 'string') {
        htmlAsset.source = htmlAsset.source
          .replace('./assets/manifest.webmanifest', './manifest.webmanifest')
          .replace('./assets/icon-192.png', './icon-192.png')
          .replace('./assets/favicon.svg', './favicon.svg');
      }
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [staticFallbackEntryPlugin(), react(), preservePublicPwaPathsPlugin()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        entryFileNames: 'assets/index.js',
        chunkFileNames: 'assets/[name].js',
        assetFileNames: 'assets/[name].[ext]',
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
});
