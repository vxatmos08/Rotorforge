// Exporters: glTF/GLB, OBJ, STL, project JSON, BOM CSV. Meshes are procedural approximations (see FORMATS notes).
import * as THREE from 'three';

export const FORMATS = [
  { id: 'glb', label: 'GLB (binary glTF)', ext: 'glb', tools: ['Blender', 'Fusion (import)', 'Web viewers', 'Unity/Unreal'], printable: false, text: false,
    best: 'Best overall: keeps colours and the part hierarchy.', notes: 'Y-up, metres-scale model units (1 unit = 100 mm). Keeps one node per part.' },
  { id: 'gltf', label: 'glTF (JSON)', ext: 'gltf', tools: ['Blender', 'Web viewers', 'Three.js'], printable: false, text: true,
    best: 'Same as GLB but human-readable; textures/buffers are embedded.', notes: 'Larger than GLB. Embedded base64 buffers.' },
  { id: 'obj', label: 'OBJ (Wavefront)', ext: 'obj', tools: ['Blender', 'Fusion (mesh import)', 'MeshLab', 'Most 3D tools'], printable: false, text: true,
    best: 'Widest compatibility for mesh import.', notes: 'Millimetres, Y-up. No hierarchy; materials/colours are not written.' },
  { id: 'stl', label: 'STL (binary)', ext: 'stl', tools: ['Slicers (Cura, PrusaSlicer)', 'Fusion (mesh)', 'MeshLab'], printable: true, text: false,
    best: '3D printing and mesh CAD.', notes: 'Millimetres, Z-up, merged world-space geometry. Geometry only, single colour, a mesh not a solid. Transparent prop discs are skipped.' },
  { id: 'json', label: 'RotorForge JSON', ext: 'json', tools: ['RotorForge'], printable: false, text: true,
    best: 'Full project file you can re-import here.', notes: 'Contains the project, resolved part data and computed stats.' },
  { id: 'bom-csv', label: 'BOM CSV', ext: 'csv', tools: ['Excel', 'Google Sheets', 'Any spreadsheet'], printable: false, text: true,
    best: 'Bill of materials with quantities and estimated prices.', notes: 'Prices are rough USD estimates.' },
];

const MIME = { glb: 'model/gltf-binary', gltf: 'model/gltf+json', obj: 'text/plain', stl: 'model/stl', json: 'application/json', 'bom-csv': 'text/csv' };
const slug = s => String(s || 'rotorforge').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'rotorforge';

// Literal import paths so the bundler can resolve and split them.
async function lib(name, load) {
  try { return await load(); } catch (e) { throw new Error('Missing module ' + name + ': ' + e.message); }
}
const model = () => lib('three/model.js', () => import('../three/model.js'));
const partsLib = () => lib('data/parts.js', () => import('../data/parts.js'));

// Wrap clone in a scaled (and optionally Z-up) group with world matrices updated.
function prepare(group, { mm = false, zUp = false, skipTransparent = false } = {}) {
  const wrap = new THREE.Group(), obj = group.clone(true);
  if (skipTransparent) {
    const drop = [];
    obj.traverse(o => { if (o.isMesh && [].concat(o.material).some(m => m && m.transparent && m.opacity < 1)) drop.push(o); });
    drop.forEach(o => o.parent && o.parent.remove(o));
  }
  wrap.add(obj);
  if (mm) wrap.scale.setScalar(100);
  if (zUp) wrap.rotation.x = Math.PI / 2;
  wrap.updateMatrixWorld(true);
  return wrap;
}

async function gltf(obj, binary) {
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
  obj.updateMatrixWorld(true);
  const res = await new Promise((ok, bad) => new GLTFExporter().parse(obj, ok, bad, { binary, onlyVisible: true }));
  return binary ? res : JSON.stringify(res);
}

async function encode(group, format, base) {
  const f = FORMATS.find(x => x.id === format);
  if (!f || !['glb', 'gltf', 'obj', 'stl'].includes(format)) throw new Error('Unsupported mesh format: ' + format);
  let data;
  if (format === 'glb' || format === 'gltf') { group.updateMatrixWorld(true); data = await gltf(group, format === 'glb'); }
  else if (format === 'obj') {
    const { OBJExporter } = await import('three/addons/exporters/OBJExporter.js');
    data = new OBJExporter().parse(prepare(group, { mm: true }));
    data = '# RotorForge OBJ - units: millimetres, Y-up\n' + data;
  } else {
    const { STLExporter } = await import('three/addons/exporters/STLExporter.js');
    const dv = new STLExporter().parse(prepare(group, { mm: true, zUp: true, skipTransparent: true }), { binary: true });
    data = dv.buffer.slice(dv.byteOffset, dv.byteOffset + dv.byteLength);
  }
  return { filename: `${base}.${f.ext}`, data, mime: MIME[format] };
}

