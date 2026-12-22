/**
 * WebGL flame border for calendar date ranges.
 * Adapted from Canvas UI's Flame Wrap (canvasui.dev/components/flame-wrap), with the
 * rounded-rectangle distance replaced by a signed distance field generated from the
 * contiguous day-cell shapes so it can hug irregular multi-row ranges.
 */

export type CalendarFlameOptions = {
	/** Flame color as [r, g, b] in 0-1 range. */
	color?: [number, number, number];
	/** Overall brightness of the fire (0 to 3). */
	intensity?: number;
	/** Reach of the flames above top edges in CSS pixels. */
	height?: number;
	/** Reach of the glow on sides and bottom in CSS pixels. */
	spread?: number;
	/** Animation speed multiplier. */
	speed?: number;
	/** Flame detail from 0 (broad licks) to 1 (fine licks). */
	scale?: number;
	/** Amplitude of the turbulence waves shaping the flames (0 to 1). */
	turbulence?: number;
	/** Frequency multiplier of the turbulence waves (0.2 to 3). */
	turbulenceScale?: number;
	/** Brightness of the spark highlights (0 to 3). 0 disables them. */
	sparks?: number;
	/** Size multiplier for individual sparks (0.2 to 3). */
	sparkSize?: number;
	/** How many sparks fly at once (0.3 to 2.5). */
	sparkDensity?: number;
	/** How fast sparks rise and flicker (0.1 to 3). */
	sparkSpeed?: number;
	/** Strength of the molten glow hugging the edges (0 to 3). */
	rim?: number;
	/** How far the flames eat into the shape silhouette in CSS pixels. */
	melt?: number;
	/** Amount of smoke drifting off the flames (0 to 2). */
	smoke?: number;
};

type ResolvedOptions = Required<CalendarFlameOptions>;

export type CalendarFlamesInstance = {
	/** Re-measure the current day cells and rebuild the flame shapes. */
	update: () => void;
	destroy: () => void;
};

const DEFAULTS: ResolvedOptions = {
	color: [0.129, 0.451, 0.275],
	intensity: 1.05,
	height: 44,
	spread: 14,
	speed: 0.45,
	scale: 0.72,
	turbulence: 0.5,
	turbulenceScale: 0.55,
	sparks: 1.25,
	sparkSize: 0.36,
	sparkDensity: 1.05,
	sparkSpeed: 1,
	rim: 2.2,
	melt: 2.4,
	smoke: 0.85
};

type Rect = { left: number; right: number; top: number; bottom: number };
type SdfTexture = { data: Uint8Array; width: number; height: number; maxCss: number };

const VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main () {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uSdf;
uniform vec2 uResolution;
uniform float uTime;
uniform float uSdfMaxDist;
uniform vec3 uColor;
uniform float uIntensity;
uniform float uHeight;
uniform float uSpread;
uniform float uScale;
uniform float uTurbulence;
uniform float uTurbScale;
uniform float uSparks;
uniform float uSparkSize;
uniform float uSparkDensity;
uniform float uSparkSpeed;
uniform float uRim;
uniform float uMelt;
uniform float uSmoke;

#define S(a, b, t) smoothstep(a, b, t)

vec3 permute (vec3 x) {
  return mod(((x * 34.0) + 1.0) * x, 289.0);
}

float snoise (vec2 v) {
  const vec4 C = vec4(
    0.211324865405187, 0.366025403784439,
    -0.577350269189626, 0.024390243902439
  );
  vec2 i = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = permute(
    permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0)
  );
  vec3 m = max(
    0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)),
    0.0
  );
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

float fbm (vec2 p) {
  mat2 m = mat2(0.8, -0.6, 0.6, 0.8);
  float v = 0.5 * snoise(p);
  p = m * p * 2.03 + vec2(11.3, 7.1);
  v += 0.27 * snoise(p);
  p = m * p * 1.97 + vec2(3.7, 19.1);
  v += 0.15 * snoise(p);
  p = m * p * 2.01 + vec2(8.3, 2.9);
  v += 0.08 * snoise(p);
  return v * 0.5 + 0.5;
}

float fbm2 (vec2 p) {
  float v = 0.62 * snoise(p);
  v += 0.31 * snoise(mat2(0.8, -0.6, 0.6, 0.8) * p * 2.13 + vec2(5.2, 1.3));
  return v * 0.54 + 0.5;
}

