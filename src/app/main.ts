import { createElement, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/archivo/wdth.css';
import '../workshop/styles.css';
import type { BuildRuntime } from '../contracts';
import { build as build1 } from '../data/build1';
import { defaultFcSettings as build1Settings } from '../fc/build1';
import { createPartModel as createBuild1Model } from '../models/build1';
import { rules as build1Rules } from '../rules/build1';
import { Intro } from '../workshop/intro';
import { mountDashboard, preloadDashboard, welcomeDashboard } from '../dashboard/mount.js';

// The intro shows the Build 1 aircraft; the dashboard and the flight lab load in the background.
const introBuild: BuildRuntime = { definition: build1, createPartModel: createBuild1Model, rules: build1Rules, defaultFcSettings: build1Settings };
const dashboardRoutes = new Set(['dashboard', 'library', 'catalog', 'build', 'simulate', 'workshop', 'export', 'learn']);

const app = document.getElementById('app');
if (!app) throw new Error('The app mount is missing.');
const dashHost = document.createElement('div');
dashHost.className = 'rf-dash';
const introHost = document.createElement('div');

type Phase = 'show' | 'leaving' | 'gone';
let setPhase: ((phase: Phase) => void) | null = null;
/** The intro on a fresh visit hands over to the launch page; replayed from the dashboard, it returns there. */
let toLaunch = false;
const launchUrl = new URL('launch/', window.location.href).href;

/** Warms the launch page while the intro plays, so the hand-over shows no blank screen for long. */
function prefetchLaunch() {
  for (const href of [launchUrl, new URL('img/hero.webp', launchUrl).href]) {
    const link = document.createElement('link');
    link.rel = 'prefetch';
    link.href = href;
    document.head.append(link);
  }
}

/** Mounts the dashboard (once) and reveals it with its arrival animation. */
async function openDashboard() {
  if (!dashHost.isConnected) app?.replaceChildren(dashHost, introHost);
  try { await mountDashboard(dashHost); } catch (error) { console.error(error); dashHost.inert = false; return; }
  dashHost.classList.remove('rf-dash-enter');
  void dashHost.offsetWidth;
  dashHost.classList.add('rf-dash-enter');
}

function IntroGate() {
  const [phase, update] = useState<Phase>('show');
  useEffect(() => { setPhase = update; return () => { setPhase = null; }; }, []);
  useEffect(() => { if (toLaunch) prefetchLaunch(); else void preloadDashboard(); }, []);
  // While the intro covers the screen, the dashboard behind it takes no focus and is hidden from assistive tech.
  useEffect(() => { dashHost.inert = phase !== 'gone'; }, [phase]);
  if (phase === 'gone') return null;
  return createElement(Intro, {
    build: introBuild,
    leaving: phase === 'leaving',
    onEnter: () => {
      if (toLaunch) { update((p) => p === 'show' ? 'leaving' : p); return; }
      if (!dashboardRoutes.has(window.location.hash.slice(1))) window.history.replaceState(null, '', '#dashboard');
      // Hand over only once the dashboard is in the page, so the fade never reveals an empty screen.
      openDashboard().then(() => update((p) => p === 'show' ? 'leaving' : p), () => update('leaving'));
    },
    onDone: () => {
      if (toLaunch) { window.location.assign(launchUrl); return; }
      update('gone');
      dashHost.inert = false;
      document.getElementById('view')?.focus({ preventScroll: true });
      welcomeDashboard().catch(() => undefined);
    },
  });
}

const introRoot = createRoot(introHost);
const showIntro = () => {
  toLaunch = false;
  window.scrollTo(0, 0);
  if (setPhase) setPhase('show');
  else introRoot.render(createElement(IntroGate));
};
window.addEventListener('rf:replay-intro', showIntro);

if (dashboardRoutes.has(window.location.hash.slice(1))) {
  void openDashboard().then(() => welcomeDashboard()).catch(() => undefined);
} else {
  toLaunch = true;
  app.replaceChildren(introHost);
  introRoot.render(createElement(IntroGate));
}
