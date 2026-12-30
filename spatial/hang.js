// One world scale drives the walls, openings and every artwork.
export const capacity = 9 + 4 * 36;

export function layout(settings, vw, vh) {
	const S = (Math.min(vw, 1.8 * vh) * settings.S) / 100;
	const G = S * settings.G;
	const M = S * settings.M;
	const N = Math.round(settings.N);
	const width = 5 * S + 4 * G + 2 * M;
	const height = 2 * S + G + 2 * M;
	// Keep the original end clearance through 18 columns, then scale the
	// allowance with the grid so 36 columns give exactly twice the depth.
	const sideMargin = Math.max(0.05 * S, G / 2 + ((2 * M - G) * Math.max(18, N)) / 24);
	const depth = N * S + (N - 1) * G + 2 * sideMargin;
	const doorWidth = S;
	const doorHeight = S + M;
	const pitch = S + G;
	const cells = [];

	// Walk the perimeter from the near left corner, alternating row order
	// each column to keep consecutive noise textures next to one another.
	function column(side, i, across, reverse, doorway = false) {
		for (const row of reverse ? [1, 0] : [0, 1]) {
			if (doorway && !row) continue;
			cells.push({
				side,
				across,
				y: M + S / 2 + row * pitch,
				section: side + row,
				fraction: side === 'back' ? i / 4 : i / (N - 1),
			});
		}
	}
	for (let i = N - 1; i >= 0; i--) column('left', i, sideMargin + S / 2 + i * pitch, i % 2);
	for (let i = 0; i < 5; i++) column('back', i, (i - 2) * pitch, i === 0 || i === 3, i === 2);
	for (let i = 0; i < N; i++) column('right', i, sideMargin + S / 2 + i * pitch, !(i % 2));
	return { width, height, depth, doorWidth, doorHeight, edge: S, cells };
}
