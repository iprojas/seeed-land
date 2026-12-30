// Adapted from Codrops Variation 09. See ../DepthScrollEffects-main/LICENSE.
import { createScene, THREE, TSL, GALLERY, cover, cropTo } from '../DepthScrollEffects-main/js/scene.js';
import { DEG, mod, smooth } from '../DepthScrollEffects-main/js/utils.js';
import { inscription, loadLettering } from './inscription.js';
import { layout, capacity } from './hang.js';
import { View } from '../DepthScrollEffects-main/js/view.js';

const { uniform, uv, vec3, float, positionWorld, length, mix, abs, max, smoothstep } = TSL;

// Rooms held at once (the one behind you, yours, the ones ahead and one more), and pictures in a room at most
const ROOM_SLOTS = 8;
// Each room's surfaces: floor, ceiling, left and right walls, and its back wall around the doorway (left of
// it, right of it, above it)
const SURFACES = ['floor', 'ceiling', 'left', 'right', 'backLeft', 'backRight', 'backTop'];
// The nearest the camera sees, px: far enough that the far rooms keep their depth apart (the pictures a px
// or two off their walls), near enough for the doorways you walk through
const NEAR = 20;

export async function createStage(canvas, images, seeds, frames) {
	const [scene] = await Promise.all([createScene(canvas, images), loadLettering()]);
	scene.camera.near = NEAR;
	const plane = new THREE.PlaneGeometry(1, 1);

	// A room's light, shared by everything in it: where its lamp is (px, in the scene), how far it reaches
	// (px), and how bright the room is (0…1, dimmer for the rooms ahead, fading out at the far end)
	const room = () => ({ lamp: uniform(new THREE.Vector3()), reach: uniform(1), lit: uniform(1) });
	// How lit a point is: a little everywhere, more the nearer the lamp
	const lighting = (at, strength) => {
		const d = length(positionWorld.sub(at.lamp)).div(at.reach);
		return float(0.25)
			.add(float(0.75).div(d.mul(d).mul(2).add(1)))
			.mul(at.lit)
			.mul(mix(float(1), float(1.6), strength));
	};
	// how strongly the lamps light the pictures and walls, 0…1

	const strength = uniform(0.7);

	// plain meshes, placed by their position, turn and scale
	const mesh = (material) => scene.add(material, plane, { placed: true });

	return {
		...scene.stage,
		images: scene.textures.map((map) => map.image),
		setFrame(seed, image) {
			// A seed keeps one texture across pauses. Never modify the shared noise map.
			const texture = frames.get(seed) ?? new THREE.Texture();
			texture.image = image;
			texture.colorSpace = THREE.SRGBColorSpace;
			texture.anisotropy = scene.textures[0].anisotropy;
			texture.needsUpdate = true;
			frames.set(seed, texture);
		},
		camera: scene.camera,
		room,

		// A surface of a room: the gallery's whites (js/scene.js), darker towards its edges where it meets the
		// next surface, lit by the room's lamp. Pushed back in the depth buffer, so the pictures on it always win.
		surface(at, kind, lettering = null) {
			const [colour, edge] = GALLERY[kind === 'floor' || kind === 'ceiling' ? kind : 'wall'];
			const toEdge = max(abs(uv().x.sub(0.5)), abs(uv().y.sub(0.5)));
			// Pigment shares the floor's UVs, falloff and lamp, including distant room dimming.
			const light = lighting(at, strength).mul(mix(edge, 1, smoothstep(0.2, 0.5, toEdge).oneMinus()));
			const material = new THREE.MeshBasicNodeMaterial();
			const surface = vec3(...colour).mul(light);
			material.colorNode = surface;
			if (lettering) {
				const mask = TSL.texture(lettering.map, lettering.coords ?? uv()).a.mul(lettering.opacity);
				// The arrival passes under the brightest part of the lamp. Limit the
				// white floor there before mixing the ink so the strokes stay visible.
				const floor = lettering.coords ? TSL.min(surface, vec3(1)) : surface;
				material.colorNode = mix(floor, vec3(0.171).mul(light), mask);
			}
			material.polygonOffset = true;
			material.polygonOffsetFactor = 2;
			material.polygonOffsetUnits = 2;
			return { mesh: mesh(material), lettering };
		},

		// A picture showing image `index`, lit by its room's lamp
		picture(at, index) {
			const map = scene.textures[index];
			const crop = uniform(new THREE.Vector2(1, 1));
			const material = new THREE.MeshBasicNodeMaterial();
			const focus = uniform(0);
			const sample = cover(map, crop);
			material.colorNode = sample.rgb.mul(mix(lighting(at, strength), float(1), focus));
			return {
				bind(i) {
					this.index = i;
					sample.value = frames.get(seeds[i]) ?? scene.textures[i];
				},
				focus,
				index,
				mesh: mesh(material),
				crop,
				ratio: map.image.width / map.image.height,
			};
		},

		// The camera for this frame, `far` px deep, turned `turn` radians (+ to the left), its view shifted
		// `shift` px and `widen` times wider; the lamps' strength (0…1)
		shape({ perspective, originX, originY, far, turn, shift, widen, light }) {
			scene.aim({ perspective, originX, originY, far, turn, shift, widen });
			strength.value = light;
		},

		// Placed at x, y, z (its middle), turned `turn` radians about the vertical axis or `tilt` about the
		// horizontal one, `width` × `height` px; a picture's crop from its width / height
		place(item, { x, y, z, width, height, turn = 0, tilt = 0 }) {
			item.mesh.position.set(x, y, z);
			item.mesh.rotation.set(tilt, turn, 0);
			item.mesh.scale.set(width, height, 1);
			if (item.crop) cropTo(item.crop.value, width / height, item.ratio);
			item.mesh.visible = true;
		},
	};
}

