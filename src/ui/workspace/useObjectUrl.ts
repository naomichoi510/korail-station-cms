import { useEffect, useState } from 'react';

/** Blob → object URL. 표시 경계에서 만들고 바뀌거나 사라지면 해제합니다. */
export function useObjectUrl(blob: Blob | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) {
      // 외부 자원(object URL) 동기화: Blob이 사라지면 URL도 비웁니다.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setUrl(null);
      return;
    }
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}
