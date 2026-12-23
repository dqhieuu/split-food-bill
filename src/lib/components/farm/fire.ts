/** How big the fire around a dog is: one step more each time its plus level doubles, 0 below +2. */
export const fireStep = (plus: number): number => Math.max(0, Math.floor(plus).toString(2).length - 1);
