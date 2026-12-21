/* eslint-env jest */
const THREE = require('three')
global.THREE = THREE
const { beamTriangles } = require('../viewer/lib/beacon')
const { World } = require('../viewer/lib/world')

describe("a beacon's beam (BeaconBlockEntity, BeaconRenderer)", () => {
  // A column of the world as given (y -> block name), the beacon at 64 on a pyramid of `layers` layers of iron
  function worldWith (above, layers = 1) {
    const world = new World('1.21.4')
    const Chunk = require('prismarine-chunk')('1.21.4')
    const chunk = new Chunk()
    const registry = require('minecraft-data')('1.21.4')
    const set = (x, y, z, name) => chunk.setBlockStateId(new (require('vec3').Vec3)(x, y, z), registry.blocksByName[name].defaultState)
    for (let step = 1; step <= layers; step++) {
      for (let x = 8 - step; x <= 8 + step; x++) for (let z = 8 - step; z <= 8 + step; z++) set(x, 64 - step, z, 'iron_block')
    }
    set(8, 64, 8, 'beacon')
    for (const [y, name] of Object.entries(above)) set(8, Number(y), 8, name)
    world.addColumn(0, 0, chunk.toJson())
    return world
  }

  test('its sections: white from the beacon, the first glass wholly its colour, each after half and half', () => {
    expect(worldWith({}).beamAt(8, 64, 8)).toEqual({ levels: 1, sections: [[0xF9FFFE, 2]] })
    expect(worldWith({ 66: 'red_stained_glass', 68: 'red_stained_glass_pane', 69: 'blue_stained_glass' }).beamAt(8, 64, 8).sections)
      .toEqual([[0xF9FFFE, 2], [0xB02E26, 3], [((0xB0 + 0x3C) >> 1) << 16 | ((0x2E + 0x44) >> 1) << 8 | ((0x26 + 0xAA) >> 1), 2]])
  })

  test('none where a block stops it, or the beacon has no pyramid; bedrock does not stop it', () => {
    expect(worldWith({ 70: 'stone' }).beamAt(8, 64, 8).sections).toEqual([])
    expect(worldWith({ 70: 'bedrock' }).beamAt(8, 64, 8).sections).toEqual([[0xF9FFFE, 8]])
    expect(worldWith({}, 0).beamAt(8, 64, 8)).toEqual({ levels: 0, sections: [] })
    expect(worldWith({}, 3).beamAt(8, 64, 8).levels).toBe(3)
  })

  test('drawn from the beacon up to the top of the world, turned and scrolled by the time', () => {
    const { solid, glow } = beamTriangles([[0xff0000, 3], [0x0000ff, 2]], 20)
    // (two sections, four sides each, two triangles a side)
    expect(solid.position.length / 3).toBe(2 * 4 * 6)
    const heights = solid.position.filter((_, i) => i % 3 === 1)
    expect(Math.min(...heights)).toBe(0)
    expect(Math.max(...heights)).toBe(3 + 2048)
    // (the glow: an eighth of the colour's strength, a quarter block from the middle on each side)
    expect(glow.color[3]).toBeCloseTo(32 / 255, 6)
    expect(Math.max(...glow.position.filter((_, i) => i % 3 === 0))).toBeCloseTo(0.75, 6)
    // (the solid beam turned 2.25 degrees a tick, from -45: at 20 ticks, its corners square to the axes again)
    const xs = solid.position.filter((_, i) => i % 3 === 0)
    expect(Math.max(...xs)).toBeCloseTo(0.5 + 0.2, 6)
    // (the texture runs down the beam: v starts at -1 plus the scroll, frac(-t * 0.2 - floor(-t * 0.1)))
    expect(Math.min(...solid.uv.filter((_, i) => i % 2 === 1))).toBeCloseTo(-1 + 0, 6)
  })
})

describe("a new end gateway's beam (TheEndGatewayRenderer)", () => {
  const { gatewayBeamTriangles } = require('../viewer/lib/beacon')
  test('up and down from it as far as the sine of how far through its first 200 ticks it is, then none', () => {
    const { solid } = gatewayBeamTriangles(100, 319, 0)
    const heights = solid.position.filter((_, i) => i % 3 === 1)
    expect([Math.min(...heights), Math.max(...heights)]).toEqual([-319, 319])
    expect(gatewayBeamTriangles(200, 319, 0).solid.position.length).toBe(0)
    const early = gatewayBeamTriangles(10, 319, 0).solid.position.filter((_, i) => i % 3 === 1)
    expect(Math.max(...early)).toBe(Math.floor(Math.sin(10 / 200 * Math.PI) * 319))
  })

  test('purple, and at most 50 blocks, while it cools down after sending something through', () => {
    const { solid } = gatewayBeamTriangles(1000, 319, 0, 20)
    const heights = solid.position.filter((_, i) => i % 3 === 1)
    expect(Math.max(...heights)).toBe(50)
    expect(solid.color.slice(0, 3).map((n) => Math.round(n * 255))).toEqual([0x89, 0x32, 0xB8])
    expect(gatewayBeamTriangles(1000, 319, 0, 0).solid.position.length).toBe(0)
  })
})
