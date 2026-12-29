type Shelf = 'intern' | 'fulltime' | 'now';
/** One thing to stop at: a project's screen up in the sky, a floor of an office, the university, or the last look at the sun. */
export type Stop = { kind: 'screen'; image?: string; paint: string } | { kind: 'office'; company: string; shelf: Shelf } | { kind: 'campus'; name: string } | { kind: 'end' };
export interface Room { floor: number; shelf: Shelf }

/** Roles in a row with the same company share a building, one floor up each time. Buildings take turns on either side. */
export function plan(stops: Stop[]) {
  const offices: { company: string; side: number; rooms: Room[] }[] = [], sides: number[] = []; let turn = 1;
  const floor = stops.map((stop, i): [office: number, room: number] => {
    const before = stops[i - 1], last = offices[offices.length - 1];
    if (stop.kind === 'end') { sides.push(0); return [-1, -1]; }
    if (stop.kind === 'office' && before?.kind === 'office' && before.company === stop.company && last.rooms.length < 2) { last.rooms.push({ floor: 1, shelf: stop.shelf }); sides.push(last.side); return [offices.length - 1, 1]; }
    // The university has its grounds on the left, away from the sun.
    if (stop.kind === 'campus') { sides.push(-1); return [-1, -1]; }
    sides.push(turn); turn = -turn; if (stop.kind !== 'office') return [-1, -1];
    const alone = !(stops[i + 1]?.kind === 'office' && (stops[i + 1] as typeof stop).company === stop.company);
    offices.push({ company: stop.company, side: sides[i], rooms: [{ floor: alone ? 1 : 0, shelf: stop.shelf }] }); return [offices.length - 1, 0];
  });
  return { offices, sides, floor };
}
export const sidesOf = (stops: Stop[]) => plan(stops).sides;
