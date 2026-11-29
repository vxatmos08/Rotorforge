import type { BuildReference, ReferenceBand } from '../../contracts';
import { estimated } from './parts';

function band(value: number, fraction: number, rationale: string, condition: string): ReferenceBand {
  return { nominal: estimated(value, rationale), min: value * (1 - fraction), max: value * (1 + fraction), condition };
}

const fullThrottle = 'Total across all four rotors, settled static output with upright props and still air at 1.225 kg/m³. Begin at 100% charge, hold open-circuit pack voltage at 25.2 V for this short test, and apply 16 mΩ pack sag.';
const hover = 'Settled level hover out of ground effect in still air at 1.225 kg/m³, nominal all-up mass, beginning at 75% pack charge.';

export const reference: BuildReference = {
  weight: band(0.54984, 0.05, 'Sum of manufacturer masses and estimated accessory masses.',
    'All-up mass in kg. Complete aircraft with one CNHL pack, hardware and wiring. The spare pack and bench gear stay on the bench.'),
  thrust: band(56.5, 0.10, 'Four HQProp rotors modelled with static coefficients inferred from the T-Motor T5143S-3 test and a fresh CNHL pack sag estimate.',
    `Thrust magnitude in newtons. ${fullThrottle}`),
  fullThrottleCurrent: band(146, 0.15, 'Steady motor draw at the sagged operating point, summed across four ESC channels with the avionics allowance.',
    `Total pack current in amperes. ${fullThrottle}`),
  hoverThrottle: band(0.255, 0.20, 'Steady motor duty from the voltage required at weight-supporting rotor speed, divided by the loaded pack voltage.',
    `Normalized average motor command from 0 to 1. ${hover}`),
  hoverCurrent: band(5.1, 0.15, 'Duty-weighted motor current plus 0.35 A equivalent pack draw for electronics.',
    `Total pack current in amperes. ${hover}`),
  flightTime: band(870, 0.20, 'Nominal 4680 C × 95% usable charge ÷ 5.1 A hover current. Voltage sag and falling state of charge change current during the run.',
    'Hover endurance in seconds. Start fully charged at nominal mass and hover out of ground effect in still air at 1.225 kg/m³ until sustained loaded voltage reaches 3.4 V per cell.'),
};
