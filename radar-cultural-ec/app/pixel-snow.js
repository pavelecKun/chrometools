/**
 * PixelSnow (Vanilla Canvas adaptation inspired by ReactBits PixelSnow)
 * Renders crisp pixel-grid snowflakes with depth parallax, gentle wind/sway,
 * subtle cursor repulsion, and automatic theme-aware tinting.
 */

const FLAKE_PATTERNS = [
  // Single pixel
  [[0, 0]],
  // Plus crystal (5px)
  [
    [0, -1],
    [-1, 0],
    [0, 0],
    [1, 0],
    [0, 1],
  ],
  // 2x2 pixel block
  [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ],
  // Diagonal + center crystal
  [
    [-1, -1],
    [1, -1],
    [0, 0],
    [-1, 1],
    [1, 1],
  ],
];

export function createPixelSnow(canvas, options = {}) {
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cfg = {
    pixelSize: options.pixelSize ?? 3,
    density: options.density ?? 0.45,
    speed: options.speed ?? 1,
    wind: options.wind ?? 0.25,
    sway: options.sway ?? 0.5,
    depth: options.depth ?? 0.6,
  };

  let width = 0;
  let height = 0;
  let flakes = [];
  let rafId = 0;
  let running = false;
  let lastTs = 0;
  const pointer = { x: -9999, y: -9999, active: false };

  function getThemeColor() {
    const theme = document.documentElement.getAttribute('data-theme');
    if (theme === 'dark') return '255, 255, 255';
    if (theme === 'sepia') return '139, 92, 46';
    return '109, 40, 217';
  }

  function makeFlake(randomY = true) {
    const z = Math.random(); // 0 = far, 1 = near
    const patternIdx = z > 0.65 ? 1 : z > 0.4 ? 3 : z > 0.22 ? 2 : 0;
    return {
      x: Math.random() * Math.max(width, 400),
      y: randomY ? Math.random() * Math.max(height, 400) : -16,
      z,
      vx: 0,
      vy: 0,
      phase: Math.random() * Math.PI * 2,
      pattern: FLAKE_PATTERNS[patternIdx],
    };
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const targetCount = Math.max(24, Math.min(130, Math.round((width * height) / 14500 * cfg.density * 2)));
    while (flakes.length < targetCount) flakes.push(makeFlake(true));
    if (flakes.length > targetCount) flakes.length = targetCount;
  }

  function step(ts) {
    if (!running) return;
    rafId = requestAnimationFrame(step);
    if (document.hidden) {
      lastTs = ts;
      return;
    }

    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;

    ctx.clearRect(0, 0, width, height);
    const rgb = getThemeColor();
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const px = cfg.pixelSize;

    for (const f of flakes) {
      const depthFactor = 1 - cfg.depth * (1 - f.z);
      f.phase += dt * (0.9 + f.z * 0.9);
      const swayX = Math.sin(f.phase) * cfg.sway * 18;
      const fallSpeed = (22 + 38 * depthFactor) * cfg.speed;
      const windSpeed = cfg.wind * 26 * depthFactor;

      if (pointer.active) {
        const dx = f.x - pointer.x;
        const dy = f.y - pointer.y;
        const distSq = dx * dx + dy * dy;
        const radius = 85;
        if (distSq > 1 && distSq < radius * radius) {
          const dist = Math.sqrt(distSq);
          const force = ((radius - dist) / radius) * 180 * dt;
          f.vx += (dx / dist) * force;
          f.vy += (dy / dist) * force * 0.4;
        }
      }

      f.vx *= 0.92;
      f.vy *= 0.92;
      f.x += (windSpeed + swayX) * dt + f.vx;
      f.y += fallSpeed * dt + f.vy;

      if (f.y > height + 16) {
        f.y = -12;
        f.x = Math.random() * width;
      }
      if (f.x > width + 16) f.x = -12;
      if (f.x < -16) f.x = width + 12;

      const alpha = isDark
        ? 0.10 + depthFactor * 0.22
        : 0.06 + depthFactor * 0.13;
      ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;

      // Snap coordinates to crisp pixel grid
      const gx = Math.round(f.x / px) * px;
      const gy = Math.round(f.y / px) * px;
      for (const [ox, oy] of f.pattern) {
        ctx.fillRect(gx + ox * px, gy + oy * px, px, px);
      }
    }
  }

  function onPointerMove(e) {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.active = true;
  }

  function onPointerLeave() {
    pointer.active = false;
  }

  function start() {
    if (running) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    running = true;
    lastTs = 0;
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave);
    canvas.hidden = false;
    rafId = requestAnimationFrame(step);
  }

  function stop() {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    window.removeEventListener('resize', resize);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerleave', onPointerLeave);
    ctx.clearRect(0, 0, width, height);
    canvas.hidden = true;
  }

  return { start, stop };
}
