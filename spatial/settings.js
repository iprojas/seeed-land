export const settings = {
	// Artwork edge as a percentage of the reference span. Gap and margin are multiples of it.
	S: 13,
	G: 0.15,
	M: 0.25,
	N: 36,
	fov: 72,
	// %: where the rooms vanish (perspective-origin): your eye, against the room
	originX: 50,
	originY: 50,
	// how far the pointer turns your head, degrees
	look: 9,
	// how strongly each room's lamp lights it, %
	light: 100,
	// how bright each room ahead is against the one before it, %
	dim: 87,
	// how many rooms are drawn ahead
	rooms: 5,
	// px of scrolling that walk through one room
	distance: 700,
	// the lag of the spring the walk glides on after the scroll: higher catches up more slowly
	smooth: 0.6,
	// how much wider the view gets at full scroll speed, % (0: it doesn't answer to speed)
	speedWiden: 0,
	darkness: 92,
	approach: 2.1,
	alignAt: 0.88,
	returnTime: 1.85,
	finalHoldMs: 7000,
	blendSeconds: 3.5,
	checkpointSeconds: 2,
	pace: {
		initialSeconds: 40,
		minimumSeconds: 20,
		discoveryThreshold: 19,
		curve: (t) => t * t * (3 - 2 * t),
	},
	tapSlop: 9,
	roomsPerText: 1,
	arrival: { from: 1, duration: 9, ease: 'expo.inOut' },
};

export const groups = [
	[
		'Module',
		[
			['S · Square', 'S', 10, 16, 0.1, '%'],
			['G · Gap', 'G', 0.05, 0.35, 0.01, ' S'],
			['M · Margin', 'M', 0.1, 0.6, 0.01, ' S'],
			['N · Columns', 'N', 10, 36, 1],
		],
	],
	[
		'Camera',
		[
			['Field of view', 'fov', 55, 90, 1, '°'],
			['Max darkness', 'darkness', 0, 100, 1, '%'],
		],
	],
];
