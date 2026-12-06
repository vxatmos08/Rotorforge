import { Activity, createElement, Fragment, lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/archivo/wdth.css';
import '../workshop/styles.css';
import type { AssemblyState, BuildRuntime } from '../contracts';
import { build as build1 } from '../data/build1';
import { build as build2 } from '../data/build2';
import { defaultFcSettings as build1Settings } from '../fc/build1';
import { defaultFcSettings as build2Settings } from '../fc/build2';
import { createPartModel as createBuild1Model } from '../models/build1';
import { createPartModel as createBuild2Model } from '../models/build2';
import { rules as build1Rules } from '../rules/build1';
import { rules as build2Rules } from '../rules/build2';
import { Intro } from '../workshop/intro';
import { createSimClient } from './sim-client';

const firstBuild: BuildRuntime = { definition: build1, createPartModel: createBuild1Model, rules: build1Rules, defaultFcSettings: build1Settings };
const secondBuild: BuildRuntime = { definition: build2, createPartModel: createBuild2Model, rules: build2Rules, defaultFcSettings: build2Settings };
const builds = [firstBuild, secondBuild];
const availableBuilds = builds.map(({ definition }) => definition);

// The intro ships first; the workshop and cockpit download in the background while it plays.
const loadWorkshop = () => import('../workshop');
const loadCockpit = () => import('../cockpit');
const Workshop = lazy(() => loadWorkshop().then((m) => ({ default: m.Workshop })));
const Cockpit = lazy(() => loadCockpit().then((m) => ({ default: m.Cockpit })));

type IntroState = 'show' | 'leaving' | 'gone';

function App() {
  const [activeBuild, setActiveBuild] = useState(firstBuild);
  const [flight, setFlight] = useState<AssemblyState | null>(null);
  const [sim] = useState(createSimClient);
  // The opening screen shows once per visit; #workshop links (and tests) go straight to the workshop.
  const [intro, setIntro] = useState<IntroState>(() => window.location.hash === '#workshop' ? 'gone' : 'show');
  const [entering, setEntering] = useState(false);

  useEffect(() => { void loadWorkshop(); }, []);
  useEffect(() => {
    if (intro !== 'leaving') return;
    setEntering(true);
    const timer = window.setTimeout(() => setEntering(false), 1200);
    return () => window.clearTimeout(timer);
  }, [intro]);

  const workshop = createElement(Workshop, {
    build: activeBuild,
    availableBuilds,
    onBuildSelect: (id) => {
      const next = builds.find(({ definition }) => definition.id === id);
      if (next) setActiveBuild(next);
    },
    onFly: (assembly) => {
      void loadCockpit();
      setFlight(assembly);
      window.scrollTo(0, 0);
    },
    onReplayIntro: () => {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      window.scrollTo(0, 0);
      setIntro('show');
    },
  });

  return createElement(
    Fragment,
    null,
    // Pause the hidden viewer's effects while retaining its assembly and bench state.
    createElement(Activity, {
      mode: flight || intro === 'show' ? 'hidden' : 'visible',
      children: createElement('div', { className: entering ? 'rf-shell rf-entering' : 'rf-shell' },
        createElement(Suspense, { fallback: createElement('p', { className: 'rf-loading', role: 'status' }, 'Loading the workshop…') }, workshop)),
    }),
    intro !== 'gone' && createElement(Intro, {
      build: firstBuild,
      leaving: intro === 'leaving',
      onEnter: () => {
        window.history.replaceState(null, '', '#workshop');
        // Hand over only once the workshop code has arrived, so the fade never reveals an empty page.
        loadWorkshop().then(() => setIntro((s) => s === 'show' ? 'leaving' : s), () => setIntro('leaving'));
      },
      onDone: () => setIntro('gone'),
    }),
    flight && createElement(Suspense, { fallback: createElement('p', { className: 'rf-loading', role: 'status' }, 'Starting the simulator…') },
      createElement(Cockpit, { build: activeBuild, assembly: flight, sim, onExit: () => setFlight(null) })),
  );
}

const mount = document.getElementById('app');
if (!mount) throw new Error('The app mount is missing.');
createRoot(mount).render(createElement(App));
