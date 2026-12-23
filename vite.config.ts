import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {defineConfig} from 'vite';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(() => {
  const disableHmr = process.env.DISABLE_HMR === 'true';

  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies referenced files in src/assets into dist/ so root-relative URLs
      // like "/src/assets/..." resolve in production builds without copying
      // unreferenced duplicate/draft assets into dist/src/assets.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (!fs.existsSync(distDir) || !fs.existsSync(srcAssets)) {
            return;
          }

          const collectFiles = (dir: string, skipDir?: string): string[] => {
            const results: string[] = [];
            for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
              const fullPath = path.join(dir, entry.name);
              if (skipDir && path.resolve(fullPath) === skipDir) {
                continue;
              }
              if (entry.isDirectory()) {
                results.push(...collectFiles(fullPath, skipDir));
              } else if (entry.isFile()) {
                results.push(fullPath);
              }
            }
            return results;
          };

          const candidateAssets = collectFiles(srcAssets);
          if (candidateAssets.length === 0) {
            return;
          }

          const refTargets = [
            path.resolve(rootDir, 'index.html'),
            path.resolve(rootDir, 'public/manifest.json'),
            path.resolve(rootDir, 'public/assets/manifest.json'),
            ...collectFiles(path.resolve(rootDir, 'src'), srcAssets),
          ].filter((p) => fs.existsSync(p) && /\.(tsx?|jsx?|css|html|json)$/i.test(p));

          const combinedSource = refTargets
            .map((p) => fs.readFileSync(p, 'utf8'))
            .join('\n');

          for (const assetFile of candidateAssets) {
            const relFromRoot = path
              .relative(rootDir, assetFile)
              .split(path.sep)
              .join('/');
            if (combinedSource.includes(relFromRoot)) {
              const relFromAssets = path.relative(srcAssets, assetFile);
              const outPath = path.join(distAssets, relFromAssets);
              fs.mkdirSync(path.dirname(outPath), {recursive: true});
              fs.copyFileSync(assetFile, outPath);
            }
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: [
        'react',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'react-dom',
        'react-dom/client',
        'lucide-react',
        'three',
        'three/addons/loaders/GLTFLoader.js',
        'three/addons/utils/SkeletonUtils.js',
        'three/addons/utils/BufferGeometryUtils.js',
        'three/examples/jsm/utils/BufferGeometryUtils.js',
        'three/addons/environments/RoomEnvironment.js',
      ],
    },
    resolve: {
      dedupe: ['react', 'react-dom', 'three'],
      alias: {
        '@': path.resolve(rootDir, '.'),
      },
    },
    build: {
      target: 'es2020',
      chunkSizeWarningLimit: 900,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('/three/')) return 'vendor-three';
              if (id.includes('/react/') || id.includes('/react-dom/')) return 'vendor-react';
              if (id.includes('/lucide-react/')) return 'vendor-icons';
            }
            return undefined;
          },
        },
      },
    },
    server: {
      // Allow preview and shared proxy hostnames (prevents Vite host-check 403 errors).
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: !disableHmr,
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: disableHmr ? null : {},
    },
  };
});
