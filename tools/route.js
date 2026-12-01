// Gameplay capture route v3: headings over time; the walk's obstacle sliding steers round trunks; if he makes
// < 0.6 m progress in 1 s (a river, a wall) the heading turns 75 deg (alternating sides) until he moves again.
// An opening wave, a pause, one click-to-walk. Called before every frame with time t.
function plan(a, t) {
  const st = (window.__rt ||= { clicked: false, last: null, lastT: 0, turn: 0, side: 1 });
  const p = a.heroPos;
  if (t >= 17.0 && !st.clicked) { st.clicked = true; a.steer(null); let g = null; for (const [gx, gz] of [[-4, -9], [3, -9], [-7, -6], [6, -6], [0, -7], [-8, -2], [8, -2]]) if (!a.stream.blocked(p.x + gx, p.z + gz) && !a.stream.blocked(p.x + gx / 2, p.z + gz / 2)) { g = [p.x + gx, p.z + gz]; break; } if (g) a.goTo(g[0], g[1]); st.clickT = t; return; }
  if (st.clickT && t < st.clickT + 3.2) return;
  const legs = [[2.2, null], [8.5, [0.12, -1]], [12.5, [-0.55, -1]], [15.5, [-0.7, -1]], [17.0, null], [24, [-0.8, -1]], [30.1, [-0.2, -1]]];
  let dir = null;
  for (const [end, d] of legs) if (t < end) { dir = d; break; }
  if (!dir) { a.steer(null); st.last = null; return; }
  if (!st.last) { st.last = [p.x, p.z]; st.lastT = t; }
  if (t - st.lastT >= 0.5) {
    const moved = Math.hypot(p.x - st.last[0], p.z - st.last[1]);
    if (moved < 0.35) st.turn += 1.0; else st.turn *= 0.6;   // keep turning the same way until he walks free
    st.last = [p.x, p.z]; st.lastT = t;
  }
  const c = Math.cos(st.turn), s = Math.sin(st.turn);
  a.steer(dir[0] * c - dir[1] * s, dir[0] * s + dir[1] * c);
}
