import { defineConfig } from '@playwright/test';
import { resolve } from 'node:path';

const mobile = process.env.DJN_PILOT_MOBILE_SOURCE;
if (!mobile) throw Error('DJN_PILOT_MOBILE_SOURCE에 모바일 시험 브랜치 경로를 지정하세요.');
const cmsUrl = 'http://127.0.0.1:49222';
const mobileUrl = 'http://127.0.0.1:49223';
export default defineConfig({
  testDir: 'tests/e2e', testMatch: '**/djn-pilot.spec.ts', timeout: 40_000, workers: 1,
  use: { baseURL: cmsUrl, browserName: 'chromium', viewport: { width: 390, height: 844 } },
  webServer: [
    { command: 'npm run dev -- --host 127.0.0.1 --port 49222 --strictPort', url: cmsUrl,
      env: { VITE_STATION_RELEASE_ENABLED: 'true', VITE_DJN_PILOT_ENABLED: 'true' } },
    { command: 'npm run dev -- --host 127.0.0.1 --port 49223 --strictPort', cwd: resolve(mobile), url: mobileUrl,
      env: { VITE_SERVICE_MODE: 'operational', VITE_CLOUD_DATA_ENABLED: 'true', VITE_PUBLISHED_STATION_ID: 'DJN',
        VITE_DJN_PILOT_ENABLED: 'true', VITE_STATION_CLOUD_ORIGIN: cmsUrl } },
  ],
});
