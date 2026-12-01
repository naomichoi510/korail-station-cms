import type { DirectedEdge } from '../contract';

/**
 * 원본 EdgeGuide의 미완성 항목 (CMS 표시용). 공통 BuildGuideSteps/validator 판정이 아닙니다.
 * 사진 없는 구간은 미완성 시안으로만 표시하고 성공 단계로 취급하지 않습니다.
 */
export function guideMissing(edge: DirectedEdge): string[] {
  const g = edge.guide;
  const blank = (s: string) => s.trim() === '';
  const out: string[] = [];
  if (!g.photo) out.push('사진');
  else if (blank(g.photo.alt.ko) || blank(g.photo.alt.en)) out.push('사진 설명(한영)');
  if (blank(g.title.ko) || blank(g.title.en)) out.push('제목(한영)');
  if (blank(g.instruction.ko) || blank(g.instruction.en)) out.push('안내 문구(한영)');
  if (blank(g.requiredPhoto)) out.push('촬영 요구');
  if (g.landmark && (blank(g.landmark.ko) || blank(g.landmark.en))) out.push('랜드마크(한영)');
  return out;
}
