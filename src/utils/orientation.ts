/**
 * Hybrid Native + CSS 90° Landscape Orientation Utilities.
 *
 * Mobile WebViews (iOS Safari / WKWebView / Bilibili App) often ignore or reject
 * `screen.orientation.lock()`. When the user requests landscape on a portrait mobile screen,
 * we apply a CSS 90° clockwise stage transform (`.forced-landscape`) and remap physical
 * pointer coordinates & bounding rects into stage-local coordinates so Three.js OrbitControls,
 * raycasting, 3D Capsem dragging, and touch swipe-up insertion remain 1:1 accurate.
 */

export type ScreenOrientationPref = 'auto' | 'landscape';

export interface StagePoint {
  x: number;
  y: number;
}

export interface StageRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function clientToStagePoint(
  clientX: number,
  clientY: number,
  forcedLandscape: boolean
): StagePoint {
  if (!forcedLandscape) {
    return { x: clientX, y: clientY };
  }
  return {
    x: clientY,
    y: window.innerWidth - clientX,
  };
}

export function rectToStageRect(rect: DOMRect, forcedLandscape: boolean): StageRect {
  if (!forcedLandscape) {
    return {
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
    };
  }
  const screenW = window.innerWidth;
  return {
    left: rect.top,
    top: screenW - rect.right,
    width: rect.height,
    height: rect.width,
  };
}

export async function tryLockOrientation(mode: ScreenOrientationPref): Promise<void> {
  const orientation = window.screen?.orientation as
    | (ScreenOrientation & { lock?: (type: string) => Promise<void>; unlock?: () => void })
    | undefined;
  if (!orientation) return;
  try {
    if (mode === 'landscape' && typeof orientation.lock === 'function') {
      await orientation.lock('landscape');
    } else if (mode === 'auto' && typeof orientation.unlock === 'function') {
      orientation.unlock();
    }
  } catch {
    // Expected on iOS Safari / desktop / WKWebView — CSS forced-landscape fallback handles it seamlessly
  }
}

/**
 * Lightweight Proxy around `renderer.domElement` passed to Three.js OrbitControls.
 * When CSS 90° forced-landscape is active, pointer events received by OrbitControls
 * have their `clientX` / `clientY` remapped into rotated stage space so dragging
 * left/right/up/down orbits naturally in the rotated screen orientation.
 */
export function createRotatedOrbitDomProxy(
  dom: HTMLElement,
  isForcedLandscape: () => boolean
): HTMLElement {
  const listenerMap = new WeakMap<EventListenerOrEventListenerObject, EventListener>();

  const wrapPointerEvent = (ev: Event): Event => {
    if (!isForcedLandscape() || !(ev instanceof PointerEvent)) return ev;
    const mapped = clientToStagePoint(ev.clientX, ev.clientY, true);
    return new Proxy(ev, {
      get(target, prop) {
        if (prop === 'clientX') return mapped.x;
        if (prop === 'clientY') return mapped.y;
        const val = Reflect.get(target, prop, target);
        return typeof val === 'function' ? val.bind(target) : val;
      },
    });
  };

  const pointerTypes = new Set(['pointerdown', 'pointermove', 'pointerup', 'pointercancel']);

  return new Proxy(dom, {
    get(target, prop) {
      if (prop === 'addEventListener') {
        return (
          type: string,
          listener: EventListenerOrEventListenerObject | null,
          options?: boolean | AddEventListenerOptions
        ) => {
          if (!listener || !pointerTypes.has(type)) {
            return target.addEventListener(type, listener as EventListener, options);
          }
          const wrapped: EventListener = (ev) => {
            const adapted = wrapPointerEvent(ev);
            if (typeof listener === 'function') {
              listener.call(target, adapted);
            } else {
              listener.handleEvent(adapted);
            }
          };
          listenerMap.set(listener, wrapped);
          return target.addEventListener(type, wrapped, options);
        };
      }

      if (prop === 'removeEventListener') {
        return (
          type: string,
          listener: EventListenerOrEventListenerObject | null,
          options?: boolean | EventListenerOptions
        ) => {
          if (!listener || !pointerTypes.has(type)) {
            return target.removeEventListener(type, listener as EventListener, options);
          }
          const wrapped = listenerMap.get(listener) ?? (listener as EventListener);
          return target.removeEventListener(type, wrapped, options);
        };
      }

      if (prop === 'getBoundingClientRect') {
        return () => {
          const r = target.getBoundingClientRect();
          if (!isForcedLandscape()) return r;
          const mapped = rectToStageRect(r, true);
          return {
            ...mapped,
            x: mapped.left,
            y: mapped.top,
            right: mapped.left + mapped.width,
            bottom: mapped.top + mapped.height,
            toJSON: () => mapped,
          } as DOMRect;
        };
      }

      const val = Reflect.get(target, prop, target);
      return typeof val === 'function' ? val.bind(target) : val;
    },
  });
}
