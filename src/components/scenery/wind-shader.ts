// Moves a still picture as if wind blew through it. Runs on the graphics card, one small
// program per picture; see wind-scene.tsx. With a word, water-shader.ts draws the scene instead.

import { NOISE } from "./noise";
import { WATER_FRAGMENT, type FloatingWord } from "./water-shader";

const VERTEX = `
attribute vec2 corner;
varying vec2 spot;
void main() {
  spot = vec2(corner.x, 1.0 - corner.y);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = `
precision highp float;
varying vec2 spot;
uniform sampler2D picture;
uniform sampler2D sway;
uniform vec2 crop;
uniform vec2 cropStart;
uniform float time;
uniform float hasTrees;
uniform float grassTop;
uniform float mist;

${NOISE}

void main() {
  vec2 uv = cropStart + spot * crop;
  vec2 from = uv;
  float gust = noise(vec2(time * 0.35 - uv.x * 1.6, 3.0));

  // Trees: red is how far a point can sway (tips most), green sets each tree's own rhythm.
  if (hasTrees > 0.5) {
    vec2 tree = texture2D(sway, uv).rg;
    float beat = tree.g * 40.0;
    float bend = sin(time * 1.1 + beat) * 0.45 + sin(time * 2.3 + beat * 1.7) * 0.2 + gust * 1.5 - 0.4;
    float flutter = sin(uv.y * 230.0 + uv.x * 90.0 + time * 6.0) * (0.3 + gust);
    from.x -= tree.r * (bend * 0.0085 + flutter * 0.0005);
    from.y -= tree.r * flutter * 0.0004;
  }

  // Grass: gusts roll across it, bending the blades and showing their paler side.
  float light = 1.0;
  if (grassTop < 1.0) {
    float depth = clamp((uv.y - grassTop) / (1.0 - grassTop), 0.0, 1.0);
    float far = 1.0 / (depth + 0.22);
    vec2 field = vec2(uv.x * (2.0 + far * 1.6) - time * 0.75, far * 3.2 + time * 0.12);
    float wave = noise(field) * 0.65 + noise(field * 2.3 - time * 0.4) * 0.35;
    float ripple = sin(uv.x * 150.0 - time * 5.0 + wave * 9.0) * 0.18;
    from.x -= depth * (wave - 0.45 + ripple * wave) * 0.011;
    from.y += depth * wave * 0.0035;
    light += smoothstep(0.0, 0.25, depth) * (smoothstep(0.42, 0.8, wave) * 0.34 - 0.07);
  }

  vec4 color = texture2D(picture, clamp(from, 0.0, 1.0));
  color.rgb = min(color.rgb * light, vec3(color.a));

  // Mist drifting between the trees, low enough to leave the mountains clear.
  if (mist > 0.0) {
    vec2 drift = vec2(uv.x * 2.6 - time * 0.045, uv.y * 7.0 + sin(time * 0.1) * 0.3);
    float cloud = noise(drift) * 0.6 + noise(drift * 2.1 + time * 0.03) * 0.4;
    float band = exp(-pow((uv.y - 0.82) / 0.09, 2.0)) * smoothstep(0.62, 0.72, uv.y);
    float amount = smoothstep(0.42, 0.85, cloud) * band * mist;
    color = mix(color, vec4(0.902, 0.929, 0.867, 1.0), amount);
  }

  // Seeds carried on the breeze.
  for (int i = 0; i < 9; i++) {
    float n = float(i);
    float speed = 0.018 + 0.014 * hash(vec2(n, 7.0));
    vec2 seed = vec2(
      fract(hash(vec2(n, 1.0)) + time * speed) * 1.1 - 0.05,
      0.45 + 0.45 * hash(vec2(n, 2.0)) + sin(time * 0.5 + n * 2.0) * 0.03);
    vec2 gap = (spot - seed) * vec2(crop.x / crop.y * SHAPE, 1.0);
    float dot_ = smoothstep(0.0042, 0.0012, length(gap)) * 0.75;
    color = mix(color, vec4(1.0, 1.0, 0.94, 1.0), dot_);
  }
  gl_FragColor = color;
}`;

/** The tallest a floating capital letter may be, as a part of the scene's height. */
const MAX_CAPITAL = 0.36;

export type Wind = {
  /** The picture's grass starts this far down it, from 0 (top) to 1 (none). */
  grassTop: number;
  /** How much mist drifts through, from 0 to 1. */
  mist: number;
};

export type WindProgram = {
  draw: (seconds: number, start: [number, number], size: [number, number]) => void;
};

/** Prepares a picture for drawing, or returns null if the browser cannot do it. */
export function createWind(
  canvas: HTMLCanvasElement,
  picture: HTMLImageElement,
  sway: HTMLImageElement | null,
  { grassTop, mist }: Wind,
  word: FloatingWord | null = null,
): WindProgram | null {
  const gl = canvas.getContext("webgl", { powerPreference: "low-power", antialias: false });
  if (!gl) return null;
  const program = gl.createProgram();
  const shape = (picture.naturalWidth / picture.naturalHeight).toFixed(4);
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, word ? WATER_FRAGMENT : FRAGMENT.replace("SHAPE", shape)],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, "corner");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  [picture, word?.picture ?? sway].forEach((image, unit) => {
    if (!image) return;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) {
      gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE);
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  });

  const at = (name: string) => gl.getUniformLocation(program, name);
  gl.uniform1i(at("picture"), 0);
  gl.uniform1i(at(word ? "word" : "sway"), 1);
  gl.uniform1f(at("hasTrees"), sway ? 1 : 0);
  gl.uniform1f(at("grassTop"), grassTop);
  gl.uniform1f(at("mist"), mist);
  const time = at("time");
  const crop = at("crop");
  const cropStart = at("cropStart");
  const aspect = at("aspect");
  const wordSize = at("wordSize");
  // The foot of the letters sits a little under water.
  if (word) gl.uniform1f(at("wordBase"), word.baseline - word.capital * 0.1);

  return {
    draw(seconds, start, size) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform1f(time, seconds);
      gl.uniform2f(cropStart, ...start);
      gl.uniform2f(crop, ...size);
      if (word) {
        const scene = canvas.width / canvas.height;
        // As wide as fits, but no taller than the U of the valley.
        const width = Math.min(scene * 0.94, (MAX_CAPITAL / word.capital) * word.shape);
        gl.uniform1f(aspect, scene);
        gl.uniform2f(wordSize, width, width / word.shape);
      }
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}
