import type { Floor } from '../../contract';
import { addFloorWithMap, setFloorScale } from '../../domain/editor/commands';
import { deleteFloor, renameFloor, replaceFloorMap } from '../../domain/editor/floors';
import type { CommandResult, StationWorkspace } from '../../domain/editor/state';
import { FloorModal, type FloorModalSubmit } from './components/FloorModal';
import { FloorListScreen } from './screens/FloorListScreen';

export type FloorAction = 'edit' | 'replace-svg' | 'delete';
export type FloorDialog = { mode: 'add' } | { mode: 'edit' | 'replace-svg'; floorId: string };

const assetPath = (ws: StationWorkspace, floor: Floor) =>
  ws.draft.data.assets.find(a => a.id === floor.mapAssetId)?.path;

export function LiveFloors({ ws, onOpen, onManage, onAdd, assetUrls }: {
  ws: StationWorkspace; onOpen: (id: string) => void; onManage: (id: string, action: FloorAction) => void;
  onAdd: () => void; assetUrls: ReadonlyMap<string, string>;
}) {
  return <FloorListScreen floors={ws.draft.data.floors.map(f => ({
    id: f.id, name: f.name.ko || f.id, previewUrl: f.mapAssetId ? (assetUrls.get(f.mapAssetId) ?? null) : null,
    svgName: assetPath(ws, f) ?? '미등록',
    sourceName: '별도 보관', scaleText: f.metersPerUnit === null ? '미입력' : `1단위 = ${f.metersPerUnit} m`,
  }))} onOpen={onOpen} onManage={onManage} onAdd={onAdd} />;
}

export function confirmFloorDeletion(ws: StationWorkspace, id: string, apply: (r: CommandResult) => boolean) {
  const floor = ws.draft.data.floors.find(f => f.id === id);
  if (floor && window.confirm(`${floor.name.ko || floor.id} 평면도와 층을 삭제하시겠습니까?`)) apply(deleteFloor(ws, id));
}

export function LiveFloorDialog({ ws, action, onClose, onFloorChange, apply }: {
  ws: StationWorkspace; action: FloorDialog; onClose: () => void; onFloorChange: (id: string) => void;
  apply: (r: CommandResult) => boolean;
}) {
  const floor = action.mode === 'add' ? null : ws.draft.data.floors.find(f => f.id === action.floorId);
  if (action.mode !== 'add' && !floor) return null;

  function submit(values: FloorModalSubmit) {
    const { map, floorNumber, nameKo, nameEn, scale } = values;
    const name = { ko: nameKo, en: nameEn };
    let result: CommandResult;
    if (action.mode === 'add') {
      if (!map) return '지도 SVG 파일을 고르세요.';
      result = addFloorWithMap(ws, floorNumber, name, map);
    } else if (action.mode === 'edit') {
      result = renameFloor(ws, action.floorId, name);
    } else {
      if (!map) return '지도 SVG 파일을 고르세요.';
      result = replaceFloorMap(ws, action.floorId, map);
    }
    if (!result.ok) return result.message;
    const id = action.mode === 'add'
      ? result.value.draft.data.floors.find(f => f.order === floorNumber)?.id
      : action.floorId;
    if (id && (action.mode === 'edit' || (action.mode === 'add' && scale))) {
      result = setFloorScale(result.value, id, scale?.metersPerUnit ?? null, scale?.evidence ?? null);
      if (!result.ok) return result.message;
    }
    if (!apply(result)) return '작업공간이 바뀌었습니다. 다시 선택해 주세요.';
    if (action.mode === 'add' && id) onFloorChange(id);
    onClose();
    return null;
  }

  return <FloorModal workspace mode={action.mode} {...(floor ? { initial: {
    floorNumber: floor.order, nameKo: floor.name.ko, nameEn: floor.name.en, svgName: assetPath(ws, floor) ?? '',
    sourceName: '',
    scale: floor.metersPerUnit === null ? null : { metersPerUnit: floor.metersPerUnit, evidence: floor.scaleEvidenceRef ?? '' },
  } } : {})} onCancel={onClose} onSubmit={submit} />;
}
