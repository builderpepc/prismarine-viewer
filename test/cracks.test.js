/* eslint-env jest */
const THREE = require('three')
global.THREE = THREE
const { crackUv, nearestFace } = require('../viewer/lib/cracks')

describe('a crack over a block being broken (SheetedDecalTextureGenerator)', () => {
  const round = (uv) => uv.map((n) => Math.round(n * 1e6) / 1e6 + 0)

  test('the picture laid by where a corner is in the block, as each way a face looks turns it (repeated)', () => {
    // (the top: x across the picture, z down it)
    expect(round(crackUv(1, 1, 0, 'up'))).toEqual([1, 0])
    expect(round(crackUv(0, 1, 1, 'up'))).toEqual([0, 1])
    // (the bottom: z the other way)
    expect(round(crackUv(0, 0, 1, 'down'))).toEqual([0, -1])
    // (the sides: y up the picture, x or z across it, each from its own left)
    expect(round(crackUv(0, 1, 1, 'south'))).toEqual([0, -1])
    expect(round(crackUv(1, 0, 1, 'south'))).toEqual([1, 0])
    expect(round(crackUv(1, 0, 0, 'north'))).toEqual([-1, 0])
    expect(round(crackUv(0, 0, 1, 'west'))).toEqual([-1, 0])
    expect(round(crackUv(0, 0, 1, 'east'))).toEqual([1, 0])
  })

  test('a face takes the way its normal most nearly looks', () => {
    expect(nearestFace({ x: 0.1, y: 0.9, z: 0 })).toBe('up')
    expect(nearestFace({ x: -0.8, y: 0.3, z: 0.2 })).toBe('west')
  })
})
