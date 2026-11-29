// Keyboard and pointer input. One-shot presses (pause, blast, quake...) are
// queued as action names and taken once by the loop, so a press between two
// frames is never lost and never counted twice. Pointer drags are reported
// through the api: plank/rope tools draw a line from press to release, the
// grab tool holds a particle, everything else spawns or erases on press.
import { TOOL_KEYS, TOOL_ORDER, TOOLS } from './config.js';

const TOOL_BY_KEY = new Map(TOOL_KEYS.map((key, i) => [key, TOOL_ORDER[i]]));

export function createInput(canvas, toWorld, api) {
  let actions = [];
  let dragging = false;
  let dragTool = null;
  let dragStart = null;
  let lastPointer = { x: 640, y: 360 };
  let linePreview = null;
  let rightGrab = false;

  function queue(name) {
    actions.push(name);
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const tool = TOOL_BY_KEY.get(event.code.replace('Digit', ''));
    if (tool) {
      api.setTool(tool);
      return;
    }
    switch (event.code) {
      case 'Space':
        queue('pause');
        event.preventDefault();
        break;
      case 'KeyG':
        queue('gravity');
        break;
      case 'KeyB':
        queue('blast');
        break;
      case 'KeyW':
        queue('wind');
        break;
      case 'KeyQ':
        queue('quake');
        break;
      case 'KeyC':
        queue('clear');
        break;
      case 'KeyD':
        queue('demo');
        break;
      case 'KeyR':
        queue('reset');
        break;
      case 'KeyH':
        queue('help');
        break;
      case 'KeyM':
        queue('mute');
        break;
      case 'Escape':
        queue('pause');
        break;
      default:
        return;
    }
    event.preventDefault();
  });

  function pointerWorld(event) {
    const rect = canvas.getBoundingClientRect();
    return toWorld(event.clientX - rect.left, event.clientY - rect.top);
  }

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture(event.pointerId);
    const p = pointerWorld(event);
    lastPointer = p;
    dragging = true;
    const tool = api.tool();
    if (event.button === 2) {
      rightGrab = true;
      api.grabStart(p.x, p.y);
      return;
    }
    if (tool === TOOLS.PLANK || tool === TOOLS.ROPE) {
      dragTool = tool;
      dragStart = p;
      linePreview = { tool, x1: p.x, y1: p.y, x2: p.x, y2: p.y };
    } else if (tool === TOOLS.GRAB) {
      api.grabStart(p.x, p.y);
    } else if (tool === TOOLS.ERASER) {
      api.erase(p.x, p.y);
    } else if (tool === TOOLS.PIN) {
      api.pin(p.x, p.y);
    } else {
      api.spawn(tool, p.x, p.y);
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    const p = pointerWorld(event);
    lastPointer = p;
    if (!dragging) return;
    if (dragTool && dragStart) {
      linePreview = { tool: dragTool, x1: dragStart.x, y1: dragStart.y, x2: p.x, y2: p.y };
    } else if (rightGrab || api.tool() === TOOLS.GRAB) {
      api.grabMove(p.x, p.y);
    } else if (api.tool() === TOOLS.ERASER) {
      api.erase(p.x, p.y);
    }
  });

  function endPointer(event) {
    if (!dragging) return;
    dragging = false;
    const p = pointerWorld(event);
    lastPointer = p;
    if (dragTool && dragStart) {
      api.endLine(dragTool, dragStart.x, dragStart.y, p.x, p.y);
      dragTool = null;
      dragStart = null;
      linePreview = null;
    } else {
      api.grabEnd();
      rightGrab = false;
    }
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  window.addEventListener('blur', () => {
    dragging = false;
    dragTool = null;
    dragStart = null;
    linePreview = null;
    rightGrab = false;
    api.grabEnd();
  });

  return {
    /** The in-progress plank/rope line, for the renderer to preview. */
    getLinePreview() {
      return linePreview;
    },
    /** The last pointer position in world coordinates (blast target). */
    getLastPointer() {
      return lastPointer;
    },
    /** The one-shot actions since the last call. */
    takeActions() {
      const taken = actions;
      actions = [];
      return taken;
    },
  };
}
