# CLAUDE.md

## Tech Stack
- Plain HTML, CSS, and JavaScript only.
- No frameworks and no build step: files must open directly in a browser.

## Project Structure
- `index.html` — homepage, at the top level
- `css/styles.css` — shared styles, including the light and dark theme colours
- `js/theme.js` — shared light/dark theme toggle (loaded by every page)
- `js/solar-sizing.js` — the sizing calculator's logic (`calculate()` is plain maths, testable in Node)
- `js/pv-test-bench.js` — the test bench: the cell model (plain maths, testable in Node) plus the circuit drawing and the I-V graph (a canvas)
- `tools/` — one page per tool (so far `solar-sizing.html` and `pv-test-bench.html`)
- `assets/` — images and other static files (not created yet)

Update this section as files are added.

## Key Requirements
1. Every page must be responsive and work on desktop, tablet, and phone.
2. Users can toggle between a light and a dark theme. The default is the light theme.
3. Text must stay easy to read, with good contrast, in both the light and the dark theme.

## Feature Plan
A portal where students try small web tools about solar power systems.

### Portal structure
- **Homepage (`index.html`)**: title, a one-line intro, the theme toggle, and a grid of tool cards (one card per tool).
- **Opening a tool**: the visitor clicks a tool's card and lands on that tool's own page in `tools/`.
- **Getting back**: every tool page has a "Back to all tools" link and a clickable site title, both leading to the homepage.
- **Adding a new tool later**: create `tools/<tool-name>.html` and `js/<tool-name>.js`, then add one card to the homepage grid. Nothing else changes.

### Phases
1. **Phase 1: the portal plus its first tool.**
   - [x] Portal: homepage, theme toggle, shared styles, and a tool card that opens the tool page and returns via the back link. Styling is simple and neutral; the visual design is still to be chosen.
   - [x] First real tool: the **system sizing calculator** (daily electricity use and sun hours in; number of panels, array size and battery size out), with the working shown and example climates for sun hours. It replaced the placeholder: the homepage card opens `tools/solar-sizing.html`.
2. **Phase 2: more tools.** Add further solar tools one at a time.
   - [x] **Series/Parallel & Bypass Diode Test Bench**: choose cells in series and strings in parallel, shade up to 3 cells (one shared shading amount; press a cell to shade or unshade it, and a 4th press replaces the oldest), and see voltages, the hotspot rating, bypass diode status and an I-V graph. A simplified teaching model where every cell is 0.5 V and 0.5 W (1 A).
   - [x] **Dashboard layout** for the test bench, following the sketch: controls on the left, a tall Readings panel in the middle, and The circuit above the I-V curve on the right. Below it sit "What is happening" and two collapsible notes ("Words used here", "How the model works"). It stacks on narrower screens: tablet = controls and readings side by side, then circuit, then graph; phone = one column (controls, circuit, readings, graph). Later tools may reuse this pattern (`.dashboard` and `.panel` in `css/styles.css`).
   - [ ] Further ideas, not chosen yet: panel output estimator, payback and savings, battery runtime.
3. **Phase 3: polish.** Improvements based on use, such as tool search and short "how it works" notes. To be decided later.

## Rules for Claude
- Explain technical terms in plain language.
- Ask before making big changes.
- Ask rather than guess when something is unclear.
