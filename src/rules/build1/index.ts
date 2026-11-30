import { build, chargeCellLimit, chargeCurrentA } from '../../data/build1';
import { createQuadRules } from '../quad';

export const rules = createQuadRules(build, {
  chargeCellLimit: chargeCellLimit.value,
  chargeCurrentA: chargeCurrentA.value,
});
