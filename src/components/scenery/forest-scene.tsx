import { WindScene } from "./wind-scene";

/** Fir trees moving in the wind, in front of mountains that keep still. */
export function ForestScene({ sizes, className }: { sizes: string; className?: string }) {
  return (
    <WindScene
      src="/scenery/fir-trees.webp"
      backdrop="/scenery/misty-mountains.webp"
      sway="/scenery/fir-trees-sway.png"
      focus={[0.62, 1]}
      sizes={sizes}
      mist={0.75}
      eager
      className={className}
    />
  );
}
