// Display aliases only. Membership and identity always come from the source record.
const names = {
	d4lixl: 'Salvador Dalí',
	kl1m: 'Gustav Klimt',
	'rene magritte style': 'René Magritte',
	p1c4ss0_003: 'Pablo Picasso',
	sdxl: 'Beyond the Black Rainbow',
	last: 'Oil Painting',
	sdxl_textured_glass_test_sa_may: 'Textured Glass',
	'sdxl-cctv-style-lora': 'CCTV',
	'cbs_novuschroma37 style_b': 'Light Distortion Effects',
	aleyo_on_canvas_v3: 'Quick Oil',
	sdxl_distortion_sa_may: 'Specular Distortion',
	fdec: 'Film Decay',
	dosegagfxsdxlv3_2: 'EGA Retro',
};
const surnames = {
	'Salvador Dalí': 'Dalí',
	'René Magritte': 'Magritte',
	'Gustav Klimt': 'Klimt',
	'Pablo Picasso': 'Picasso',
};
const normalize = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
export function displayTitle(prompt, name, key) {
	const text = prompt
		.replace(/<lora:[^>]+>/gi, ' ')
		.replace(/\s+/g, ' ')
		.replace(/\s+([,.!?])/g, '$1')
		.replace(/^[,; ]+|[,; ]+$/g, '');
	if (!text) return 'Untitled';
	// Only drop a complete leading alias immediately before a medium and subject.
	const match = text.match(/^(.+?)[,;: ]+(painting|photo) of (.+)$/i);
	if (!match) return text;
	const aliases = [name, key, name + ' style', name + ' style SDXL'];
	if (!aliases.some((alias) => normalize(alias) === normalize(match[1]))) return text;
	const subject = match[3].replace(/^a (eye|orphan)\b/i, 'an $1');
	return `A ${match[2].toLowerCase()} of ${subject}`;
}
export function describe({ provenance: p, id }) {
	const raw = p.prompt ?? '';
	const tag = raw.match(/<lora:([^>]+?):([-+.\d]+)>/i);
	const prompt = raw.replace(/<lora:[^>]+>/gi, '').trim();
	const collection = p.collection === 'loras-jpg' || id.startsWith('loras-jpg-') ? 'LoRA' : 'Pintores';
	const artist = collection === 'Pintores' ? prompt.match(/^(.+?) painting of /i)?.[1] : undefined;
	const key = tag?.[1] ?? artist ?? id;
	const name =
		names[key.toLowerCase()] ??
		(artist ?? key).replace(/[_-]+/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase());
	const weight = tag?.[2]?.replace(/^(\d+)$/, '$1.0');
	const title = id === 'loras-jpg-2817878165' ? 'A photo of a ghost.' : displayTitle(raw, name, key);
	const action = surnames[name] ? 'Create your own ' + surnames[name] : 'Create with ' + name;
	return { collection, key, name, prompt, title, action, weight };
}
export function mountCaption(element, clip) {
	const { title, name, weight } = describe(clip);
	const p = clip.provenance;
	const copy = document.createElement('div');
	copy.className = 'copy';
	element.replaceChildren(copy);
	element.scrollTop = 0;
	function line(parent, kind, value) {
		const node = document.createElement('div');
		node.className = kind;
		node.textContent = value;
		parent.append(node);
		return node;
	}
	line(copy, 'prompt', title);
	line(copy, 'identity', name);
	return () => {
		const model = p.model?.replace(/^sd_xl_base_/i, 'SDXL Base ').replaceAll('_', ' ');
		for (const [label, value] of [
			['Model', model],
			['Seed', p.seed],
			['Sampler', p.sampler],
			['CFG', p.cfg],
			['Steps', p.requested_steps],
			['LoRA weight', weight],
		]) {
			if (value == null) continue;
			const row = line(element, 'detail', String(value));
			const tag = document.createElement('span');
			tag.textContent = label;
			row.prepend(tag);
		}
	};
}
