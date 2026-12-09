import { readFileSync } from 'node:fs';
import { unzipSync, zipSync } from 'fflate';
import type { DraftEnvelope, Reviewable } from '../../src/contract';
import { jsonBytes } from '../../vendor/mobile-station/src/cloud/protocol.ts';

const sample = unzipSync(readFileSync('contract/v1.1/mock-station.zip'));

// LAB은 운영과 무관한 합성 실험용입니다. 제공 자료와 승인 상태는 테스트 어댑터에서만 구성합니다.
export function releaseFixture(edit?: (draft: DraftEnvelope, files: Record<string, Uint8Array>) => void, station = 'LAB') {
  const draft = JSON.parse(Buffer.from(sample['station.json']!).toString('utf8').replaceAll('TEST', station)) as DraftEnvelope;
  const d = draft.data;
  const guides = d.edges.map(edge => edge.guide);
  for (const row of [d.station, ...d.floors, ...d.nodes, ...d.edges, ...guides, ...d.destinations, ...d.qrLocations, ...d.assets] as Reviewable[]) {
    row.developmentOnly = false;
    row.verification = { status: 'verified', evidence: { reference: 'LAB-field-check', verifiedAt: '2026-12-09T00:00:00Z', revision: row.revision } };
  }
  for (const floor of d.floors) if (floor.scaleEvidenceRef) floor.scaleEvidenceRef = 'LAB-scale-reference';
  for (const q of d.qrLocations) {
    const node = d.nodes.find(n => n.id === q.nodeId)!;
    if (!node.roles.includes('qr')) node.roles.push('qr');
  }
  for (const destination of d.destinations) {
    const node = d.nodes.find(n => n.id === destination.nodeId)!;
    if (!node.roles.includes('destination')) node.roles.push('destination');
  }
  for (const edge of d.edges) {
    if (edge.distanceMeters) edge.distanceMeters = { ...edge.distanceMeters, source: 'survey', evidenceRef: 'LAB-survey' };
    if (edge.estimatedSeconds?.evidenceRef) edge.estimatedSeconds.evidenceRef = 'LAB-time';
  }
  for (const asset of d.assets) {
    asset.source = 'provided';
    asset.usageApproval = { status: 'approved', evidenceRef: `LAB-rights-${asset.id}` };
  }
  const files = Object.fromEntries(Object.entries(sample).filter(([name]) => name !== 'station.json')
    .map(([name, bytes]) => [name.replaceAll('TEST', station), bytes]));
  edit?.(draft, files);
  const zip = zipSync({ 'station.json': jsonBytes(draft), ...files });
  return { draft, zip, files };
}

export function djnPilotFixture() {
  return releaseFixture(draft => {
    draft.data.destinations = draft.data.destinations.filter(destination => destination.id === 'DJN-D001');
    for (const [index, edge] of draft.data.edges.entries()) {
      edge.distanceMeters = index % 2 ? null : { value: 2.2, source: 'estimate', evidenceRef: 'FIXTURE-pilot-estimate' };
    }
  }, 'DJN');
}
