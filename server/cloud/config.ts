import type { AdminEnv } from '../../vendor/mobile-station/server/cloud/auth.ts';
import type { StationBucket } from '../../vendor/mobile-station/server/cloud/storage.ts';
import { isStationId } from '../../vendor/mobile-station/packages/station-core/src/ids.ts';

export interface ReleaseEnv extends AdminEnv {
  STATION_RELEASE_HOSTNAME?: string;
  STATION_RELEASE_STATION_ID?: string;
  STATION_RELEASE_DATA?: StationBucket;
  STATION_PUBLIC_MOBILE_ORIGIN?: string;
  STATION_CONTROL_MAX_MINUTES?: string;
  STATION_DJN_PILOT_UNTIL?: string;
  STATION_DJN_PILOT_PUBLISH_ENABLED?: string;
}

export function releaseConfig(env: ReleaseEnv, url: URL, local = false) {
  const hostname = env.STATION_RELEASE_HOSTNAME;
  const stationId = env.STATION_RELEASE_STATION_ID;
  const bucket = env.STATION_RELEASE_DATA;
  const maximum = Number(env.STATION_CONTROL_MAX_MINUTES);
  if (env.STATION_CLOUD_ENV !== 'real-station-release' || env.STATION_CLOUD_ENABLED !== 'true' ||
    !hostname || url.hostname !== hostname || url.username || url.password || !stationId || !isStationId(stationId) ||
    stationId === 'TEST' || !bucket || !Number.isSafeInteger(maximum) || maximum < 1 || maximum > Number.MAX_SAFE_INTEGER / 60_000) return null;
  if (!(local && url.protocol === 'http:' && ['127.0.0.1', 'localhost', 'cms.local'].includes(hostname)) &&
    (url.protocol !== 'https:' || url.port || !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(hostname))) return null;

  let publicOrigin: string | null = null;
  if (env.STATION_PUBLIC_MOBILE_ORIGIN) {
    try {
      const configured = new URL(env.STATION_PUBLIC_MOBILE_ORIGIN);
      if (configured.origin !== env.STATION_PUBLIC_MOBILE_ORIGIN ||
        (configured.protocol !== 'https:' && !(local && configured.protocol === 'http:' && configured.hostname === 'mobile.local'))) return null;
      publicOrigin = configured.origin;
    } catch {
      return null;
    }
  }
  return { stationId, bucket, maximum, publicOrigin };
}