vec2 turbulence (vec2 p) {
  float freq = 12.0 * clamp(uScale, 0.05, 1.0) * clamp(uTurbScale, 0.2, 3.0);
  mat2 rot = mat2(0.6, -0.8, 0.8, 0.6);
  for (float i = 0.0; i < 7.0; i++) {
    float phase = freq * (p * rot).y + 6.0 * uTime + i;
    p += uTurbulence * rot[0] * sin(phase) / freq;
    rot *= mat2(0.6, -0.8, 0.8, 0.6);
    freq *= 1.2;
  }
  return p;
}

vec3 hash3 (vec2 p) {
  vec3 q = vec3(
    dot(p, vec2(127.1, 311.7)),
    dot(p, vec2(269.5, 183.3)),
    dot(p, vec2(419.2, 371.9))
  );
  return fract(sin(q) * 43758.5453);
}

void main () {
  vec2 frag = vUv * uResolution;
  float unit = max(uHeight, 24.0);
  float spreadPx = max(uSpread, 8.0);
  float t = uTime;
  float detail = clamp(uScale, 0.05, 1.0);

  float d0 = (texture(uSdf, vUv).r - 0.5) * 2.0 * uSdfMaxDist;
  vec2 texel = 1.0 / vec2(textureSize(uSdf, 0));
  float gx = texture(uSdf, vUv + vec2(texel.x, 0.0)).r
    - texture(uSdf, vUv - vec2(texel.x, 0.0)).r;
  float gy = texture(uSdf, vUv + vec2(0.0, texel.y)).r
    - texture(uSdf, vUv - vec2(0.0, texel.y)).r;
  vec2 normal = vec2(gx, gy);
  float nLen = length(normal);
  normal = nLen > 0.0001 ? normal / nLen : vec2(0.0, 1.0);
  float wTop = smoothstep(0.15, 0.75, normal.y);

  vec2 rel = frag - uResolution * 0.5;
  float px = rel.x / unit;
  float py = rel.y / unit;

  float yA = max(d0, 0.0) / unit;
  float sway = snoise(vec2(px * 1.1, t * 0.5)) * 0.55
    + snoise(vec2(px * 2.4, t * 0.9 + 41.0)) * 0.25;
  float sx = px + yA * sway;
  float env = fbm2(vec2(sx * 1.6 * detail + 3.7, t * 0.55 - yA * 0.4));
  float env2 = fbm2(vec2(sx * 3.6 * detail, t * 0.85 + 17.0 - yA * 0.6));
  float tongue = clamp(
    0.75 * S(0.3, 0.9, env) + 0.5 * S(0.4, 0.95, env2),
    0.0,
    1.0
  );

  float meltPx = max(uMelt, 1.0);
  float perim = fbm2(rel * (1.9 / unit) * detail + vec2(0.0, t * 0.4) + 31.0);
  float biteTop = (3.0 + meltPx * 1.4) * (0.35 + 0.65 * tongue)
    + 2.0 * snoise(vec2(px * 5.0 * detail, t * 1.1 + 5.0));
  float biteSB = 3.0 + meltPx * (0.25 + 0.75 * perim);
  float front = d0 + mix(biteSB, biteTop, wTop);
  float reach = mix(
    spreadPx * 0.9,
    unit * (0.2 + 0.45 * tongue),
    wTop
  );
  float q = front / reach;

  vec2 np = vec2(px * 2.3, py * 1.25 - t * 1.85) * detail;
  np = turbulence(np);
  float n = fbm(np);

  float win = S(-0.08, 0.02, q);
  float root = exp(-abs(q) * 5.0);
  float ridge = 1.0 - abs(2.0 * n - 1.0);
  float flameH = mix(1.0, 0.5 + 0.6 * tongue, wTop);
  float g = max(q, 0.0) / flameH;
  float shred = fbm2(np * 1.9 + 63.0);
  g *= 1.0 + 0.7 * (shred - 0.5) * S(0.2, 0.8, g);
  float dens = n * 0.95 + ridge * 0.45 - 0.18
    + (1.0 - min(g, 1.0)) * 0.3
    - g * (0.9 + 0.25 * n);
  dens = clamp(dens * 2.4, 0.0, 1.0) * win;
  dens *= mix(1.0 - S(0.32, 1.05, q), 1.0 - S(0.9, 1.2, g), wTop);
  float body = dens * dens * (3.0 - 2.0 * dens);
  float emis = clamp(uIntensity, 0.0, 2.0);
  float e = body * (0.55 + 0.75 * root) * (0.45 + 0.55 * n)
    + win * root * (0.1 + 0.4 * n);
  e *= mix(0.45, 1.0, wTop) * max(emis, 0.001);

  vec3 hot = mix(uColor, vec3(1.0), 0.35);
  vec3 deep = mix(uColor, uColor * uColor, 0.5) * 0.9;
  float ramp = 1.0 - exp(-e * 2.4);
  vec3 fireCol = mix(deep, uColor, S(0.0, 0.55, ramp));
  float core = ramp * (0.45 + 0.55 * exp(-g * 2.2)) * (0.5 + 0.5 * n);
  fireCol = mix(fireCol, hot, S(0.7, 1.05, core));
  fireCol *= 0.8 + 0.4 * ramp;
  float fireA = clamp(1.0 - exp(-e * 3.4), 0.0, 1.0);

  float halo = exp(-max(front, 0.0) / (spreadPx * 1.2)) * S(0.0, 3.0, front)
    * (0.5 + 0.5 * n) * 0.3 * clamp(uRim, 0.0, 2.0) * mix(1.0, 0.45, wTop);
  vec3 glow = uColor * halo * clamp(uIntensity, 0.0, 2.0);

  if (uSparks > 0.001) {
    float sSpeed = max(uSparkSpeed, 0.05);
    float sCells = 5.0 * clamp(uSparkDensity, 0.3, 2.5);
    float sSize = clamp(uSparkSize, 0.2, 3.0);
    float gate = S(-0.05, 0.1, q) * (1.0 - S(1.3, 2.2, q)) * wTop;
    float spark = 0.0;
    for (float L = 0.0; L < 2.0; L++) {
      float speed = 1.5 * sSpeed * (0.75 + 0.5 * L);
      vec2 ps = vec2(px, py - t * speed);
      ps.x += 0.08 * snoise(vec2(py * 0.9 + L * 5.0, t * 0.5));
      float cells = sCells * (1.0 + 0.6 * L);
      vec2 cl = floor(ps * cells) + L * 19.0;
      vec2 fr = fract(ps * cells);
      vec3 rnd = hash3(cl);
      vec3 rnd2 = hash3(cl + 7.3);
      float on = step(rnd2.x, 0.42);
      float life = fract(rnd.z + t * sSpeed * (0.3 + 0.5 * rnd2.x));
      vec2 ppos = vec2(0.5) + 0.56 * (rnd.xy - 0.5);
      ppos.x += 0.14 * sin(t * (0.7 + rnd.z * 2.8) + rnd.y * 6.2832)
        + 0.1 * snoise(vec2(t * 0.6 + rnd.x * 9.0, cl.y * 0.7))
        + (life - 0.5) * 0.5 * (rnd2.y - 0.5);
      ppos.y += (life - 0.5) * 0.3 * rnd2.y;
      float tw = S(0.02, 0.2, life) * S(1.0, 0.55, life);
      tw *= 0.75 + 0.25 * sin(t * (6.0 + rnd2.z * 9.0) + rnd.x * 6.2832);
      vec2 pd = (fr - ppos) / cells * unit;
      pd.y *= 0.55 + 0.3 * rnd2.z;
      float dp = length(pd);
      float r = (0.004 + 0.014 * rnd.y * rnd.y) * unit * sSize
        * mix(1.15, 0.55, life);
      float bmask = S(0.5, 0.32, max(abs(fr.x - 0.5), abs(fr.y - 0.5)));
      float sbody = exp(-dp * dp / (r * r));
      float sbloom = exp(-dp * dp / (r * r * 6.0)) * 0.3;
      spark += (sbody + sbloom) * tw * tw * on * bmask * (1.0 - 0.35 * L);
    }
    spark *= gate * uSparks;
    fireCol += mix(uColor, vec3(1.0), 0.55) * spark * 1.6;
    fireA = clamp(fireA + spark * 0.85, 0.0, 1.0);
  }

  vec2 edgePx = min(frag, uResolution - frag);
  float fadeW = max(24.0, spreadPx * 0.75);
  float fade = S(0.0, fadeW, edgePx.x) * S(0.0, fadeW, edgePx.y);
  fireA *= fade;
  glow *= fade;
  halo *= fade;

  float wisp = S(0.45, 0.9, fbm2(np * 0.55 + vec2(0.0, 17.0)));
  float smoke = S(1.55, 1.05, g) * S(0.85, 1.15, g)
    * (1.0 - body) * wTop
    * wisp * 0.055 * clamp(uSmoke, 0.0, 2.0) * fade;
  vec3 smokeCol = mix(vec3(0.5), uColor, 0.5);

  float sA = clamp(smoke, 0.0, 1.0);
  float a = clamp(fireA + sA * (1.0 - fireA), 0.0, 1.0);
  outColor = vec4(
    fireCol * fireA + glow + smokeCol * sA * (1.0 - fireA),
    clamp(a + halo * 0.6, 0.0, 1.0)
  );
}`;

function collectFlameSegments(grid: HTMLElement): { rects: Rect[]; connectors: Rect[] } {
	const groups = new Map<string, Map<HTMLElement, Rect>>();
	for (const cell of grid.querySelectorAll<HTMLElement>('.cal-day[data-flame]')) {
		const id = cell.dataset.flame;
		const row = cell.parentElement;
		if (id === undefined || !row) continue;
		let rows = groups.get(id);
		if (!rows) {
			rows = new Map();
			groups.set(id, rows);
		}
		const rect = cell.getBoundingClientRect();
		const previous = rows.get(row);
		if (previous) {
			previous.left = Math.min(previous.left, rect.left);
			previous.right = Math.max(previous.right, rect.right);
			previous.top = Math.min(previous.top, rect.top);
			previous.bottom = Math.max(previous.bottom, rect.bottom);
		} else {
			rows.set(row, {
				left: rect.left,
				right: rect.right,
				top: rect.top,
				bottom: rect.bottom
			});
		}
	}
	const rects: Rect[] = [];
	const connectors: Rect[] = [];
	for (const rows of groups.values()) {
		const segments = [...rows.values()].sort((a, b) => a.top - b.top);
		rects.push(...segments);
		for (let index = 0; index < segments.length - 1; index++) {
			const current = segments[index];
			const next = segments[index + 1];
			const left = Math.max(current.left, next.left);
			const right = Math.min(current.right, next.right);
			if (right - left > 0.5 && next.top >= current.bottom) {
				connectors.push({ left, right, top: current.bottom, bottom: next.top });
			}
		}
	}
	return { rects, connectors };
}

function edt1d(f: Float32Array, n: number, d: Float32Array, v: Int32Array, z: Float32Array) {
	let k = 0;
	v[0] = 0;
	z[0] = -Infinity;
	z[1] = Infinity;
	for (let q = 1; q < n; q++) {
		let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
		while (s <= z[k]) {
			k--;
			s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
		}
		k++;
		v[k] = q;
		z[k] = s;
		z[k + 1] = Infinity;
	}
	k = 0;
	for (let q = 0; q < n; q++) {
		while (z[k + 1] < q) k++;
		const diff = q - v[k];
		d[q] = diff * diff + f[v[k]];
	}
}

function edt2d(field: Float32Array, width: number, height: number) {
	const maxSize = Math.max(width, height);
	const f = new Float32Array(maxSize);
	const d = new Float32Array(maxSize);
	const v = new Int32Array(maxSize);
	const z = new Float32Array(maxSize + 1);
	for (let x = 0; x < width; x++) {
		for (let y = 0; y < height; y++) f[y] = field[y * width + x];
		edt1d(f, height, d, v, z);
		for (let y = 0; y < height; y++) field[y * width + x] = d[y];
	}
	for (let y = 0; y < height; y++) {
		const offset = y * width;
		for (let x = 0; x < width; x++) f[x] = field[offset + x];
		edt1d(f, width, d, v, z);
		for (let x = 0; x < width; x++) field[offset + x] = d[x];
	}
}

function buildSdfTexture(grid: HTMLElement, outRect: DOMRect, maxCss: number): SdfTexture | null {
	const view = collectFlameSegments(grid);
	if (!view.rects.length) return null;
	const cssWidth = Math.max(1, outRect.width);
	const cssHeight = Math.max(1, outRect.height);
	const density = Math.min(1, Math.sqrt(650_000 / (cssWidth * cssHeight)));
	const width = Math.max(1, Math.round(cssWidth * density));
	const height = Math.max(1, Math.round(cssHeight * density));
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	const context = canvas.getContext('2d', { willReadFrequently: true });
	if (!context) return null;
	context.clearRect(0, 0, width, height);
	context.fillStyle = '#fff';
	const toX = (value: number) => (value - outRect.left) * density;
	const toY = (value: number) => (value - outRect.top) * density;
	const expand = 1;
	for (const rect of view.rects) {
		const x = toX(rect.left - expand);
		const y = toY(rect.top - expand);
		const w = (rect.right - rect.left + expand * 2) * density;
		const h = (rect.bottom - rect.top + expand * 2) * density;
		const radius = Math.min(11 * density, w / 2, h / 2);
		context.beginPath();
		context.roundRect(x, y, w, h, radius);
		context.fill();
	}
	for (const connector of view.connectors) {
		const overlap = 2;
		context.fillRect(
			toX(connector.left - expand),
			toY(connector.top - overlap),
			(connector.right - connector.left + expand * 2) * density,
			(connector.bottom - connector.top + overlap * 2) * density
		);
	}
	const pixels = context.getImageData(0, 0, width, height).data;
	const count = width * height;
	const mask = new Uint8Array(count);
	let any = false;
	for (let index = 0; index < count; index++) {
		const filled = pixels[index * 4 + 3] > 127 ? 1 : 0;
		mask[index] = filled;
		if (filled) any = true;
	}
	if (!any) return null;
	const INF = 1e12;
	const inside = new Float32Array(count);
	const outside = new Float32Array(count);
	for (let index = 0; index < count; index++) {
		if (mask[index]) {
			inside[index] = INF;
			outside[index] = 0;
		} else {
			inside[index] = 0;
			outside[index] = INF;
		}
	}
	edt2d(inside, width, height);
	edt2d(outside, width, height);
	const data = new Uint8Array(count * 4);
	for (let index = 0; index < count; index++) {
		const texelDistance = mask[index] ? -Math.sqrt(inside[index]) : Math.sqrt(outside[index]);
		const cssDistance = texelDistance / density;
		const normalized = Math.max(-1, Math.min(1, cssDistance / maxCss));
		const encoded = Math.round((normalized * 0.5 + 0.5) * 255);
		data[index * 4] = encoded;
		data[index * 4 + 1] = encoded;
		data[index * 4 + 2] = encoded;
		data[index * 4 + 3] = 255;
	}
	return { data, width, height, maxCss };
}

export function createCalendarFlames(
	grid: HTMLElement,
	output: HTMLCanvasElement,
	options: CalendarFlameOptions = {}
): CalendarFlamesInstance | null {
	const gl = output.getContext('webgl2', {
		alpha: true,
		depth: false,
		stencil: false,
		antialias: false,
		premultipliedAlpha: true
	});
	if (!gl || gl.isContextLost()) return null;
	const config: ResolvedOptions = { ...DEFAULTS, ...options };

	function compile(type: number, source: string): WebGLShader | null {
		const shader = gl!.createShader(type);
		if (!shader) return null;
		gl!.shaderSource(shader, source);
		gl!.compileShader(shader);
		if (!gl!.getShaderParameter(shader, gl!.COMPILE_STATUS)) {
			console.error('Calendar flame shader error:', gl!.getShaderInfoLog(shader));
			gl!.deleteShader(shader);
			return null;
		}
		return shader;
	}

	const vertexShader = compile(gl.VERTEX_SHADER, VERT);
	const fragmentShader = compile(gl.FRAGMENT_SHADER, FRAG);
	if (!vertexShader || !fragmentShader) return null;
	const program = gl.createProgram();
	if (!program) return null;
	gl.attachShader(program, vertexShader);
	gl.attachShader(program, fragmentShader);
	gl.linkProgram(program);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
		console.error('Calendar flame program error:', gl.getProgramInfoLog(program));
		return null;
	}

	const uniforms = {
		uSdf: gl.getUniformLocation(program, 'uSdf'),
		uResolution: gl.getUniformLocation(program, 'uResolution'),
		uTime: gl.getUniformLocation(program, 'uTime'),
		uSdfMaxDist: gl.getUniformLocation(program, 'uSdfMaxDist'),
		uColor: gl.getUniformLocation(program, 'uColor'),
		uIntensity: gl.getUniformLocation(program, 'uIntensity'),
		uHeight: gl.getUniformLocation(program, 'uHeight'),
		uSpread: gl.getUniformLocation(program, 'uSpread'),
		uScale: gl.getUniformLocation(program, 'uScale'),
		uTurbulence: gl.getUniformLocation(program, 'uTurbulence'),
		uTurbScale: gl.getUniformLocation(program, 'uTurbScale'),
		uSparks: gl.getUniformLocation(program, 'uSparks'),
		uSparkSize: gl.getUniformLocation(program, 'uSparkSize'),
		uSparkDensity: gl.getUniformLocation(program, 'uSparkDensity'),
		uSparkSpeed: gl.getUniformLocation(program, 'uSparkSpeed'),
		uRim: gl.getUniformLocation(program, 'uRim'),
		uMelt: gl.getUniformLocation(program, 'uMelt'),
		uSmoke: gl.getUniformLocation(program, 'uSmoke')
	};

	const quad = gl.createBuffer();
	gl.bindBuffer(gl.ARRAY_BUFFER, quad);
	gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
	const sdfTexture = gl.createTexture();
	gl.bindTexture(gl.TEXTURE_2D, sdfTexture);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
	gl.texImage2D(
		gl.TEXTURE_2D,
		0,
		gl.RGBA,
		1,
		1,
		0,
		gl.RGBA,
		gl.UNSIGNED_BYTE,
		new Uint8Array([0, 0, 0, 255])
	);

	let dpr = 1;
	let sdfMaxDist = 1;
	let hasShapes = false;
	let time = 0;
	let running = false;
	let visible = true;
	let destroyed = false;
	let raf = 0;
	let updateFrame = 0;
	let lastTime = performance.now();
	const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
	let reducedMotion = motionQuery.matches;
	let intersecting = true;

	function syncSize() {
		const rect = output.getBoundingClientRect();
		const cssWidth = Math.max(1, rect.width);
		const cssHeight = Math.max(1, rect.height);
		const requested = Math.min(window.devicePixelRatio || 1, 2) * (window.visualViewport?.scale || 1);
		dpr = Math.min(
			requested,
			8192 / Math.max(cssWidth, cssHeight),
			Math.sqrt(16_777_216 / (cssWidth * cssHeight))
		);
		const width = Math.max(1, Math.round(cssWidth * dpr));
		const height = Math.max(1, Math.round(cssHeight * dpr));
		if (output.width !== width || output.height !== height) {
			output.width = width;
			output.height = height;
		}
		gl!.viewport(0, 0, output.width, output.height);
	}

	function uploadSdf() {
		const outRect = output.getBoundingClientRect();
		if (outRect.width < 1 || outRect.height < 1) {
			hasShapes = false;
			return;
		}
		const maxCss = Math.max(64, config.height * 2.2, config.spread * 3.5);
		const texture = buildSdfTexture(grid, outRect, maxCss);
		if (!texture) {
			hasShapes = false;
			return;
		}
		gl!.pixelStorei(gl!.UNPACK_FLIP_Y_WEBGL, true);
		gl!.bindTexture(gl!.TEXTURE_2D, sdfTexture);
		gl!.texImage2D(
			gl!.TEXTURE_2D,
			0,
			gl!.RGBA,
			texture.width,
			texture.height,
			0,
			gl!.RGBA,
			gl!.UNSIGNED_BYTE,
			texture.data
		);
		gl!.pixelStorei(gl!.UNPACK_FLIP_Y_WEBGL, false);
		sdfMaxDist = texture.maxCss * dpr;
		hasShapes = true;
	}

	function render() {
		if (destroyed) return;
		gl!.viewport(0, 0, output.width, output.height);
		gl!.clearColor(0, 0, 0, 0);
		gl!.clear(gl!.COLOR_BUFFER_BIT);
		if (!hasShapes) return;
		gl!.useProgram(program);
		gl!.activeTexture(gl!.TEXTURE0);
		gl!.bindTexture(gl!.TEXTURE_2D, sdfTexture);
		if (uniforms.uSdf) gl!.uniform1i(uniforms.uSdf, 0);
		if (uniforms.uResolution) gl!.uniform2f(uniforms.uResolution, output.width, output.height);
		if (uniforms.uTime) gl!.uniform1f(uniforms.uTime, time);
		if (uniforms.uSdfMaxDist) gl!.uniform1f(uniforms.uSdfMaxDist, sdfMaxDist);
		if (uniforms.uColor) gl!.uniform3f(uniforms.uColor, config.color[0], config.color[1], config.color[2]);
		if (uniforms.uIntensity) gl!.uniform1f(uniforms.uIntensity, Math.max(config.intensity, 0));
		if (uniforms.uHeight) gl!.uniform1f(uniforms.uHeight, Math.max(config.height, 24) * dpr);
		if (uniforms.uSpread) gl!.uniform1f(uniforms.uSpread, Math.max(config.spread, 8) * dpr);
		if (uniforms.uScale) gl!.uniform1f(uniforms.uScale, Math.max(config.scale, 0.05));
		if (uniforms.uTurbulence) gl!.uniform1f(uniforms.uTurbulence, Math.max(config.turbulence, 0));
		if (uniforms.uTurbScale) gl!.uniform1f(uniforms.uTurbScale, Math.max(config.turbulenceScale, 0.2));
		if (uniforms.uSparks) gl!.uniform1f(uniforms.uSparks, Math.max(config.sparks, 0));
		if (uniforms.uSparkSize) gl!.uniform1f(uniforms.uSparkSize, Math.max(config.sparkSize, 0.2));
		if (uniforms.uSparkDensity) gl!.uniform1f(uniforms.uSparkDensity, Math.max(config.sparkDensity, 0.3));
		if (uniforms.uSparkSpeed) gl!.uniform1f(uniforms.uSparkSpeed, Math.max(config.sparkSpeed, 0.05));
		if (uniforms.uRim) gl!.uniform1f(uniforms.uRim, Math.max(config.rim, 0));
		if (uniforms.uMelt) gl!.uniform1f(uniforms.uMelt, Math.max(config.melt, 0) * dpr);
		if (uniforms.uSmoke) gl!.uniform1f(uniforms.uSmoke, Math.max(config.smoke, 0));
		gl!.bindBuffer(gl!.ARRAY_BUFFER, quad);
		gl!.enableVertexAttribArray(0);
		gl!.vertexAttribPointer(0, 2, gl!.FLOAT, false, 0, 0);
		gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);
	}

	function frame(now: number) {
		if (destroyed) return;
		if (!visible || !hasShapes) {
			running = false;
			return;
		}
		const delta = Math.min((now - lastTime) / 1000, 1 / 30);
		lastTime = now;
		if (!reducedMotion) time += delta * config.speed;
		render();
		raf = requestAnimationFrame(frame);
	}

	function stop() {
		running = false;
		cancelAnimationFrame(raf);
		raf = 0;
	}

	function start() {
		if (destroyed || running || !visible || !hasShapes) return;
		if (reducedMotion) {
			render();
			return;
		}
		running = true;
		lastTime = performance.now();
		raf = requestAnimationFrame(frame);
	}

	function syncVisibility() {
		visible = intersecting && document.visibilityState !== 'hidden';
		if (visible) start();
		else stop();
	}

	function update() {
		if (destroyed) return;
		syncSize();
		uploadSdf();
		render();
		if (hasShapes) start();
	}

	function scheduleUpdate() {
		if (destroyed || updateFrame) return;
		updateFrame = requestAnimationFrame(() => {
			updateFrame = 0;
			update();
		});
	}

	function onVisibilityChange() {
		syncVisibility();
	}
	function onMotionChange() {
		reducedMotion = motionQuery.matches;
		if (reducedMotion) stop();
		syncVisibility();
	}
	function onContextLost(event: Event) {
		event.preventDefault();
	}
	const resizeObserver = new ResizeObserver(scheduleUpdate);
	resizeObserver.observe(grid);
	resizeObserver.observe(output);

	const intersection = new IntersectionObserver((entries) => {
		intersecting = entries[entries.length - 1]?.isIntersecting ?? true;
		syncVisibility();
	});
	intersection.observe(output);
	document.addEventListener('visibilitychange', onVisibilityChange);
	output.addEventListener('webglcontextlost', onContextLost);
	motionQuery.addEventListener('change', onMotionChange);

	update();

	return {
		update,
		destroy() {
			destroyed = true;
			stop();
			cancelAnimationFrame(updateFrame);
			resizeObserver.disconnect();
			intersection.disconnect();
			document.removeEventListener('visibilitychange', onVisibilityChange);
			output.removeEventListener('webglcontextlost', onContextLost);
			motionQuery.removeEventListener('change', onMotionChange);
			gl.deleteTexture(sdfTexture);
			gl.deleteProgram(program);
			gl.deleteShader(vertexShader);
			gl.deleteShader(fragmentShader);
			gl.deleteBuffer(quad);
		}
	};
}
