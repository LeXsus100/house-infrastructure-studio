---
title: Rooms and structures
description: Create rooms, edit layered walls, and place openings, columns, stairs, and chimneys.
---

# Rooms and structures

Architectural geometry provides the reference for device mounting, concealed
routes, quantities, and installation sheets. Work on one active floor in Edit
mode and use the orthographic plan when checking boundaries.

## SPACE 01 · Walls and finished surfaces

Set the structural core and the independent left and right linings before
drawing. Properties exposes exact endpoints, wall height, layer thicknesses,
and finished thickness. Snapping helps join endpoints and align new segments
with existing geometry.

With walls selected in Select mode, use the arrow keys to move them in 5 mm
increments. Connected endpoints, mounted devices, and associated route geometry
are updated together. A move that would damage locked connections or collapse
a wall is rejected with a notice. Inspect connected rooms and services after
geometry changes.

## SPACE 02 · Create a room

Choose **Room** or press `R`. Click inside an enclosed space to derive its
boundary, or click boundary corners and return to the first corner to close
the polygon. Hold `Shift` to bypass snapping while placing corners.

The creation dialog shows the calculated area and asks for a name, description,
and optional category. Confirm the room to save it. Devices inside the boundary
that have no room assignment are assigned to the new room. Selected enclosing
walls can also supply a room boundary through the sidebar action.

Use the **Rooms** popup to browse the active floor and manage categories.
Selecting a room activates its floor and isolates the space for inspection.
Properties provides room details and floor/ceiling scheme actions.

## SPACE 03 · Openings

Choose a door or window from **Structure**, then place it on the intended wall.
The opening follows its host wall and cuts the wall assembly. Use the width
input during placement and Properties for precise dimensions and position.
Check openings in both plan and perspective, especially around wall joins.

## SPACE 04 · Columns, stairs, and chimneys

Column options include square, round, and polygon bases. For a drawn polygon,
click the base corners and close on the first corner. Use a boundary with at
least three corners and no crossing edges. Properties exposes the resulting
dimensions and applicable shape controls.

For stairs, click the start, use `Ctrl` + click for intermediate corners, and
finish with a regular click. Review the rise and relationship to the next floor.
Chimneys provide a structural reference across levels, with optional centred
risers when copied to adjacent floors.
