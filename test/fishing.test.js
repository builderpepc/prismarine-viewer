/* eslint-env jest */
const THREE = require('three')
global.THREE = THREE
const { handPosition, linePoints } = require('../viewer/lib/fishing')

describe('a fishing line (FishingHookRenderer)', () => {
  test('from the hand a player fishes with: before them, to the side of that hand, below their eyes', () => {
    // (facing south, the game's yaw 0: forward is +z, the right hand at -x)
    const hand = handPosition({ x: 0, y: 64, z: 0 }, 0, 1)
    expect([hand.x, hand.y, hand.z].map((v) => Math.round(v * 1000) / 1000)).toEqual([-0.35, 65.17, 0.8])
    const left = handPosition({ x: 0, y: 64, z: 0 }, 0, -1, true)
    expect([left.x, left.y].map((v) => Math.round(v * 10000) / 10000)).toEqual([0.35, 64 + 1.27 - 0.1875 - 0.45])
    // (facing west, the game's yaw 90 degrees: forward is -x)
    const west = handPosition({ x: 0, y: 64, z: 0 }, Math.PI / 2, 1)
    expect([west.x, west.z].map((v) => Math.round(v * 1000) / 1000)).toEqual([-0.8, -0.35])
  })

  test('sagging from a quarter above the bobber to the hand, in sixteen pieces', () => {
    const points = linePoints({ x: 0, y: 64, z: 0 }, { x: 2, y: 65.25, z: 0 })
    expect(points.length).toBe(17)
    expect(points[0]).toEqual([0, 0.25, 0])
    expect(points[16]).toEqual([2, 1.25, 0])
    // (half way along, a quarter of the way up less the sag: (a * a + a) / 2)
    expect(points[8][1]).toBeCloseTo(1 * (0.25 + 0.5) * 0.5 + 0.25, 6)
  })
})
