import { AudioEngine } from './seed/audio.js';
import { mountCaption } from './seed/editorial.js';
import { settings } from './settings.js';
import {
	cache,
	composite,
	loadFrame,
	opacity,
	rateFor,
	removeCached,
	save,
	seedOf,
	stateOf,
} from './frames.js';

const root = document.querySelector('main');
const art = root.querySelector('#art'),
	video = art.querySelector('video'),
	base = art.querySelector('canvas');
const hint = root.querySelector('#hint'),
	sound = root.querySelector('#sound');
const engine = { state: 'IDLE', active: false, coverage: 0, progress: 0 };
const audio = new AudioEngine(engine);
export function space(velocity, proximity) {
	audio.space(velocity, proximity);
}
let visit, repair;
function label() {
	sound.setAttribute('aria-pressed', String(audio.muted));
	sound.setAttribute('aria-label', audio.muted ? 'Enable sound' : 'Mute sound');
}
sound.onclick = () => {
	audio.toggle();
	label();
};
function state(value) {
	root.dataset.state = engine.state = value;
	engine.active = value === 'FORMING';
	audio.update(true);
}
function paint(image) {
	base.width = image.naturalWidth || image.width;
	base.height = image.naturalHeight || image.height;
	base.getContext('2d').drawImage(image, 0, 0);
	video.style.opacity = 0;
}
function release() {
	video.pause();
	video.removeAttribute('src');
	video.load();
}
// Foreground and cache repair share the same decoder. A selection owns it immediately.
function seek(clip, time, signal) {
	return new Promise((resolve, reject) => {
		const events = new AbortController();
		const finish = (error) => {
			events.abort();
			clearTimeout(timer);
			signal.removeEventListener('abort', cancel);
			error ? reject(error) : resolve();
		};
		const cancel = () => finish(new DOMException('Cancelled', 'AbortError'));
		const timer = setTimeout(() => finish(new Error('Media timeout')), 30000);
		signal.addEventListener('abort', cancel, { once: true });
		const on = (type, fn) => video.addEventListener(type, fn, { signal: events.signal });
		on('error', () => finish(video.error));
		on('loadedmetadata', () => {
			if (time > 0) video.currentTime = time;
		});
		on('loadeddata', () => {
			if (!time) finish();
		});
		on('seeked', () => {
			if (Math.abs(video.currentTime - time) > 0.05) finish(new Error('Seek failed'));
			else finish();
		});
		video.src = '../public/production' + clip.sources[0].src;
	});
}
export async function regenerate(clip, noise, record) {
	if (visit || repair) return;
	const job = (repair = new AbortController());
	try {
		const time = record.completed ? clip.duration - 1 / 60 : record.position;
		await seek(clip, time, job.signal);
		if (repair !== job || stateOf(clip) !== record) return;
		const image = composite(noise, video, time, record.completed);
		if (!record.completed) cache(record, image);
		return image;
	} catch (error) {
		if (!job.signal.aborted) console.warn('Frame recovery failed', error);
	} finally {
		if (repair === job) {
			release();
			repair = null;
		}
	}
}
function sample(time) {
	engine.progress = Math.min(1, time / visit.clip.duration);
	engine.coverage = opacity(time, visit.clip.duration);
	visit.darkness = (engine.progress * settings.darkness) / 100;
}
function fail(v) {
	if (visit !== v || v.leaving || v.controller.signal.aborted) return;
	video.pause();
	state('ERROR');
	hint.textContent = 'Playback unavailable';
}
function start(v) {
	if (visit !== v || !v.locked || !v.ready || v.leaving || document.hidden) return;
	if (v.record?.completed) {
		finish(v);
		return;
	}
	video.playbackRate = v.rate;
	video.play().catch((error) => {
		if (error.name !== 'AbortError') fail(v);
	});
}
video.onplaying = () => {
	const v = visit;
	if (!v?.locked || v.leaving || !v.ready || engine.state !== 'PREPARING') return;
	if (!v.record) v.record = save(v.clip, 0);
	paint(v.noise);
	sample(video.currentTime);
	video.style.opacity = engine.coverage;
	audio.inactive = false;
	audio.enable(true);
	state('FORMING');
};
function finish(v) {
	const image = v.final || composite(v.noise, video, video.duration, true);
	paint(image);
	if (!v.record?.completed) {
		save(v.clip, v.clip.duration, true);
		removeCached(seedOf(v.clip));
	}
	v.update(image);
	if (video.hasAttribute('src')) release();
	sample(v.clip.duration);
	v.details();
	state('COMPLETE');
	v.holdUntil = performance.now() + settings.finalHoldMs;
}
video.onended = () => {
	if (visit && !visit.leaving && engine.active) finish(visit);
};
video.addEventListener('error', () => {
	if (visit && engine.active && !visit.leaving) fail(visit);
});

