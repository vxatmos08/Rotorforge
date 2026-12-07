// Which Flight lab model can stand in for a Build project.
// The Flight lab has hand-made 3D parts, wiring and checks for two quads only, so a project is matched
// to the nearest one by frame size. Everything else is told plainly that it is not in the lab yet.
import { getPart } from './data/parts.js';

export const LAB_MODELS = {
  build1: { id: 'build1', size: '5-inch', title: '5-inch 6S FPV quad' },
  build2: { id: 'build2', size: '7-inch', title: '7-inch quad with a package release' },
};

const SLOT_LABELS = { frame: 'Frame', motor: 'Motors', prop: 'Propellers', esc: 'ESC', fc: 'Flight controller', battery: 'Battery', camera: 'Camera' };

/** @returns {{ok:true, model:object, parts:{slot:string,label:string,yours:string}[]} | {ok:false, reason:string}} */
export function labMatch(project) {
  if (!project) return { ok: false, reason: 'No project yet.' };
  if (project.category && project.category !== 'drone') return { ok: false, reason: 'The Flight lab only has drones so far, not ATVs or UTVs.' };
  const frame = getPart(project.parts?.frame), prop = getPart(project.parts?.prop);
  if (!frame) return { ok: false, reason: 'Choose a frame in Build first.' };
  const arms = frame.specs?.armCount ?? 4;
  if (arms !== 4) return { ok: false, reason: `The Flight lab only has four-motor quads so far. This frame has ${arms} arms.` };
  const inch = frame.specs?.maxPropIn ?? prop?.specs?.diameterIn ?? 0;
  const model = inch >= 4.5 && inch < 6.5 ? LAB_MODELS.build1 : inch >= 6.5 && inch <= 8 ? LAB_MODELS.build2 : null;
  if (!model) return { ok: false, reason: `The Flight lab has 5-inch and 7-inch quads so far. This is a ${inch}-inch frame.` };
  const parts = Object.keys(SLOT_LABELS).map(slot => ({ slot, label: SLOT_LABELS[slot], yours: getPart(project.parts?.[slot])?.name || 'Not chosen' }));
  return { ok: true, model, parts };
}
