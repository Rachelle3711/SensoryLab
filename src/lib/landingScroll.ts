import { useEffect } from "react";

/* Scroll animations for browsers that can't run them in CSS (Safari before 26, Firefox).
   The same CSS animations are paused and moved along by the scroll position, so they look the same. */
type Range = { sel: string; name: string; from: number; to: number; on?: string; px?: boolean };
const SCROLL_RANGES: Range[] = [
  { sel: ".lp-rv", name: "lp-blur", from: 0, to: 1 },
  { sel: ".lp-rv2", name: "lp-blur", from: 0.2, to: 1 },
  { sel: ".lp-from-r", name: "lp-from-r", from: 0, to: 1 },
  { sel: ".lp-pop-in", name: "lp-pop-in", from: 0.4, to: 1 },
  { sel: ".lp-bar", name: "lp-grow", from: 0.3, to: 1 },
  { sel: ".lp-word", name: "lp-word", from: -1, to: -1, on: ".lp-say-text" },
  { sel: ".lp-parallax", name: "lp-parallax", from: 0, to: 700, px: true },
  { sel: ".lp-fade-out", name: "lp-fade-out", from: 0, to: 320, px: true },
  { sel: ".bl-a", name: "bl-a", from: 0, to: 0.9, on: ".lp-ballots" },
  { sel: ".bl-b", name: "bl-b", from: 0, to: 0.9, on: ".lp-ballots" },
  { sel: ".bl-c", name: "bl-c", from: 0, to: 0.8, on: ".lp-ballots" },
  { sel: ".bl-d", name: "bl-d", from: 0.5, to: 1, on: ".lp-ballots" },
  { sel: ".bl-e", name: "bl-e", from: 0.4, to: 1, on: ".lp-ballots" },
  { sel: ".bl-tick", name: "bl-tick", from: 0.7, to: 1, on: ".lp-ballots" },
];

export function useScrollFallback() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".lp");
    if (
      !root ||
      (window.CSS && CSS.supports("animation-timeline: view()")) ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      typeof root.getAnimations !== "function"
    )
      return;
    root.classList.add("lp-js");

    type Item = { anim: Animation; box: HTMLElement | null; from: number; to: number; px: boolean };
    const items: Item[] = [];
    for (const r of SCROLL_RANGES) {
      root.querySelectorAll<HTMLElement>(r.sel).forEach((el) => {
        const anim = el
          .getAnimations()
          .find((a) => (a as CSSAnimation).animationName === r.name);
        if (!anim) return;
        let { from, to } = r;
        if (from < 0) {
          // each word of the sentence has its own slice of the scroll
          from = parseFloat(el.style.getPropertyValue("--from")) / 100;
          to = parseFloat(el.style.getPropertyValue("--to")) / 100;
        }
        const box = r.px ? null : r.on ? el.closest<HTMLElement>(r.on) : el;
        items.push({ anim, box, from, to, px: !!r.px });
      });
    }

    // where each box sits on the page, ignoring the movement the animations add
    const tops = new Map<HTMLElement, { top: number; height: number }>();
    function measure() {
      tops.clear();
      for (const it of items) {
        if (!it.box || tops.has(it.box)) continue;
        let top = 0;
        for (let n: HTMLElement | null = it.box; n; n = n.offsetParent as HTMLElement | null) top += n.offsetTop;
        tops.set(it.box, { top, height: it.box.offsetHeight });
      }
    }

    let frame = 0;
    function update() {
      frame = 0;
      const y = window.scrollY;
      const vh = window.innerHeight;
      for (const it of items) {
        let t: number;
        if (it.px) t = (y - it.from) / (it.to - it.from);
        else {
          const box = it.box && tops.get(it.box);
          if (!box || box.height === 0) continue;
          // 0 when the box's top reaches the bottom of the screen, 1 when it has fully come in
          const entry = (y + vh - box.top) / Math.min(box.height, vh);
          t = (entry - it.from) / (it.to - it.from);
        }
        it.anim.currentTime = Math.min(1, Math.max(0, t)) * 1000;
      }
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const onResize = () => {
      measure();
      onScroll();
    };

    measure();
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    // pictures and fonts arriving late move things down the page
    const watch = new ResizeObserver(onResize);
    watch.observe(root);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      watch.disconnect();
      if (frame) cancelAnimationFrame(frame);
      root.classList.remove("lp-js");
    };
  }, []);
}