import { Activity, createElement, Fragment, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Cockpit } from '../cockpit';
import type { AssemblyState, BuildRuntime } from '../contracts';
import { build } from '../data/build1';
import { defaultFcSettings } from '../fc/build1';
import { createPartModel } from '../models/build1';
import { rules } from '../rules/build1';
import { Workshop } from '../workshop';
import { createSimClient } from './sim-client';

const firstBuild: BuildRuntime = { definition: build, createPartModel, rules, defaultFcSettings };
const builds = [firstBuild];
const availableBuilds = builds.map(({ definition }) => definition);

function App() {
  const [activeBuild, setActiveBuild] = useState(firstBuild);
  const [flight, setFlight] = useState<AssemblyState | null>(null);
  const [sim] = useState(createSimClient);
  const workshop = createElement(Workshop, {
    build: activeBuild,
    availableBuilds,
    onBuildSelect: (id) => {
      const next = builds.find(({ definition }) => definition.id === id);
      if (next) setActiveBuild(next);
    },
    onFly: (assembly) => {
      setFlight(assembly);
      window.scrollTo(0, 0);
    },
  });

  return createElement(
    Fragment,
    null,
    // Pause the hidden viewer's effects while retaining its assembly and bench state.
    createElement(Activity, { mode: flight ? 'hidden' : 'visible', children: workshop }),
    flight && createElement(Cockpit, { build: activeBuild, assembly: flight, sim, onExit: () => setFlight(null) }),
  );
}

const mount = document.getElementById('app');
if (!mount) throw new Error('The app mount is missing.');
createRoot(mount).render(createElement(App));
