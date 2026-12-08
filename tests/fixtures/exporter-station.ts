import type { EdgeKind, NodeRole, Point } from '../../src/contract';
import {
  addEdge, addFloorWithMap, addNode, createStation, deleteEdge, saveCategory, saveDestination,
  saveDestinationMenu, saveQr, setFloorScale, setSurveyDistance, updateEdge, updateEdgeGuideText, updateNode,
} from '../../src/domain/editor/commands';
import { attachEdgePhoto, detachEdgePhoto, setEdgeArrow, setEdgePhotoAlt } from '../../src/domain/editor/photos';
import type { CommandResult, StationWorkspace } from '../../src/domain/editor/state';
import { browserDecode, inspectRasterFile } from '../../src/exchange/rasterFile';
import { inspectSvgFile } from '../../src/exchange/svgFile';
import { openRepository } from '../../src/storage/indexedDbRepository';

export type FixtureKind = 'complete' | 'incomplete';

function value<T>(result: CommandResult<T>): T {
  if (!result.ok) throw Error(result.message);
  return result.value;
}

function label(ko: string, en: string) {
  return { ko: `합성 ${ko}`, en: `Synthetic ${en}` };
}

async function makeWorkspace(kind: FixtureKind) {
  const map = await inspectSvgFile(new Blob([
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 160"><rect width="300" height="160" fill="#f3f3f3"/></svg>',
  ], { type: 'image/svg+xml' }));
  if (!map.ok) throw Error(map.problems.join(' '));
  const photoFile = await fetch(new URL('../../contract/v1.1/assets/TEST-A101.png', import.meta.url)).then(response => response.blob());
  const photo = await inspectRasterFile(photoFile, browserDecode);
  if (!photo.ok) throw Error(photo.problems.join(' '));
  const inspectedPhoto = photo;

  let ws = value(createStation('LABX', label('검증역', 'validation station')));
  for (const floor of [1, 2]) {
    ws = value(addFloorWithMap(ws, floor, label(`${floor}층`, `floor ${floor}`), {
      bytes: new Blob([new Uint8Array(map.bytes)], { type: 'image/svg+xml' }),
      contentHash: map.contentHash, byteLength: map.byteLength,
      viewBox: map.root.viewBox, width: map.root.width, height: map.root.height,
    }));
    ws = value(setFloorScale(ws, `LABX-F00${floor}`, 0.1, 'LABX-test-scale'));
  }

  function node(floorId: string, point: Point, roles: NodeRole[], ko: string, en: string) {
    const added = value(addNode(ws, floorId, point, label(ko, en)));
    ws = value(updateNode(added.ws, added.nodeId, { roles }));
    return added.nodeId;
  }

  const platform = node('LABX-F001', { x: 20, y: 70 }, ['qr'], '승강장 출발점', 'platform origin');
  const lowerLift = node('LABX-F001', { x: 110, y: 70 }, ['connector'], '하부 연결점', 'lower connector');
  const concourse = node('LABX-F002', { x: 130, y: 80 }, ['connector', 'qr'], '맞이방 출발점', 'concourse origin');
  const destinationNodes = [
    node('LABX-F002', { x: 220, y: 20 }, ['destination'], '식당 대응 지점', 'dining test point'),
    node('LABX-F002', { x: 220, y: 60 }, ['destination'], '보관소 1 대응 지점', 'locker test point 1'),
    node('LABX-F002', { x: 220, y: 100 }, ['destination'], '보관소 2 대응 지점', 'locker test point 2'),
    node('LABX-F002', { x: 220, y: 140 }, ['destination'], '보관소 3 대응 지점', 'locker test point 3'),
  ];

  function edge(from: string, to: string, kind: EdgeKind, i: number) {
    const added = value(addEdge(ws, from, to, { kind, withReverse: false }));
    const id = added.edgeIds[0]!;
    ws = value(updateEdge(added.ws, id, { status: 'open', stepFree: true }));
    if (kind === 'elevator') ws = value(setSurveyDistance(ws, id, 8, 'LABX-test-transition'));
    ws = value(updateEdgeGuideText(ws, id, {
      title: label(`구간 ${i}`, `segment ${i}`), instruction: label(`안내 문장 ${i}`, `instruction ${i}`),
      requiredPhoto: '합성 검증용 사진',
    }));
    ws = value(attachEdgePhoto(ws, id, {
      bytes: new Blob([new Uint8Array(inspectedPhoto.bytes)], { type: inspectedPhoto.mimeType }),
      mimeType: inspectedPhoto.mimeType, ext: inspectedPhoto.ext, width: inspectedPhoto.width, height: inspectedPhoto.height,
      contentHash: inspectedPhoto.contentHash, byteLength: inspectedPhoto.byteLength,
    })).ws;
    ws = value(setEdgePhotoAlt(ws, id, label(`사진 ${i}`, `photo ${i}`)));
    ws = value(setEdgeArrow(ws, id, { x: 0.4, y: 0.6, rotation: 90 }));
  }
  edge(platform, lowerLift, 'walkway', 1);
  edge(lowerLift, concourse, 'elevator', 2);
  destinationNodes.forEach((to, i) => edge(concourse, to, 'walkway', i + 3));

  for (const [id, nodeId, ko, en] of [
    ['LABX-PLATFORM-A', platform, '승강장 QR A', 'platform QR A'],
    ['LABX-PLATFORM-B', platform, '승강장 QR B', 'platform QR B'],
    ['LABX-CONCOURSE-A', concourse, '맞이방 QR A', 'concourse QR A'],
  ] as const) {
    ws = value(saveQr(ws, null, { id, nodeId, label: label(ko, en),
      description: kind === 'incomplete' && id === 'LABX-PLATFORM-B' ? { ko: '', en: '' } : label(`${ko} 위치 설명`, `${en} location description`),
      signName: null, status: 'active',
    }));
  }
  const names = [label('식당 대응 목적지', 'dining destination'), ...[1, 2, 3].map(i => label(`보관소 ${i} 대응 목적지`, `locker destination ${i}`))];
  destinationNodes.forEach((nodeId, i) => {
    ws = value(saveDestination(ws, null, {
      nodeId, name: names[i]!, description: label(`목적지 설명 ${i + 1}`, `destination description ${i + 1}`), platformNumber: null,
    }));
  });
  const destinationIds = ws.draft.data.destinations.map(d => d.id);
  ws = value(saveCategory(ws, 'facilities', label('시설', 'facilities'), false));
  ws = value(saveDestinationMenu(ws, { id: 'dining', categoryId: 'facilities', name: label('식당', 'dining'),
    destinationIds: [destinationIds[0]!], legacyMobileDestinationId: null }, false));
  ws = value(saveDestinationMenu(ws, { id: 'luggage-lockers', categoryId: 'facilities', name: label('물품보관함', 'luggage lockers'),
    destinationIds: destinationIds.slice(1), legacyMobileDestinationId: null }, false));

  if (kind === 'incomplete') {
    ws = value(detachEdgePhoto(ws, 'LABX-E004'));
    ws = value(deleteEdge(ws, 'LABX-E006'));
  }
  return ws;
}

/** 격리한 테스트 브라우저의 실제 IndexedDB에 editor 명령으로 만든 합성 초안을 저장합니다. */
export async function storeExporterFixture(kind: FixtureKind) {
  const workspace: StationWorkspace = await makeWorkspace(kind);
  const repository = await openRepository();
  await repository.save(workspace, null);
  localStorage.setItem('korail-station-cms:last-station', 'LABX');
}
