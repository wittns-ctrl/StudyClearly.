import { NOISE } from "./noise";

/** How far down the valley picture the water meets the sky: just above the lowest pass. */
const HORIZON = "0.5";

/** Where the word meets the water, from the top of the scene. */
export const WATERLINE = 0.77;

// Fills the valley with water that mirrors the hills, with a glass word and leaves floating on it.
export const WATER_FRAGMENT = `
precision highp float;
varying vec2 spot;
uniform sampler2D picture;
uniform sampler2D word;
uniform vec2 crop;
uniform vec2 cropStart;
uniform float time;
uniform float aspect;
// The size of the word's picture, in scene heights, and how far down it the water reaches.
uniform vec2 wordSize;
uniform float wordBase;

const float HORIZON = ${HORIZON};
const float WATERLINE = ${WATERLINE.toFixed(3)};
#define LEAVES 18
// The page background, --background in globals.css.
const vec3 SKY = vec3(0.914, 0.941, 0.855);
${NOISE}

// Ripples get smaller and flatter towards the horizon.
vec2 ripples(vec2 uv) {
  float near = max(uv.y - HORIZON, 0.0);
  vec2 field = vec2((uv.x - 0.5) * 9.0 / (near * 2.0 + 0.16), 2.6 / (near + 0.09));
  float a = noise(field + vec2(time * 0.22, time * 0.55));
  float b = noise(field * vec2(1.9, 2.3) + vec2(-time * 0.35, time * 0.8) + 11.0);
  float c = noise(field * vec2(3.7, 4.9) + vec2(time * 0.5, time * 1.1) + 29.0);
  return vec2(a + b * 0.6 + c * 0.35 - 0.975, b + c * 0.7 - a * 0.5 - 0.6);
}

// The valley and its water, without the word.
vec4 valley(vec2 uv, vec2 ripple) {
  float gust = noise(vec2(uv.x * 5.0 - time * 0.5, uv.y * 4.0));
  float blade = sin(uv.x * 170.0 + uv.y * 60.0 - time * 3.5) * gust;
  vec4 land = texture2D(picture, clamp(uv + vec2(blade * 0.0009, 0.0), 0.0, 1.0));

  float near = uv.y - HORIZON;
  if (near <= 0.0) return land;

  // The shore opens out from the U towards the viewer.
  float reach = 0.135 + 0.95 * pow(near / 0.5, 1.25);
  float bank = step(0.5, uv.x) * 9.0;
  float bays = noise(vec2(uv.y * 26.0, bank)) - 0.5 + (noise(vec2(uv.y * 75.0, bank + 4.0)) - 0.5) * 0.5;
  reach += bays * 0.16 * smoothstep(0.0, 0.12, near);
  // Blades of grass break up the line.
  reach += (noise(uv * vec2(260.0, 160.0)) - 0.5) * 0.022 * smoothstep(0.0, 0.1, near);
  reach += sin(time * 0.7 + uv.y * 20.0) * 0.002;
  float inside = reach - abs(uv.x - 0.5);
  // Where there is no land there is only water, however far to the side.
  float wet = max(smoothstep(-0.004, 0.012, inside), 1.0 - land.a);
  if (wet <= 0.0) return land;

  float strength = smoothstep(0.0, 0.3, near);
  vec2 mirror = vec2(uv.x + ripple.x * 0.035 * strength,
                     HORIZON - near * 0.86 + ripple.y * 0.06 * strength);
  vec4 hills = texture2D(picture, clamp(mirror, 0.0, 1.0));
  vec3 sky = mix(vec3(0.70, 0.84, 0.80), vec3(0.84, 0.93, 0.88), smoothstep(0.0, 0.35, near));
  vec3 reflected = hills.rgb * 0.88 + sky * (1.0 - hills.a);

  vec4 under = texture2D(picture, clamp(uv + ripple * 0.012 * strength, 0.0, 1.0));
  vec3 deep = vec3(0.10, 0.33, 0.29);
  vec3 bed = mix(deep, under.rgb + deep * (1.0 - under.a), 0.42);
  float shallow = 1.0 - smoothstep(0.0, 0.09, inside);
  bed = mix(bed, land.rgb * vec3(0.72, 0.86, 0.80), shallow * 0.6 * land.a);

  vec3 water = mix(bed, reflected, mix(0.82, 0.46, smoothstep(0.0, 0.45, near)));
  water *= 1.0 + ripple.y * 0.22 * strength;
  float glint = smoothstep(0.42, 0.78, ripple.x) * strength;
  water = mix(water, vec3(0.97, 1.0, 0.95), glint * 0.42);
  // A bright, wet edge along the shore.
  float edge = smoothstep(0.009, 0.0, abs(inside - 0.006)) * land.a * strength;
  water = mix(water, vec3(0.93, 0.98, 0.92), edge * 0.3);
  // Mist hides the line where the far water meets the sky.
  float haze = smoothstep(0.075, 0.0, near + (noise(vec2(uv.x * 9.0 - time * 0.05, 2.0)) - 0.5) * 0.02);
  water = mix(water, SKY, haze * 0.92);
  return mix(land, vec4(water, 1.0), wet);
}

// Leaves lying on the water. The current carries them out of the U towards the viewer, and they
// turn and rock as they go. Those beyond the word are drawn behind it, the others in front.
vec4 leaves(vec2 uv, vec2 ripple, float front) {
  vec4 found = vec4(0.0);
  if (uv.y < HORIZON) return found;
  vec2 square = vec2(aspect * crop.y / crop.x, 1.0);
  for (int i = 0; i < LEAVES; i++) {
    float n = float(i);
    float lane = hash(vec2(n, 3.0)) * 2.0 - 1.0;
    float trip = fract((n + hash(vec2(n, 5.0)) * 0.7) / float(LEAVES) + time * 0.0125);
    // Things on flat water seem to speed up and grow as they come near.
    float near = 0.04 * exp(trip * 2.72);
    float y = HORIZON + near;
    float beyond = 1.0 - smoothstep(WATERLINE - 0.012, WATERLINE + 0.018, y);
    float shown = mix(beyond, 1.0 - beyond, front) * smoothstep(0.0, 0.18, trip);
    if (shown <= 0.0) continue;

    float shore = 0.135 + 0.95 * pow(near / 0.5, 1.25);
    float x = 0.5 + lane * min(shore * 0.72, crop.x * 0.5);
    x += sin(time * 0.21 + n * 2.4) * near * 0.07;
    float size = near * (0.105 + 0.05 * hash(vec2(n, 8.0)));
    vec2 gap = (uv - vec2(x, y)) * square + ripple * size * 0.16;
    gap.y += sin(time * 0.8 + n * 1.7) * size * 0.08;
    if (abs(gap.x) > size * 1.6 || abs(gap.y) > size) continue;

    // Seen at a low angle, so flattened.
    gap.y /= 0.46;
    float turn = hash(vec2(n, 6.0)) * 6.283 + time * 0.09 * (lane > 0.0 ? 1.0 : -1.0)
      + sin(time * 0.37 + n) * 0.35;
    float c = cos(turn), s = sin(turn);
    vec2 leaf = vec2(c * gap.x + s * gap.y, c * gap.y - s * gap.x) / size;
    vec2 under = leaf - vec2(s, c) * 0.13;

    float halfWidth = 0.43 * (1.0 - leaf.x * leaf.x) * (1.0 - 0.28 * leaf.x);
    float blade = smoothstep(-0.03, 0.05, halfWidth - abs(leaf.y)) * step(abs(leaf.x), 1.0);
    float stem = smoothstep(0.05, 0.015, abs(leaf.y - (leaf.x + 1.0) * 0.12))
      * step(-1.38, leaf.x) * step(leaf.x, -0.9);
    float shade = smoothstep(-0.12, 0.2, 0.43 * (1.0 - under.x * under.x) - abs(under.y))
      * step(abs(under.x), 1.0) * 0.38;

    vec3 green = mix(vec3(0.42, 0.60, 0.30), vec3(0.66, 0.77, 0.42), hash(vec2(n, 4.0)));
    // About one in four has turned gold.
    vec3 tone = mix(green, vec3(0.88, 0.70, 0.30), step(0.75, hash(vec2(n, 9.0))));
    // One half catches more light, on either side of the pale rib and its veins.
    tone *= leaf.y > 0.0 ? 0.86 : 1.08;
    float rib = smoothstep(0.05, 0.01, abs(leaf.y));
    float vein = smoothstep(0.82, 1.0, sin((leaf.x - abs(leaf.y) * 0.9) * 17.0)) * 0.35;
    tone = mix(tone, vec3(0.93, 0.96, 0.78), max(rib * 0.6, vein));
    tone += 0.10 * smoothstep(0.1, 0.5, ripple.x);

    float solid = max(blade, stem);
    vec4 one = vec4(mix(vec3(0.05, 0.20, 0.17), tone, solid), max(solid * 0.96, shade) * shown);
    found.rgb = mix(found.rgb, one.rgb, one.a);
    found.a = one.a + found.a * (1.0 - one.a);
  }
  return found;
}

float letters(vec2 at) {
  vec2 inBox = step(vec2(0.0), at) * step(at, vec2(1.0));
  return texture2D(word, at).a * inBox.x * inBox.y;
}

void main() {
  vec2 uv = cropStart + spot * crop;
  vec2 ripple = ripples(uv);

  // The word rides a slow swell, so its two ends rise and fall at different times.
  float across = (spot.x - 0.5) * aspect / wordSize.x;
  float lift = sin(time * 0.9 + across * 2.6) * 0.011 + sin(time * 0.53 - across * 1.4) * 0.007;
  float drift = sin(time * 0.31) * 0.006;
  float level = WATERLINE + ripple.y * 0.006 + sin(spot.x * aspect * 26.0 - time * 1.7) * 0.0018;
  vec2 at = vec2(across + 0.5 + drift, (spot.y - WATERLINE - lift) / wordSize.y + wordBase);
  float sunk = spot.y - level;

  // Under water the word is bent by the ripples.
  if (sunk > 0.0) at.x += ripple.x * 0.02 * smoothstep(0.0, 0.05, sunk);
  float glass = letters(at);

  // The slope of the glass near its edges, for bending light and catching highlights.
  vec2 slope = vec2(0.0);
  float body = 0.0;
  if (glass > 0.0) {
    for (int i = 0; i < 12; i++) {
      float angle = float(i) * 0.5236;
      vec2 way = vec2(cos(angle), sin(angle));
      float step_ = mod(float(i), 2.0) < 0.5 ? 0.009 : 0.018;
      float there = letters(at + way * step_ / wordSize);
      slope -= way * there;
      body += there;
    }
    slope /= 6.0;
    body /= 12.0;
  }

  vec2 bent = uv + slope * 0.035 * glass;
  vec4 color = valley(bent, glass > 0.0 ? ripples(bent) : ripple);

  vec4 far_ = leaves(bent, ripple, 0.0);
  color.rgb = mix(color.rgb, color.rgb * (1.0 - far_.a) + far_.rgb, color.a);

  // The word's reflection, broken up by the ripples.
  if (sunk > 0.0) {
    float up = WATERLINE - sunk * 1.35 + ripple.y * 0.03 * smoothstep(0.0, 0.1, sunk);
    vec2 back = vec2(across + 0.5 + drift + ripple.x * 0.035 * smoothstep(0.0, 0.12, sunk),
                     (up - WATERLINE + lift) / wordSize.y + wordBase);
    float image = letters(back) * smoothstep(0.26, 0.0, sunk);
    color.rgb = mix(color.rgb, vec3(0.90, 0.98, 0.92), image * 0.34 * color.a);
  }

  if (glass > 0.0) {
    vec3 behind = color.rgb + SKY * (1.0 - color.a);
    float bright = dot(behind, vec3(0.3, 0.59, 0.11));
    // Pale over the hills and water, a light green over the sky, so it always shows.
    vec3 tint = mix(vec3(0.95, 1.0, 0.95), vec3(0.50, 0.74, 0.65), smoothstep(0.72, 0.92, bright));
    vec3 lit = mix(behind, tint, 0.46);
    float facing = dot(slope, normalize(vec2(-0.6, -0.8)));
    lit += vec3(1.0, 1.0, 0.96) * smoothstep(0.12, 0.75, facing) * 0.55;
    lit = mix(lit, vec3(0.08, 0.30, 0.25), smoothstep(0.12, 0.8, -facing) * 0.42);
    // A slow gleam passing across.
    float gleam = across + (at.y - 0.5) * 0.25 - fract(time * 0.07) * 2.4 + 1.2;
    lit += exp(-gleam * gleam * 90.0) * 0.16 * body;
    float shown = sunk > 0.0 ? mix(0.62, 0.22, smoothstep(0.0, 0.14, sunk)) : 1.0;
    color = mix(color, vec4(min(lit, 1.0), 1.0), glass * shown);
  }

  // Water lapping against the letters.
  float touching = letters(vec2(at.x, wordBase - lift / wordSize.y));
  float lap = smoothstep(0.0065, 0.0, abs(sunk)) * touching;
  color.rgb = mix(color.rgb, vec3(0.98, 1.0, 0.97), lap * 0.75 * color.a);
  vec4 close = leaves(uv, ripple, 1.0);
  color.rgb = mix(color.rgb, color.rgb * (1.0 - close.a) + close.rgb, color.a);
  gl_FragColor = color;
}`;

