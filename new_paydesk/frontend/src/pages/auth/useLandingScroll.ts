import { useEffect, useRef, useState } from "react";

export const sections = [
  { id: "workflow", label: "工作流程" },
  { id: "demo", label: "功能演示" },
  { id: "team", label: "团队协作" },
  { id: "questions", label: "常见问题" },
];

export function prefersReducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

function measureDemo(root: HTMLElement) {
  const header = root.querySelector("header")!;
  const demo = root.querySelector<HTMLElement>("#demo")!;
  const pin = root.querySelector<HTMLElement>("#pin")!;
  const offset = header.offsetHeight;
  const distance = demo.getBoundingClientRect().top - offset;
  const run = demo.offsetHeight - pin.offsetHeight;
  return { demo, pin, offset, distance, run };
}

export function useLandingScroll(stepCount: number) {
  const home = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [activeSection, setActiveSection] = useState("");

  useEffect(() => {
    const root = home.current!;
    const targets = sections.map(({ id }) => root.querySelector<HTMLElement>("#" + id)!);
    const art = root.querySelector<HTMLElement>("#stageArt")!;
    let frame = 0;
    function update() {
      frame = 0;
      const { pin, offset, distance, run } = measureDemo(root);
      const threshold = offset + Math.min(210, window.innerHeight * 0.33);
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 3;
      const current = targets.filter((section) => section.getBoundingClientRect().top < threshold).at(-1);

      setActiveSection(atEnd ? sections[sections.length - 1].id : (current?.id ?? ""));
      root.classList.toggle("past", window.scrollY > 39);
      // Short desktop windows display a regular section with manual step controls.
      if (run <= 2) return;
      const fraction = Math.max(0, Math.min(1, -distance / run));
      setStep(Math.min(stepCount - 1, Math.floor(fraction * stepCount)));
      pin.style.setProperty("--read", String(fraction));
      art.style.translate = prefersReducedMotion() ? "" : `0 ${(0.5 - fraction) * 10}px`;
    }
    function schedule() {
      if (!frame) frame = window.requestAnimationFrame(update);
    }
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    document.fonts?.addEventListener?.("loadingdone", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      document.fonts?.removeEventListener?.("loadingdone", schedule);
      if (frame) window.cancelAnimationFrame(frame);
      // Don't carry the long demo's scroll position into the login or registration form.
      if (!root.isConnected && window.scrollY > 0) window.scrollTo({ top: 0, behavior: "instant" });
    };
  }, [stepCount]);

  function jump(index: number) {
    const root = home.current!;
    if (index >= stepCount) {
      root.querySelector("#team")?.scrollIntoView?.();
      return;
    }
    const { demo, distance, run } = measureDemo(root);
    if (run <= 2) {
      setStep(index);
      if (distance < -8 || distance > 60) demo.scrollIntoView?.();
      return;
    }
    // Land inside each scroll interval so pixel rounding never selects the preceding step.
    window.scrollTo({
      top: window.scrollY + distance + (run * (index + 0.35)) / stepCount,
      behavior: prefersReducedMotion() ? "instant" : "smooth",
    });
  }

  return { home, step, activeSection, jump };
}
