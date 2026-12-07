# Pathfinding Playground

Build a map and watch how graph-search algorithms find a route. Pathfinding Playground is a browser-based lab for students, educators, and developers exploring grid navigation.

![Pathfinding Playground on desktop after an A* search](docs/screenshots/desktop.png)

[Feature banner](public/feature-banner.png) · [Mobile screenshot](docs/screenshots/mobile.png) · [Light theme](docs/screenshots/light.png) · [Delivery and verification report](docs/DELIVERY.md)

## Use the playground

1. Choose an algorithm, grid size, and movement mode. Compatibility messages explain which settings a particular algorithm needs.
2. Draw walls or paint terrain on the grid. Drag a marker to an open cell, or select the **Start** or **Goal** tool and pick a cell.
3. Select **Visualize** to watch the search, **Step** to advance one event batch, or **Instant** to finish without pacing the visualization. You can pause, resume, stop, or replay the run.
4. **Clear search** keeps the map. **Clear walls** also keeps weights and endpoints. **Reset map** gives the current grid size a blank map with default endpoints.
5. Use **Generate map** to create an empty grid, seeded random obstacles, a backtracking maze, recursive division, or mixed terrain. The two mazes preserve reachability. Random obstacles can isolate the destination.

Use the arrow keys to move grid focus and Enter or Space to apply the current editing tool. Press **V** to play, pause, or resume, **N** to step, and **?** to open help. The optional panda and bamboo markers are available in Help. On a narrow screen, use **Zoom in** to enlarge cells and **Pan grid** to scroll the magnified board.

## Algorithm compatibility

Grid sizes are 10×5, 30×15, 50×25, and 70×35. Four-way movement uses orthogonal steps. Both eight-way modes prohibit cutting blocked corners. Geometric diagonals cost √2 and equal-cost diagonals cost 1. Theta* uses an any-angle mode.

| Algorithm               | Movement                       | Terrain  | Guarantee and limits                                                                         |
| ----------------------- | ------------------------------ | -------- | -------------------------------------------------------------------------------------------- |
| A*                      | Four-way, both eight-way modes | Weighted | Minimum cost with a consistent movement heuristic                                            |
| Dijkstra                | Four-way, both eight-way modes | Weighted | Minimum cost for non-negative edges                                                          |
| Breadth-first search    | Four-way, equal-cost eight-way | Plain    | Minimum moves and cost with equal-cost steps                                                 |
| Depth-first search      | Four-way, both eight-way modes | Weighted | Reachability, any valid route                                                                |
| Greedy best-first       | Four-way, both eight-way modes | Weighted | Reachability, heuristic-only priority                                                        |
| Bidirectional BFS       | Four-way, equal-cost eight-way | Plain    | Minimum moves and cost with reversible equal-cost steps                                      |
| Jump Point Search       | Geometric eight-way            | Plain    | Minimum cost using direction-aware pruning                                                   |
| Bellman–Ford            | Four-way, both eight-way modes | Weighted | Minimum cost on the grid, with reachable negative-cycle detection in the directed-graph core |
| Floyd–Warshall          | Four-way, both eight-way modes | Weighted | Minimum cost for valid pairs, up to 100 grid cells                                           |
| Theta*                  | Any angle                      | Plain    | Collision-safe Euclidean waypoint routes, with approximate continuous-space cost             |
| Ant colony optimization | Four-way, both eight-way modes | Weighted | Experimental bounded sampling, up to 450 grid cells                                          |

Plain, grass, sand, mud, and water have entry multipliers of 1, 2, 3, 5, and 8. Moving into a cell multiplies its terrain cost by the length of the step under the selected movement rule. This can make the cost of a route differ from its reverse. DFS and greedy search report the resulting entry costs while keeping their original expansion strategies. Theta* measures Euclidean distance between visible cell centers. The grid editor uses positive entry costs and impassable walls.

## Development

Use Node.js 22.18 or later in the Node 22 line, or Node.js 24 or later. React 18 and strict TypeScript power the interface. Vite builds and serves the static assets.

```sh
npm ci
npm run dev
```

```sh
npm test
npm run lint
npm run format:check
npm run typecheck
npm run build
npx playwright install
npm run test:browser
```

The Playwright suite runs against the production build in Chromium, Firefox, and WebKit. On macOS 27, a Firefox profile startup error can be worked around for the test process with a fresh application-data directory. [Playwright issue 42768](https://github.com/microsoft/playwright/issues/42768)

```sh
firefox_workspace=$(mktemp -d /tmp/pathfinding-firefox.XXXXXX)
CFFIXED_USER_HOME="$firefox_workspace" npm run test:browser
```

## Architecture

- [Grid model](src/engine/grid.ts) owns dimensions, numeric row-major IDs, endpoints, terrain, movement, and the map revision. It provides implicit neighbors, path validation, and conservative line of sight. [Editing](src/engine/editor.ts) fills gaps in strokes. [Map generation](src/engine/maps.ts) handles seeded presets.
- The [algorithm registry](src/engine/search/registry.ts) defines runnable modes, compatibility, educational details, pseudocode, and metrics. The [search stream](src/engine/search/run.ts) isolates a map snapshot and yields compact event batches before returning status, validated path, cost, and counters.
- [Playback](src/engine/playback.ts) advances the search cooperatively in bounded animation-frame batches. It reconstructs the final route in a second pass. Session versions fence off canceled work and replay keeps the original map and seed.
- The [board](src/ui/Board.tsx) updates transient search marks on changed cells and renders a connected SVG route. Editing uses Pointer Events, capture, and cancellation. Responsive rendering keeps the logical grid stable across viewport changes.

See the [delivery report](docs/DELIVERY.md) for the original audit, before/after benchmarks, verification, and portfolio integration details.

## Static hosting

Run `npm run build` and serve the generated `dist/` directory. Use `npm run preview` for a local check. The app uses relative asset paths and one entry page, so it can be hosted at a domain root or subdirectory. For Vercel, choose the Vite preset with build command `npm run build` and output directory `dist`. The project needs no API keys, environment variables, backend, or database. [Vercel’s Vite documentation](https://vercel.com/docs/frameworks/frontend/vite)

## Limits

Floyd–Warshall uses a deliberately small grid. Ant colony optimization can exhaust its budget on a reachable map. Theta* uses cell centers and strict corner checks, which may exclude paths available in a less conservative continuous-space model. The playground supports one active search and map at a time. Map editing has no persistent save or undo history. Firefox, Chromium, and WebKit desktop-sized and responsive browser testing uses automation, with touch traces emulated in Chromium.
