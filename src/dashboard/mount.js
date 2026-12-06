// Mounts the RotorForge dashboard (vanilla ES modules) into the page after the intro.
import './styles.css';

const SHELL = `
<a class="skip-link" href="#view">Skip to content</a>
<div class="shell">
  <aside class="side" aria-label="Primary">
    <a class="brand" href="#dashboard" aria-label="RotorForge home"><span class="brand-mark" data-brand-mark></span><span class="brand-name">Rotor<b>Forge</b></span></a>
    <nav id="nav-side" class="nav" aria-label="Main"></nav>
    <div class="side-foot">
      <button class="btn btn-ghost btn-sm" data-intro type="button">Replay intro</button>
      <button class="btn btn-ghost btn-sm" data-tour type="button">Replay tour</button>
      <div data-acct></div>
    </div>
  </aside>
  <div class="col">
    <header class="topbar">
      <a class="brand" href="#dashboard" aria-label="RotorForge home"><span class="brand-mark" data-brand-mark></span><span class="brand-name">Rotor<b>Forge</b></span></a>
      <div class="topbar-r"><button class="icon-btn" data-tour type="button" aria-label="Replay tour"></button><div data-acct></div></div>
    </header>
    <main id="view" tabindex="-1"><p class="loading" role="status">Loading RotorForge…</p></main>
  </div>
</div>
<nav id="nav-bottom" class="tabbar" aria-label="Main mobile"></nav>`;

let mounted = null;
/** Injects the dashboard shell into `host` and starts its router. Resolves once the first route has begun. */
export async function mountDashboard(host) {
  if (mounted) return mounted;
  try {
    const app = await import('./js/app.js');
    host.innerHTML = SHELL;
    app.start();
    mounted = host;
    return host;
  } catch (error) {
    // Typically a stale chunk after a redeploy or a dropped connection: offer a reload instead of a dead shell.
    host.innerHTML = `<div class="boot-error" role="alert"><h1>RotorForge could not load</h1>
      <p>Check your connection and try again. Your projects are stored in this browser and are safe.</p>
      <button type="button" class="btn btn-primary" data-reload>Reload</button></div>`;
    host.querySelector('[data-reload]')?.addEventListener('click', () => location.reload());
    throw error;
  }
}
/** Shows the first-visit welcome tour; call once the dashboard is visible. */
export async function welcomeDashboard() { (await import('./js/app.js')).welcome(); }
/** Starts loading the dashboard code without mounting it. */
export const preloadDashboard = () => import('./js/app.js');
