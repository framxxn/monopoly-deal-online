import { bindings, defineConfig, exports } from 'cf/config';
import * as entrypoint from './src/worker.ts' with { type: 'cf-worker' };

export default defineConfig({
  worker: {
    name: 'monopoly-deal-online',
    entrypoint,
    compatibilityDate: '2026-12-29',
    compatibilityFlags: ['nodejs_compat'],
    env: {
      ASSETS: bindings.assets(),
    },
    assets: {
      notFoundHandling: 'single-page-application',
      runWorkerFirst: true,
    },
    exports: {
      GameRoom: exports.durableObject({ storage: 'sqlite' }),
    },
    observability: {
      enabled: true,
      traces: { enabled: true },
    },
  },
});
