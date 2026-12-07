import type { ToolMode } from '../../shared/types';

export function toolInstruction(tool: ToolMode, routeKind: string): string {
  switch (tool) {
    case 'wall': return 'Click start and end points. Edit the exact length in Properties.';
    case 'route': return routeKind === 'junction' ? 'Click a route to split it at a junction, or place a standalone junction.' : 'Click the source device, add wall control points, then click the destination device.';
    case 'room': return 'Click inside an enclosed room, or select its corners and click the first corner to close. Shift disables snapping.';
    case 'structure': return 'Choose a structure. Openings snap to a wall. For polygon columns, click base corners and close on the first corner.';
    case 'container': return 'Choose a technical container, then place and size it.';
    case 'device': return 'Choose a device or furniture item, check its mounting, then click the model to place it.';
    case 'measure': return 'Click a point, choose the exact surface or object, then repeat for point B.';
    default: return 'Click an object; Ctrl-click adds to the selection.';
  }
}
