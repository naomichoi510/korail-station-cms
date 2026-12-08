import type { Destination, LocalizedText, QrLocation } from '../../contract';

type LocationText = Pick<QrLocation, 'label' | 'description'> | Pick<Destination, 'name' | 'description'>;

export function missingLocalizedText(value: LocalizedText, label: string): string[] {
  const missing: string[] = [];
  if (!value.ko.trim()) missing.push(`${label} 한국어`);
  if (!value.en.trim()) missing.push(`${label} 영어`);
  return missing;
}

/** 초안에서 허용하는 빈 문구를 공개 필수 항목과 구분합니다. 게시 검사는 공통 validator가 담당합니다. */
export function missingLocationText(location: LocationText): string[] {
  return 'label' in location
    ? [...missingLocalizedText(location.label, '표시 이름'), ...missingLocalizedText(location.description, '위치 설명')]
    : [...missingLocalizedText(location.name, '목적지 이름'), ...missingLocalizedText(location.description, '목적지 설명')];
}