function checkpoint(snapshot = false) {
	const v = visit;
	if (!v || !engine.active || video.seeking || video.readyState < 2 || !video.currentTime) return;
	const position = video.currentTime;
	v.record = save(v.clip, position);
	if (!snapshot) return;
	const image = composite(v.noise, video, position);
	cache(v.record, image);
	return image;
}
function suspend() {
	audio.inactive = true;
	audio.update(true);
	if (!visit || visit.leaving) return;
	video.pause();
	checkpoint(true);
}
function resume() {
	if (document.hidden) return;
	audio.inactive = false;
	audio.update(true);
	if (visit && !visit.leaving && engine.state !== 'COMPLETE') start(visit);
}
document.addEventListener('visibilitychange', () => (document.hidden ? suspend() : resume()));
window.addEventListener('pagehide', suspend);
window.addEventListener('pageshow', (e) => {
	if (e.persisted) resume();
});

export function prepare(clip, noise, cached, update) {
	if (repair) {
		repair.abort();
		repair = null;
		release();
	}
	const record = stateOf(clip);
	const v = (visit = {
		clip,
		noise,
		record,
		update,
		rate: rateFor(clip),
		controller: new AbortController(),
		details: mountCaption(root.querySelector('figcaption'), clip),
		holdUntil: Infinity,
		locked: false,
		ready: false,
		leaving: false,
		darkness: 0,
	});
	root.hidden = false;
	root.inert = true;
	root.style.opacity = 0;
	hint.textContent = '';
	audio.enable();
	label();
	paint(cached || noise);
	sample(record?.position || 0);
	state('PREPARING');
	draw();
	if (record?.completed && cached) {
		v.final = cached;
		v.ready = true;
		return;
	}
	const time = record?.completed ? clip.duration - 1 / 60 : record?.position || 0;
	seek(clip, time, v.controller.signal)
		.then(() => {
			if (visit !== v || v.leaving) return;
			v.ready = true;
			if (time && !cached) paint(composite(noise, video, time, record.completed));
			start(v);
		})
		.catch(() => fail(v));
}
export const edge = () => art.getBoundingClientRect().width;
export function blend(t) {
	root.style.opacity = t;
}
export function focus() {
	root.inert = false;
	art.focus({ preventScroll: true });
	visit.locked = true;
	start(visit);
}
export function leave() {
	const v = visit;
	video.pause();
	v.controller.abort();
	v.leaving = true;
	root.inert = true;
	if (engine.active) {
		const image = checkpoint(true);
		if (image) {
			paint(image);
			v.update(image);
		}
		audio.fragment();
	}
	state('RETURNING');
	v.exitStart = performance.now();
}
export function draw() {
	const v = visit;
	if (engine.active) {
		const time = video.currentTime;
		sample(time);
		video.style.opacity = engine.coverage;
		if (time - v.record.position >= settings.checkpointSeconds) checkpoint();
		if (!v.requested && v.clip.duration - time <= 2) {
			v.requested = true;
			loadFrame(v.clip).then((image) => {
				if (visit === v) v.final = image;
			});
		}
	}
	audio.update();
	const exit = v.leaving && v.darkness ? Math.min(1, (performance.now() - v.exitStart) / 700) : 1;
	root.style.setProperty('--veil', v.leaving ? v.darkness * (1 - exit * exit * (3 - 2 * exit)) : v.darkness);
	return v.leaving && exit === 1;
}
export const holdFinished = () => !visit.leaving && performance.now() >= visit.holdUntil;
export function dispose() {
	visit.controller.abort();
	visit = undefined;
	if (video.hasAttribute('src')) release();
	base.width = base.height = 1;
	root.hidden = true;
	state('IDLE');
}
