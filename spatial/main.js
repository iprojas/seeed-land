import { THREE } from '../DepthScrollEffects-main/js/scene.js';
import { reducedMotion, smooth, mod } from '../DepthScrollEffects-main/js/utils.js';
import { createSpring } from '../DepthScrollEffects-main/js/spring.js';
import { createPanel } from '../DepthScrollEffects-main/js/panel.js';
import { settings as S, groups } from './settings.js';
import { createStage, Enfilade } from './gallery.js';
import { catalogue } from './seed/catalogue.js';
import { initialize, restore, stateOf } from './frames.js';
import * as viewer from './viewer.js';
import * as intro from './intro.js';

const canvas = document.querySelector('#rooms'),
	guide = document.querySelector('#guide');
const data = await (await fetch('../public/production/GEN/Videos/manifest.json')).json();
const painters = new Map(
	catalogue(data)
		.filter((c) => c.provenance.collection === 'pintores-img')
		.map((c) => [c.id, c]),
);
const order = await (await fetch('./noise-order.json')).json();
const clips = order.map((id) => painters.get(id)).filter(Boolean);
for (const [id, c] of painters) if (!order.includes(id)) clips.push(c);
createPanel(S, groups, (key, value) => (S[key] = value));
const panel = document.querySelector('.panel');
const toggle = panel.querySelector('.panel__toggle');
panel.setAttribute('data-lenis-prevent', '');
window.addEventListener('keydown', (e) => {
	if (
		document.body.dataset.phase === 'gallery' &&
		e.code === 'KeyE' &&
		!e.ctrlKey &&
		!e.metaKey &&
		!e.altKey &&
		!e.repeat
	)
		toggle.click();
});
const images = clips.map((c) => ({ src: '../src/gallery/previews/' + c.id + '.jpg' }));
const seeds = clips.map((c) => String(c.provenance.seed));
initialize(clips);
const missing = new Map();
const frames = new Map();
const stage = await createStage(canvas, images, seeds, frames);
await Promise.all(
	seeds.map(async (seed, i) => {
		const still = await restore(clips[i]);
		if (still) stage.setFrame(seed, still);
		else if (stateOf(clips[i])?.position) missing.set(i, stateOf(clips[i]));
	}),
);
const rooms = new Enfilade(clips.length, stage, S);
await stage.compile();
const camera = stage.camera,
	ray = new THREE.Raycaster();
const meshes = rooms.pieces.map((p) => p.mesh);
const lenis = new Lenis({ infinite: true, syncTouch: true });
const walk = { progress: 0 },
	glide = createSpring(walk, { lag: S.smooth });
const follow = createSpring(rooms.pointer, { lag: 1, restDelta: 0.0001 });
let last = lenis.targetScroll,
	goal = 0,
	phase = 'arrival',
	reading = false;
let selected,
	home,
	down,
	travelTime = 0;
function setPhase(value) {
	document.body.dataset.phase = phase = value;
}
function pick(x, y) {
	if (reading || phase !== 'gallery') return;
	ray.setFromCamera({ x: (2 * x) / innerWidth - 1, y: 1 - (2 * y) / innerHeight }, camera);
	const hit = ray
		.intersectObjects(
			meshes.filter((m) => m.visible),
			false,
		)
		.find((h) => h.distance >= camera.near);
	const item = hit && rooms.pieces.find((p) => p.mesh === hit.object);
	return item?.crop ? item : undefined;
}
function remember() {
	home = {
		position: camera.position.clone(),
		rotation: camera.rotation.y,
		frustum: { ...camera.frustum },
		edge: viewer.edge(),
	};
}
// Interpolate the lens shift back to zero. Keep a side-wall approach inside
// even narrow rooms by shortening the focal length with the viewing distance.
const ease = gsap.parseEase('power2.inOut');
function frame() {
	// Finish the projection before blending, even for a distant picture seen through several doors.
	const t = ease(Math.min(1, travelTime / S.alignAt));
	const m = selected.mesh;
	const limit = m.rotation.y ? 0.45 * rooms.room.width : rooms.perspective;
	const distance = THREE.MathUtils.clamp(
		(rooms.perspective * m.scale.x) / home.edge,
		camera.near * 1.5,
		limit,
	);
	const focal = (distance * home.edge) / m.scale.x;
	const end = new THREE.Vector3(0, 0, distance).applyQuaternion(m.quaternion).add(m.position);
	camera.position.lerpVectors(home.position, end, t);
	viewer.space(0, t);
	// A constant yaw tween can lose a side picture off screen halfway through.
	const bearing = (p) => Math.atan2(p.x - m.position.x, p.z - m.position.z);
	camera.rotation.y =
		t === 0 ? home.rotation : bearing(camera.position) + (home.rotation - bearing(home.position)) * (1 - t);
	const k = camera.near / focal / 2;
	const bounds = {
		left: -innerWidth * k,
		right: innerWidth * k,
		top: innerHeight * k,
		bottom: -innerHeight * k,
	};
	for (const key in bounds) camera.frustum[key] = home.frustum[key] * (1 - t) + bounds[key] * t;
	camera.updateProjectionMatrix();
	selected.focus.value = smooth(0.28, 0.99, t);
	stage.render();
	viewer.blend(smooth(S.alignAt, 1, travelTime));
}
function travel(target, finish) {
	const state = { value: travelTime };
	gsap.to(state, {
		value: target,
		duration: reducedMotion.matches
			? 0
			: (target ? S.approach : S.returnTime) * Math.abs(target - travelTime),
		ease: 'none',
		onUpdate() {
			travelTime = state.value;
			frame();
		},
		onComplete: finish,
		overwrite: true,
	});
	return state;
}
// Regenerate missing stills only when a wall carrying them comes into view.
function updateFrame(index, still) {
	const seed = seeds[index];
	missing.delete(index);
	if (frames.get(seed)?.image === still) return;

	stage.setFrame(seed, still);
	for (const piece of rooms.pieces) {
		if (piece.crop && seeds[piece.index] === seed) piece.bind(piece.index);
	}
	stage.render();
}
let repairing = false;
const frustum = new THREE.Frustum(),
	projection = new THREE.Matrix4();
