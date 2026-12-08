import { createLocalJWKSet, errors, jwtVerify } from 'jose'
import { boundedBody } from '../../src/cloud/protocol.ts'
import { cloudScope } from './deployment.ts'
import type { CloudDeploymentEnv } from './deployment.ts'
export interface AdminEnv extends CloudDeploymentEnv { STATION_CLOUD_ENABLED?: string; STATION_CMS_ORIGIN?: string; STATION_ACCESS_TEAM?: string; STATION_ACCESS_AUD?: string;
  /** Access sub를 키로 쓰며 각 관리자의 station 범위와 게시 권한을 서버에서 정합니다. */
  STATION_ADMIN_ROLES?: string; STATION_PUBLISH_ENABLED?: string }
export interface AdminIdentity { subject: string; canWrite: boolean; canPublish: boolean }

// 로그에 들어가는 값은 이 고정 목록뿐입니다. 예외의 message/cause/payload/claim 값을 직접 출력하지 않습니다.
const failureStages = {
  'cloud-disabled': 'environment', 'access-team-missing': 'environment', 'access-team-invalid': 'environment',
  'access-audience-missing': 'environment', 'access-audience-invalid': 'environment', 'admin-roles-missing': 'environment',
  'jwt-header-missing': 'jwt-header', 'jwt-header-oversized': 'jwt-header',
  'jwks-network-failed': 'jwks-request', 'jwks-request-timeout': 'jwks-request',
  'jwks-redirect-rejected': 'jwks-request', 'jwks-http-failed': 'jwks-request',
  'jwks-body-invalid': 'jwks-json', 'jwks-json-invalid': 'jwks-json', 'jwks-structure-invalid': 'jwks-json',
  'jwt-signature-invalid': 'jwt-verification', 'jwt-expired': 'jwt-verification', 'jwt-age-invalid': 'jwt-verification',
  'jwt-issuer-invalid': 'jwt-verification', 'jwt-audience-invalid': 'jwt-verification', 'jwt-time-invalid': 'jwt-verification',
  'jwt-claim-invalid': 'jwt-verification', 'jwt-key-unavailable': 'jwt-verification', 'jwt-verification-failed': 'jwt-verification',
  'jwt-type-invalid': 'jwt-verification', 'jwt-principal-invalid': 'jwt-verification',
  'roles-json-invalid': 'roles-json', 'roles-shape-invalid': 'roles-json', 'role-record-invalid': 'roles-json',
  'role-key-mismatch': 'role-key', 'station-permission-mismatch': 'station-permission',
} as const
type FailureCode = keyof typeof failureStages
const JWKS_TIMEOUT_MS = 3000
type JwksResult = { ok: true; bytes: Uint8Array } | { ok: false; code: Extract<FailureCode,
  'jwks-network-failed' | 'jwks-request-timeout' | 'jwks-redirect-rejected' | 'jwks-http-failed' | 'jwks-body-invalid'> }
