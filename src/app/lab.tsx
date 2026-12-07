import { Activity, lazy, Suspense, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { AssemblyState, BuildRuntime, WorkshopProps } from '../contracts';
import { build as build1 } from '../data/build1';
import { build as build2 } from '../data/build2';
import { defaultFcSettings as build1Settings } from '../fc/build1';
import { defaultFcSettings as build2Settings } from '../fc/build2';
import { createPartModel as createBuild1Model } from '../models/build1';
import { createPartModel as createBuild2Model } from '../models/build2';
import { rules as build1Rules } from '../rules/build1';
import { rules as build2Rules } from '../rules/build2';
import { Workshop } from '../workshop';
import { createSimClient } from './sim-client';

export const firstBuild: BuildRuntime = { definition: build1, createPartModel: createBuild1Model, rules: build1Rules, defaultFcSettings: build1Settings };
const secondBuild: BuildRuntime = { definition: build2, createPartModel: createBuild2Model, rules: build2Rules, defaultFcSettings: build2Settings };
const builds = [firstBuild, secondBuild];
const availableBuilds = builds.map(({ definition }) => definition);
const loadCockpit = () => import('../cockpit');
const Cockpit = lazy(() => loadCockpit().then((m) => ({ default: m.Cockpit })));

/** The detailed assembly workshop and worker-backed cockpit, as one self-contained React island. */
export type LabOptions = Pick<WorkshopProps, 'linked' | 'nextSteps' | 'onChangeBuild'> & { readonly buildId?: string };

function Lab({ buildId, ...link }: LabOptions) {
  const [activeBuild, setActiveBuild] = useState(() => builds.find(({ definition }) => definition.id === buildId) ?? firstBuild);
  const [flight, setFlight] = useState<AssemblyState | null>(null);
  const [sim] = useState(createSimClient);
  return <>
    {/* Pause the hidden viewer's effects while retaining its assembly and bench state. */}
    <Activity mode={flight ? 'hidden' : 'visible'}>
      <Workshop build={activeBuild} availableBuilds={availableBuilds}
        onBuildSelect={(id) => { const next = builds.find(({ definition }) => definition.id === id); if (next) setActiveBuild(next); }}
        onFly={(assembly) => { void loadCockpit(); setFlight(assembly); window.scrollTo(0, 0); }}
        onReplayIntro={() => window.dispatchEvent(new CustomEvent('rf:replay-intro'))}
        {...link} />
    </Activity>
    {flight && <Suspense fallback={<p className="rf-loading" role="status">Starting the simulator…</p>}>
      <Cockpit build={activeBuild} assembly={flight} sim={sim} onExit={() => setFlight(null)} />
    </Suspense>}
  </>;
}

/** Mounts the lab into `host`; returns an unmount function. */
export function mountLab(host: HTMLElement, options: LabOptions = {}): () => void {
  const root = createRoot(host);
  root.render(<Lab {...options} />);
  return () => root.unmount();
}
