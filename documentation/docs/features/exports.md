---
title: Exports and field output
description: Wall schemes, current-view sheets, PNG and PDF output, batch ZIP files, photographs, and project backups.
---

# Exports and field output

<div class="his-page-lead">
  <span class="his-section-id">FEATURE 06</span>
  <p>House Infrastructure Studio turns the local model into printable wall schemes, current-view sheets, installation photographs, reports, and validated backups. Every export is generated on the current computer.</p>
</div>

## EXPORT 01 · Wall schemes

Choose **Export → Selected wall scheme** for one wall, or **Batch wall schemes**
for a room, a manual wall selection, or the complete project. The preview uses a
distortion-free orthographic wall renderer.



### Scope and paper

Single-wall and batch exports support A2, A3, and A4 landscape paper at a fixed
5× print raster. Output is available as PNG or a self-contained single-page PDF.
Batch output creates a local ZIP with one file per wall. Repeated wall names
receive deterministic numeric suffixes.

### Sheet content

The left side of the dialog controls:

- light or dark style;
- wall outline and overall wall dimensions;
- legend and title block;
- room name, wall name, export date, and custom caption;
- transparent background for PNG output;
- device geometry, names, heights, and horizontal offsets;
- route geometry, names, and technical metadata;
- measurement lines and labels;
- visibility of each individual device, route, and measurement on the previewed
  wall.

Annotation blocks are placed into nearby free space and connected to their
anchors with leader lines. This layout reduces label collisions on dense wall
schemes. Custom measurement text keeps the calculated metric length beside it.

## EXPORT 02 · Room floor and ceiling schemes

Select a room and choose its floor or ceiling scheme action in Properties,
or switch the sheet type in the export dialog. Choose **Room to document**,
then review the plan preview. Floor sheets default to a view from above;
ceiling sheets default to a view from below. Check the viewing direction before
using the sheet on site.

Surface sheets include the room boundary, relevant openings, devices mounted
to the selected surface, and routes in its floor or ceiling band. Content
controls determine which objects and annotations appear. Save the reviewed
sheet as PNG or PDF using the available paper settings.

## EXPORT 03 · Current-view print sheet

Enter **View** mode, prepare the camera and visibility, then choose **Capture
current view**. The scene is captured in a light, low-ink style and placed on an
A2, A3, or A4 landscape sheet.

The scalable paper master contains the border, project name, caption, date, and
current north indicator. The 3D scene is captured at high resolution, while the
XYZ gizmo and drafting emphasis are removed from the final sheet. Save the
result as PNG or PDF.

The captured scene follows the current floor or Full house scope, camera,
service filters, room isolation, X-ray state, and 2D or perspective projection.

## EXPORT 04 · Overview and field review

Overview supplies live totals and filtered inventories that can be reviewed
before exporting. A practical field package can combine:

1. a status-filtered asset list from Overview;
2. one wall scheme for each work area;
3. a current-view sheet showing the spatial relationship;
4. installation photographs attached to their model locations;
5. the saved project backup retained by the project owner.

Wall sheets can include route dimensions, device positions, service labels, and
installation metadata for electricians, installers, and maintenance work on
site. Review each sheet against the latest saved project before use.

## EXPORT 05 · Photographs and backup boundaries

The project backup command in **Projects** creates a ZIP containing the validated
project manifest and attached photo files. Import checks the archive contents,
creates fresh object identifiers, and restores photographs to the new workspace.
Legacy JSON imports are supported for projects without photo attachments.

Blueprint image data is included in the validated snapshot. The original plan
should also be retained as the authoritative source document.

## EXPORT 06 · Safe local output

Exports remain on the current computer until someone chooses to copy, send, or
publish them. Floor geometry, concealed services, equipment records, and
photographs can reveal sensitive information about a home. Inspect every file
before sharing it.

The full recovery procedure is in [Backups and exports](../user-guide/backups-and-exports.md).
Publication guidance is in [Publishing and updating on GitHub](../development/publishing.md).
