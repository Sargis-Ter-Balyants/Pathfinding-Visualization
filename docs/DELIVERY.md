# Pathfinding Playground delivery report

## Short description

Build a maze or paint weighted terrain, then watch how pathfinding algorithms explore a map and find a route.

## Product description

Pathfinding Playground is an interactive educational web app for students, educators, software engineers, and game developers. It makes search decisions visible through frontier and expansion marks, separate forward and backward waves, jump points, highlighted pseudocode, and a connected route. Users can build reproducible maps, compare route cost to number of steps, adjust movement, and switch between paced, single-step, and instant playback.

## Project and integration

| Item                          | Value                                                                                                                                                          |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public product name           | Pathfinding Playground                                                                                                                                         |
| Repository and branch         | `Sargis-Ter-Balyants/Pathfinding-Visualization`, `main`                                                                                                        |
| Baseline                      | `02589d9d15051f55d07a73f135df0737eb5fce97`                                                                                                                     |
| Implementation commit         | [`d42d2228373a809b14161d964c96b5c1cd8089d4`](https://github.com/Sargis-Ter-Balyants/Pathfinding-Visualization/commit/d42d2228373a809b14161d964c96b5c1cd8089d4) |
| Category                      | Interactive education, graph algorithms, developer tools                                                                                                       |
| Source and brand assets       | [SVG mark and favicon](../public/route-mark.svg), [browser metadata](../index.html), [social preview](../public/social-preview.png)                            |
| Real browser captures         | [Desktop](screenshots/desktop.png), [mobile](screenshots/mobile.png), [light theme](screenshots/light.png), [original app](screenshots/baseline.png)           |
| Suggested featured image      | [Feature banner (1600 × 840 PNG)](../public/feature-banner.png)                                                                                                |
| Suggested listing title       | Pathfinding Playground                                                                                                                                         |
| Suggested listing description | See how graph-search algorithms navigate walls, mazes, and weighted terrain in an interactive grid.                                                            |
| Suggested action              | Open Playground                                                                                                                                                |
| Hosting input                 | Use the eventual public static origin as the destination for the AllMighties listing. Follow the deployment settings below.                                    |

The repository contains the standalone product. AllMighties integration can use the product copy, SVG mark, and screenshots above. Set the canonical `og:url` to the final hosting URL when the domain is assigned. The current Open Graph image points to the repository-hosted PNG.

## Features and corrected behavior

- A responsive visual workspace with dark and light themes, grid zoom, a panning mode, an accessible legend, and optional original panda and bamboo markers.
- Four selectable logical grid sizes and position-preserving responsive layout. Explicit dimensions and shared neighbor rules prevent row wrapping and orientation-dependent graph changes.
- Pointer capture and interpolation for mouse, touch, and stylus input, with keyboard editing and protected start and destination cells.
- Seeded generation for random obstacles, recursive backtracking, recursive division, and varied terrain. Both maze algorithms keep the endpoints connected.
- Positive terrain entry cost, diagonal cost controls, blocked-corner rules, and separate any-angle geometry.
- Pausable, cancellable, stepwise, instant, and replayable searches. Changing map settings invalidates the active session. The editor is locked during search and route reveal.
- Live metrics scoped to each algorithm, including unique discoveries, expansion events, edge checks or matrix checks, peak live frontier, path length, cost, solver compute time, and active elapsed playback time.
- Algorithm guides with applicable movement and terrain, data structures, complexity, guarantees, applications, and highlighted pseudocode.

### Audit findings

The original Create React App project used viewport orientation to infer topology and managed dimensions, endpoints, walls, and playback across the React tree. Dijkstra and A* rebuilt adjacency and selected priorities with linear scans. Playback copied the whole cell array for each visit. Numeric and string identifiers leaked between graph storage and parent maps. Several path builders could return an isolated destination or traverse an invalid parent on failure. The exposed bidirectional mode used BFS but was named “Swarm”. Its stopping rule and mixed identifiers compromised the shortest-path guarantee. The old jump routine was disconnected from the search loop, Theta* lacked line of sight, Floyd–Warshall mixed IDs with matrix indexes, and ant-colony initialization and reconstruction were incomplete. The original production build and an instant Dijkstra journey were reproduced in Chromium before comparison.

## Algorithms and technical choices

| Algorithm                | Implementation and verification                                                                                                                                                                                                                       |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dijkstra                 | Heap priority by accumulated cost, stale-entry rejection, numeric parents, and explicit unreachable results.                                                                                                                                          |
| A*                       | Heap priority by g + h, deterministic ties, improved-entry handling, and movement-specific consistent heuristics.                                                                                                                                     |
| Breadth-first search     | FIFO with a head index and an equal-cost mode check.                                                                                                                                                                                                  |
| Depth-first search       | Iterative stack with first-discovery parent ownership.                                                                                                                                                                                                |
| Greedy best-first search | Heap priority by heuristic alone. DFS and greedy can traverse weighted terrain and report the route cost.                                                                                                                                             |
| Bidirectional BFS        | Two FIFO waves, depth-based lower bound, explicit best meeting node, joined parent chains, and distinct forward/backward traces.                                                                                                                      |
| Jump Point Search        | Straight and diagonal jump scans, forced-neighbor detection for strict corners, directional pruning, octile priority, and expansion into intervening cells. [Harabor and Grastien, SoCS 2012](https://pathfinding.ai/pdf/harabor-grastien-socs12.pdf) |
| Bellman–Ford             | Early termination after a stable pass, and detection of negative cycles reachable from the source.                                                                                                                                                    |
| Floyd–Warshall           | Compact vertex indexes, distance and next-hop matrices, needed-pair negative-cycle handling, and a 100-cell cap.                                                                                                                                      |
| Theta*                   | Basic Theta* parent relaxation, conservative center-to-center supercover geometry, Euclidean segment costs, and SVG waypoint segments. [Daniel et al., JAIR](https://idm-lab.org/bib/abstracts/Koen10r.html)                                          |
| Ant colony optimization  | Experimental, seeded weighted sampling, evaporation and cost-based deposition, dead-end handling, and a fixed 14×16 iteration/ant budget for grids of up to 450 cells. The UI distinguishes budget exhaustion from a proven no-path result.           |

The [README compatibility table](../README.md#algorithm-compatibility) spells out supported movement modes, terrain, and optimality guarantees. Directed negative-edge and cycle detection cases are exercised as graph fixtures. The normal editor uses positive cell costs. Theta* produces collision-safe routes with an approximate continuous-space cost.

## Architecture and performance design

- **Model** — The grid owns rows, columns, source, target, movement, a revision, and compact terrain storage. Node IDs are `row × columns + column`. An isolated copy feeds each search. Most solvers query implicit neighbors. Bellman–Ford uses an edge list and Floyd–Warshall builds the small matrix required by its definition.
- **Search** — Strict TypeScript modules expose an algorithm registry and unified incremental stream. Search gets a grid snapshot and yields compact batches of discoveries, expansions, marks, jumps, meeting points, check counts, frontier sizes, and pseudocode lines. The terminal result includes status, a validated route, segment count, cost, and counters. The engine tracks actual compute time apart from delays.
- **Playback** — The controller schedules work using `requestAnimationFrame`. Each frame works up to a count limit and checks a 6 ms cooperative compute budget between steps. Stop, reset, reconfiguration, or disposal invalidates scheduled work. Fast and instant playback batch changes while retaining search counters. Path reveal is a separate phase. Paused time is excluded from the playback clock.
- **Rendering** — React owns configuration and the static map. The board updates touched cells and the route overlay through sparse patches, with memoized cells for map edits. This keeps the largest existing 2,450-cell grid in the DOM and preserves semantic grid navigation.
- **Toolchain** — React 18, Vite 8, strict TypeScript, CSS tokens, Lucide icons, and self-hosted Inter and Space Grotesk. Dependencies are locked. The app is client-side, with no secrets, storage service, network-dependent solver, or separate worker script.

## Measured results

Hardware and runtime were Apple M2, macOS 27.2.1, Node.js 26.13.1, and headless Chromium 159.0.8154.6. These are local measurements. Milliseconds are shown as median / p95.

### Dijkstra computation

The benchmark compares the original committed class and its edge-construction strategy to the current engine on identical four-way maps. Both include path reconstruction. The new engine also validates the route and accounts for trace metrics. The old UI used unit costs, so the weighted row supplies synthetic non-negative edge weights directly to the original graph class. Each sample set has six warmups and 30 measured searches.

| Scenario                       |          Original |        Modern |
| ------------------------------ | ----------------: | ------------: |
| Open 10×5                      |     0.090 / 0.177 | 0.050 / 0.151 |
| Open 70×35                     | 120.636 / 365.933 | 0.973 / 2.318 |
| Seeded backtracking maze 70×35 |   25.743 / 30.149 | 0.307 / 0.404 |
| Unreachable destination 70×35  |  73.071 / 105.380 | 0.562 / 1.132 |
| Seeded weighted terrain 70×35  | 131.205 / 219.636 | 1.123 / 7.934 |

The original no-route result contained one cell, the destination. The new result returned an empty path with an unreachable status. [Search benchmark script](../scripts/benchmark.mjs)

### Production browser operations

Both builds used an open 70×35 map with aligned endpoints and instant Dijkstra, at a 1440×1000 viewport. Instant measures activation until the result is reflected in the DOM. The edit measures the pointer move until the final cell’s wall mark is reflected in the DOM. There were three warmups and 16 recorded samples per action. The timing includes scheduling and DOM updates, so it measures a different phase from the solver table.

| Action                         |       Original |        Modern |
| ------------------------------ | -------------: | ------------: |
| Instant Dijkstra               | 99.70 / 120.30 | 34.30 / 60.00 |
| One fast drag across 13 cells  |    3.60 / 7.50 |   3.90 / 4.30 |
| Cells painted by the same drag |        2 of 13 |      13 of 13 |

[Browser benchmark script](../scripts/benchmark-browser.mjs)

The production JavaScript increased from about 57 kB gzip to 66 kB gzip and CSS from about 0.7 kB to 5.1 kB gzip. The two self-hosted variable fonts total about 71 kB before HTTP compression.

Reproduction:

```sh
npm run benchmark

legacy_dir=$(mktemp -d /tmp/pathfinding-legacy.XXXXXX)
git archive 02589d9 | tar -x -C "$legacy_dir"
(cd "$legacy_dir" && npm ci --legacy-peer-deps && npm run build)
npm run build
node scripts/benchmark-browser.mjs "$legacy_dir/build"
```

## Verification and accessibility

- **Unit tests** cover all 11 algorithms, invalid and coincident endpoints, no-path results, weighted costs, corner constraints, seeded maps, deterministic ties, JPS pruning, wave termination, negative cycles, cell-center segment geometry, ACO termination, editing, and stale playback events. The randomized shortest-path suite uses 900 maps and an independent dense reference.
- **Browser coverage** includes Chromium, Firefox, and WebKit at 360, 390, 768, 1024, 1440, and 1920 px. Workflows cover drawing, erasing, endpoint movement, weighted terrain, keyboard editing, compatibility rules, maze regeneration, single-step, pause/resume, replay, instant, no-path, advanced search marks, zoom, panning, and reduced motion. Chromium also runs the emulated touch-cancellation journey.
- **Accessibility** includes a skip link, semantic grid with one tab stop, programmatic labels, visible focus, keyboard editing, live playback status, reduced-motion mode, and shape or texture cues for endpoints, terrain, and search marks.
- **Verification result** Clean lockfile install, formatting, lint, strict type checking, production build, and 15 unit tests passed. Playwright reported 37 passes and two intentional skips for the Chromium CDP touch journey in Firefox and WebKit. The main browser journey recorded zero console errors. Firefox used a temporary application-data directory on this test host.
- **Practical coverage** desktop browsers and responsive mobile layouts tested in browser automation. Physical-device and assistive-technology sessions remain useful follow-up verification.

## Build and deployment

Use Node.js 22.18+ in the 22 line, or Node.js 24 or later. Install with `npm ci`, then run `npm run build`. Serve `dist/` from a static host. On Vercel choose the Vite framework preset, `npm run build`, and `dist` as output. Relative bundles, images, and fonts support static subdirectories. The final host URL and public listing placement are integration inputs. [Vercel’s Vite documentation](https://vercel.com/docs/frameworks/frontend/vite)

## Remaining recommendations

- Verify the eventual public hostname and verify social cards after updating the canonical URL.
- Run a physical iOS and Android touch pass and representative screen-reader checks before a public launch.
- If comparison becomes a priority, run two registry entries against the same immutable snapshot with compute time and playback displayed separately. Saved maps and undo/redo are also candidates for a later editor pass.
- Define a separate directed-graph exercise if negative-edge editing becomes a curriculum requirement. Keep the editor’s positive-terrain model for the current grid.
