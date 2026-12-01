import { useEffect, useState } from 'react';
import type { StationWorkspace } from '../../domain/editor/state';
import { testAssetUrl } from '../../data/testStation';

/**
 * 현재 역사의 사진 Asset id → 표시용 URL. 저장된 Blob은 object URL로 만들고 바뀌면 해제합니다.
 * TEST 역사의 번들 자산은 번들 URL을 씁니다.
 */
export function useAssetUrls(ws: StationWorkspace): ReadonlyMap<string, string> {
  const [urls, setUrls] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    const created: string[] = [];
    const map = new Map<string, string>();
    const isTest = ws.draft.data.station.id === 'TEST';
    for (const a of ws.draft.data.assets) {
      if (a.kind === 'floorMap') continue;
      const blob = ws.files.get(a.path);
      if (blob) {
        const u = URL.createObjectURL(blob);
        created.push(u);
        map.set(a.id, u);
      } else if (isTest) {
        const u = testAssetUrl(a.path);
        if (u) map.set(a.id, u);
      }
    }
    // 외부 자원(object URL) 동기화
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUrls(map);
    return () => created.forEach((u) => URL.revokeObjectURL(u));
  }, [ws.files, ws.draft.data.assets, ws.draft.data.station.id]);
  return urls;
}
