const THREE = require('three')
const { loadTexture } = globalThis.isElectron ? require('./utils.electron.js') : require('./utils')
const { dispose3 } = require('./dispose')

const BLOCK_ENTITY_NAMES = new Set([
  'chest', 'trapped_chest', 'ender_chest',
  'shulker_box', 'white_shulker_box', 'orange_shulker_box', 'magenta_shulker_box',
  'light_blue_shulker_box', 'yellow_shulker_box', 'lime_shulker_box', 'pink_shulker_box',
  'gray_shulker_box', 'light_gray_shulker_box', 'cyan_shulker_box', 'purple_shulker_box',
  'blue_shulker_box', 'brown_shulker_box', 'green_shulker_box', 'red_shulker_box', 'black_shulker_box'
])

function isBlockEntity (name) {
  return BLOCK_ENTITY_NAMES.has(name)
}

// UV rotation by Y-axis facing direction: default orientation has front face at +Z (south)
const FACING_ROTATION = { south: 0, north: Math.PI, east: -Math.PI / 2, west: Math.PI / 2 }

// Create a BufferGeometry for a box with per-face UV mapping.
// Coordinates are in block units relative to the group origin at block centre (XZ) + floor (Y).
// faceUVs: { front, back, left, right, up, down } — each [u0_px, v0_px, u1_px, v1_px]
// UV convention: v0_px < v1_px, v=0 is image top, matches worldrenderer flipY=false
function makeBox (x1, y1, z1, x2, y2, z2, faceUVs, texSize) {
  const positions = []
  const uvs = []
  const indices = []
  let vi = 0

  const S = texSize

  // p0=topLeft, p1=topRight, p2=bottomLeft, p3=bottomRight from viewer outside face.
  // CCW winding: triangles [p0,p2,p1] and [p1,p2,p3].
  // Pass null as uv to skip a face entirely (interior faces that would z-fight).
  function addQuad (p0, p1, p2, p3, uv) {
    if (uv === null) return
    const [pu0, pv0, pu1, pv1] = uv
    positions.push(...p0, ...p1, ...p2, ...p3)
    const ul = pu0 / S; const ur = pu1 / S
    const vt = pv0 / S; const vb = pv1 / S
    uvs.push(ul, vt, ur, vt, ul, vb, ur, vb)
    indices.push(vi, vi + 2, vi + 1, vi + 1, vi + 2, vi + 3)
    vi += 4
  }

  // Front (+Z / south): west=left, east=right, top=up
  addQuad([x1, y2, z2], [x2, y2, z2], [x1, y1, z2], [x2, y1, z2], faceUVs.front)
  // Back  (-Z / north): east=left (viewer from north), west=right
  addQuad([x2, y2, z1], [x1, y2, z1], [x2, y1, z1], [x1, y1, z1], faceUVs.back)
  // Right (+X / east):  south=left (viewer from east), north=right
  addQuad([x2, y2, z2], [x2, y2, z1], [x2, y1, z2], [x2, y1, z1], faceUVs.right)
  // Left  (-X / west):  north=left (viewer from west), south=right
  addQuad([x1, y2, z1], [x1, y2, z2], [x1, y1, z1], [x1, y1, z2], faceUVs.left)
  // Top   (+Y): west-north=topLeft, east-north=topRight, west-south=bottomLeft
  addQuad([x1, y2, z1], [x2, y2, z1], [x1, y2, z2], [x2, y2, z2], faceUVs.up)
  // Bottom(-Y): east-north=topLeft, west-north=topRight, east-south=bottomLeft
  addQuad([x2, y1, z1], [x1, y1, z1], [x2, y1, z2], [x1, y1, z2], faceUVs.down)

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

// Chest UV layout on a 64×64 texture.
// Lid  (W=14, H=5,  D=14) at texOffset (0, 0)
// Base (W=14, H=10, D=14) at texOffset (0,19)
// Face pixel regions [u0, v0, u1, v1]:
const CHEST_LID_UV = {
  up:    [14,  0, 28, 14],
  down:  [28,  0, 42, 14],
  left:  [ 0, 14, 14, 19],
  front: [14, 14, 28, 19],
  right: [28, 14, 42, 19],
  back:  [42, 14, 56, 19]
}
const CHEST_BASE_UV = {
  up:    [14, 19, 28, 33],
  down:  [28, 19, 42, 33],
  left:  [ 0, 33, 14, 43],
  front: [14, 33, 28, 43],
  right: [28, 33, 42, 43],
  back:  [42, 33, 56, 43]
}

// Shulker UV layout on a 64×64 texture.
// Shell (W=16, H=12, D=16) at texOffset (0,  0)
// Body  (W=16, H=12, D=16) at texOffset (0, 28)
const SHULKER_SHELL_UV = {
  up:    [16,  0, 32, 16],
  down:  null,              // interior face at y=4/16 — coincides with body strip top, skip
  left:  [ 0, 16, 16, 28],
  front: [16, 16, 32, 28],
  right: [32, 16, 48, 28],
  back:  [48, 16, 64, 28]
}
const SHULKER_BODY_UV = {
  up:    [16, 28, 32, 44],
  down:  [32, 28, 48, 44],
  left:  [ 0, 44, 16, 56],
  front: [16, 44, 32, 56],
  right: [32, 44, 48, 56],
  back:  [48, 44, 64, 56]
}

// Build a chest Group (lid + base) centred at (0,0,0) in XZ with Y=0 at block floor.
// Dimensions in block units. The group is rotated for facing.
function makeChestGroup (material) {
  const H = 1 / 16
  // Base: 14w × 10h × 14d, 1-unit margin each side in XZ
  const baseGeo = makeBox(-7 * H, 0, -7 * H, 7 * H, 10 * H, 7 * H, CHEST_BASE_UV, 64)
  // Lid:  14w × 5h  × 14d, sits on top of base (y=9..14)
  const lidGeo = makeBox(-7 * H, 9 * H, -7 * H, 7 * H, 14 * H, 7 * H, CHEST_LID_UV, 64)

  const group = new THREE.Group()
  group.add(new THREE.Mesh(baseGeo, material))
  group.add(new THREE.Mesh(lidGeo, material))
  return group
}

// Build a shulker Group (shell + body base strip) centred at (0,0,0) XZ, Y=0 at block floor.
// The shell covers y=4/16..1 (12/16 tall). Only the bottom 4/16 of the body is visible
// below the shell, so we only render that strip to avoid z-fighting on coincident side faces.
// Body side texture is 12 rows tall (v=44..56); the bottom 4 rows (v=52..56) map to y=0..4/16.
const SHULKER_BODY_STRIP_UV = {
  up:    null,              // interior face at y=4/16 — coincides with shell bottom, skip
  down:  [32, 28, 48, 44], // floor face
  left:  [ 0, 52, 16, 56], // bottom 4/12 rows of body left side
  front: [16, 52, 32, 56],
  right: [32, 52, 48, 56],
  back:  [48, 52, 64, 56]
}

function makeShulkerGroup (material) {
  const H = 1 / 16
  // Body strip: 16w × 4h × 16d, y = 0..4/16 — the rim below the shell
  const bodyGeo = makeBox(-8 * H, 0, -8 * H, 8 * H, 4 * H, 8 * H, SHULKER_BODY_STRIP_UV, 64)
  // Shell: 16w × 12h × 16d, y = 4/16..1 — sits flush on top of body strip
  const shellGeo = makeBox(-8 * H, 4 * H, -8 * H, 8 * H, 16 * H, 8 * H, SHULKER_SHELL_UV, 64)

  const group = new THREE.Group()
  group.add(new THREE.Mesh(bodyGeo, material))
  group.add(new THREE.Mesh(shellGeo, material))
  return group
}

// Maps block name → { texPath, makeGroup }
function getEntityConfig (blockName, version) {
  if (blockName === 'chest') {
    return { texPath: `textures/${version}/entity/chest/normal.png`, makeGroup: makeChestGroup }
  }
  if (blockName === 'trapped_chest') {
    return { texPath: `textures/${version}/entity/chest/trapped.png`, makeGroup: makeChestGroup }
  }
  if (blockName === 'ender_chest') {
    return { texPath: `textures/${version}/entity/chest/ender.png`, makeGroup: makeChestGroup }
  }
  // Shulker boxes — colour suffix maps to texture file name
  const SHULKER_TEX = {
    shulker_box: 'shulker',
    white_shulker_box: 'shulker_white',
    orange_shulker_box: 'shulker_orange',
    magenta_shulker_box: 'shulker_magenta',
    light_blue_shulker_box: 'shulker_light_blue',
    yellow_shulker_box: 'shulker_yellow',
    lime_shulker_box: 'shulker_lime',
    pink_shulker_box: 'shulker_pink',
    gray_shulker_box: 'shulker_gray',
    light_gray_shulker_box: 'shulker_light_gray',
    cyan_shulker_box: 'shulker_cyan',
    purple_shulker_box: 'shulker_purple',
    blue_shulker_box: 'shulker_blue',
    brown_shulker_box: 'shulker_brown',
    green_shulker_box: 'shulker_green',
    red_shulker_box: 'shulker_red',
    black_shulker_box: 'shulker_black'
  }
  if (SHULKER_TEX[blockName]) {
    return {
      texPath: `textures/${version}/entity/shulker/${SHULKER_TEX[blockName]}.png`,
      makeGroup: makeShulkerGroup
    }
  }
  return null
}

class BlockEntities {
  constructor (scene, version) {
    this.scene = scene
    this.version = version
    this.meshes = {}      // posKey → THREE.Group
    this.colKeys = {}     // chunkKey → Set<posKey>
    this.materials = {}   // texPath → THREE.MeshLambertMaterial
  }

  setVersion (version) {
    this.version = version
    this.clear()
  }

  setBlock (pos, blockName, properties) {
    const posKey = `${pos.x},${pos.y},${pos.z}`
    this._remove(posKey)

    const config = getEntityConfig(blockName, this.version)
    if (!config) return

    this._getMaterial(config.texPath, (material) => {
      const group = config.makeGroup(material)
      group.position.set(pos.x + 0.5, pos.y, pos.z + 0.5)

      const facing = properties && properties.facing
      if (facing && FACING_ROTATION[facing] !== undefined) {
        group.rotation.y = FACING_ROTATION[facing]
      }

      this.meshes[posKey] = group
      this.scene.add(group)

      const chunkKey = `${Math.floor(pos.x / 16) * 16},${Math.floor(pos.z / 16) * 16}`
      if (!this.colKeys[chunkKey]) this.colKeys[chunkKey] = new Set()
      this.colKeys[chunkKey].add(posKey)
    })
  }

  removeBlock (pos) {
    this._remove(`${pos.x},${pos.y},${pos.z}`)
  }

  removeColumn (x, z) {
    const chunkKey = `${x},${z}`
    const keys = this.colKeys[chunkKey]
    if (keys) {
      for (const key of keys) this._remove(key)
      delete this.colKeys[chunkKey]
    }
  }

  clear () {
    for (const key of Object.keys(this.meshes)) this._remove(key)
    this.colKeys = {}
  }

  _remove (posKey) {
    const group = this.meshes[posKey]
    if (!group) return
    this.scene.remove(group)
    dispose3(group)
    delete this.meshes[posKey]
  }

  _getMaterial (texPath, cb) {
    if (this.materials[texPath]) {
      cb(this.materials[texPath])
      return
    }
    loadTexture(texPath, (texture) => {
      texture.magFilter = THREE.NearestFilter
      texture.minFilter = THREE.NearestFilter
      texture.flipY = false
      const mat = new THREE.MeshLambertMaterial({ map: texture })
      this.materials[texPath] = mat
      cb(mat)
    })
  }
}

module.exports = { BlockEntities, isBlockEntity, BLOCK_ENTITY_NAMES }
