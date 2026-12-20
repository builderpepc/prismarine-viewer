/* eslint-env jest */
const THREE = require('three')
global.THREE = THREE
const path = require('path')
const gameModels = require('../viewer/lib/gameModels')
const { stuckPlaces } = require('../viewer/lib/entities')

// The client's own placing of four arrows and three bee stingers in a player whose id is 7 (the models file's
// `stuck`, as ModelDumper.stuck writes it): each its model's matrix in the player's space
describe('what sticks in a player (StuckInBodyLayer)', () => {
  const loaded = gameModels.loadGameModels(path.join(__dirname, '../game-data/26.1.2/models.json'))
  const stuck = loaded ? gameModels.gameData().stuck : undefined
  const maybe = stuck ? test : test.skip

  // The player's model pose, then the part's own (ModelPart.translateAndRotate), then the place in it
  function placed (part, pose) {
    const player = gameModels.gameEntity('player')
    const find = (node) => node.n === part ? node : (node.k ?? []).map(find).find(Boolean)
    const [x, y, z, xRot, yRot, zRot] = find(player.layers[0].root).p
    return new THREE.Matrix4().fromArray(player.layers[0].m)
      .multiply(new THREE.Matrix4().makeTranslation(x / 16, y / 16, z / 16))
      .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(xRot, yRot, zRot, 'ZYX')))
      .multiply(pose)
  }

  maybe('arrows in a cube, stingers on its faces, where the client puts them for the same id', () => {
    for (const [kind, onSurface] of [['arrows', false], ['stingers', true]]) {
      const places = stuckPlaces('player', stuck.id, stuck[kind].length, onSurface)
      places.forEach(({ part, pose }, index) => {
        const ours = placed(part, pose).toArray()
        stuck[kind][index].forEach((value, at) => expect(ours[at]).toBeCloseTo(value, 4))
      })
    }
  })
})
