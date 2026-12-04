// Confeti en tota la finestra quan es completa un exercici.
// Un llenç fix que no captura el ratolí i s'elimina en acabar l'animació.

const COLORS = ['#f44336', '#ff9800', '#ffeb3b', '#4caf50', '#2196f3', '#9c27b0', '#e91e63'];
const COUNT = 160;
const DURATION = 3500;

export function confetti() {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'gs-confetti';
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '1000',
  });
  document.body.append(canvas);
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const resize = () => {
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  // Dues ràfegues des de les cantonades inferiors, cap al centre de la finestra.
  const w = window.innerWidth;
  const h = window.innerHeight;
  const pieces = Array.from({ length: COUNT }, (_, i) => {
    const left = i % 2 === 0;
    const angle = (left ? -60 : -120) * (Math.PI / 180) + (Math.random() - 0.5) * 0.7;
    const speed = (0.55 + Math.random() * 0.45) * Math.sqrt(h) * 1.1;
    return {
      x: left ? 0 : w,
      y: h,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 6 + Math.random() * 6,
      rot: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.3,
      tilt: Math.random() * Math.PI,
      color: COLORS[i % COLORS.length],
    };
  });

  const start = performance.now();
  let last = start;
  const frame = (now) => {
    const dt = Math.min((now - last) / 16.7, 3);
    last = now;
    const elapsed = now - start;
    ctx.clearRect(0, 0, w * 2, h * 2);
    ctx.globalAlpha = elapsed > DURATION - 800 ? Math.max(0, (DURATION - elapsed) / 800) : 1;
    for (const p of pieces) {
      p.vy += 0.35 * dt;
      p.vx *= 0.99 ** dt;
      p.vy *= 0.99 ** dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      p.tilt += 0.1 * dt;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(1, Math.cos(p.tilt));
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    }
    if (elapsed < DURATION) requestAnimationFrame(frame);
    else {
      window.removeEventListener('resize', resize);
      canvas.remove();
    }
  };
  requestAnimationFrame(frame);
}
