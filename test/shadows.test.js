/* eslint-env jest */
const THREE = require('three')
global.THREE = THREE
const { shadowPieces, lightBrightness } = require('../viewer/lib/shadows')

describe("an entity's shadow (EntityRenderer.extractShadow)", () => {
  // A floor of whole blocks at y 63, open air above it at sky light 15, and a slab at (2, 63, 0)
  const world = {
    shapesAt: (x, y, z) => y === 63 ? (x === 2 && z === 0 ? [[0, 0, 0, 1, 0.5, 1]] : [[0, 0, 0, 1, 1, 1]]) : [],
    lightAt: () => ({ block: 0, sky: 15 })
  }

  test('on the whole blocks under it, as dark as its strength and the camera near', () => {
    // (from floor(x - radius) to floor(x + radius): the blocks its edge only touches too, where the picture, clamped,
    // is clear)
    const pieces = shadowPieces({ x: 0.5, y: 64, z: 0.5 }, 0.5, 1, 0, world)
    expect(pieces.map(({ x, z }) => [x, z])).toEqual([[0, 0], [1, 0], [0, 1], [1, 1]])
    expect(pieces.every(({ y, alpha }) => y === 64 && alpha === 0.5)).toBe(true)
    // (a wider one reaches the blocks around; none lies on the slab, nor deeper than the floor)
    const wide = shadowPieces({ x: 1.9, y: 64, z: 0.5 }, 1, 1, 0, world)
    expect(wide.map(({ x, z }) => [x, z])).toEqual([[0, -1], [1, -1], [2, -1], [0, 0], [1, 0], [0, 1], [1, 1], [2, 1]])
  })

  test('fainter as it is higher up, as the camera is farther, and in the dark; none from 16 blocks away', () => {
    const high = shadowPieces({ x: 0.5, y: 64.6, z: 0.5 }, 0.5, 1, 0, world)
    expect(high[0].alpha).toBeCloseTo((1 - 0.6 * 0.5) * 0.5, 6)
    expect(shadowPieces({ x: 0.5, y: 64, z: 0.5 }, 0.5, 1, 64, world)[0].alpha).toBeCloseTo(0.75 * 0.5, 6)
    expect(shadowPieces({ x: 0.5, y: 64, z: 0.5 }, 0.5, 1, 256, world)).toEqual([])
    const dusk = { ...world, lightAt: () => ({ block: 0, sky: 15 }), skyDarken: 8 }
    expect(shadowPieces({ x: 0.5, y: 64, z: 0.5 }, 0.5, 1, 0, dusk)[0].alpha).toBeCloseTo(0.5 * lightBrightness(7, 0), 6)
    const dark = { ...world, lightAt: () => ({ block: 3, sky: 0 }) }
    expect(shadowPieces({ x: 0.5, y: 64, z: 0.5 }, 0.5, 1, 0, dark)).toEqual([])
  })
})
