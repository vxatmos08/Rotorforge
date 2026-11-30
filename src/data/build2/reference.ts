import type { BuildReference, ReferenceBand } from '../../contracts';
import { estimated } from './parts';

function band(value: number, fraction: number, rationale: string, condition: string): ReferenceBand {
  return { nominal: estimated(value, rationale), min: value * (1 - fraction), max: value * (1 + fraction), condition };
}

const fullThrottle = 'Four upright propellers in still air at 1.225 kg/m³ after settling on a static stand. Hold pack state at 100% (25.2 V open circuit) and apply 14 mΩ pack sag.';
const hover = 'Settled level hover out of ground effect in still air at 1.225 kg/m³, with the inert training package aboard and starting at 75% pack charge.';

export const reference: BuildReference = {
  weight: band(0.7162, 0.05, 'Sum of manufacturer masses and estimated accessories, including the 100 g training package.',
    'All-up mass in kg with the latch closed, the guards installed and one MiniStar flight pack. Bench equipment and the spare pack stay on the bench.'),
  thrust: band(63.1, 0.10, 'Steady four-rotor thrust calculated from the EMAX HQ 5×4.3×3 proxy fit and fresh pack sag. The model does not apply a separate guard aerodynamic penalty.',
    `Total upward thrust in newtons. ${fullThrottle}`),
  fullThrottleCurrent: band(104.8, 0.15, 'Steady motor current at the sagged operating point with 0.35 A of equivalent avionics draw.',
    `Total pack current in amperes. ${fullThrottle}`),
  hoverThrottle: band(0.299, 0.20, 'Motor voltage required at supporting rotor speed divided by the loaded pack voltage.',
    `Normalized mean motor command. ${hover}`),
  hoverCurrent: band(5.11, 0.15, 'Duty-weighted motor current for the nominal loaded aircraft plus 0.35 A of equivalent avionics draw.',
    `Total pack current in amperes. ${hover}`),
  flightTime: band(1005, 0.20, 'Nominal 5400 C × 95% usable charge ÷ 5.11 A reference hover current. Pack voltage and current vary during the run.',
    'Hover endurance in seconds. Start fully charged with the package aboard and hover out of ground effect in still air at 1.225 kg/m³ until sustained loaded voltage reaches 3.4 V per cell.'),
};
