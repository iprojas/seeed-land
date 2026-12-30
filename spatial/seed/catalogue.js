export function catalogue(data) {
	const ids = new Set();
	if (!Array.isArray(data?.sequences)) return [];
	return data.sequences.filter((c) => {
		const src = c?.sources?.[0]?.src;
		const p = c?.provenance;
		if (
			!c?.enabled ||
			!c.id ||
			ids.has(c.id) ||
			typeof src !== 'string' ||
			!/^\/GEN\/Videos\/[^?#\\]+\.mp4$/.test(src) ||
			/\.\.|%2e/i.test(src) ||
			![c.width, c.height, c.duration, p?.saved_steps].every((n) => Number.isFinite(n) && n > 0) ||
			!Number.isInteger(p.saved_steps)
		)
			return false;
		const rows = p.source_timestamps;
		if (
			rows &&
			(!Array.isArray(rows) ||
				rows.length !== p.saved_steps ||
				rows.some(
					(r, i) =>
						!Number.isFinite(r?.timestamp_seconds) ||
						r.timestamp_seconds < 0 ||
						r.timestamp_seconds > c.duration ||
						(i && r.timestamp_seconds < rows[i - 1].timestamp_seconds),
				))
		)
			return false;
		ids.add(c.id);
		return true;
	});
}
