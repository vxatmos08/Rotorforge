import type { AssemblyState, PortRef } from '../../contracts';
import { build } from '../../data/build1';
import { catalogParts, findPort as catalogPort, inspectWiring as inspectCatalogWiring } from '../wiring';

export { sameWire } from '../wiring';
export const partsById = catalogParts(build);
export const findPort = (ref: PortRef) => catalogPort(partsById, ref);
export const inspectWiring = (state: AssemblyState) => inspectCatalogWiring(state, partsById);
