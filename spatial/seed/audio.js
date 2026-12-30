import { settings } from './controller.js';
const dustURL = '../src/gallery/material/dust.wav';
const metalURL = '../src/gallery/material/metal.wav';
// Dominant partials shared by three FFT windows of the soft tam-tam decay.
const peaks = [238, 275.7, 307, 351.3, 391.3, 476.7];
const read = (url) =>
	fetch(url)
		.then((r) => r.arrayBuffer())
		.catch(() => undefined);
let dust;
const ambience = settings.gallery;

// Overlap the tail and head once at decode time. The two slow layers share
// the resulting loop and drift against each other without retriggering.
function soundscape(ctx, source, output) {
	const overlap = Math.min(Math.floor(ctx.sampleRate * ambience.loopBlend), Math.floor(source.length / 3));
	const loop = ctx.createBuffer(1, source.length - overlap, ctx.sampleRate);
	const data = loop.getChannelData(0);
	const input = source.getChannelData(0);
	data.set(input.subarray(overlap));
	for (let i = 0; i < overlap; i++) {
		const angle = ((i / overlap) * Math.PI) / 2;
		data[loop.length - overlap + i] = input[loop.length + i] * Math.cos(angle) + input[i] * Math.sin(angle);
	}
	for (const [i, rate] of ambience.rates.entries()) {
		const layer = ctx.createBufferSource();
		layer.buffer = loop;
		layer.loop = true;
		layer.playbackRate.value = rate;
		layer.connect(output);
		layer.start(ctx.currentTime, (loop.duration * i) / ambience.rates.length);
	}
}
function graph(ctx) {
	const master = ctx.createGain(),
		safety = ctx.createDynamicsCompressor(),
		bus = ctx.createGain();
	master.gain.value = 0;
	safety.threshold.value = -19;
	safety.ratio.value = 6;
	const mix = ctx.createGain(),
		gallery = ctx.createGain(),
		tone = ctx.createBiquadFilter();
	bus.gain.value = gallery.gain.value = 0;
	tone.type = 'lowpass';
	tone.frequency.value = ambience.idleHz;
	tone.connect(gallery).connect(mix);
	bus.connect(mix).connect(safety).connect(master).connect(ctx.destination);
	const room = ctx.createConvolver(),
		wet = ctx.createGain();
	wet.gain.value = settings.reverb;
	const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.4), ctx.sampleRate);
	for (let ch = 0; ch < 2; ch++) {
		const d = impulse.getChannelData(ch);
		for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp((-7 * i) / d.length);
	}
	room.buffer = impulse;
	mix.connect(room).connect(wet).connect(safety);
	const metal = ctx.createGain(),
		tuned = ctx.createGain();
	for (const node of [metal, tuned]) {
		node.gain.value = 0;
		node.connect(bus);
	}
	const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
	const samples = noise.getChannelData(0);
	for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
	const air = ctx.createBufferSource(),
		band = ctx.createBiquadFilter(),
		hiss = ctx.createGain();
	air.buffer = noise;
	air.loop = true;
	band.type = 'bandpass';
	band.frequency.value = 700;
	hiss.gain.value = 0.017;
	air.connect(band).connect(hiss).connect(bus);
	air.start();
	// A narrow band of the same noise shares the room and master with the metal.
	const glass = ctx.createBiquadFilter(),
		buzz = ctx.createGain();
	glass.type = 'bandpass';
	glass.Q.value = 8;
	glass.frequency.value = peaks[4];
	buzz.gain.value = 0;
	air.connect(glass).connect(buzz).connect(bus);
	const body = ctx.createBufferSource();
	body.loop = true;
	body.connect(metal);
	const voices = peaks.map((hz, i) => {
		const filter = ctx.createBiquadFilter(),
			wave = ctx.createOscillator(),
			level = ctx.createGain(),
			pan = ctx.createStereoPanner();
		filter.type = 'bandpass';
		filter.frequency.value = hz;
		filter.Q.value = 4;
		body.connect(filter).connect(pan);
		wave.frequency.value = hz;
		level.gain.value = 0.035;
		pan.pan.value = (i % 2 ? 1 : -1) * (0.15 + i * 0.065);
		wave.connect(level).connect(pan);
		pan.connect(tuned);
		wave.start();
		return { filter, wave, hz, offset: (i % 2 ? 1 : -1) * (11 + i * 3) };
	});
	async function decode(data) {
		const bytes = await data;
		if (bytes)
			try {
				return await ctx.decodeAudioData(bytes.slice(0));
			} catch {
				return;
			}
	}
	void decode(read(metalURL)).then((buffer) => {
		body.buffer = buffer ?? noise;
		body.start();
		if (buffer) soundscape(ctx, buffer, tone);
	});
	let clicks;
	void decode(dust).then((buffer) => {
		clicks = buffer;
	});
	function grain(strength) {
		const t = ctx.currentTime;
		const src = ctx.createBufferSource(),
			gain = ctx.createGain(),
			pan = ctx.createStereoPanner(),
			filter = ctx.createBiquadFilter();
		src.buffer = clicks ?? noise;
		src.playbackRate.value = 0.78 + Math.random() * 0.29;
		filter.type = 'lowpass';
		filter.frequency.value = 1800 + Math.random() * 2300;
		pan.pan.value = Math.random() * 0.7 - 0.35;
		gain.gain.setValueAtTime(0, t);
		gain.gain.linearRampToValueAtTime(strength * (0.7 + Math.random() * 0.3), t + 0.0015);
		gain.gain.exponentialRampToValueAtTime(0.00001, t + (clicks ? 0.045 : 0.018));
		src.connect(filter).connect(gain).connect(pan).connect(bus);
		src.onended = () => {
			src.disconnect();
			filter.disconnect();
			gain.disconnect();
			pan.disconnect();
		};
		src.start(t, clicks ? Math.floor(Math.random() * 4) * 0.05 : 0, 0.049);
	}
	return {
		artwork: bus.gain,
		gallery: gallery.gain,
		cutoff: tone.frequency,
		glass: glass.frequency,
		buzz: buzz.gain,
		master: master.gain,
		metal: metal.gain,
		tuned: tuned.gain,
		hiss: hiss.gain,
		safety,
		voices,
		grain,
	};
}
export class AudioEngine {
	engine;
	ctx;
	nodes;
	last = -1;
	next = 0;
	memory = 0;
	loss = 0;
	pressed = -Infinity;
	released = -Infinity;
	speed = 0;
	inactive = false;
	muted = false;
	fragment() {
		if (!this.ctx || this.muted) return;
		this.released = this.ctx.currentTime;
		this.next = this.released;
	}
	constructor(engine) {
		this.engine = engine;
		try {
			this.muted = sessionStorage.getItem('quiet') === '1';
		} catch {
			/* optional */
		}
	}
	get status() {
		return this.ctx?.state ?? 'off';
	}
	get levels() {
		const n = this.nodes;
		return (
			n && {
				master: n.master.value,
				buzz: n.buzz.value,
				body: n.metal.value,
				tuned: n.tuned.value,
				memory: this.memory,
				compression: n.safety.reduction,
			}
		);
	}
	enable(contact = false) {
		if (this.muted) return;
		try {
			dust ??= read(dustURL);
			const ctx = (this.ctx ??= new AudioContext());
			this.nodes ??= graph(ctx);
			ctx.onstatechange = () => this.update(true);
			void ctx.resume().catch(() => this.update(true));
			this.update(true);
			if (contact) {
				this.nodes.grain(0.32);
				this.pressed = ctx.currentTime;
				this.released = -Infinity;
				this.next = this.pressed + 0.075;
			}
		} catch {
			/* Visual response remains available. */
		}
	}
	toggle() {
		this.muted = !this.muted && (!this.ctx || this.status === 'running');
		try {
			sessionStorage.setItem('quiet', this.muted ? '1' : '0');
		} catch {
			/* optional */
		}
		if (!this.muted) this.enable();
		this.update(true);
	}
	// Values come from the walk spring and the actual eased camera interpolation.
	space(velocity = 0, proximity = 0) {
		if (!this.nodes) return;
		const motion = Math.max(
			Math.tanh(Math.abs(velocity) / ambience.roomsPerSecond),
			4 * proximity * (1 - proximity),
		);
		if (this.motion === motion && this.proximity === proximity) return;
		this.motion = motion;
		this.proximity = proximity;
		this.mix();
	}
	mix() {
		const n = this.nodes;
		if (!n) return;
		const t = this.ctx.currentTime;
		const motion = this.motion ?? 0;
		const near = this.proximity ?? 0;
		const gain = ambience.idleGain + ambience.motionGain * motion;
		n.gallery.setTargetAtTime(this.inArtwork ? 0 : gain, t, ambience.response);
		n.cutoff.setTargetAtTime(
			ambience.idleHz + ambience.motionHz * motion + ambience.proximityHz * near,
			t,
			ambience.response,
		);
	}
	update(force = false) {
		const ctx = this.ctx,
			n = this.nodes,
			e = this.engine;
		e.audioEnabled = !this.muted && !!n && this.status === 'running';
		if (!ctx || !n || (!force && ctx.currentTime - this.last < 0.035)) return;
		const t = ctx.currentTime,
			dt = this.last < 0 ? 0 : t - this.last;
		this.last = t;
		const quiet = this.inactive || !e.audioEnabled;
		const smooth = (param, value, lag = 0.11) => param.setTargetAtTime(value, t, lag);
		const sustained = e.active || e.state === 'COMPLETE';
		if (this.inArtwork !== sustained) {
			this.inArtwork = sustained;
			this.mix();
			smooth(n.artwork, sustained ? 1 : 0, ambience.crossfade);
		}
		if (this.quiet !== quiet) {
			this.quiet = quiet;
			smooth(n.master, quiet ? 0 : settings.master, settings.fadeOut);
		}
		if (!sustained) {
			// Restore the original detuning between encounters without running
			// the artwork's grain scheduler during gallery navigation.
			this.loss = Math.min(1, this.loss + dt / settings.detuneSeconds);
			this.memory = 0;
			return;
		}
		const movement = e.active ? this.speed : 0;
		smooth(n.glass, peaks[4] + movement * 255, 0.045);
		smooth(n.buzz, settings.tracking.buzz * movement, movement ? 0.022 : settings.tracking.release);
		const coherence = e.coverage,
			progress = e.progress;
		const body = Math.min(1, progress / 0.4);
		const focus = Math.max(0, (progress - 0.25) / 0.75);
		const target = body * coherence;
		const decay = target > this.memory ? 0.48 : settings.traceSeconds / 4;
		this.memory += (target - this.memory) * (1 - Math.exp(-dt / decay));
		this.loss = Math.max(0, this.loss - dt * 1.5);
		const lock = focus * coherence * (1 - this.loss);
		smooth(n.hiss, 0.016 + 0.023 * coherence * (1 - focus));
		smooth(n.metal, settings.metal * (0.62 * target + 0.38 * this.memory) * (1 - 0.62 * lock));
		smooth(n.tuned, settings.tuned * (lock + 0.11 * this.memory));
		for (const { filter, wave, hz, offset } of n.voices) {
			smooth(filter.Q, 4 + 47 * lock, 0.3);
			smooth(filter.frequency, hz + (1 - lock) * offset * 0.31, 0.28);
			smooth(wave.detune, offset * (1 - 0.97 * lock) + Math.sin(t * 0.41 + offset) * 1.8, 0.2);
		}
		if (!quiet && t >= this.next) {
			const onset = e.active ? Math.max(0, 1 - (t - this.pressed) / settings.contactBurst) : 0;
			const fragments =
				e.state === 'DISSOLVING' ? Math.max(0, 1 - (t - this.released) / settings.fragmentSeconds) : 0;
			if (onset || fragments) {
				n.grain(0.055 + 0.16 * onset + 0.14 * fragments * coherence);
				this.next = t + 0.055 + Math.random() * 0.12 + 0.17 * (1 - onset - fragments);
				return;
			}
			if (e.state === 'COMPLETE') return;
			const scatter = this.loss * this.memory;
			n.grain(e.active ? 0.18 * (1 - 0.78 * lock) : 0.046 + 0.14 * scatter);
			this.next = t + ((0.65 + Math.random() * 1.92) * (e.active ? 1 + lock * 2 : 2.9)) / (1 + scatter * 4);
		}
	}
}