function repairVisible() {
	if (!missing.size || repairing || document.hidden) return;
	frustum.setFromProjectionMatrix(
		projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
		camera.coordinateSystem,
	);
	for (const piece of rooms.pieces) {
		if (
			!piece.crop ||
			!piece.mesh.visible ||
			!missing.has(piece.index) ||
			!frustum.intersectsObject(piece.mesh)
		)
			continue;
		const index = piece.index,
			record = missing.get(index);
		repairing = true;
		viewer
			.regenerate(clips[index], stage.images[index], record)
			.then((image) => {
				if (image && phase === 'gallery' && stateOf(clips[index]) === record) updateFrame(index, image);
				else if (phase === 'gallery') missing.delete(index);
			})
			.finally(() => (repairing = false));
		break;
	}
}
let tween;
function enter(item) {
	if (!item || phase !== 'gallery' || reading) return;
	selected = item;
	rooms.anchor = { cell: item.cell, n: item.n, index: item.index, item };
	if (toggle.getAttribute('aria-expanded') === 'true') toggle.click();
	setPhase('approach');
	canvas.style.cursor = '';
	glide.jump({ progress: (goal = walk.progress) });
	follow.jump({ ...rooms.pointer });
	lenis.stop();
	const index = item.index;
	viewer.prepare(clips[index], stage.images[index], frames.get(seeds[index])?.image, (still) =>
		updateFrame(index, still),
	);
	remember();
	tween = travel(1, () => {
		setPhase('focus');
		viewer.focus();
	});
}
function back(encounter) {
	setPhase('return');
	travel(0, () => {
		viewer.dispose();
		rooms.anchor = null;
		selected = null;
		lenis.start();
		last = lenis.targetScroll;
		if (encounter && !intro.started()) {
			guide.textContent = 'Scroll to continue';
			guide.hidden = false;
			intro.begin(walk.progress);
			reading = intro.reading(walk.progress);
		}
		setPhase('gallery');
	});
}
function leave() {
	if (phase === 'approach') {
		gsap.killTweensOf(tween);
		back(false);
	} else if (phase === 'focus') {
		setPhase('restoring');
		viewer.leave();
	}
}
document.querySelector('#art').addEventListener('keydown', (e) => {
	if (e.code === 'Enter' || e.code === 'Space') {
		e.preventDefault();
		if (!e.repeat) leave();
	}
});
document.querySelector('#sound').addEventListener('click', leave);
// Use a fresh press so the tap selecting a picture cannot also dismiss it.
window.addEventListener(
	'pointerdown',
	(e) => {
		if (!e.isPrimary || e.button || e.target.closest('#sound')) return;
		if (phase === 'focus' || phase === 'approach') leave();
	},
	true,
);
window.addEventListener(
	'wheel',
	(e) => {
		if (phase === 'gallery' || e.ctrlKey) return;
		e.preventDefault();
		if (e.deltaY || e.deltaX) leave();
	},
	{ passive: false, capture: true },
);
let swipe;
window.addEventListener(
	'touchstart',
	(e) => {
		swipe = phase !== 'gallery' && e.touches.length === 1 ? e.touches[0].clientY : null;
	},
	{ passive: true },
);
window.addEventListener(
	'touchmove',
	(e) => {
		if (swipe !== null && e.touches.length === 1 && Math.abs(e.touches[0].clientY - swipe) > 20) {
			swipe = null;
			leave();
		}
	},
	{ passive: true },
);
canvas.onpointerdown = (e) => {
	if (e.isPrimary && !e.button)
		down = { x: e.clientX, y: e.clientY, id: e.pointerId, item: pick(e.clientX, e.clientY) };
};
canvas.onpointercancel = () => (down = null);
canvas.onpointermove = (e) => {
	if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > S.tapSlop) down = null;
	if (phase !== 'gallery' || e.pointerType === 'touch') return;
	canvas.style.cursor = pick(e.clientX, e.clientY) ? 'pointer' : '';
	if (!down && !reducedMotion.matches)
		follow.to({ x: (2 * e.clientX) / innerWidth - 1, y: (2 * e.clientY) / innerHeight - 1 });
};
canvas.onpointerup = (e) => {
	if (
		down?.id === e.pointerId &&
		Math.hypot(e.clientX - down.x, e.clientY - down.y) <= S.tapSlop &&
		down.item === pick(e.clientX, e.clientY)
	)
		enter(down.item);
	down = null;
};
window.addEventListener('keydown', (e) => {
	if (phase !== 'gallery' && ['Escape', 'ArrowDown', 'ArrowUp', 'PageDown', 'PageUp'].includes(e.code)) {
		e.preventDefault();
		leave();
		return;
	}
	if (phase !== 'gallery') return;

	if (panel.contains(e.target)) return;
	if (e.code === 'Enter' && !e.repeat) {
		for (const item of rooms.pieces) {
			if (!item.crop || !item.mesh.visible) continue;
			const p = item.mesh.position.clone().project(camera);
			if (
				Math.abs(p.x) < 1 &&
				Math.abs(p.y) < 1 &&
				pick(((1 + p.x) * innerWidth) / 2, ((1 - p.y) * innerHeight) / 2) === item
			) {
				enter(item);
				break;
			}
		}
	}
	const delta = { ArrowDown: 0.2, ArrowUp: -0.2, PageDown: 0.5, PageUp: -0.5, Space: 0.5 }[e.code];
	if (delta) {
		e.preventDefault();
		glide.to({ progress: (goal += delta) });
	}
});
window.addEventListener('resize', () => {
	rooms.resize();
	rooms.render(walk.progress + arrival.offset, phase === 'arrival');
	last = lenis.targetScroll;
	if (selected) {
		selected.focus.value = 0;
		selected = rooms.anchor.item;
		remember();
		frame();
	}
});
// Retreat from one room ahead with the Variation 09 easing curve.
// Keep the offset independent of Lenis and the saved gallery position.
const arrival = { offset: reducedMotion.matches ? 0 : S.arrival.from };
function arrived() {
	arrival.offset = 0;
	rooms.render(walk.progress);
	lenis.start();
	last = lenis.targetScroll;
	setPhase('gallery');
}
if (arrival.offset) {
	lenis.stop();
	rooms.render(arrival.offset, true);
	gsap.ticker.lagSmoothing(0);
	const skip = () => opening.progress(1);
	const opening = gsap.to(arrival, {
		paused: true,
		offset: 0,
		duration: S.arrival.duration,
		ease: S.arrival.ease,
		onUpdate: () => rooms.render(arrival.offset, true),
		onComplete() {
			reducedMotion.removeEventListener('change', skip);
			arrived();
		},
	});
	reducedMotion.addEventListener('change', skip);
	// Start on a fresh ticker timestamp so initial rendering cannot consume
	// part of the nine-second tween.
	gsap.ticker.add(() => {
		if (phase === 'arrival') opening.play();
	}, true);
} else arrived();

gsap.ticker.add((time, elapsed) => {
	if (phase === 'gallery') {
		lenis.raf(time * 1000);
		const loop = document.documentElement.scrollHeight - innerHeight;
		const delta = mod(lenis.targetScroll - last + loop / 2, loop) - loop / 2;
		last = lenis.targetScroll;
		if (delta) glide.to({ progress: (goal += delta / S.distance) });
		rooms.render(walk.progress);
		// With reduced motion the spring jumps, so measure the distance moved directly.
		const velocity = reducedMotion.matches
			? (delta * 1000) / (S.distance * Math.max(1, elapsed))
			: glide.getVelocity('progress');
		viewer.space(velocity, 0);
		repairVisible();
		const visible = intro.reading(walk.progress);
		if (visible && !reading) canvas.style.cursor = '';
		reading = visible;
		if (intro.started()) guide.hidden = true;
	} else if (phase === 'focus' || phase === 'restoring') {
		if (viewer.draw()) back(true);
		else if (phase === 'focus' && viewer.holdFinished()) leave();
	}
});
