"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { createWind, type Wind, type WindProgram } from "./wind-shader";
import { useWind } from "./wind-store";

const FRAME_MS = 1000 / 30;
const MAX_WIDTH = 1600;
/** Frames measured before deciding that a device is too slow. */
const TRIAL_FRAMES = 45;
const TOO_SLOW_MS = 90;

/**
 * A landscape that fills its parent, with wind blowing through it. The still picture is always
 * there; the moving one is drawn over it only while it is on screen.
 */
export function WindScene({
  src,
  backdrop,
  sway,
  focus = [0.5, 1],
  sizes,
  eager = false,
  grassTop = 1,
  mist = 0,
  className,
}: {
  src: string;
  /** A picture of the same size behind this one, which never moves. */
  backdrop?: string;
  /** A small picture that says which parts are trees; see public/scenery. */
  sway?: string;
  /** The part to keep when the picture is cropped, from the left and the top, 0 to 1. */
  focus?: [number, number];
  sizes: string;
  eager?: boolean;
  className?: string;
} & Partial<Wind>) {
  const blowing = useWind();
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  // Kept while the page is hidden, because a canvas can be prepared only once.
  const prepared = useRef<WindProgram | null>(null);
  const [focusX, focusY] = focus;

  useEffect(() => {
    const box = root.current;
    const surface = canvas.current;
    const still = box?.querySelector<HTMLImageElement>("img[data-moving]");
    if (!blowing || !box || !surface || !still) return;

    let program = prepared.current;
    let stopped = false;
    let starting = false;
    let onScreen = false;
    let request = 0;
    let last = 0;
    let seconds = Math.random() * 60;
    let frames = 0;
    let measured = 0;

    function frame(now: number) {
      request = requestAnimationFrame(frame);
      const gap = now - last;
      if (!program || !still || !surface || gap < FRAME_MS - 2) return;
      last = now;
      // A long gap means the tab was hidden, not that the device is slow.
      if (gap < 1000) {
        seconds += gap / 1000;
        if (frames < TRIAL_FRAMES) {
          frames += 1;
          measured += gap;
          if (frames === TRIAL_FRAMES && measured / frames > TOO_SLOW_MS) return stop();
        }
      }
      // The same crop as `object-fit: cover`.
      const picture = still.naturalWidth / still.naturalHeight;
      const shape = surface.width / surface.height;
      const width = Math.min(1, shape / picture);
      const height = Math.min(1, picture / shape);
      program.draw(seconds, [(1 - width) * focusX, (1 - height) * focusY], [width, height]);
      surface.style.opacity = "1";
      // Hidden, or it would show through the clear parts of the moving one.
      still.style.opacity = "0";
    }

    function stop() {
      stopped = true;
      cancelAnimationFrame(request);
      if (surface) surface.style.opacity = "0";
      if (still) still.style.opacity = "1";
    }

    function resize() {
      if (!box || !surface) return;
      const density = Math.min(window.devicePixelRatio, 1.5, MAX_WIDTH / box.clientWidth);
      surface.width = Math.round(box.clientWidth * density);
      surface.height = Math.round(box.clientHeight * density);
    }

    async function start() {
      if (starting || program || !still || !surface) return;
      starting = true;
      let trees: HTMLImageElement | null = null;
      try {
        if (!still.complete) await new Promise((done) => still.addEventListener("load", done));
        await still.decode();
        if (sway) {
          trees = new window.Image();
          trees.src = sway;
          await trees.decode();
        }
      } catch {
        return;
      }
      if (stopped) return;
      program = prepared.current = createWind(surface, still, trees, { grassTop, mist });
      if (program) run();
    }

    function run() {
      cancelAnimationFrame(request);
      if (stopped || !onScreen || !program) return;
      last = performance.now();
      request = requestAnimationFrame(frame);
    }

    const size = new ResizeObserver(resize);
    size.observe(box);
    const view = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen) void start();
      run();
    });
    view.observe(box);
    return () => {
      stop();
      size.disconnect();
      view.disconnect();
    };
  }, [blowing, sway, focusX, focusY, grassTop, mist]);

  const picture = {
    fill: true,
    sizes,
    loading: eager ? "eager" : "lazy",
    fetchPriority: eager ? "high" : undefined,
    className: "object-cover",
    style: { objectPosition: `${focusX * 100}% ${focusY * 100}%` },
  } as const;

  return (
    <div ref={root} aria-hidden className={cn("absolute inset-0 -z-10 overflow-hidden", className)}>
      {backdrop && <Image src={backdrop} {...picture} alt="" />}
      {/* See-through pictures are served as they are: Next would make them three times heavier. */}
      <Image src={src} {...picture} alt="" data-moving unoptimized={Boolean(backdrop)} />
      <canvas ref={canvas} className="absolute inset-0 size-full opacity-0" />
    </div>
  );
}
