import { Activity, createElement, Fragment, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/archivo/wdth.css';
import { Cockpit } from '../cockpit';
import type { AssemblyState, BuildRuntime } from '../contracts';
import { build as build1 } from '../data/build1';
import { build as build2 } from '../data/build2';
import { defaultFcSettings as build1Settings } from '../fc/build1';
import { defaultFcSettings as build2Settings } from '../fc/build2';
import { createPartModel as createBuild1Model } from '../models/build1';
import { createPartModel as createBuild2Model } from '../models/build2';
import { rules as build1Rules } from '../rules/build1';
import { rules as build2Rules } from '../rules/build2';
import { Intro, Workshop } from '../workshop';
import { createSimClient } from './sim-client';

const firstBuild: BuildRuntime = { definition: build1, createPartModel: createBuild1Model, rules: build1Rules, defaultFcSettings: build1Settings };
const secondBuild: BuildRuntime = { definition: build2, createPartModel: createBuild2Model, rules: build2Rules, defaultFcSettings: build2Settings };
const builds = [firstBuild, secondBuild];
const availableBuilds = builds.map(({ definition }) => definition);

function App() {
  const [activeBuild, setActiveBuild] = useState(firstBuild);
  const [flight, setFlight] = useState<AssemblyState | null>(null);
  const [sim] = useState(createSimClient);
  // The opening screen shows once per visit; #workshop links (and tests) go straight to the workshop.
  const [intro, setIntro] = useState<'show' | 'leaving' | 'gone'>(() => window.location.hash === '#workshop' ? 'gone' : 'show');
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
    createElement(Activity, { mode: flight || intro === 'show' ? 'hidden' : 'visible', children: workshop }),
    intro !== 'gone' && createElement(Intro, {
      build: firstBuild,
      onEnter: () => {
        window.history.replaceState(null, '', '#workshop');
        setIntro('leaving');
      },
      onDone: () => setIntro('gone'),
    }),
    flight && createElement(Cockpit, { build: activeBuild, assembly: flight, sim, onExit: () => setFlight(null) }),
  );
}

const mount = document.getElementById('app');
if (!mount) throw new Error('The app mount is missing.');
createRoot(mount).render(createElement(App));
