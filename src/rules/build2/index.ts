import type { Vec3 } from '../../contracts';
import { build, chargeCellLimit, chargeCurrentA, releaseChannel, releasePwmOutput } from '../../data/build2';
import { createQuadRules } from '../quad';

// ESTIMATED: endpoints and bottom face of the modeled landing soles.
const landingFeetLocalM: readonly Vec3[] = [
  [-0.03192, -0.03354, 0.033], [-0.03192, 0.03354, 0.033],
  [0.03192, -0.03354, 0.033], [0.03192, 0.03354, 0.033],
];

export const rules = createQuadRules(build, {
  chargeCellLimit: chargeCellLimit.value,
  chargeCurrentA: chargeCurrentA.value,
  release: { channel: releaseChannel, pwmOutput: releasePwmOutput, landingFeetLocalM },
});
