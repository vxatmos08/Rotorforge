---
name: RotorForge
description: Design, check, simulate and learn real drone builds in the browser.
colors:
  clear-sky-blue: "#1f5eff"
  clear-sky-blue-deep: "#1546d6"
  clear-sky-wash: "#eef3ff"
  night-navy: "#0b1b3f"
  manual-ink: "#0e1a33"
  pencil-grey: "#5a6785"
  morning-paper: "#f4f7fc"
  sheet-white: "#ffffff"
  hairline: "#e0e7f3"
  go-green: "#12a150"
  go-green-wash: "#e6f6ed"
  caution-amber: "#d98200"
  caution-amber-wash: "#fdf1de"
  stop-red: "#d93636"
  stop-red-wash: "#fcebeb"
  bench-ink: "#14181d"
  bench-ink-soft: "#39424d"
  bench-muted: "#5f6b78"
  bench-paper: "#eef1f4"
  bench-sunk: "#f4f6f8"
  bench-line: "#e0e5ea"
  bench-line-strong: "#c3cbd3"
  bench-tape-amber: "#f0a81c"
  bench-tape-deep: "#8f5d00"
  bench-tape-wash: "#fdf2da"
  bench-go: "#1f7a4a"
  bench-stop: "#b3362c"
  bench-focus: "#2f6fdf"
typography:
  display:
    fontFamily: "Archivo Variable, Archivo, system-ui, sans-serif"
    fontSize: "clamp(3rem, 10.5vw, 9.5rem)"
    fontWeight: 800
    lineHeight: 0.9
    letterSpacing: "-0.035em"
    fontVariation: "'wdth' 125"
  headline:
    fontFamily: "Plus Jakarta Sans, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "clamp(1.55rem, 1rem + 2vw, 2.1rem)"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.015em"
  title:
    fontFamily: "Plus Jakarta Sans, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.015em"
  subtitle:
    fontFamily: "Plus Jakarta Sans, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "1.05rem"
    fontWeight: 700
    lineHeight: 1.2
  body:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.55
  body-sm:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.45
  caption:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "0.8rem"
    fontWeight: 500
    lineHeight: 1.4
  label:
    fontFamily: "Inter, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "0.78rem"
    fontWeight: 500
    letterSpacing: "0.05em"
  stat:
    fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 800
    letterSpacing: "-0.02em"
  code:
    fontFamily: "ui-monospace, Menlo, Consolas, monospace"
    fontSize: "0.85rem"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  xs: "8px"
  sm: "10px"
  md: "14px"
  lg: "18px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "20px"
  xl: "28px"
components:
  button-primary:
    backgroundColor: "{colors.clear-sky-blue}"
    textColor: "{colors.sheet-white}"
    rounded: "{rounded.sm}"
    padding: "0 20px"
    height: "44px"
  button-secondary:
    backgroundColor: "{colors.sheet-white}"
    textColor: "{colors.manual-ink}"
    rounded: "{rounded.sm}"
    padding: "0 20px"
    height: "44px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.clear-sky-blue-deep}"
    rounded: "{rounded.sm}"
    padding: "0 20px"
    height: "44px"
  chip:
    backgroundColor: "{colors.sheet-white}"
    textColor: "{colors.pencil-grey}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "44px"
  chip-selected:
    backgroundColor: "{colors.clear-sky-blue}"
    textColor: "{colors.sheet-white}"
    rounded: "{rounded.pill}"
  card:
    backgroundColor: "{colors.sheet-white}"
    rounded: "{rounded.md}"
    padding: "20px"
  input:
    backgroundColor: "{colors.sheet-white}"
    textColor: "{colors.manual-ink}"
    rounded: "{rounded.sm}"
    padding: "10px 14px"
    height: "44px"
  nav-link-active:
    backgroundColor: "{colors.clear-sky-wash}"
    textColor: "{colors.clear-sky-blue}"
    rounded: "{rounded.sm}"
    height: "44px"
  modal:
    backgroundColor: "{colors.sheet-white}"
    rounded: "{rounded.lg}"
  bench-explode-button:
    backgroundColor: "{colors.bench-ink}"
    textColor: "{colors.sheet-white}"
    rounded: "{rounded.pill}"
    padding: "0.95rem 2.8rem 1rem"
---

# Design System: RotorForge

## Overview

**Creative North Star: "The Flight Manual on an Open Workbench"**

RotorForge has two places, and they share one temperament.

