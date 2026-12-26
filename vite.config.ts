import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {spawnSync} from 'child_process';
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
      // Generates compressed runtime derivative assets ONLY inside the regenerable
      // dist/ output directory. All original images and audio under public/
      // and src/ remain 100% byte-for-byte untouched.
      {
        name: 'optimize-dist-runtime-derivatives',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error || process.env.SKIP_IMAGE_OPT === '1') {
            return;
          }
          const mogrifyProbe = spawnSync('which', ['mogrify'], {encoding: 'utf8'});
          const hasMogrify = mogrifyProbe.status === 0;

          const optimizeJpegBatch = (files: string[], maxDim: string, quality: string): void => {
            if (!hasMogrify || files.length === 0) return;
            const batchSize = 30;
            for (let i = 0; i < files.length; i += batchSize) {
              const batch = files.slice(i, i + batchSize);
              spawnSync(
                'mogrify',
                [
                  '-strip',
                  '-interlace',
                  'Plane',
                  '-sampling-factor',
                  '4:2:0',
                  '-resize',
                  `${maxDim}>`,
                  '-quality',
                  quality,
                  ...batch,
                ],
                {stdio: 'ignore'},
              );
            }
          };

          const distConceptArt = path.resolve(rootDir, 'dist/assets/concept-art');
          if (fs.existsSync(distConceptArt)) {
            const conceptJpgs = fs
              .readdirSync(distConceptArt)
              .filter((name) => /\.(?:jpe?g)$/i.test(name))
              .map((name) => path.join(distConceptArt, name));
            optimizeJpegBatch(conceptJpgs, '1280x1280', '72');
          }

          const distGeneratedImages = path.resolve(rootDir, 'dist/src/assets/images');
          if (fs.existsSync(distGeneratedImages)) {
            const loadingJpgs = fs
              .readdirSync(distGeneratedImages)
              .filter((name) => /\.(?:jpe?g)$/i.test(name))
              .map((name) => path.join(distGeneratedImages, name));
            optimizeJpegBatch(loadingJpgs, '1440x1440', '76');
          }

          const distAiStudio = path.resolve(rootDir, 'dist/assets/aistudio');
          if (fs.existsSync(distAiStudio)) {
            const aiEntries = fs.readdirSync(distAiStudio);
            const aiJpgs = aiEntries
              .filter((name) => /\.(?:jpe?g)$/i.test(name))
              .map((name) => path.join(distAiStudio, name));
            optimizeJpegBatch(aiJpgs, '1280x1280', '74');

            // Lossless metadata strip for PNG derivatives (keep original if not smaller)
            if (hasMogrify) {
              for (const name of aiEntries) {
                if (!/\.png$/i.test(name)) continue;
                const fullPath = path.join(distAiStudio, name);
                const tmpPath = `${fullPath}.opt.png`;
                const res = spawnSync('convert', [fullPath, '-strip', tmpPath], {stdio: 'ignore'});
                if (res.status === 0 && fs.existsSync(tmpPath)) {
                  if (fs.statSync(tmpPath).size < fs.statSync(fullPath).size) {
                    fs.renameSync(tmpPath, fullPath);
                  } else {
                    fs.unlinkSync(tmpPath);
                  }
                } else if (fs.existsSync(tmpPath)) {
                  fs.unlinkSync(tmpPath);
                }
              }
            }

            // Normalize S06 BGM runtime derivative (192kbps -> 96kbps stereo 44.1kHz, matching S01-S05 & S07-S10)
            const s06BgmPath = path.join(distAiStudio, 's06_moonlit_marsh_8f691021.mp3');
            if (fs.existsSync(s06BgmPath) && fs.statSync(s06BgmPath).size > 3_000_000) {
              const ffmpegProbe = spawnSync('which', ['ffmpeg'], {encoding: 'utf8'});
              if (ffmpegProbe.status === 0) {
                const tmpMp3 = `${s06BgmPath}.opt.mp3`;
                const res = spawnSync(
                  'ffmpeg',
                  [
                    '-y',
                    '-i',
                    s06BgmPath,
                    '-vn',
                    '-ar',
                    '44100',
                    '-ac',
                    '2',
                    '-b:a',
                    '96k',
                    tmpMp3,
                  ],
                  {stdio: 'ignore'},
                );
                if (res.status === 0 && fs.existsSync(tmpMp3)) {
                  if (fs.statSync(tmpMp3).size < fs.statSync(s06BgmPath).size) {
                    fs.renameSync(tmpMp3, s06BgmPath);
                  } else {
                    fs.unlinkSync(tmpMp3);
                  }
                } else if (fs.existsSync(tmpMp3)) {
                  fs.unlinkSync(tmpMp3);
                }
              }
            }

            // Prune unreferenced duplicate S06 BGM copy inside regenerable dist/assets/audio/bgm/
            // whenever the referenced runtime track dist/assets/aistudio/s06_moonlit_marsh_8f691021.mp3 exists.
            // Original file in public/assets/audio/bgm/ remains 100% untouched.
            const distDuplicateS06Bgm = path.resolve(
              rootDir,
              'dist/assets/audio/bgm/s06_moonlit_marsh.mp3',
            );
            if (fs.existsSync(s06BgmPath) && fs.existsSync(distDuplicateS06Bgm)) {
              fs.unlinkSync(distDuplicateS06Bgm);
            }

            // Prune unreferenced raw source copies of the 5 BOSS BGM tracks inside regenerable dist/
            // whenever their compressed 96kbps runtime derivatives are present under dist/assets/audio/boss/.
            // Original source files in public/assets/aistudio/ remain 100% untouched.
            const distBossAudioDir = path.resolve(rootDir, 'dist/assets/audio/boss');
            const rawBossBgmPairs: ReadonlyArray<readonly [string, string]> = [
              ['the_paladins_lament_8d2acac9.mp3', 'boss_01_the_paladins_lament.mp3'],
              ['before_the_titans_gaze_294c43af.mp3', 'boss_02_before_the_titans_gaze.mp3'],
              ['ceremony_of_collapse_4112aa23.mp3', 'boss_03_ceremony_of_collapse.mp3'],
              ['crown_of_ruin_82dbf581.mp3', 'boss_04_crown_of_ruin.mp3'],
              ['impossible_gears_turning_87408fef.mp3', 'boss_05_impossible_gears_turning.mp3'],
            ];
            for (const [rawName, compressedName] of rawBossBgmPairs) {
              const distRawPath = path.join(distAiStudio, rawName);
              const distCompressedPath = path.join(distBossAudioDir, compressedName);
              if (fs.existsSync(distRawPath) && fs.existsSync(distCompressedPath)) {
                fs.unlinkSync(distRawPath);
              }
            }
          }

          // Progressive JPEG optimization for Start Screen hero background derivative (if smaller)
          const distWorldBg = path.resolve(rootDir, 'dist/assets/world-map-bg.jpg');
          if (hasMogrify && fs.existsSync(distWorldBg)) {
            const tmpBg = `${distWorldBg}.opt.jpg`;
            const res = spawnSync(
              'convert',
              [
                distWorldBg,
                '-strip',
                '-interlace',
                'Plane',
                '-sampling-factor',
                '4:2:0',
                '-quality',
                '82',
                tmpBg,
              ],
              {stdio: 'ignore'},
            );
            if (res.status === 0 && fs.existsSync(tmpBg)) {
              if (fs.statSync(tmpBg).size < fs.statSync(distWorldBg).size) {
                fs.renameSync(tmpBg, distWorldBg);
              } else {
                fs.unlinkSync(tmpBg);
              }
            } else if (fs.existsSync(tmpBg)) {
              fs.unlinkSync(tmpBg);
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
            const normalized = id.replace(/\\/g, '/');
            if (normalized.includes('node_modules')) {
              if (normalized.includes('/three/')) return 'vendor-three';
              if (normalized.includes('/react/') || normalized.includes('/react-dom/')) {
                return 'vendor-react';
              }
              if (normalized.includes('/lucide-react/')) return 'vendor-icons';
              return undefined;
            }
            if (normalized.includes('/src/engine/audio/')) return 'engine-audio';
            if (normalized.includes('/src/engine/collision/')) return 'engine-collision';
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
