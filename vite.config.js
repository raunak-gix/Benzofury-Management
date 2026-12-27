import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FEATURES_DIR = path.resolve(__dirname, 'src/features');
const VIRTUAL_ID = 'virtual:studio-engine';
const RESOLVED_VIRTUAL_ID = '\0' + VIRTUAL_ID;

/**
 * Bundles the ordered feature modules inside src/features/*.js into a single
 * static, CSP-safe ES module (zero eval/new Function) while preserving shared
 * studio scope and enabling instant HMR whenever any feature file changes.
 */
function studioEnginePlugin() {
  const getFeatureFiles = () =>
    fs
      .readdirSync(FEATURES_DIR)
      .filter((f) => f.endsWith('.js'))
      .sort()
      .map((f) => path.join(FEATURES_DIR, f));

  return {
    name: 'benzofury-studio-engine',
    resolveId(id) {
      if (id === VIRTUAL_ID) return RESOLVED_VIRTUAL_ID;
      return null;
    },
    load(id) {
      if (id !== RESOLVED_VIRTUAL_ID) return null;
      const files = getFeatureFiles();
      for (const file of files) {
        this.addWatchFile(file);
      }

      const chunks = files.map((file) => {
        const name = path.basename(file);
        const content = fs.readFileSync(file, 'utf8');
        return `/* ==== ${name} ==== */\n${content}`;
      });

      return [
        "import { STORAGE_KEY, DEFAULT_STARTING_XI, DEFAULT_SUBSTITUTES, CATEGORIES, FORMATIONS } from '/src/data/formations.js';",
        "import { DEFAULT_PHASE_FORMATIONS, PHASE_LABELS, DEFAULT_COACHES_LIST } from '/src/data/coaches.js';",
        "import { POPULAR_PLAYS } from '/src/data/popularPlays.js';",
        "import { MSL_2027_GROUPS, MSL_2027_FIXTURES } from '/src/data/msl2027.js';",
        "import { MSL_2027_SQUADS } from '/src/data/msl2027Squads.js';",
        '',
        'let __studioBooted = false;',
        'export function initStudioEngine() {',
        '  if (__studioBooted) return;',
        '  __studioBooted = true;',
        '',
        ...chunks,
        '',
        '  bootStudio();',
        '}',
      ].join('\n');
    },
    handleHotUpdate(ctx) {
      if (ctx.file.startsWith(FEATURES_DIR)) {
        const mod = ctx.server.moduleGraph.getModuleById(RESOLVED_VIRTUAL_ID);
        if (mod) {
          ctx.server.moduleGraph.invalidateModule(mod);
          ctx.server.ws.send({ type: 'full-reload' });
          return [];
        }
      }
      return undefined;
    },
  };
}

export default defineConfig({
  plugins: [react(), studioEnginePlugin()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
