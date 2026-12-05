'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadTs = require('./load-ts.cjs');
const {
  CEO_ENTRANCE, DESK_POSITIONS, MEETING_TABLE, OFFICE_BOUNDS, STATION_FIXTURES,
  employeeEntry, isOfficeWalkable, meetingPosition, moveAcrossOffice, planOfficeWalk, stationPosition
} = loadTs('src/renderer/src/scene/office/office3dLayout.ts');

function checkRoute(start, goal) {
  const path = planOfficeWalk(start, goal);
  assert.ok(path?.length, `No route from ${JSON.stringify(start)} to ${JSON.stringify(goal)}`);
  assert.deepEqual(path.at(-1), goal);
  let from = start;
  for (const to of path) {
    const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.025);
    for (let i = 1; i <= steps; i++) {
      const x = from.x + (to.x - from.x) * i / steps;
      const z = from.z + (to.z - from.z) * i / steps;
      assert.ok(isOfficeWalkable({ x, z }), `Route crosses blocked ground near ${x}, ${z}`);
    }
    from = to;
  }
}

test('all desks, meeting positions and shared stations are connected to the entrance', () => {
  for (const [index, desk] of DESK_POSITIONS.entries()) {
    const entry = employeeEntry(index);
    const meeting = meetingPosition(index);
    checkRoute(entry, desk);
    checkRoute(desk, meeting);
    checkRoute(meeting, desk);
    for (const fixture of STATION_FIXTURES) checkRoute(desk, stationPosition(fixture.kind, index));
  }
  checkRoute(CEO_ENTRANCE, { x: -0.25, z: -4.75 });
});

test('click-to-walk rejects furniture, off-floor destinations, and invalid points', () => {
  assert.equal(planOfficeWalk(CEO_ENTRANCE, MEETING_TABLE), null);
  for (const fixture of STATION_FIXTURES) assert.equal(planOfficeWalk(CEO_ENTRANCE, fixture), null);
  assert.equal(planOfficeWalk(CEO_ENTRANCE, { x: OFFICE_BOUNDS.right, z: 0 }), null);
  assert.equal(planOfficeWalk(CEO_ENTRANCE, { x: NaN, z: 0 }), null);
});

test('shortcuts go around the meeting table and keyboard motion slides along it', () => {
  const near = { x: 0, z: 4 };
  const far = { x: 0, z: 2.25 };
  assert.ok(planOfficeWalk(near, far).length > 1);
  checkRoute(near, far);
  assert.deepEqual(moveAcrossOffice(near, 0.15, -0.12), { x: 0.15, z: 4 });
  assert.deepEqual(moveAcrossOffice({ x: -6.75, z: 5.5 }, -0.2, 0.2), { x: -6.75, z: 5.7 });
  assert.deepEqual(moveAcrossOffice(near, 0, -2), near);
});