function partRows(project, getPart, stats) {
  const p = project.parts || {}, rows = [];
  const n = project.category === 'drone' ? (stats?.motorCount || getPart(p.frame)?.specs?.armCount || 4) : 0;
  const qtyFor = (slot, part) => slot === 'motor' || (slot === 'prop' && project.category === 'drone') ? n || 4
    : slot === 'wheel' ? (getPart(p.chassis)?.specs?.wheelCount || 4) : 1;
  for (const [slot, v] of Object.entries(p)) {
    for (const id of [].concat(v || [])) {
      const part = getPart(id); if (!part) continue;
      rows.push({ slot, part, qty: qtyFor(slot, part) });
    }
  }
  return rows;
}

const csvCell = v => /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);

export async function exportProject(project, format) {
  if (!project) throw new Error('No project to export');
  const base = slug(project.name);
  if (format === 'json' || format === 'bom-csv') {
    const { getPart } = await partsLib();
    let stats = null;
    try { stats = (await lib('sim/calc.js', () => import('../sim/calc.js'))).computeStats(project); } catch { /* optional */ }
    if (format === 'json') {
      const parts = {};
      for (const r of partRows(project, getPart, stats)) parts[r.part.id] = r.part;
      const data = JSON.stringify({ format: 'rotorforge-project', version: 1, exportedAt: new Date().toISOString(), project, parts, stats }, null, 2);
      return { filename: `${base}.rotorforge.json`, data, mime: MIME.json };
    }
    const rows = partRows(project, getPart, stats);
    const lines = [['Slot', 'Part', 'Qty', 'Unit mass (g)', 'Unit price (USD)', 'Total price (USD)', 'Total mass (g)']];
    let tp = 0, tm = 0;
    for (const { slot, part, qty } of rows) {
      tp += part.price * qty; tm += part.massG * qty;
      lines.push([slot, part.name, qty, part.massG, part.price.toFixed(2), (part.price * qty).toFixed(2), part.massG * qty]);
    }
    if (project.payloadG) { lines.push(['payload', 'Payload', 1, project.payloadG, '0.00', '0.00', project.payloadG]); tm += project.payloadG; }
    lines.push(['TOTAL', '', '', '', '', tp.toFixed(2), tm]);
    return { filename: `${base}-bom.csv`, data: lines.map(r => r.map(csvCell).join(',')).join('\n') + '\n', mime: MIME['bom-csv'] };
  }
  const { buildModel } = await model();
  const g = buildModel(project);
  g.name = project.name || 'RotorForge';
  return encode(g, format, base);
}

export async function exportPart(partId, format) {
  const { getPart } = await partsLib();
  const part = getPart(partId);
  if (!part) throw new Error('Unknown part: ' + partId);
  const base = slug(part.id || part.name);
  if (format === 'json') return { filename: `${base}.json`, data: JSON.stringify(part, null, 2), mime: MIME.json };
  const { buildPartMesh } = await model();
  const g = buildPartMesh(partId);
  g.name = part.name;
  return encode(g, format, base);
}

// Validates a RotorForge project file; returns fields suitable for store.createProject + updateProject.
export function importProject(fileText) {
  let d;
  try { d = JSON.parse(fileText); } catch { throw new Error('This file is not valid JSON.'); }
  if (!d || d.format !== 'rotorforge-project') throw new Error('Not a RotorForge project file (missing format marker).');
  if (d.version !== 1) throw new Error('Unsupported project file version: ' + d.version);
  const p = d.project;
  if (!p || typeof p !== 'object' || typeof p.parts !== 'object' || !p.parts) throw new Error('Project data is missing or damaged.');
  if (!['drone', 'atv', 'utv'].includes(p.category)) throw new Error('Unknown project category: ' + p.category);
  const parts = { sensors: [] };
  for (const [k, v] of Object.entries(p.parts)) {
    if (k === 'sensors') parts.sensors = Array.isArray(v) ? v.filter(x => typeof x === 'string') : [];
    else if (typeof v === 'string') parts[k] = v;
  }
  return {
    name: String(p.name || 'Imported build').slice(0, 80), category: p.category, template: p.template || null,
    parts, payloadG: Math.max(0, Number(p.payloadG) || 0),
    code: typeof p.code === 'string' ? p.code : null, notes: typeof p.notes === 'string' ? p.notes : '',
    simRuns: Array.isArray(p.simRuns) ? p.simRuns : [],
  };
}
