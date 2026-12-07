# House Infrastructure Studio

Local-only technical infrastructure editor for documenting walls, rooms, electrical systems, data cabling, Wi-Fi, security, HVAC, heating, plumbing, automation, and other concealed house services.

The application uses React, TypeScript, React Three Fiber/Three.js, an Express API bound to `127.0.0.1`, and a normalized SQLite database. Project data and runtime activity stay on the local computer. The supplied Manrope fonts and neutral application icons are bundled locally.

This is open-source software released under the [MIT License](LICENSE).

Read the [documentation](https://lexsus100.github.io/house-infrastructure-studio/) for the getting-started guide, user guide, reference, development notes, and release history.

Local Windows launchers are independent: `start-house-studio.bat` starts only the application; `start-documentation.bat` starts only the local Zensical documentation and opens its browser page. The documentation launcher prepares `documentation/.venv` on first use (Python and an internet connection are needed for that initial dependency installation). Both launchers are local-only and ignored by Git.

## Development provenance

House Infrastructure Studio was created through iterative human-directed development with substantial assistance from OpenAI Codex and generative AI. Luigi Casagrande defined the product requirements, reviewed the behavior, tested the application, and directed the implementation. Codex helped generate, revise, diagnose, document, and test portions of the source code. The MIT License applies to the resulting work, and every contributor remains responsible for reviewing and validating each change.

## Requirements

- Node.js 24 or later (the server uses Node's built-in SQLite module)
- npm 11 or later
- A current desktop browser with WebGL enabled

Building the optional Windows desktop installer also requires the stable MSVC Rust toolchain, Visual Studio C++ Build Tools, and WebView2 as described in the [Tauri Windows prerequisites](https://v2.tauri.app/start/prerequisites/).

## Install and run in development

```powershell
npm install
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). The local data API runs at `http://127.0.0.1:4280` and is proxied by Vite. Both listeners bind to localhost only.

The first launch opens a short local-project setup screen. Enter any project name to create its SQLite record and dedicated workspace folder with one empty ground floor. Rooms, address details, coordinates, and construction metadata are added later as the project requires them.

## Blueprint setup

In **Levels & blueprints**, upload one image per level, then:

1. Select **Calibrate image**, click the endpoints of a long known distance, enter its real length in **cm**, and press Enter or **Save scale**. New endpoints remain a draft until saved; closing the dialog discards an unsaved line.
2. Calibrate a reference level, then select **Choose matching points** on the other level. Choose the same structural corner **A** in both images. Alignment translates the current image only: calibrated scale, image inclination, and the north arrow are preserved. Each image has an explicit A selector; clicking replaces that point rather than silently advancing from a legacy point.
3. Select **A–B · align & scale** and choose matching **B** corners. In **Resize floor**, choose which of the two named floors should change scale, or keep both scales. The selected floor is uniformly scaled up/down to match the other's A–B distance, with no percentage or angle restriction. North and inclination stay fixed; an angular difference can therefore leave a B offset even after both distances match. The compact check shows that remaining offset.
4. Use **Open preview** for a large real-scale overlay. Scroll to zoom at the cursor, middle-drag to pan, use **Fit preview** to reset, and adjust the current level's opacity to compare the plans. Returning to the matching points preserves your selections.
5. Apply alignment. The current image is positioned at A, and only the explicitly selected floor is resized. Resizing the reference keeps its A position fixed. Both image updates form one undo/save operation; walls and devices remain untouched. Reopening a project preserves the saved transforms.

The **Adjacent blueprint** switch overlays neighbouring visible images and wall outlines at the active level. North is set explicitly in the north controls, applied as an absolute orientation across levels, and never rewritten by alignment. Different image margins and pixel sizes do not need to match. Alignment metadata is saved in SQLite's existing per-floor blueprint JSON and included in project backups.

## Test

```powershell
npm test
```

The tests cover critical geometry, attachment, export filenames, project serialization and validation, SQLite persistence, route-to-port relationships, API boundaries, desktop API startup readiness, and undo/redo.

## Build and run the production-style local server

```powershell
npm run build
npm start
```

Open [http://127.0.0.1:4280](http://127.0.0.1:4280). The same localhost Express server serves the built client and API.

## Windows desktop application and installer

Prepare and open the Tauri desktop application in development:

```powershell
npm run desktop:dev
```

Build the current-user NSIS installer:

```powershell
npm run desktop:build
```

The installer is written under `src-tauri/target/release/bundle/nsis/`. It bundles the web client, a private API on `127.0.0.1:4281`, SQLite migrations, a Node.js 24 runtime, and an embedded WebView2 bootstrapper. This package supports offline use on a Windows computer with WebView2. Desktop project data is stored in the operating system application-data directory, separate from the browser/server edition's `.data/` folder.

The installer is currently unsigned and can trigger Windows SmartScreen. Checksums verify download integrity; trusted Authenticode code signing would establish publisher identity. See [Publishing releases](https://lexsus100.github.io/house-infrastructure-studio/development/publishing/) for the release and signing procedure.

## Local database

The default database is:

```text
.data/casa.sqlite
```

Print the exact resolved path:

```powershell
npm run db:path
```

Stop the server, then reset the database; the next launch will show the local-project setup screen:

```powershell
npm run db:reset
```

Each project also receives its own local workspace at `.data/projects/<project-uuid>/`, containing a validated `project.json` mirror plus dedicated `assets/` and `exports/` folders. **Projects → Create another project** asks for a separate project name, preserves the current project, and creates a new UUID workspace.

Audit the most recently saved project's routes without changing data:

```powershell
npm run routes:rebuild
```

Add `-- --apply --project <project-uuid>` to save the validated regenerated paths. The command preserves route identities and metadata, validates the complete snapshot, writes the matching project-workspace mirror, and creates a timestamped SQLite backup under `.data/backups/` before the transaction.

`db:reset` permanently removes the local SQLite database, its WAL files, and all `.data/projects/` workspaces. Export a project backup from the **Projects** window first if the data matters. New backups are ZIP archives containing a validated `project.json` manifest and any attached local project photos. Legacy JSON backups remain importable when they do not reference external photo files. To use another local location, set `HOUSE_INFRASTRUCTURE_DB_PATH` before starting the server. The older `CASA_DB_PATH` variable remains accepted only for backward compatibility.

## Moving selected walls

In Edit mode with the Select tool active, select a wall and use the arrow keys to move it in 0.005 m (5 mm) steps: Left/Right move along project X and Up/Down move north/south along the plan. Attached endpoints follow, while their far ends remain in place. A receiving wall joined at mid-span translates with the selected branch to preserve that junction. Locked affected walls prevent movement. Each step is undoable with Ctrl+Z; arrow keys in forms and dialogs retain their normal behaviour.

## Creating rooms

Choose **Room (R)** on the active level. Hover inside an enclosed wall boundary to preview it, then click to enter the room name, description and optional category. Detection uses the finished interior faces, including drywall, and ignores door/window openings when identifying the perimeter.

For a manual boundary, click near the interior wall corners to snap to them, then click the first corner again to close the polygon (double-click also finishes). Hold **Shift** to bypass snapping or start a manual boundary inside an otherwise detectable room. Real gaps are not automatically filled; trace those boundaries manually. The area and wall associations are saved with the room. Unassigned devices already inside its boundary are associated automatically.

## Devices and furniture

Choose **Device (D)** to open the dedicated catalogue sidebar. Choose a category, including **Furniture**, or search all items by name. Select an item and set its wall, floor, ceiling or free-standing mounting before placing it. **Preview** opens its rotatable 3D model and lets you adjust the BACK face for this placement without changing the saved device defaults. The back arrow returns to the main level/creation sidebar.

During placement the custom pointer follows the surface under the mouse, including the pointed wall face and its actual height, rather than snapping down to the plan grid. Floor/ceiling-mounted objects still use their selected mounting height when placed. Structures and technical storage retain their dedicated creation tools.

Camera, motion-sensor and HVAC-unit rows offer **IN / OUT** choices for their indoor/outdoor definitions. Within a category, the back arrow returns to the category list; from that list it returns to the main creation sidebar. The selected BACK face touches the chosen wall, floor or ceiling, and its rotation is included when calculating the mounting height. The native cursor remains available throughout route endpoint-port dialogs.

## Copying chimneys between levels

Use **Properties → Copy to floors…** on a chimney. **Create centred chimney risers** is enabled by default: aligned chimneys on adjacent levels receive one shared floor transition at their X–Y centre, positioned in the inter-floor gap with the normal ceiling-route inset. It has a port for each floor, is selectable from both levels, and uses the ordinary route-continuity and shared-lane controls. Existing transitions are reused rather than duplicated. Non-adjacent levels require intermediate chimney copies; the software does not invent a transition that skips a floor. Copying and automatic riser creation are one undoable change.

## Contributing

See the [Contributing guide](https://lexsus100.github.io/house-infrastructure-studio/development/contributing/) for development conventions, validation steps, and pull request expectations.

## Security

See the [Security policy](https://lexsus100.github.io/house-infrastructure-studio/development/security/) for reporting vulnerabilities and handling security-sensitive changes.
