import { useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';

/** Shared image navigation. Wheel zoom stays anchored under the cursor. */
export function useBlueprintNavigation(zoom: number, setZoom: (value: number) => void, enabled = true, minimum = .5, maximum = 4) {
  const ref = useRef<HTMLDivElement>(null);
  const current = useRef({ zoom, setZoom }); current.current = { zoom, setZoom };
  useEffect(() => {
    const element = ref.current; if (!element || !enabled) return;
    let drag: { x: number; y: number; left: number; top: number } | undefined;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const child = element.firstElementChild as HTMLElement | null; if (!child) return;
      const bounds = child.getBoundingClientRect();
      const u = (event.clientX - bounds.left) / bounds.width; const v = (event.clientY - bounds.top) / bounds.height;
      const next = Math.max(minimum, Math.min(maximum, current.current.zoom * Math.exp(-event.deltaY * .0015)));
      // Commit dimensions before measuring: an animation frame can run before React's
      // concurrent update, which previously anchored the old size (centre zoom).
      flushSync(() => { current.current.zoom = next; current.current.setZoom(next); });
      const after = child.getBoundingClientRect();
      element.scrollLeft += after.left + u * after.width - event.clientX;
      element.scrollTop += after.top + v * after.height - event.clientY;
    };
    const down = (event: PointerEvent) => {
      if (event.button !== 1) return;
      event.preventDefault(); element.setPointerCapture(event.pointerId);
      drag = { x: event.clientX, y: event.clientY, left: element.scrollLeft, top: element.scrollTop };
      element.style.cursor = 'grabbing';
    };
    const move = (event: PointerEvent) => { if (!drag) return; event.preventDefault(); element.scrollLeft = drag.left - event.clientX + drag.x; element.scrollTop = drag.top - event.clientY + drag.y; };
    const up = () => { drag = undefined; element.style.cursor = ''; };
    const auxiliary = (event: MouseEvent) => { if (event.button === 1) event.preventDefault(); };
    element.addEventListener('wheel', wheel, { passive: false }); element.addEventListener('pointerdown', down); element.addEventListener('pointermove', move); element.addEventListener('pointerup', up); element.addEventListener('pointercancel', up); element.addEventListener('lostpointercapture', up); element.addEventListener('auxclick', auxiliary);
    return () => { element.removeEventListener('wheel', wheel); element.removeEventListener('pointerdown', down); element.removeEventListener('pointermove', move); element.removeEventListener('pointerup', up); element.removeEventListener('pointercancel', up); element.removeEventListener('lostpointercapture', up); element.removeEventListener('auxclick', auxiliary); };
  }, [enabled, minimum, maximum]);
  return ref;
}
