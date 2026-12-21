/* eslint-env jest */
const THREE = require('three')
const { potionColour, shotTurn } = require('../viewer/lib/entities')

describe("a thrown potion's colour", () => {
  // PotionContents.getColor: its own colour first, else water's when it has no effects
  test('is its own colour where it has one', () => {
    expect(potionColour({ color: 0x123456, effects: [[0, 0, true]] })).toBe(0x123456)
  })
  test("is water's for none or no effects", () => {
    expect(potionColour(null)).toBe(0x385dc6)
    expect(potionColour({})).toBe(0x385dc6)
  })
})

describe('an arrow, a trident or llama spit in flight', () => {
  // ArrowRenderer: turned about y by its yaw less a quarter, then about z by its pitch; the file has it at nought
  // under the quarter turn, and the viewer's model under a half turn of its own (gameEntityMesh)
  const shot = (yaw, pitch, lift) => {
    const mesh = new THREE.Group()
    const turned = new THREE.Group()
    turned.rotation.y = Math.PI
    mesh.add(turned)
    mesh.gameModel = { turned }
    shotTurn(mesh, yaw, pitch, lift)
    mesh.updateMatrixWorld(true)
    return (point) => new THREE.Vector3(...point).applyMatrix4(turned.matrixWorld)
  }
  test('points where the game turns it by its yaw', () => {
    // (the game's yaw a quarter: the file's +z goes to +x; mineflayer's yaw is pi less the game's)
    const at = shot(Math.PI / 2, 0)([0, 0, 1])
    expect(at.x).toBeCloseTo(1)
    expect(at.z).toBeCloseTo(0)
  })
  test('tips by its pitch about the side it goes across', () => {
    // (the game's pitch down by a quarter, at a yaw of nought: the file's +y, about x, goes to -z)
    const at = shot(Math.PI, -Math.PI / 2)([0, 1, 0])
    expect(at.y).toBeCloseTo(0)
    expect(at.z).toBeCloseTo(-1)
  })
  test('turns about the height it is lifted to first', () => {
    const at = shot(1, 0.7, 0.15)([0, 0.15, 0])
    expect(at.x).toBeCloseTo(0)
    expect(at.y).toBeCloseTo(0.15)
    expect(at.z).toBeCloseTo(0)
  })
})
