# Third-party notices

Agents Office is licensed under the GNU General Public License v3.0 or later (see [`LICENSE`](LICENSE)).

The web UI bundles the open-source libraries below. All of them use permissive licenses that are compatible with the GPL.
The server and the hook collector use only Node.js built-in modules and have no runtime dependencies.
Each library remains under its own license; its full text ships in the package inside `node_modules/` after `npm ci`.

## Direct runtime dependencies

| Package                                               | Version | License | Copyright                                                    |
| ----------------------------------------------------- | ------- | ------- | ------------------------------------------------------------ |
| [`@xyflow/react`](https://reactflow.dev) (React Flow) | 12.12.1 | MIT     | 2019-2025 webkid GmbH                                        |
| [`@dagrejs/dagre`](https://github.com/dagrejs/dagre)  | 1.1.8   | MIT     | 2012-2014 Chris Pettitt                                      |
| [`react`](https://react.dev), `react-dom`             | 18.3.1  | MIT     | Facebook, Inc. and its affiliates                            |
| [`zustand`](https://github.com/pmndrs/zustand)        | 5.1.0   | MIT     | 2019 Paul Henschel                                           |
| [`motion`](https://motion.dev)                        | 11.18.2 | MIT     | 2024 Motion B.V.                                             |
| [`lucide-react`](https://lucide.dev) (Lucide icons)   | 0.468.0 | ISC     | Lucide Contributors; portions Cole Bemis 2013-2022 (Feather) |

## Transitive runtime dependencies

| Package                                                                                                        | License      | Copyright                       |
| -------------------------------------------------------------------------------------------------------------- | ------------ | ------------------------------- |
| `@xyflow/system`                                                                                               | MIT          | 2019-2025 webkid GmbH           |
| `@dagrejs/graphlib`                                                                                            | MIT          | 2012-2014 Chris Pettitt         |
| `classcat`                                                                                                     | MIT          | Jorge Bucaran                   |
| `scheduler`, `use-sync-external-store`                                                                         | MIT          | Facebook / Meta Platforms, Inc. |
| `framer-motion`                                                                                                | MIT          | 2018 Framer B.V.                |
| `motion-dom`, `motion-utils`                                                                                   | MIT          | 2024 Motion B.V.                |
| `loose-envify`                                                                                                 | MIT          | 2015 Andres Suarez              |
| `js-tokens`                                                                                                    | MIT          | 2014-2018 Simon Lydell          |
| `d3-color`, `d3-dispatch`, `d3-drag`, `d3-interpolate`, `d3-selection`, `d3-timer`, `d3-transition`, `d3-zoom` | ISC          | 2010-2026 Mike Bostock          |
| `d3-ease`                                                                                                      | BSD-3-Clause | 2010-2026 Mike Bostock          |
| `tslib`                                                                                                        | 0BSD         | Microsoft Corporation           |

## Build and test tooling

Not distributed with the application: Vite, Tailwind CSS, TypeScript, Vitest, Testing Library, ESLint, Prettier,
esbuild, tsx and concurrently (all MIT, ISC or Apache-2.0).

To regenerate the list after changing dependencies, run `npm ls --omit=dev --all -w web` and check each license in the package's `package.json`.
