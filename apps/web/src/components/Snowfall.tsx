"use client";
import { useEffect } from "react";

// Same ramp as TowMyCar: light snow on 1 Dec, a full flurry by 31 Dec, off the rest of the year.
const flakesForToday = (now = new Date()) =>
  now.getMonth() === 11 ? Math.round(20 + ((now.getDate() - 1) / 30) * 230) : 0;

const TAU = Math.PI * 2;
const SPRITE = 48; // each flake type is drawn once at this size, then stamped
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const spokes = (c: CanvasRenderingContext2D, r: number, arm: () => void) => {
  for (let i = 0; i < 6; i++) {
    c.rotate(TAU / 6);
    c.moveTo(0, 0);
    c.lineTo(0, r);
    arm();
  }
};

// Four kinds of flake, drawn around 0,0 with arm length r, and the share of flakes of each kind.
const shapes: [share: number, draw: (c: CanvasRenderingContext2D, r: number) => void][] = [
  [
    0.4, // small round flake
    (c, r) => {
      c.arc(0, 0, r * 0.35, 0, TAU);
      c.fill();
    },
  ],
  [
    0.2, // six-spoke star
    (c, r) => {
      spokes(c, r, () => {});
      c.stroke();
    },
  ],
  [
    0.2, // branched crystal
    (c, r) => {
      spokes(c, r, () => {
        for (const y of [0.45, 0.72]) {
          c.moveTo(0, r * y);
          c.lineTo(r * 0.22, r * (y + 0.2));
          c.moveTo(0, r * y);
          c.lineTo(-r * 0.22, r * (y + 0.2));
        }
      });
      c.stroke();
    },
  ],
  [
    0.2, // hexagon plate with beaded spokes
    (c, r) => {
      for (let i = 0; i < 6; i++)
        c.lineTo(Math.cos((i * TAU) / 6) * r * 0.5, Math.sin((i * TAU) / 6) * r * 0.5);
      c.closePath();
      c.rotate(TAU / 12);
      const arm = r * 0.85;
      // bead starts at its top, on the spoke, so no stray joining line shows
      spokes(c, arm, () => c.arc(0, arm, arm * 0.08, -TAU / 4, TAU * 0.75));
      c.stroke();
    },
  ],
];

const makeSprite = (draw: (c: CanvasRenderingContext2D, r: number) => void, color: string) => {
  const s = document.createElement("canvas");
  s.width = s.height = SPRITE;
  const c = s.getContext("2d")!;
  c.translate(SPRITE / 2, SPRITE / 2);
  c.fillStyle = c.strokeStyle = color;
  c.lineWidth = 2.4;
  c.lineCap = "round";
  c.shadowColor = "rgba(15, 23, 42, 0.65)"; // keeps white flakes visible on light pages
  c.shadowBlur = 3;
  c.beginPath();
  draw(c, SPRITE / 2 - 6);
  return s;
};

export function Snowfall({ color = "#fff" }: { color?: string }) {
  useEffect(() => {
    const count = flakesForToday();
    if (!count || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText =
      "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9999";
    document.body.appendChild(canvas);
    const ctx = canvas.getContext("2d")!;

    let w = 0;
    let h = 0;
    let dpr = 1;
    const resize = () => {
      dpr = Math.min(devicePixelRatio || 1, 2);
      // buffer follows the canvas's real box, so flakes don't stretch when a mobile URL bar moves
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    };
    resize();
    addEventListener("resize", resize);
    const togglePrint = (e: Event) => {
      canvas.style.display = e.type === "beforeprint" ? "none" : "";
    };
    addEventListener("beforeprint", togglePrint);
    addEventListener("afterprint", togglePrint);

    // Bigger flakes are "nearer": they fall faster and drift more.
    const flakes = shapes.flatMap(([share, draw], kind) => {
      const sprite = makeSprite(draw, color);
      return Array.from({ length: Math.round(count * share) }, () => {
        const size = kind === 0 ? rand(4, 9) : rand(10, 24);
        return {
          sprite,
          size,
          x: rand(0, w),
          y: rand(-h, h),
          fall: rand(20, 35) + size * 2, // px/s
          drift: rand(-6, 14), // px/s, a light breeze
          sway: rand(8, 24), // px/s
          phase: rand(0, TAU),
          rot: rand(0, TAU),
          spin: rand(-0.8, 0.8), // rad/s
          alpha: rand(0.55, 1),
        };
      });
    });

    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(now - last, 50) / 1000; // clamp so a background tab doesn't teleport flakes
      last = now;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const f of flakes) {
        f.phase += dt;
        f.y += f.fall * dt;
        f.x += (f.drift + Math.sin(f.phase) * f.sway) * dt;
        f.rot += f.spin * dt;
        if (f.y > h + f.size) {
          f.y = -f.size;
          f.x = rand(0, w);
        }
        if (f.x > w + f.size) f.x = -f.size;
        else if (f.x < -f.size) f.x = w + f.size;
        const cos = Math.cos(f.rot) * dpr;
        const sin = Math.sin(f.rot) * dpr;
        ctx.setTransform(cos, sin, -sin, cos, f.x * dpr, f.y * dpr);
        ctx.globalAlpha = f.alpha;
        ctx.drawImage(f.sprite, -f.size / 2, -f.size / 2, f.size, f.size);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", resize);
      removeEventListener("beforeprint", togglePrint);
      removeEventListener("afterprint", togglePrint);
      canvas.remove();
    };
  }, [color]);

  return null;
}
