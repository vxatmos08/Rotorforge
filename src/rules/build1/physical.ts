import { build } from '../../data/build1';
import { catalogMounts, createPhysicalConfig } from '../physical';

export { placementAt } from '../physical';
export const mountsById = catalogMounts(build);
export const toPhysicalConfig = createPhysicalConfig(build);
