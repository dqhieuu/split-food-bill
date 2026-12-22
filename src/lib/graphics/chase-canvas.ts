import type { FinishId } from '$lib/domain/check-in';
import type { RankId } from '$lib/domain/gacha';

export const RANK_ACCENTS: Record<RankId, string> = {
	C: '#8fb0ff',
	U: '#4fd6cb',
	R: '#d7dde8',
	SR: '#ffd23f',
	SSR: '#ff9fe0',
	UR: '#ff4d5e'
};

/** Smoke, speed lines and the colour explosion of the dog chase, on one 2D canvas. */
type Particle = {
	x: number;
	y: number;
	vx: number;
	vy: number;
	life: number;
	age: number;
	size: number;
	color: string;
	shape: 'puff' | 'drop' | 'star' | 'comet';
	spin: number;
};
type Ring = { x: number; y: number; age: number; color: string; delay: number };

const RAINBOW = ['#ff5a5a', '#ff9f43', '#ffe066', '#7be08a', '#55c7f0', '#9a7bf0', '#ff7ac3'];
const PALETTES: Record<FinishId, string[]> = {
	plain: ['#ffffff', '#17120f'],
	color: RAINBOW,
	foil: ['#ffffff', '#d3f4ff', '#ffd9ef', '#e4d6ff', '#fff6bf', '#c8ffe4'],
	prism: ['#fff3b0', '#ffd23f', '#ffffff', ...RAINBOW]
};
const GOLD = ['#f3dc9a', '#e8a63a', '#8a4b1c'];
const MAX_PIXEL_RATIO = 2;

export type ChaseCanvas = {
	setSpeed: (speed: number) => void;
	smoke: (x: number, y: number, amount: number, color?: string) => void;
	/** `accent` is the rank colour, `legendary` adds golden rays, `comets` is one streak per card of a big catch. */
	burst: (
		x: number,
		y: number,
		look: { finish: FinishId; accent: string; legendary: boolean; comets: FinishId[]; scale?: number }
	) => void;
	destroy: () => void;
};

