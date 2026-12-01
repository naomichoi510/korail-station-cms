import { emptyMeta, type StationWorkspace } from '../../domain/editor/state';
import { loadTestDraftUnchecked } from '../../data/testStation';

export interface WorkspacesState {
  stations: ReadonlyMap<string, StationWorkspace>;
  currentId: string;
}

export function initialWorkspaces(): WorkspacesState {
  const draft = loadTestDraftUnchecked();
  const ws: StationWorkspace = { draft, files: new Map(), meta: emptyMeta() };
  return { stations: new Map([[draft.data.station.id, ws]]), currentId: draft.data.station.id };
}

export function putWorkspace(s: WorkspacesState, ws: StationWorkspace, select = false): WorkspacesState {
  const stations = new Map(s.stations);
  const id = ws.draft.data.station.id;
  stations.set(id, ws);
  return { stations, currentId: select ? id : s.currentId };
}
