# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Three audiences, all confirmed:

- **Beginners** building their first FPV drone. They want to understand parts, compatibility and flight before spending money.
- **Hobbyist pilots** who already fly. They want to plan, compare and test new builds quickly.
- **Students and teachers** in engineering or STEM classes, using RotorForge to learn and teach how drones work.

They use it on desktop and on phones, sometimes on slow connections.

## Product Purpose

RotorForge is a browser-based 3D platform for designing and simulating drones, with ATVs and UTVs as secondary categories. The workflow is: discover parts, build, check compatibility, simulate, learn, refine and export.

- The dashboard holds accounts and projects (create or join), the project library, the parts catalog, the 3D build canvas, simulation, export and learning content.
- The Flight lab (`#workshop`) adds the detailed reference builds: guided assembly, wiring, bench tests and a worker-backed 6DOF flight simulator.
- **Build and the Flight lab are different jobs, joined in one flow:** design in Build, then "Assemble in Flight lab" brings that design onto the bench (fit, wire, bench-test, fly), then test it in Simulate or ship it with Export. The bench starts empty. Because the lab has hand-made 3D parts and wiring for its 5-inch and 7-inch quads only, a design opens as the nearest lab quad with a "your parts and the lab's" list; other sizes and ATV/UTV builds are told plainly they are not in the lab yet.

Success means a visitor understands why a build works or fails before building it for real, and can carry the design into real tools.

## Positioning

RotorForge aims to stand out on all four of these together:

1. **Real parts, honest numbers.** Part specs come from published sources (`docs/sources.md`), and every estimate is labelled as an estimate.
2. **Learn by doing.** Guided assembly, wiring, bench tests and flying in a 3D simulator, with an explanation at each step.
3. **Everything in one place.** Discover, build, check, simulate and export without switching tools.
4. **Free in the browser.** Nothing to install; it works on phones and stays usable on slow connections.

## Operating Context

- **Opening screen:** the finished aircraft turns on a studio floor. Explode breaks it into parts and opens the dashboard; Skip intro and Escape go straight there, and Replay intro (sidebar and account menu) plays it again.
- **Deep links:** dashboard hash routes (`#dashboard #library #catalog #build #simulate #workshop #export #learn`) skip the intro.
- **Simulation:** covers wind, storms, low battery, payload and failures. Users can edit the controller code, which runs in a Web Worker with a time limit.
- **Export:** targets Blender, Fusion and 3D printing, with its limits stated.

## Capabilities and Constraints

- A static browser app (Vite, React 19 islands, vanilla ES-module dashboard, three.js), deployed on Vercel. There is no server backend; accounts and projects live in the browser.
- **Terminology:** "Flight lab" is the user-facing name for `#workshop`; Build 1–3 are the sourced reference builds.
- Some features need specialised engines for real accuracy, such as CFD and certified flight dynamics. RotorForge's numbers are estimates, not guarantees.
- **Undecided:** real multi-user accounts and sync, and a production deployment (blocked on the Vercel Ignored Build Step setting).

## Brand Commitments

- **Name:** RotorForge (the intro wordmark reads "Rotorforge").
- **Colour:** blue and white is the core palette, inspired by Razorpay's clarity without copying its logo or UI. The opening-screen logo must stay dark and clearly visible.
- **Dark version (confirmed plan):** an optional dark theme covers the dashboard pages only. It follows the device's light/dark setting, and a clearly labelled Appearance control (Light / Dark / Device) can override that; the override is remembered. The theme must never change because of ordinary clicks. The user complained that every click flipped the colours, which was a bug. The opening intro and the Flight lab always keep their light studio look, so the intro logo stays dark.
- **The opening intro stays:** a rotating drone that explodes into parts, with Skip and Replay.
- **Drones come first;** ATVs and UTVs are secondary.
- **Safety and honesty:** simulation results are labelled as estimates, and they come with guidance on safe and legal test flights.

## Evidence on Hand

- Sourced part data and reference bands for the builds: `docs/sources.md`, `src/data/**`.
- Build specs: `docs/spec/build1.md`, `build2.md` and `build3.md`.
- There are no testimonials, user counts, press, pricing or partnerships. Do not invent them.

## Product Principles

1. **Show the why.** Every check, warning and result says what it means and what to do next, in plain language for beginners.
2. **Never overstate.** Sourced facts and estimates look different, and simulated results carry their estimate status.
3. **One continuous workflow.** Moving from catalog to build to simulation to export keeps the user's context and never forces a restart.
4. **Calm and stable.** The interface doesn't change appearance unexpectedly; motion serves understanding and respects reduced motion.
5. **Works anywhere.** Phone, low bandwidth and keyboard-only use are first-class, not afterthoughts.

## Accessibility & Inclusion

- Keyboard and screen-reader support across the dashboard and the intro (Skip, Escape, inert content behind the intro).
- The reduced-motion preference gives a still intro and on-demand rendering.
- Touch targets are at least 44px.
- Text and logo contrast holds up whatever the operating system's colour scheme is.