export type FloatingWord = {
  picture: HTMLCanvasElement;
  /** Shape of the picture, and the parts of its height taken by the baseline and the capital. */
  shape: number;
  baseline: number;
  capital: number;
};

/** Draws the word in the same letters as the page, for the water to carry. */
export async function drawWord(source: HTMLElement): Promise<FloatingWord | null> {
  const text = source.textContent ?? "";
  const { fontFamily, fontWeight } = getComputedStyle(source);
  const size = 320;
  const pad = 24;
  const font = `${fontWeight} ${size}px ${fontFamily}`;
  // The still word on the page already asked for the font.
  await document.fonts.ready;
  const picture = document.createElement("canvas");
  const pen = picture.getContext("2d");
  if (!pen) return null;

  // Letter by letter, because not every browser can space letters on a canvas.
  const spacing = size * -0.05;
  pen.font = font;
  const letters = [...text].map((letter) => ({ letter, width: pen.measureText(letter).width }));
  const box = pen.measureText(text);
  const width = letters.reduce((sum, { width }) => sum + width + spacing, -spacing);
  picture.width = Math.ceil(width + pad * 2);
  picture.height = Math.ceil(box.actualBoundingBoxAscent + box.actualBoundingBoxDescent + pad * 2);
  // Changing the size resets the pen.
  pen.font = font;
  let x = pad;
  for (const { letter, width } of letters) {
    pen.fillText(letter, x, pad + box.actualBoundingBoxAscent);
    x += width + spacing;
  }
  return {
    picture,
    shape: picture.width / picture.height,
    baseline: (pad + box.actualBoundingBoxAscent) / picture.height,
    capital: box.actualBoundingBoxAscent / picture.height,
  };
}
