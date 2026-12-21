export const FPS = 30;
export const VIDEO_WIDTH = 1920;
export const VIDEO_HEIGHT = 1080;
export const SCENE_OVERLAP = 12;

export const sceneDurations = {
	opening: 150,
	meals: 165,
	spending: 195,
	monthly: 195,
	dishes: 210,
	companions: 180,
	calendar: 225,
	royal: 195,
	persona: 165,
	end: 165
} as const;

export const sceneKeys = Object.keys(sceneDurations) as Array<keyof typeof sceneDurations>;

export const TOTAL_DURATION =
	Object.values(sceneDurations).reduce((sum, duration) => sum + duration, 0) -
	SCENE_OVERLAP * (Object.keys(sceneDurations).length - 1);
