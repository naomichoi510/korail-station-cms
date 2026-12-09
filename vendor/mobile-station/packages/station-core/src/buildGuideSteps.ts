import type { StationRoutePath } from './pilot.ts'
import type { BuildGuideSteps, GuideStep } from '../contract/v1.1/routing.types.ts'
import { freezeGraph } from './internal/freezeGraph.ts'
import { consumeRoute } from './routing/consumeRoute.ts'
import { checkGuideMedia } from './routing/guideMedia.ts'
import { fail, issue } from './routing/prepare.ts'

/** 방향성 간선 하나를 사진이 있는 안내 단계 하나로 변환하는 공식 v1.1 API입니다. */
export const buildGuideSteps = (dataset: Parameters<BuildGuideSteps>[0], route: StationRoutePath,
  context: Parameters<BuildGuideSteps>[2]): ReturnType<BuildGuideSteps> => {
  const consumed = consumeRoute(dataset, route, context)
  if (!consumed.ok) return consumed
  const { dataset: snapshot, route: checked, edges } = consumed.value
  const media = checkGuideMedia(edges, snapshot.data.assets)
  if (!media.ok) return media
  const steps: GuideStep[] = []
  for (const { edge, index } of edges) {
    // 앞 검사로 보장하더라도 non-null 사진을 타입 단언으로 만들지 않습니다.
    const photo = edge.guide.photo
    if (photo === null) return fail('guide-incomplete', [issue('guide.photo-missing', `/data/edges/${index}/guide/photo`, edge.id)])
    const id = 'guide:' + JSON.stringify([
      snapshot.schemaVersion, checked.stationId, snapshot.kind,
      checked.publicationVersion ?? checked.draftRevision, checked.engineVersion, edge.id,
    ])
    // 공유하는 하위 자료는 validator가 입력과 분리해 깊게 동결한 snapshot뿐입니다.
    steps.push({ id, edgeId: edge.id, fromNodeId: edge.fromNodeId, toNodeId: edge.toNodeId,
      guide: { ...edge.guide, photo } })
  }
  freezeGraph(steps)
  return { ok: true, value: steps }
}
