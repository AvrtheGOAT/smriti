import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { useEffect, useState } from "react";

/*
 * Landing-page motion on GSAP (free, standard licence), following the Genjutsu motion rules:
 *  - transform and opacity only; never scale from 0; never ease-in on an entry
 *  - entries ease out (power3.out), UI feedback stays under 500 ms, scroll-linked work is scrubbed
 *  - one ScrollTrigger per timeline; no React state updates inside scroll callbacks
 *  - nothing is hidden unless motion is allowed, so reduced motion and no-JS show everything
 *
 * Markup hooks:
 *   [data-split]   heading that comes in word by word when scrolled to
 *   [data-reveal]  block that rises into place when scrolled to (siblings stagger)
 *   [data-count]   number that counts up to its value when scrolled to
 *   .hero-intro    hero elements played in order on load
 */

gsap.registerPlugin(useGSAP, ScrollTrigger, SplitText);

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// SplitText's masks clip at the line box; with tight display line-heights that cuts off g, y and p.
// Give each mask room below the baseline and take the same space back, so layout doesn't move.
function roomForDescenders(split) {
  (split.masks || []).forEach((m) => { m.style.paddingBottom = "0.18em"; m.style.marginBottom = "-0.18em"; });
}

export function useLandingMotion(scope) {
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      // hero: pill, headline words, then the rest
      const title = scope.current.querySelector("#hero-title");
      const split = title ? SplitText.create(title, { type: "words", mask: "words" }) : null;
      if (split) roomForDescenders(split);
      const intro = gsap.timeline({ defaults: { ease: "power3.out" } });
      if (split) intro.from(split.words, { yPercent: 110, duration: 0.7, stagger: 0.06 });
      intro.from(".hero-intro-rest", { y: 16, opacity: 0, duration: 0.5, stagger: 0.08 }, "-=0.35");

      // section headings: words rise in on the way in, and drop back out when scrolled past (both directions)
      gsap.utils.toArray("[data-split]", scope.current).forEach((el) => {
        const s = SplitText.create(el, { type: "words", mask: "words" });
        roomForDescenders(s);
        gsap.from(s.words, {
          yPercent: 110, duration: 0.7, ease: "power3.out", stagger: 0.05,
          scrollTrigger: { trigger: el, start: "top 88%", end: "bottom 8%", toggleActions: "play reverse play reverse" },
        });
      });

      // blocks fade in as they arrive and fade out as they leave, in both scroll directions.
      // Entering eases out; leaving is quicker and subtler (opacity and a short move only).
      const blocks = gsap.utils.toArray("[data-reveal]", scope.current);
      gsap.set(blocks, { opacity: 0, y: 24 });
      const show = (batch) => gsap.to(batch, { opacity: 1, y: 0, duration: 0.6, ease: "power3.out", stagger: 0.07, overwrite: true });
      const hide = (y) => (batch) => gsap.to(batch, { opacity: 0, y, duration: 0.35, ease: "power2.in", overwrite: true });
      ScrollTrigger.batch(blocks, {
        start: "top 90%",
        end: "bottom 6%",
        onEnter: show,
        onEnterBack: show,
        onLeave: hide(-16),
        onLeaveBack: hide(24),
      });
      // recalculate every trigger in page order now that all of them (and the pin) exist
      ScrollTrigger.sort();
      ScrollTrigger.refresh();

      // numbers
      gsap.utils.toArray("[data-count]", scope.current).forEach((el) => {
        const to = Number(el.dataset.count);
        const counter = { n: 0 };
        el.textContent = "0";
        gsap.to(counter, {
          n: to, duration: 1.1, ease: "power2.out",
          scrollTrigger: { trigger: el, start: "top 90%", once: true },
          onUpdate: () => { el.textContent = String(Math.round(counter.n)); },
        });
      });
    });
    return () => mm.revert();
  }, { scope });
}

/** Cycles through words in place. Stops when `paused` (the page's pause control) or with reduced motion. */
export function RotatingWord({ words, interval = 2400, paused = false }) {
  const [[i, prev], setState] = useState([0, -1]);
  useEffect(() => {
    if (paused || prefersReducedMotion()) return;
    const t = setInterval(() => setState(([n]) => [(n + 1) % words.length, n]), interval);
    return () => clearInterval(t);
  }, [words.length, interval, paused]);
  const longest = words.reduce((a, b) => (b.length > a.length ? b : a), "");
  return (
    <span className="rotate">
      <span className="rotate-sizer" aria-hidden="true">{longest}</span>
      {words.map((w, n) => (
        <span key={w} className={`rotate-word ${n === i ? "is-on" : n === prev ? "is-out" : ""}`} aria-hidden={n !== i}>{w}</span>
      ))}
    </span>
  );
}