- **The Flight Manual** is the dashboard: catalog, builder, simulation, export and learning. It's a well-made technical manual that is friendly to beginners. Clear-Sky Blue on cool white paper, generous headings, numbers set large, and every result explained in plain words. It should feel like the most trustworthy page in the hobby.
- **The Open Workbench** is the opening screen and the 3D stage inside the Flight lab. It's a tidy, well-lit studio bench in neutral greys and near-black ink. Here the aircraft is the hero: it turns, explodes into parts, and gets assembled and flown. The Flight lab's chrome around the stage (top bar, step nav, panels, inspector, cockpit panels) belongs to the manual and uses the core system: Clear-Sky Blue, Plus Jakarta Sans / Inter.

The mood is calm, precise and encouraging. Density is moderate: room to breathe for beginners and students, with no wasted chrome for hobbyists. Surfaces carry a soft lift. The interface never changes its appearance on its own: the theme is light, stable, and switched only by a deliberate choice.

**Key Characteristics:**
- Blue and white in the manual and all UI chrome, including the Flight lab's; neutral studio grey and ink only on the intro and inside the 3D stage.
- Large, confident numerals for build stats, always paired with a label and with any estimate made clear.
- Soft ambient shadows; the primary blue buttons glow a little.
- Gently rounded rectangles (10–14px), pills for chips and badges.
- Controls are at least 44px tall everywhere, on phone and desktop alike.
- Motion is short and functional, and it respects reduced motion.

## Colors

A bright, airy blue over cool paper for the manual, and warm-neutral studio greys for the bench (the intro and the 3D stage).

### Primary
- **Clear-Sky Blue** (`clear-sky-blue`): the single action colour of the manual. It's used for primary buttons, selected chips, the active nav item, links, focus rings and the brand mark. Calm and open, it ties to flight and to the blue-and-white brief.
- **Clear-Sky Blue Deep** (`clear-sky-blue-deep`): link text, ghost-button text and the lower stop of the primary button's vertical gradient. It's used wherever blue text sits on white and needs extra contrast.
- **Clear-Sky Wash** (`clear-sky-wash`): the hover and active background for nav items and ghost buttons, and the background of informational badges.
- **Night Navy** (`night-navy`): toast backgrounds and the dark end of the brand-mark gradient (Clear-Sky Blue → Night Navy).

### Secondary
- **Bench Tape Amber** (`bench-tape-amber`): lives only inside the 3D scene (the selected model label) and the intro (its loading spinner and the Explode focus ring). It is no longer a UI accent: the Flight lab chrome marks the next step, selection and pressed states with Clear-Sky Blue and Clear-Sky Wash. **Bench Tape Deep** (`bench-tape-deep`) is its text-safe partner, and **Bench Tape Wash** (`bench-tape-wash`) its tint.

### Neutral
- **Manual Ink** (`manual-ink`): headings and body text in the manual.
- **Pencil Grey** (`pencil-grey`): secondary text, stat labels, inactive nav items and placeholders.
- **Morning Paper** (`morning-paper`): the manual's page background.
- **Sheet White** (`sheet-white`): cards, the sidebar, modals, inputs.
- **Hairline** (`hairline`): every border and divider in the manual.
- **Bench Ink** (`bench-ink`), **Bench Ink Soft**, **Bench Muted**: text on the bench. Bench Ink is also the colour of the intro wordmark and the Explode button, so it must stay dark on any operating-system colour scheme.
- **Bench Paper**, **Bench Sunk**, **Bench Line**, **Bench Line Strong**: studio floor, recessed panels and dividers on the bench.

### Status
- **Go Green**, **Caution Amber** and **Stop Red** (each with a wash): compatibility and simulation outcomes, toasts and status badges in the manual. The Flight lab and cockpit use these too, with text-safe inks on the washes and a full border or leading dot, never a side stripe. **Bench Go** and **Bench Stop** are reserved for the bench palette.

### Named Rules
**The One Blue Rule.** Clear-Sky Blue is the only action colour in the manual. This includes the Flight lab chrome (Fly is solid Clear-Sky Blue). Other hues appear only as status (green, amber, red) or inside the 3D stage, never as decoration.

**The Status-Means-Status Rule.** Green, amber and red mean "works", "check this" and "broken". Never use them for categories such as skill level or vehicle type.

**The Stable Light Rule.** The theme is light. Nothing a user clicks may change colours, except a clearly labelled theme control, if a dark version is ever added.

## Typography

