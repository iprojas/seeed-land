import { THREE, TSL } from '../DepthScrollEffects-main/js/scene.js';

// Canvas selects the stylistic set through the font face.
export async function loadLettering() {
	const url = new URL('../src/gallery/material/AlphaLyrae-Medium.woff2', import.meta.url);
	const face = new FontFace('FloorAlpha', 'url("' + url + '")', {
		featureSettings: '"ss01" 1, "calt" 0',
	});
	document.fonts.add(await face.load());
}

const inset = 0.035;
const stroke = 5; // Additional ink at the 160px reference size.

export function inscription() {
	const canvas = document.createElement('canvas');
	canvas.width = 1536;
	canvas.height = 1024;
	const ctx = canvas.getContext('2d');
	ctx.font = '160px FloorAlpha';
	ctx.fontKerning = 'none';
	ctx.lineWidth = stroke;
	const map = new THREE.CanvasTexture(canvas);
	map.anisotropy = 4;
	// Preserve the original title footprint on the floor.
	const title = 'SEED';
	const {
		actualBoundingBoxLeft: left,
		actualBoundingBoxRight: right,
		actualBoundingBoxAscent: top,
		actualBoundingBoxDescent: bottom,
	} = ctx.measureText(title);
	ctx.translate(canvas.width * inset, canvas.height * inset);
	ctx.scale(
		(canvas.width * (1 - 2 * inset)) / (left + right + stroke),
		(canvas.height * 0.49) / (top + bottom + stroke),
	);
	const x = left + stroke / 2;
	const y = top + stroke / 2;
	ctx.strokeText(title, x, y);
	ctx.fillText(title, x, y);
	return { map, opacity: TSL.uniform(0.3) };
}
