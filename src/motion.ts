let run = 0;
export class Stop extends Error {}
export const ease = (t: number) => t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3) / 2;
export function newRun() {
  const my = ++run;
  const check = () => { if (my !== run) throw new Stop(); };
  return {
    wait: async (ms: number) => { await new Promise(r => setTimeout(r, ms)); check(); },
    tween: (ms: number, fn: (k: number) => void, e = ease) => new Promise<void>((res, rej) => {
      const t0 = performance.now();
      const step = (n: number) => {
        if (my !== run) return rej(new Stop());
        const p = Math.max(0, Math.min(1, (n - t0) / ms));
        fn(e(p)); p < 1 ? requestAnimationFrame(step) : res();
      };
      requestAnimationFrame(step);
    }),
    check,
  };
}
