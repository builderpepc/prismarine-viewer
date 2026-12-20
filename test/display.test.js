/* eslint-env jest */
const THREE = require('three')
global.THREE = THREE
const { wrapRuns, displayOrientation, displayTransformation, brightnessOverride } = require('../viewer/lib/display')

// The client's own widths of these characters (Font.width, as the models file's fontWidths has them)
const WIDTHS = { A: 6, a: 6, d: 6, e: 6, f: 5, g: 6, h: 6, i: 2, l: 3, n: 6, o: 6, p: 6, r: 6, s: 6, t: 4, w: 6, x: 6 }
const font = { spaces: { ' ': 4 }, glyphs: Object.fromEntries(Object.entries(WIDTHS).map(([char, advance]) => [char, { advance }])) }
const text = (lines) => lines.map((runs) => runs.map((run) => run.text).join(''))

describe("a text display's lines (Font.split)", () => {
  test('break as the client breaks them at a width: at the space that would go past it', () => {
    // (the client's own split of this at 80: the models file's fontWidths.splits80)
    expect(text(wrapRuns([{ text: 'A longer line of text that wraps at a narrow width' }], font, 80))).toEqual(['A longer line of', 'text that wraps', 'at a narrow', 'width'])
    expect(text(wrapRuns([{ text: 'A longer line of' }], font, 80))).toEqual(['A longer line of'])
  })

  test("break at newlines, and keep each run's style", () => {
    const lines = wrapRuns([{ text: 'red\nand ', color: 0xff0000 }, { text: 'that', color: 0x0000ff }], font, 200)
    expect(text(lines)).toEqual(['red', 'and that'])
    expect(lines[1].map((run) => run.color)).toEqual([0xff0000, 0x0000ff])
  })
})

describe('how a display is placed (DisplayRenderer)', () => {
  test('turned by its own look, or to the camera about the upright, across, or both', () => {
    const forward = (q) => new THREE.Vector3(0, 0, 1).applyQuaternion(q)
    // (fixed, the game's yaw 90: its front, +z, turned to -x)
    const fixed = forward(displayOrientation(0, 90, 0, 0, 0))
    expect(fixed.x).toBeCloseTo(-1, 6)
    // (centre: by the camera's yaw less 180, whatever its own)
    const centre = forward(displayOrientation(3, 90, 0, 0, 0))
    expect(centre.z).toBeCloseTo(-1, 6)
  })

  test('its transformation: translation, left rotation, scale, right rotation; its own brightness', () => {
    const matrix = displayTransformation({ translation: { x: 1, y: 2, z: 3 }, scale: { x: 2, y: 2, z: 2 } })
    expect(new THREE.Vector3(1, 0, 0).applyMatrix4(matrix).toArray()).toEqual([3, 2, 3])
    expect(brightnessOverride({ brightness_override: (15 << 20) | (7 << 4) })).toEqual([7, 15])
    expect(brightnessOverride({ brightness_override: -1 })).toBe(null)
  })
})

describe('primed TNT (TntRenderer)', () => {
  const { tntLook } = require('../viewer/lib/entities')
  test('swells over the last ten ticks of its fuse, flashing white every other five', () => {
    expect(tntLook(80)).toEqual({ scale: 1, white: true })
    expect(tntLook(79.5).white).toBe(false)
    expect(tntLook(198).white).toBe(false)
    expect(tntLook(10).scale).toBe(1)
    expect(tntLook(5).scale).toBeCloseTo(1 + Math.pow(0.5, 4) * 0.3, 6)
    expect(tntLook(0)).toEqual({ scale: 1.3, white: true })
  })
})
