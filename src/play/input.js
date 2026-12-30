export function bindInput(element, { layout, onPress, onMove, onRelease }) {
  const active = new Set();
  const position = event => layout.lanePosAt(event.clientX - element.getBoundingClientRect().left);

  function down(event) {
    const id = event.pointerId;
    if ((event.button ?? 0) !== 0 || active.has(id)) return;
    active.add(id);
    try {
      element.setPointerCapture?.(id);
    } catch {
      // A very short tap can already be over; it must still count.
    }
    onPress(id, position(event), event);
  }

  function move(event) {
    const id = event.pointerId;
    if (!active.has(id)) return;
    const latest = event.getCoalescedEvents?.().at(-1) ?? event;
    onMove(id, position(latest), latest);
  }

  function release(event) {
    const id = event.pointerId;
    if (active.delete(id)) onRelease(id, event);
  }

  element.addEventListener('pointerdown', down);
  element.addEventListener('pointermove', move);
  element.addEventListener('pointerup', release);
  element.addEventListener('pointercancel', release);
  element.addEventListener('lostpointercapture', release);
  return () => {
    element.removeEventListener('pointerdown', down);
    element.removeEventListener('pointermove', move);
    element.removeEventListener('pointerup', release);
    element.removeEventListener('pointercancel', release);
    element.removeEventListener('lostpointercapture', release);
    for (const id of active) {
      if (element.hasPointerCapture?.(id)) element.releasePointerCapture(id);
    }
    active.clear();
  };
}