**Display Font:** Archivo Variable, set wide at 125% width (with system-ui as fallback). Used on the bench only.
**Headline Font:** Plus Jakarta Sans (with system-ui and Segoe UI as fallbacks)
**Body Font:** Inter (with system-ui and Segoe UI as fallbacks)
**Code Font:** the platform monospace (ui-monospace, Menlo, Consolas). Only for the editable controller code in Simulate, never as decoration.

**Character:** in the manual, Plus Jakarta Sans gives headings and numerals a friendly geometric confidence, and Inter keeps body text quiet and legible. On the bench, wide, heavy Archivo gives the wordmark and flight screens an engineered, stamped-metal presence.

### Hierarchy
- **Display** (800, `clamp(3rem, 10.5vw, 9.5rem)`, line height 0.9, 125% width): the "Rotorforge" wordmark on the opening screen. Nowhere else.
- **Headline** (800, `clamp(1.55rem, 1rem + 2vw, 2.1rem)`, 1.2): page titles in the manual (`h1`).
- **Title** (700, 1.25rem, 1.2): card and section headings (`h2`); `h3` is 1.05rem.
- **Stat** (800, 1.5rem, −0.02em): build numbers such as weight, thrust-to-weight and hover time.
- **Body** (400, 15px, 1.55): all running text, with short paragraphs.
- **Body small** (400, 0.875rem, 1.45): secondary text such as card descriptions, stat meanings and helper lines.
- **Caption** (500, 0.8rem, 1.4): metadata and hints under labels, such as dates and step hints.
- **Code** (400, 0.85rem, 1.5, monospace): the controller code editor in Simulate.
- **Label** (500, 0.78rem, 0.05em tracking, uppercase): stat labels. Badges use 600 at 0.72rem, uppercase.

### Named Rules
**The Numbers-Speak Rule.** Build figures are set in Stat type, larger than the text around them, and always come with a label. When a figure is an estimate, the label says so.

**The Wordmark-Stays-Home Rule.** Wide Archivo display type belongs to the intro wordmark and Explode pill. The Flight lab chrome uses Plus Jakarta Sans for headings and Inter for UI text. The manual uses Plus Jakarta Sans for headings.

## Layout

- **Manual (desktop):** a two-column shell, with a 252px sticky sidebar on Sheet White beside the content column. Content is padded `28px clamp(16px, 3vw, 40px) 56px` and capped at 1400px wide. Pages stack cards in responsive grids with 8–20px gaps (8px and 10px are the most common).
- **Manual (≤760px):** the sidebar becomes a top bar plus a fixed bottom tab bar on Sheet White with a hairline top border. Tab items are at least 48px tall and the bar scrolls sideways. Content padding tightens.
- **Bench:** a full-viewport studio. On the intro, the canvas fills the screen, the wordmark sits centred near the top, and the Explode pill sits centred near the bottom, both clamped to the viewport and the safe areas. The Flight lab sits inside the dashboard shell with its own top bar (`3.6rem`, two rows below `80rem` when the step nav wraps) and stacked steps divided by hairlines; only its 3D stage keeps the studio backdrop, grid, part and wire colours.

Rhythm runs on a 4px base: 4, 8, 12, 20, 28.

## Elevation & Depth

The system uses a soft lift: surfaces are gently raised from the paper by low-contrast, navy-tinted ambient shadows, never by hard edges. Depth tells you what you can touch or what is in front, not decoration.

### Shadow Vocabulary
- **Resting card** (`0 1px 2px rgba(11,27,63,.05), 0 6px 20px rgba(11,27,63,.06)`): cards and panels in the manual.
- **Floating** (`0 12px 40px rgba(11,27,63,.18)`): modals and toasts.
- **Primary glow** (`0 4px 14px rgba(31,94,255,.35)`, and `0 6px 18px rgba(31,94,255,.45)` on hover): primary buttons and the brand mark.
- **Focus ring** (`0 0 0 3px rgba(31,94,255,.35)`, plus a 2px Clear-Sky Blue outline): keyboard focus in the manual.
- **Bench shadow** (`0 1px 2px #14181d0f, 0 8px 24px #14181d14`): the bench palette's shadow. Flight lab panels now use the core card shadow. The Explode pill uses `0 10px 30px #14181d33`.
- **Modal backdrop:** Night Navy at 55% with a 3px blur.

### Named Rules
**The Lift-Means-Touch Rule.** Only touchable or foreground things lift: cards, modals, toasts and primary actions. Body text and page backgrounds stay flat.

## Shapes

Gently rounded rectangles throughout, never sharp and never blobby.
- **Extra-small radius (8px):** focus rings, tab-bar pills and small inner elements.
- **Small radius (10px):** buttons, inputs, nav items.
- **Medium radius (14px):** cards.
- **Large radius (18px):** modals.
- **Full pill:** chips, badges and the Explode button.
- **Brand mark:** an 11px-rounded 36px tile.

