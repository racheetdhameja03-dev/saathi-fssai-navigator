/* Saathi living ribbon.
   Draws the ribbon as a band of fine strands that slowly breathes and twists, inside the
   supplied .saathi-ribbon component (which keeps its own float and pointer tilt).
   - The pointer gathers nearby strands toward it a little, and lets go with a spring.
   - setLean(-1|0|1) turns the band toward a focused control; setLevel(1..) swells it with
     real microphone input; a press sends one soft pulse through it.
   - Whenever motion is off (reduced motion, body.still, hidden tab, off screen, no canvas)
     the loop stops and the supplied ribbon.webp is shown exactly as delivered.
   mountLivingRibbon(root) returns a controller; call controller.destroy() on unmount. */
(function () {
  const TAU = Math.PI * 2;
  const RM = matchMedia("(prefers-reduced-motion: reduce)");
  const FINE = matchMedia("(hover: hover) and (pointer: fine)");

  function mountLivingRibbon(root, opts = {}) {
    const box = root.querySelector(".saathi-ribbon__tilt");
    const img = box && box.querySelector("img");
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext && canvas.getContext("2d");
    if (!box || !ctx) return { destroy() {}, setLean() {}, setLevel() {}, refresh() {} };
    canvas.className = "living-ribbon";
    canvas.setAttribute("aria-hidden", "true");
    box.appendChild(canvas);

    const ac = new AbortController(), on = { signal: ac.signal, passive: true };
    let W = 0, H = 0, dpr = 1, strands = 120, steps = 220;
    let raf = 0, last = 0, clock = opts.seed || 7.3, visible = true, live = false;
    // springs: [value, velocity, target]
    const S = { gx: [0, 0, 0], gy: [0, 0, 0], gk: [0, 0, 0], lean: [0, 0, 0], level: [0, 0, 0], pulse: [0, 0, 0] };
    const spring = (s, k, d) => { s[1] = (s[1] + (s[2] - s[0]) * k) * d; s[0] += s[1]; };

    function size() {
      const r = box.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
      if (w && h && (w !== W || h !== H)) { W = canvas.width = w; H = canvas.height = h; }
      // fewer strands for the small header copy; always enough to read as a woven band
      strands = Math.max(56, Math.min(150, Math.round(r.width / 2.9)));
      steps = r.width < 260 ? 170 : 260;
    }

    function draw() {
      if (!W) return;
      ctx.clearRect(0, 0, W, H);
      // A band of strands, each a five-lobed loop. Each strand's lobes sit at a slightly later
      // phase than the one inside it, so the strands cross: that crossing reads as the fold.
      const t = clock, cx = W * .461, cy = H * .53, R = W * .205;    // centred and sized where the supplied artwork sits
      const level = Math.max(0, S.level[0]), pulse = S.pulse[0], lean = S.lean[0];
      const L = .3 + .02 * Math.sin(t * .63) + .08 * level + .05 * pulse;      // lobes breathe; swell with real voice
      const twist = 1.8 + .28 * Math.sin(t * .23);                             // how far the band turns across its width
      const p0 = t * .11 + .2 * Math.sin(t * .29) + lean * .22;                // slow drift of the whole bloom
      const gx = S.gx[0] * dpr, gy = S.gy[0] * dpr, gk = S.gk[0], sig2 = 2 * (W * .1) ** 2;
      ctx.lineWidth = Math.max(.7, .85 * dpr);
      for (let j = 0; j < strands; j++) {
        const b = j / (strands - 1);
        const base = R * (.6 + .45 * b), ph = p0 + twist * b;
        ctx.beginPath();
        for (let k = 0; k <= steps; k++) {
          const a = k / steps * TAU;
          const r = base * (1 + L * Math.cos(5 * a + ph)) + R * .05 * Math.sin(3 * a - t * .5 + b);
          const aa = a + .1 * Math.sin(5 * a + ph + 1.2);                       // lobes curl a little, like a pinwheel
          let x = cx + r * Math.cos(aa) + R * .14 * Math.sin(2 * a + b * 5 + t * .7);
          let y = cy + r * Math.sin(aa) * .95 + R * .14 * Math.cos(a + b * 4 - t * .35);
          if (gk > .002) {                                                       // the pointer gathers nearby strands
            const dx = gx - x, dy = gy - y, f = gk * .2 * Math.exp(-(dx * dx + dy * dy) / sig2);
            x += dx * f; y += dy * f;
          }
          k ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        // olive-grey inside the fold to the clear green of the outer edge, as in the artwork
        ctx.strokeStyle = `hsla(${80 + 46 * b},${16 + 40 * b}%,${34 + 12 * b}%,${.32 + .2 * b})`;
        ctx.stroke();
      }
    }

    const shouldRun = () => !RM.matches && !document.body.classList.contains("still") && !document.hidden && visible && !!root.offsetParent;
    function loop(now) {
      raf = 0;
      if (!shouldRun()) { setLive(false); return; }
      const dt = Math.min(.1, (now - (last || now)) / 1000);
      if (now - last >= 31 || !last) {                         // ~30 fps is plenty for a slow fold, and kind to batteries
        last = now; clock += dt;
        for (const s of Object.values(S)) spring(s, .06, .86);
        S.pulse[2] = 0;
        size(); draw(); setLive(true);
      }
      raf = requestAnimationFrame(loop);
    }
    function setLive(v) {
      if (v === live) return; live = v;
      root.classList.toggle("is-live", v);                   // CSS cross-fades canvas and the supplied image
    }
    function refresh() { if (shouldRun()) { if (!raf) { last = 0; raf = requestAnimationFrame(loop); } } else { cancelAnimationFrame(raf); raf = 0; setLive(false); } }

    addEventListener("pointermove", (e) => {
      if (!FINE.matches || e.pointerType !== "mouse" || !live) return;
      const r = box.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      const near = x > -r.width * .15 && x < r.width * 1.15 && y > -r.height * .2 && y < r.height * 1.2;
      S.gx[2] = x; S.gy[2] = y; S.gk[2] = near ? 1 : 0;
      if (!S.gk[0]) { S.gx[0] = x; S.gy[0] = y; }
    }, on);
    root.addEventListener("pointerleave", () => { S.gk[2] = 0; }, on);
    document.addEventListener("pointerleave", () => { S.gk[2] = 0; }, on);
    root.addEventListener("pointerdown", () => { S.pulse[0] = 1; S.pulse[1] = 0; }, on);
    document.addEventListener("visibilitychange", refresh, on);
    RM.addEventListener("change", refresh, on);
    addEventListener("resize", () => { size(); if (live) draw(); }, on);
    const io = "IntersectionObserver" in window ? new IntersectionObserver((es) => { visible = es[0].isIntersecting; refresh(); }) : null;
    io && io.observe(root);

    size(); refresh();
    return {
      refresh,
      setLean(v) { S.lean[2] = v; },
      setLevel(v) { S.level[2] = Math.max(0, (v - 1) / .045); },   // casenotes passes 1..1.045 from the real meter
      destroy() { ac.abort(); io && io.disconnect(); cancelAnimationFrame(raf); raf = 0; setLive(false); canvas.remove(); },
      get live() { return live; },
    };
  }
  window.mountLivingRibbon = mountLivingRibbon;
})();
