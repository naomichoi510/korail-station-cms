/**
 * 공통 기술 계약 1.1 타입 진입점. 원본은 contract/v1.1에 바이트 그대로 보존하며 수정하지 않습니다.
 * CMS 코드는 이 파일을 통해서만 계약 타입을 가져옵니다.
 */
export type * from '../../contract/v1.1/types';
export type * from '../../contract/v1.1/routing.types';
export type * from '../../contract/v1.1/fixture.types';

export const CONTRACT_SCHEMA_VERSION = '1.1' as const;