export class Enfilade extends View {
	// count: how many images there are; stage: this file's; live: the settings as they're drawn (eased by
	// js/demo.js)
	constructor(count, stage, live) {
		super(stage, live);
		this.count = count;
		this.offset = 0;
		const entrance = inscription();
		this.slots = Array.from({ length: ROOM_SLOTS }, (_, slot) => {
			const at = stage.room();
			// The retreat crosses room +1 before reaching the entrance. Offset its
			// shared mask along the floor so it enters below the starting view.
			const title =
				slot === 0
					? entrance
					: slot === 1
						? {
								map: entrance.map,
								opacity: uniform(0),
								coords: uv().add(TSL.vec2(0, 0.09)),
							}
						: null;
			return {
				n: null,
				at,
				surfaces: Object.fromEntries(
					SURFACES.map((kind) => [kind, stage.surface(at, kind, kind === 'floor' ? title : null)]),
				),
				pictures: Array.from({ length: capacity }, (_, k) => stage.picture(at, k % count)),
				// the hang laid out for this room with these settings
				layout: null,
				key: null,
			};
		});
		this.pieces = this.slots.flatMap((slot) => [...Object.values(slot.surfaces), ...slot.pictures]);
		this.resize();
	}

	// progress: how many rooms the walk has gone through, as a float, unbounded in both directions
	render(progress, arriving = false) {
		// Nothing to draw when the walk, the settings and the pointer haven't moved since the last frame
		if (!this.changed(progress, arriving)) return;
		const S = this.live;
		const { vw, vh, pointer } = this;

		const perspective = (this.perspective = vw / (2 * Math.tan((S.fov * DEG) / 2)));
		const key = [vw, vh, S.S, S.G, S.M, S.N].join();
		if (this.key !== key) {
			this.key = key;
			this.room = layout(S, vw, vh);
			this.cells = this.room.cells;
			// Anchor the active seed to the closest position in its section on rotation.
			if (this.anchor) {
				const { cell, n, index } = this.anchor;
				const distance = (c) =>
					c.section === cell.section ? Math.abs(c.fraction - cell.fraction) : Infinity;
				const k = this.cells.reduce((best, c, i) => (distance(c) < distance(this.cells[best]) ? i : best), 0);
				this.offset = index - n * this.cells.length - k;
				this.anchor.item = this.slots[mod(n, ROOM_SLOTS)].pictures[k];
			}
		}
		const ahead = Math.max(1, Math.round(S.rooms));
		const { width, height, depth, doorWidth, doorHeight, edge } = this.room;
		// The lintel sits below the wall midpoint. Walk inside the opening
		// and shift the lens to keep the full back wall centred at rest.
		const floor = -doorHeight * 0.7;
		const centre = floor + height / 2;

		this.stage.shape({
			perspective,
			originX: S.originX,
			originY: S.originY,
			far: perspective + (ahead + 1) * depth + 1000,
			turn: -pointer.x * S.look * DEG,
			// and looks up and down a little: the view shifted the other way
			shift: { x: 0, y: centre - pointer.y * (S.look / 30) * vh * 0.25 },
			// the faster the walk, the wider the view (`speedWiden` wider at full speed)
			widen: 1 + (S.speedWiden / 100) * this.pace,
			light: S.light / 100,
		});

		const place = (item, spec) => this.place(item, spec);
		// from the room behind you to the last one ahead, and one more, still dark, so the farthest fades in
		// from black instead of showing up half lit when you walk into the next room
		const first = Math.floor(progress) - 1;
		const last = Math.floor(progress) + ahead + 1;
		for (let n = first; n <= last; n++) {
			// its back wall, px from the camera, and where that is in the scene
			const distance = perspective + (n - progress) * depth;
			const back = perspective - distance;
			const slot = this.slots[mod(n, ROOM_SLOTS)];
			if (slot.n !== n || slot.key !== key) {
				slot.n = n;
				slot.key = key;
				slot.layout = this.cells;
				this.cells.forEach((cell, k) => {
					const pic = slot.pictures[k];
					pic.cell = cell;
					pic.n = n;
					pic.bind(mod(this.offset + n * this.cells.length + k, this.count));
				});
			}
			const title = slot.surfaces.floor.lettering;
			if (title) {
				// Retire the distant inscription as the doorway closes around it.
				const opening = arriving && n === 1 ? smooth(0.13, 0.24, progress) : 0;
				title.opacity.value = n === 0 ? 0.3 : 0.3 * opening;
			}
			// Its light: full in the room you're in (and behind), `dim` more for each room ahead; the last one
			// out of the dark as it arrives
			const beyond = Math.max(0, (distance - perspective) / depth);
			slot.at.lit.value = Math.pow(S.dim / 100, beyond) * (1 - smooth(ahead - 0.5, ahead + 0.5, beyond));
			slot.at.lamp.value.set(0, floor + height * 0.92, back + depth * 0.5);
			slot.at.reach.value = Math.max(width, depth) * 0.7;
			if (slot.at.lit.value <= 0.001 || back - 1 > perspective + depth) continue;

			const sf = slot.surfaces;
			const middle = back + depth / 2;
			place(sf.floor, { x: 0, y: floor, z: middle, width, height: depth, tilt: -Math.PI / 2 });
			place(sf.ceiling, { x: 0, y: floor + height, z: middle, width, height: depth, tilt: Math.PI / 2 });
			place(sf.left, { x: -width / 2, y: centre, z: middle, width: depth, height, turn: Math.PI / 2 });
			place(sf.right, { x: width / 2, y: centre, z: middle, width: depth, height, turn: -Math.PI / 2 });
			const sideWidth = (width - doorWidth) / 2;
			place(sf.backLeft, { x: -width / 2 + sideWidth / 2, y: centre, z: back, width: sideWidth, height });
			place(sf.backRight, { x: width / 2 - sideWidth / 2, y: centre, z: back, width: sideWidth, height });
			place(sf.backTop, {
				x: 0,
				y: floor + (doorHeight + height) / 2,
				z: back,
				width: doorWidth,
				height: height - doorHeight,
			});

			// Use the same edge and vertical datum on all three walls.
			slot.layout.forEach(({ side, across, y }, k) => {
				const sign = side === 'left' ? -1 : side === 'right' ? 1 : 0;
				place(slot.pictures[k], {
					x: sign ? sign * (width / 2 - edge * 0.001) : across,
					y: floor + y,
					z: back + (sign ? across : edge * 0.001),
					width: edge,
					height: edge,
					turn: (-sign * Math.PI) / 2,
				});
			});
		}
		this.sweep(this.pieces);
		this.stage.render();
	}
}
