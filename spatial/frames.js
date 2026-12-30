import { settings } from './settings.js';

const prefix = 'spatial.work.';
const records = new Map();
export const seedOf = (clip) => String(clip.provenance.seed);
export const stateOf = (clip) => records.get(seedOf(clip));
export const opacity = (time, duration) => Math.min(1, time / Math.min(duration, settings.blendSeconds));

export function save(clip, position, completed = false) {
	const seed = seedOf(clip);
	const record = {
		seed,
		position,
		completed,
		frame: completed ? clip.finalFrame : seed,
		updatedAt: Date.now(),
	};
	records.set(seed, record);
	try {
		localStorage.setItem(prefix + seed, JSON.stringify(record));
	} catch {
		/* Memory only. */
	}
	return record;
}

// The keys themselves are the distinct encountered seeds. Never save a room or slot.
export function initialize(clips) {
	for (const clip of clips) {
		const seed = seedOf(clip);
		try {
			const r = JSON.parse(localStorage.getItem(prefix + seed));
			if (r?.seed === seed && Number.isFinite(r.position) && r.position >= 0 && r.position <= clip.duration)
				records.set(seed, r);
			else if (sessionStorage.getItem('spatial.final.' + seed)) save(clip, clip.duration, true);
		} catch {
			/* Storage can be disabled. */
		}
	}
}
export function rateFor(clip) {
	const { initialSeconds, minimumSeconds, discoveryThreshold, curve } = settings.pace;
	const previous = records.size - Number(records.has(seedOf(clip)));
	const t = Math.min(1, previous / discoveryThreshold);
	return clip.duration / (initialSeconds - (initialSeconds - minimumSeconds) * curve(t));
}

let database;
function store(mode) {
	database ??= new Promise((resolve, reject) => {
		const open = indexedDB.open('seed-spatial', 1);
		open.onupgradeneeded = () => open.result.createObjectStore('frames');
		open.onsuccess = () => resolve(open.result);
		open.onerror = () => reject(open.error);
		open.onblocked = () => reject(new Error('Frame cache blocked'));
	});
	return database.then((db) => db.transaction('frames', mode).objectStore('frames'));
}
export async function cache(record, canvas) {
	try {
		const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.94));
		const frames = await store('readwrite');
		if (blob && records.get(record.seed) === record)
			frames.put({ position: record.position, blob }, record.seed);
	} catch {
		/* A missing blob is regenerated from media time. */
	}
}
export async function removeCached(seed) {
	try {
		(await store('readwrite')).delete(seed);
	} catch {}
}
async function decode(src) {
	const image = new Image();
	image.src = src;
	await image.decode();
	return image;
}
export async function loadFrame(clip) {
	try {
		return await decode('../public/production' + clip.finalFrame);
	} catch {}
}
export async function restore(clip) {
	const record = stateOf(clip);
	if (!record) return;
	if (record.completed) return loadFrame(clip);
	if (!record.position) return;
	try {
		const frames = await store('readonly');
		const data = await new Promise((resolve, reject) => {
			const read = frames.get(record.frame);
			read.onsuccess = () => resolve(read.result);
			read.onerror = () => reject(read.error);
		});
		if (data?.position !== record.position) return;
		const url = URL.createObjectURL(data.blob);
		try {
			return await decode(url);
		} finally {
			URL.revokeObjectURL(url);
		}
	} catch {
		/* Repair an evicted or corrupt image on demand. */
	}
}

export function composite(noise, video, position, complete = false) {
	const canvas = document.createElement('canvas');
	canvas.width = video.videoWidth;
	canvas.height = video.videoHeight;
	const ctx = canvas.getContext('2d');
	const alpha = complete ? 1 : opacity(position, video.duration);
	if (alpha < 1) ctx.drawImage(noise, 0, 0, canvas.width, canvas.height);
	ctx.globalAlpha = alpha;
	ctx.drawImage(video, 0, 0);
	return canvas;
}
