/** 편의시설·교통수단 표의 화면용 행. 칸 값은 key별로 담습니다. */
export type ItemStatus = 'open' | 'maintenance' | 'closed';
export const ITEM_STATUS_LABEL: Record<ItemStatus, string> = { open: '운영 중', maintenance: '점검 중', closed: '운영 종료' };

export type ItemValue = string | string[] | null;

export interface ItemRow {
  id: string;
  fields: Record<string, ItemValue>;
  photo: { name: string; url: string | null } | null;
  visible: boolean;
}
