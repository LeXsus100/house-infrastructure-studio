# Backups and exports

Exports are generated locally and stay on the computer until you choose to copy,
send, or publish them.

For the visual workflow and current export dialog, see
[Exports and field output](../features/exports.md).

## Project ZIP backup

Open **Projects**, then choose **Export backup** on the project card. The app
creates a ZIP containing `project.json` and every attached photograph under
`assets/photos/`. Blueprint images are included in the project snapshot.

Choose **Import backup** in Projects to restore the ZIP. The app validates the
manifest and required photo files, creates an independent project with fresh
record identifiers, and restores the image files to its new workspace. A failed
restore removes the partially imported project.

Legacy JSON import remains available for projects with no photo attachments.
A JSON file that references photographs requires a ZIP containing those files.
Keep the original plan images and separate copies of important backups.

## Wall schemes

The wall-scheme exporter uses the same printable workflow as the current-view
exporter: choose an A2, A3, or A4 landscape sheet, edit the caption, inspect the
complete paper preview, and save a fixed 5× PNG or PDF. Single-wall exports are
downloaded directly. Batch PNG and PDF exports create a local ZIP with one file
per wall; repeated wall names receive deterministic numeric suffixes so entries
cannot overwrite one another.

The Content sidebar independently controls wall geometry and dimensions,
devices and their names/height/offset dimensions, routes and their metadata,
measurements, legend, and title-block fields. Individual devices, routes, and
measurements on the previewed wall can also be hidden. Printed labels are placed
into the nearest free area and connected back to their anchor with a leader line,
which prevents ordinary device, route, and measurement text from stacking on
top of other labels.

## Room surface sheets

Select a room to export its floor or ceiling scheme from Properties. The sheet
type selector also switches between wall elevation, floor plan, and ceiling
plan. Review the selected room, viewing direction, surface devices, routes, and
annotation visibility before saving PNG or PDF output.

## Current-view snapshots

The current WebGL view can be placed on a high-resolution, low-ink A2, A3, or A4
landscape sheet and saved as PNG or a self-contained PDF. Enter View mode to
reveal the capture button. Every preset uses a fixed 5× print raster (about
360 DPI). The scalable SVG paper master keeps the border, title information,
and north indicator sharp while embedding a high-resolution Three.js scene
capture. The capture omits the XYZ gizmo and softens the drafting grid. Set the
camera, floor/full-house scope, service visibility, room isolation, and X-ray
state before capture; 2D and perspective projections are both supported, and
the caption remains editable in the preview.

## Reports

The whole-house overview derives its inventory and room/zone organization from
the active local project snapshot. Treat generated reports as a review aid and
rebuild them after model changes.

## Safe backup practice

1. Save and wait for the save status to settle.
2. Export a project ZIP backup from Projects.
3. Restore a copy and verify the geometry and attached photographs.
4. Store at least one copy outside the application's data directory.
5. Test importing a disposable copy after significant releases.
6. Inspect content before sharing; a backup can reveal the physical layout and
   concealed services of a home.

## Reset is destructive

For the browser/server edition, `npm run db:reset` permanently removes the local
SQLite database, its WAL files, and all `.data/projects/` workspaces. Stop the
server and export any project that matters before running it.

Print the resolved browser/server database path with:

```powershell
npm run db:path
```The project backup command in **Projects** creates a ZIP containing the validated
project manifest and attached photo files. Import checks the archive contents,
creates fresh object identifiers, and restores photographs to the new workspace.
Legacy JSON imports are supported for projects without photo attachments.
