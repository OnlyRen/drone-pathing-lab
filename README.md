# Drone Pathing Lab

Drone Pathing Lab is an interactive analytical geometry project for planning a drone route through multiple delivery targets. It replaces the original terminal-only C++ demonstration with a complete browser-based simulator.

## What the website does

- Places 4–8 delivery targets on a Cartesian coordinate plane.
- Lets the user define a route with draggable handles or `A`, `B`, and `C` coefficients.
- Calculates every point-to-line distance and perpendicular projection.
- Compares four route strategies:
  - **User route:** a manually selected line.
  - **Best-fit route:** orthogonal least-squares regression.
  - **Minimum-total route:** minimizes the sum of point-to-line distances among target-pair routes.
  - **Minimax route:** minimizes the largest point-to-line distance among target-pair routes.
- Estimates mission length as:

```text
route corridor span + 2 × sum of perpendicular delivery detours
```

- Animates the drone travelling along the corridor and visiting each target.
- Exports the calculations, projections, metrics, and route alternatives as JSON.

## Rubric coverage

| Project requirement | Website feature |
| --- | --- |
| Choose 4–5 target points | Editable and draggable target list; supports 4–8 points |
| Place points on an analytical plane | Interactive Cartesian coordinate map |
| Create a drone route line | Draggable route handles and `Ax + By + C = 0` inputs |
| Calculate each point-to-line distance | Live calculations, projections, ranking, and formula substitution |
| Compare and discuss route alternatives | Four strategies with total, average, maximum, and mission distance |
| Prepare a graph | Full interactive route visualization |
| Use technology creatively | Browser simulator, animation, presentation mode, and JSON export |

## Run locally

No dependencies or installation are required. Node.js only serves the static files.

On Windows, double-click `START_WEBSITE.bat`.

Or run:

```bash
npm start
```

Open `http://localhost:4173`.

Run the mathematical tests with:

```bash
npm test
```

## GitHub Pages

The project uses only static HTML, CSS, and JavaScript, so it can be hosted directly with GitHub Pages.

1. Create a GitHub repository and add these files.
2. Push the repository's default branch.
3. In **Settings → Pages**, select **Deploy from a branch**.
4. Select the default branch and the `/ (root)` folder.

## Mathematical model

For a point `P(x₀, y₀)` and a line `Ax + By + C = 0`, the shortest distance is:

```text
d = |Ax₀ + By₀ + C| / √(A² + B²)
```

The shortest path meets the route at a right angle. The simulator also computes the perpendicular projection of each target onto the route and uses those projections to build the animated mission.

## Project structure

```text
index.html          Interface structure
styles.css          Responsive visual design
src/math.js         Geometry, optimization, and mission-path algorithms
src/app.js          Canvas visualization and user interactions
tests/math.test.mjs Automated mathematical tests
server.mjs          Minimal local development server
```

## Sources

- [Distance from a point to a line](https://en.wikipedia.org/wiki/Distance_from_a_point_to_a_line)
- [Euclidean distance](https://en.wikipedia.org/wiki/Euclidean_distance)
- [Analytical geometry formulas](https://www.derspresso.com.tr/matematik/dogrunun-analitigi/formul)
