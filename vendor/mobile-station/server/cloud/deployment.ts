/** 배포 정책은 서버 설정으로만 정합니다. URL로 정책을 선택하거나 DEV를 위장하지 않습니다. */
export type CloudScope = 'staging-preview' | 'operational'
export interface CloudDeploymentEnv {
  STATION_CLOUD_ENV?: string
  STATION_PREVIEW_HOSTNAME?: string
}
export function cloudScope(env: CloudDeploymentEnv, url: URL, localHarness = false): CloudScope | null {
  const scope = env.STATION_CLOUD_ENV
  if (scope !== 'staging-preview' && scope !== 'operational') return null
  // 실제 Functions에는 이 의존성을 연결하지 않습니다. 로컬 workerd/Mock에서만 HTTP를 허용합니다.
  if (localHarness && url.protocol === 'http:' && /^(127\.0\.0\.1|localhost|mobile\.local)$/.test(url.hostname)) return scope
  if (url.protocol !== 'https:' || url.port || url.username || url.password) return null
  if (scope === 'operational') return url.hostname === 'station-qr-guide.pages.dev' ? scope : null
  const host = env.STATION_PREVIEW_HOSTNAME
  if (!host || !/^[a-z0-9]+(?:-[a-z0-9]+)*\.station-qr-guide\.pages\.dev$/.test(host)
    || host === 'main.station-qr-guide.pages.dev' || /^[a-f0-9]{8}\./.test(host)) return null
  return url.hostname === host ? scope : null
}
