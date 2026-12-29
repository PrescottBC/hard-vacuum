// Fingers instead of a mouse: one finger turns the view, two slide, zoom and twist it, a tap gives an order, holding a finger down is the second choice.
// Trackpads and mice are not handled here. They keep the ordinary mouse controls, also on an iPad.
const SLOP = 11, HOLD = 460;
// field(e): the finger landed on the battlefield. on: { down, orbit(dx, dy), grab(e), drag(e), two(dx, dy, zoom, twist, e), tap(e), hold(e), up() }
export function fingers(field, on) {
  const F = new Map(); let one = null, timer = 0, was2 = false;
  const at = (e, el = e.target) => ({ clientX: e.clientX, clientY: e.clientY, offsetX: e.clientX, offsetY: e.clientY, el, touch: true });
  const pair = () => { const [a, b] = [...F.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1, a: Math.atan2(b.y - a.y, b.x - a.x) }; };
  const drop = () => { clearTimeout(timer); timer = 0; };
  addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' || !field(e)) return; e.preventDefault(); on.down(e); try { e.target.releasePointerCapture?.(e.pointerId); } catch { } F.set(e.pointerId, { x: e.clientX, y: e.clientY }); drop();
    if (F.size === 1) { was2 = false; const s = at(e); one = { s, moved: false, held: false, got: on.grab(s) }; timer = setTimeout(() => { if (one && !one.moved && F.size === 1) { one.held = true; on.hold(one.s); } }, HOLD); }
    else { was2 = true; if (one?.got) on.up(); one = null; }
  }, true);
  addEventListener('pointermove', e => {
    const f = F.get(e.pointerId); if (!f) return; const dx = e.clientX - f.x, dy = e.clientY - f.y;
    if (F.size === 2) { const p = pair(); f.x = e.clientX; f.y = e.clientY; const q = pair(); let tw = q.a - p.a; tw = Math.atan2(Math.sin(tw), Math.cos(tw)); on.two(q.x - p.x, q.y - p.y, p.d / q.d, tw); return; }
    if (one) { if (!one.moved) { if (Math.hypot(e.clientX - one.s.clientX, e.clientY - one.s.clientY) < SLOP) return; one.moved = true; drop(); f.x = e.clientX; f.y = e.clientY; return; } if (!one.held) one.got ? on.drag(at(e)) : on.orbit(dx, dy); }
    f.x = e.clientX; f.y = e.clientY;
  }, true);
  const end = ok => e => { if (!F.delete(e.pointerId)) return; drop(); const o = one; if (F.size) return; one = null; on.up(); if (ok && o && !o.moved && !o.held && !was2) on.tap(o.s); };
  addEventListener('pointerup', end(true), true); addEventListener('pointercancel', end(false), true); addEventListener('blur', () => { F.clear(); one = null; drop(); });
}
// taps on buttons and lists. A finger that scrolls must not press what it started on, and panels redraw themselves many times a second,
// so what was under the finger when it landed is what counts
export function taps(field, press, hold, tip) {
  let t = null; const clear = () => { if (t) clearTimeout(t.timer); if (t?.tip) tip(null); t = null; };
  document.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' || field(e)) return; clear(); const b = e.target.closest?.('[data-do]'), q = e.target.closest?.('[data-tip]'), me = t = { id: e.pointerId, x: e.clientX, y: e.clientY, b, target: e.target, off: !b || b.disabled };
    t.timer = setTimeout(() => { if (t !== me) return; if (b && hold(b)) t.off = true; else if (q) { t.off = t.tip = true; tip(q, e); } }, HOLD + 60);
  });
  document.addEventListener('pointermove', e => { if (t && e.pointerId === t.id && Math.hypot(e.clientX - t.x, e.clientY - t.y) > SLOP) clear(); });
  document.addEventListener('pointercancel', e => { if (t && e.pointerId === t.id) clear(); });
  document.addEventListener('pointerup', e => { if (!t || e.pointerId !== t.id) return; const o = t; clear(); if (!o.off) press(o.b, e); });
}