Borders are 1px Hairline. Status uses a tint and a dot or icon, not side stripes.

## Components

Precise and reassuring: clean edges, clear states, a gentle lift. Components should feel dependable, not flashy.

### Buttons
- **Shape:** 10px radius, 44px minimum height, 20px side padding (14px for the small size, which keeps the 44px height). Text is Inter 600 at 0.92rem.
- **Primary:** a vertical Clear-Sky Blue → Clear-Sky Blue Deep gradient with white text and the primary glow. Use one per view, for the main next step.
- **Secondary:** Sheet White with a hairline border and Manual Ink text; the border turns blue on hover.
- **Ghost:** transparent with Clear-Sky Blue Deep text, and a Clear-Sky Wash background on hover.
- **Danger:** secondary styling with Stop Red text.
- **States:** hover changes the border to blue, with no movement. Press gives a blue wash (deep blue on primary). Disabled is 50% opacity with a not-allowed cursor. Focus shows the focus ring.

### Chips
- **Style:** pill, 44px tall, Sheet White with a hairline border and Pencil Grey text (Inter 500, 0.88rem).
- **Selected** (`.on` / `aria-pressed=true`): solid Clear-Sky Blue with white text.

### Badges
- **Style:** pill, 2px × 10px padding, Inter 600 at 0.72rem uppercase, with a wash background and matching text. There are info (blue), ok, warn and err variants. Badge text must meet 4.5:1 contrast on its wash: darken the status text rather than lighten the wash.

### Cards / Containers
- **Corner Style:** 14px.
- **Background:** Sheet White on Morning Paper.
- **Shadow Strategy:** resting card (see Elevation & Depth).
- **Border:** 1px Hairline.
- **Internal Padding:** 20px.

### Inputs / Fields
- **Style:** Sheet White with a 1px Hairline border, 10px radius, 44px minimum height and `10px 14px` padding. Text is Inter at 0.95rem.
- **Hover:** the border darkens to Pencil Grey.
- **Focus:** a Clear-Sky Blue border plus the focus ring.

### Navigation
- **Sidebar:** links are 44px tall, Pencil Grey, Inter 500. Hover gives a Clear-Sky Wash background with Manual Ink text. The active item gets a Clear-Sky Wash background, Clear-Sky Blue 600-weight text and `aria-current="page"`.
- **Mobile tab bar:** a fixed bottom bar with an icon above each label, in Pencil Grey; the active item is Clear-Sky Blue. It respects the safe area.

### Toasts
- **Style:** Night Navy with white text and a floating shadow, at the small radius. A small leading status dot shows the outcome (green, amber, red or blue). The toast pops in over 0.2s.

### Opening Screen (signature)
The Open Workbench's front door. A 3D aircraft turns on a studio floor that runs from Bench Paper to a soft-white gradient. Above it sits the Bench Ink Archivo wordmark, with a one-line tagline under it. Below it is the Bench Ink Explode pill, and a quiet "Skip intro" sits in the corner. On Explode, the parts lift from the inside out with a small settle, the wires draw in, then the screen fades (760ms) into the manual. Reduced motion shows a still frame. Escape skips.

## Do's and Don'ts

### Do:
- **Do** use Clear-Sky Blue for exactly one primary action per view, and secondary or ghost buttons for everything else.
- **Do** pair every build number with a label, and mark estimates as estimates (The Numbers-Speak Rule).
- **Do** keep every interactive control at least 44px tall, and keep visible text at least 11px.
- **Do** keep the intro wordmark and Explode button in Bench Ink, so they stay dark and legible on any operating-system colour scheme.
- **Do** use the soft-lift shadows exactly as listed under Elevation & Depth.
- **Do** honour reduced motion with still frames and no lift or pop animation.

### Don't:
- **Don't** flip or switch the theme on ordinary clicks; only a clearly labelled theme control may change it (The Stable Light Rule).
- **Don't** introduce hues outside the blue family, the status colours and Bench Tape Amber. No purple gradients, no gradient text.
- **Don't** use status colours to encode categories such as skill level or vehicle type (The Status-Means-Status Rule).
- **Don't** use coloured side stripes on cards, toasts or callouts; use a tint, a dot or an icon.
- **Don't** bring wide Archivo display type into the manual or the Flight lab chrome, or amber tape into UI chrome; keep the bench palette inside the intro and the 3D stage.
