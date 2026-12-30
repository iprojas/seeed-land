import { smooth } from '../DepthScrollEffects-main/js/utils.js';
import { settings } from './settings.js';

const texts = [
	[
		'Emergence',
		'Images gradually emerge from noise through sustained contact. When contact is interrupted, they dissolve. Their existence is contingent upon a temporary relationship between the viewer and a computational system.',
	],
	[
		'Alternative temporalities',
		'Intermediate states normally discarded during image generation acquire a duration of their own, making perceptible the transformations that precede the emergence of an image.',
	],
	[
		'Impermanence',
		'Images emerge from a field of potential relations, acquiring a temporary identity before returning to indeterminacy.',
	],
];
// Each screen spans one interval, followed by one more empty interval than the last.
const starts = texts.map((_, i) => (i * (i + 3)) / 2);
const panel = document.querySelector('#curation');
const image = panel.querySelector('img');
let start,
	index = -1,
	done = false,
	moved = false;
try {
	done = sessionStorage.getItem('spatial.intro') === 'yes';
} catch {}
export function started() {
	return moved || done;
}
export function begin(position) {
	if (!done) start ??= position;
}
export function reading(position) {
	if (start === undefined) return false;
	const progress = Math.abs(position - start) / settings.roomsPerText;
	if (progress > 0.04) moved = true;
	if (progress >= starts.at(-1) + 1) {
		done = panel.hidden = true;
		start = undefined;
		try {
			sessionStorage.setItem('spatial.intro', 'yes');
		} catch {}
		return false;
	}
	const i = starts.findIndex((offset) => progress > offset && progress < offset + 1);
	if (i < 0) {
		if (!panel.hidden) panel.hidden = true;
		return false;
	}
	if (i !== index) {
		index = i;
		const [title, paragraph, illustration] = texts[i];
		panel.querySelector('h2').textContent = title;
		panel.querySelector('p').textContent = paragraph;
		image.hidden = !illustration;
		if (illustration) {
			image.src = illustration.src;
			image.alt = illustration.alt;
		}
	}
	const t = progress - starts[i];
	if (panel.hidden) panel.hidden = false;
	panel.style.opacity = smooth(0, 0.22, t) * (1 - smooth(0.74, 1, t));
	return true;
}