export function createChaseCanvas(canvas: HTMLCanvasElement): ChaseCanvas {
	const context = canvas.getContext('2d');
	let particles: Particle[] = [];
	let rings: Ring[] = [];
	let rays: { x: number; y: number; age: number; colors: string[]; life: number } | null = null;
	let speed = 0;
	let offset = 0;
	let last = performance.now();
	let frame = 0;
	let width = 0;
	let height = 0;
	const lanes = Array.from({ length: 26 }, () => ({
		y: Math.random(),
		x: Math.random(),
		length: 0.1 + Math.random() * 0.3,
		pace: 0.5 + Math.random()
	}));

	function resize() {
		const ratio = Math.min(MAX_PIXEL_RATIO, devicePixelRatio || 1);
		width = canvas.clientWidth;
		height = canvas.clientHeight;
		canvas.width = width * ratio;
		canvas.height = height * ratio;
		context?.setTransform(ratio, 0, 0, ratio, 0, 0);
	}
	const observer = new ResizeObserver(resize);
	observer.observe(canvas);
	resize();

	const pick = (colors: string[]) => colors[Math.floor(Math.random() * colors.length)];

	function drawStar(c: CanvasRenderingContext2D, r: number) {
		c.beginPath();
		for (let i = 0; i < 8; i++) {
			const d = i % 2 ? r * 0.22 : r;
			c.lineTo(Math.cos((i * Math.PI) / 4) * d, Math.sin((i * Math.PI) / 4) * d);
		}
		c.fill();
	}

	function drawRays(c: CanvasRenderingContext2D, seconds: number) {
		if (!rays) return;
		rays.age += seconds;
		const t = rays.age / rays.life;
		if (t >= 1) {
			rays = null;
			return;
		}
		const reach = Math.hypot(width, height) * Math.min(1, t * 6);
		const count = 28;
		c.globalAlpha = 0.85 * (1 - t) ** 0.6;
		for (let i = 0; i < count; i++) {
			const a = ((i + rays.age * 0.8) / count) * Math.PI * 2;
			c.fillStyle = rays.colors[i % rays.colors.length];
			c.beginPath();
			c.moveTo(rays.x, rays.y);
			c.lineTo(rays.x + Math.cos(a) * reach, rays.y + Math.sin(a) * reach);
			c.lineTo(rays.x + Math.cos(a + 0.11) * reach, rays.y + Math.sin(a + 0.11) * reach);
			c.fill();
		}
		c.globalAlpha = 1;
	}

	function drawLanes(c: CanvasRenderingContext2D, seconds: number) {
		offset += speed * seconds * 2.6;
		if (speed < 0.05) return;
		c.strokeStyle = '#fff4dc';
		c.lineCap = 'round';
		for (const lane of lanes) {
			const x = (1 + ((lane.x - offset * lane.pace) % 1)) % 1;
			c.globalAlpha = Math.min(0.7, speed * 0.5);
			c.lineWidth = 1 + lane.pace * 2;
			c.beginPath();
			c.moveTo(x * width * 1.4 - width * 0.2, lane.y * height);
			c.lineTo((x + lane.length * speed) * width * 1.4 - width * 0.2, lane.y * height);
			c.stroke();
		}
		c.globalAlpha = 1;
	}

	function drawParticle(c: CanvasRenderingContext2D, p: Particle, seconds: number) {
		const drag = p.shape === 'puff' ? 0.985 : 0.97;
		p.age += seconds;
		p.x += p.vx * seconds;
		p.y += p.vy * seconds;
		p.vx *= drag;
		p.vy = p.vy * drag + (p.shape === 'puff' ? -30 : p.shape === 'comet' ? 0 : 520) * seconds;
		const t = p.age / p.life;
		c.save();
		c.fillStyle = p.color;
		c.strokeStyle = p.color;
		c.globalAlpha = p.shape === 'puff' ? 0.5 * (1 - t) : Math.min(1, (1 - t) * 2.2);
		c.translate(p.x, p.y);
		if (p.shape === 'puff') {
			c.beginPath();
			c.arc(0, 0, p.size * (0.5 + t * 1.6), 0, Math.PI * 2);
			c.fill();
		} else if (p.shape === 'comet') {
			c.lineWidth = p.size;
			c.lineCap = 'round';
			c.beginPath();
			c.moveTo(0, 0);
			c.lineTo(-p.vx * 0.09, -p.vy * 0.09);
			c.stroke();
			drawStar(c, p.size * 2.6);
		} else {
			c.rotate(p.spin * p.age);
			if (p.shape === 'star') drawStar(c, p.size * (1 - t * 0.5));
			else {
				c.beginPath();
				c.ellipse(0, 0, p.size, p.size * 0.6, 0, 0, Math.PI * 2);
				c.fill();
			}
		}
		c.restore();
	}

	function loop(now: number) {
		frame = requestAnimationFrame(loop);
		const seconds = Math.min(0.05, (now - last) / 1000);
		last = now;
		if (!context) return;
		context.clearRect(0, 0, width, height);
		drawLanes(context, seconds);
		drawRays(context, seconds);
		rings = rings.filter((ring) => ring.age < 0.9);
		for (const ring of rings) {
			ring.delay -= seconds;
			if (ring.delay > 0) continue;
			ring.age += seconds;
			const t = ring.age / 0.9;
			context.globalAlpha = 1 - t;
			context.strokeStyle = ring.color;
			context.lineWidth = 26 * (1 - t) + 2;
			context.beginPath();
			context.arc(ring.x, ring.y, t ** 0.5 * Math.max(width, height) * 0.7, 0, Math.PI * 2);
			context.stroke();
		}
		context.globalAlpha = 1;
		particles = particles.filter((particle) => particle.age < particle.life);
		for (const particle of particles) drawParticle(context, particle, seconds);
	}
	frame = requestAnimationFrame(loop);

	return {
		setSpeed: (value) => (speed = value),
		smoke(x, y, amount, color = '#fff1dc') {
			for (let i = 0; i < amount; i++)
				particles.push({
					x,
					y,
					vx: -80 - Math.random() * 260,
					vy: -20 - Math.random() * 90,
					life: 0.5 + Math.random() * 0.7,
					age: 0,
					size: 8 + Math.random() * 20,
					color,
					shape: 'puff',
					spin: 0
				});
		},
		burst(x, y, { finish, accent, legendary, comets, scale = 1 }) {
			const colors = finish === 'plain' ? [accent, accent, ...PALETTES.plain] : PALETTES[finish];
			const amount =
				({ plain: 90, color: 200, foil: 190, prism: 300 }[finish] + (legendary ? 110 : 0)) * scale;
			const force = Math.max(width, height) * (finish === 'plain' ? 0.7 : 1.15);
			const starry = finish === 'foil' || finish === 'prism';
			for (let i = 0; i < amount; i++) {
				const angle = Math.random() * Math.PI * 2;
				const push = force * (0.15 + Math.random() ** 1.6);
				particles.push({
					x,
					y,
					vx: Math.cos(angle) * push,
					vy: Math.sin(angle) * push - force * 0.18,
					life: 0.9 + Math.random() * 1.1,
					age: 0,
					size: 4 + Math.random() * (starry ? 15 : 11),
					color: pick(colors),
					shape: starry && i % 3 ? 'star' : 'drop',
					spin: (Math.random() - 0.5) * 12
				});
			}
			const rounds = { plain: 1, color: 2, foil: 2, prism: 4 }[finish];
			rings = Array.from({ length: rounds }, (_, i) => ({
				x,
				y,
				age: 0,
				color: finish === 'plain' ? accent : colors[i % colors.length],
				delay: i * 0.16
			}));
			if (finish !== 'plain' || legendary)
				rays = {
					x,
					y,
					age: 0,
					colors: finish === 'plain' ? GOLD : legendary ? [...colors, ...GOLD] : colors,
					life: finish === 'prism' || legendary ? 2.2 : 1.4
				};
			comets.forEach((comet, i) => {
				const angle = -Math.PI * (0.08 + (0.84 * i) / Math.max(1, comets.length - 1));
				const pace = Math.min(width, height) * (comet === 'plain' ? 1.1 : 1.5);
				particles.push({
					x,
					y,
					vx: Math.cos(angle) * pace,
					vy: Math.sin(angle) * pace,
					life: 1.5,
					age: 0,
					size: comet === 'plain' ? 4 : 8,
					color: comet === 'plain' ? '#ffffff' : pick(PALETTES[comet].slice(1)),
					shape: 'comet',
					spin: 0
				});
			});
		},
		destroy() {
			cancelAnimationFrame(frame);
			observer.disconnect();
		}
	};
}