function requestTimedOut(error: unknown, signal: AbortSignal): boolean {
  return signal.aborted || (error instanceof DOMException && error.name === 'TimeoutError')
}
async function readJwks(team: string, fetcher: typeof fetch): Promise<JwksResult> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<JwksResult>(resolve => {
    timer = setTimeout(() => {
      resolve({ ok: false, code: 'jwks-request-timeout' }); controller.abort()
    }, JWKS_TIMEOUT_MS)
  })
  const read = async (): Promise<JwksResult> => {
    let response: Response
    try {
      // 검증된 Team domain만 사용하며 리다이렉트 대상에는 요청하지 않습니다.
      response = await fetcher(`https://${team}/cdn-cgi/access/certs`, { method: 'GET', redirect: 'manual', signal: controller.signal })
      if (controller.signal.aborted) return { ok: false, code: 'jwks-request-timeout' }
      const redirected = [301, 302, 303, 307, 308].includes(response.status) || response.type === 'opaqueredirect' || response.redirected
      if (redirected || !response.ok) {
        void response.body?.cancel().catch(() => {})
        return { ok: false, code: redirected ? 'jwks-redirect-rejected' : 'jwks-http-failed' }
      }
    } catch (error) {
      return { ok: false, code: requestTimedOut(error, controller.signal) ? 'jwks-request-timeout' : 'jwks-network-failed' }
    }
    try {
      const bytes = await boundedBody(response.body, 64 * 1024)
      return controller.signal.aborted ? { ok: false, code: 'jwks-request-timeout' } : { ok: true, bytes }
    } catch (error) {
      return { ok: false, code: requestTimedOut(error, controller.signal) ? 'jwks-request-timeout' : 'jwks-body-invalid' }
    }
  }
  try {
    // 헤더 대기부터 본문 수신까지 총 3초이며, abort를 무시한 주입 fetch도 성공 처리하지 않습니다.
    const result = await Promise.race([read(), timeout])
    if (!result.ok) controller.abort()
    return result
  } finally { clearTimeout(timer) }
}
function jwtFailure(error: unknown): FailureCode {
  if (error instanceof errors.JWSSignatureVerificationFailed) return 'jwt-signature-invalid'
  if (error instanceof errors.JWTExpired) return error.claim === 'iat' ? 'jwt-age-invalid' : 'jwt-expired'
  if (error instanceof errors.JWTClaimValidationFailed) {
    switch (error.claim) {
      case 'iss': return 'jwt-issuer-invalid'
      case 'aud': return 'jwt-audience-invalid'
      case 'iat': case 'nbf': case 'exp': return 'jwt-time-invalid'
      default: return 'jwt-claim-invalid'
    }
  }
  if (error instanceof errors.JWKSNoMatchingKey || error instanceof errors.JWKSMultipleMatchingKeys || error instanceof errors.JWKInvalid) return 'jwt-key-unavailable'
  return 'jwt-verification-failed'
}
export async function authenticate(request: Request, env: AdminEnv, station: string, fetcher: typeof fetch = fetch): Promise<AdminIdentity | null> {
  let previewDiagnostics = false
  try { previewDiagnostics = cloudScope(env, new URL(request.url)) === 'staging-preview' } catch { /* Preview로 판별하지 못하면 로그를 출력하지 않습니다. */ }
  const fail = (code: FailureCode): null => {
    if (previewDiagnostics) {
      try { console.warn(JSON.stringify({ event: 'station-cloud-auth-failure', stage: failureStages[code], code })) }
      catch { /* 로그 장애가 인증 거부 결과를 바꾸지 않습니다. */ }
    }
    return null
  }
  if (env.STATION_CLOUD_ENABLED !== 'true') return fail('cloud-disabled')
  if (!env.STATION_ACCESS_TEAM) return fail('access-team-missing')
  if (typeof env.STATION_ACCESS_TEAM !== 'string' || !/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.STATION_ACCESS_TEAM)) return fail('access-team-invalid')
  if (!env.STATION_ACCESS_AUD) return fail('access-audience-missing')
  if (typeof env.STATION_ACCESS_AUD !== 'string') return fail('access-audience-invalid')
  if (env.STATION_ADMIN_ROLES === undefined) return fail('admin-roles-missing')
  const token = request.headers.get('Cf-Access-Jwt-Assertion')
  if (!token) return fail('jwt-header-missing')
  if (token.length > 16384) return fail('jwt-header-oversized')
  let roles: unknown
  try { roles = JSON.parse(env.STATION_ADMIN_ROLES) } catch { return fail('roles-json-invalid') }
  if (!roles || typeof roles !== 'object') return fail('roles-shape-invalid')
  const received = await readJwks(env.STATION_ACCESS_TEAM, fetcher)
  if (!received.ok) return fail(received.code)
  let keys: unknown
  try { keys = JSON.parse(new TextDecoder().decode(received.bytes)) } catch { return fail('jwks-json-invalid') }
  const entries: unknown = keys && typeof keys === 'object' ? Reflect.get(keys, 'keys') : null
  if (!Array.isArray(entries) || entries.length > 16) return fail('jwks-structure-invalid')
  let keySet: ReturnType<typeof createLocalJWKSet>
  try { keySet = createLocalJWKSet({ keys: entries }) } catch { return fail('jwks-structure-invalid') }
  let payload: Awaited<ReturnType<typeof jwtVerify>>['payload']
  try {
    const verified = await jwtVerify(token, keySet, { algorithms: ['RS256'], issuer: `https://${env.STATION_ACCESS_TEAM}`,
      audience: env.STATION_ACCESS_AUD, requiredClaims: ['sub', 'exp', 'iat'], maxTokenAge: '24h' })
    payload = verified.payload
  } catch (error) { return fail(jwtFailure(error)) }
  if (payload.type !== 'app') return fail('jwt-type-invalid')
  if (typeof payload.sub !== 'string') return fail('jwt-principal-invalid')
  if (!Object.hasOwn(roles, payload.sub)) return fail('role-key-mismatch')
  const role: unknown = Reflect.get(roles, payload.sub)
  if (!role || typeof role !== 'object') return fail('role-record-invalid')
  const stations: unknown = Reflect.get(role, 'stations')
  if (!Array.isArray(stations) || !stations.includes(station)) return fail('station-permission-mismatch')
  return { subject: payload.sub, canWrite: Reflect.get(role, 'canWrite') === true, canPublish: Reflect.get(role, 'canPublish') === true }
}
