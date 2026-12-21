const THREE = require('three')
const { loadTexture } = globalThis.isElectron ? require('./utils.electron.js') : require('./utils')

// Blocks being broken, as the game draws them (LevelRenderer's destroying blocks, drawn with RenderTypes.crumbling):
// the block's own model again, the crack picture of its stage (block/destroy_stage_0 to 9) laid over it as
// SheetedDecalTextureGenerator lays it, by where each corner is in the block and which way its face looks, not by the
// model's own texture, and multiplied into what is there (BlendFunction DST_COLOR, SRC_COLOR), writing no depth.

// Direction.getRotation, by the way a face looks
const FACE_TURNS = {
  down: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, 0, 0, 'XYZ')),
  up: new THREE.Quaternion(),
  north: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, Math.PI, 'XYZ')),
  south: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0, 'XYZ')),
  west: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, Math.PI / 2, 'XYZ')),
  east: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, -Math.PI / 2, 'XYZ'))
}
const AXES = { down: [0, -1, 0], up: [0, 1, 0], north: [0, 0, -1], south: [0, 0, 1], west: [-1, 0, 0], east: [1, 0, 0] }
const Y = new THREE.Vector3(0, 1, 0)
const X = new THREE.Vector3(1, 0, 0)

// Direction.getApproximateNearest: the way a normal most nearly looks
function nearestFace (normal) {
  let best = 'up'
  let most = -Infinity
  for (const [face, [x, y, z]] of Object.entries(AXES)) {
    const dot = normal.x * x + normal.y * y + normal.z * z
    if (dot > most) {
      most = dot
      best = face
    }
  }
  return best
}

// SheetedDecalTextureGenerator.setNormal: a corner's place in the crack picture, from its place in the block and the
// way its face looks
function crackUv (x, y, z, face) {
  const at = new THREE.Vector3(x, y, z).applyAxisAngle(Y, Math.PI).applyAxisAngle(X, -Math.PI / 2).applyQuaternion(FACE_TURNS[face])
  return [-at.x, -at.y]
}

// The triangles of a block's model (models.js blockModelFaces: its faces, corners in the block) with the crack's
// texture coordinates
function crackGeometry (faces) {
  const positions = []
  const uvs = []
  const indices = []
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  for (const face of faces) {
    const first = positions.length / 3
    a.fromArray(face.positions, 0)
    b.fromArray(face.positions, face.otherDiagonal ? 9 : 3)
    c.fromArray(face.positions, 6)
    const looks = nearestFace(b.clone().sub(a).cross(c.clone().sub(a)).normalize())
    for (let i = 0; i < 4; i++) {
      const [x, y, z] = face.positions.slice(i * 3, i * 3 + 3)
      positions.push(x, y, z)
      uvs.push(...crackUv(x, y, z, looks))
    }
    if (face.otherDiagonal) indices.push(first, first + 3, first + 2, first, first + 1, first + 3)
    else indices.push(first, first + 1, first + 2, first + 2, first + 1, first + 3)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  return geometry
}

// The ten pictures of a crack's stages, as the game samples them (repeated, nearest, v down the picture)
const stageTextures = new Map()
function stageTexture (version, stage, ready) {
  const path = `textures/${version}/blocks/destroy_stage_${stage}.png`
  const known = stageTextures.get(path)
  if (known) return ready(known)
  loadTexture(path, (texture) => {
    const map = texture.clone()
    map.needsUpdate = true
    map.flipY = false
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.magFilter = map.minFilter = THREE.NearestFilter
    stageTextures.set(path, map)
    ready(map)
  })
}

function crackMaterial () {
  const material = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    alphaTest: 0.1,
    // (RenderPipelines.CRUMBLING: the picture's colour times what is there, twice over; drawn a little before it)
    blending: THREE.CustomBlending,
    blendSrc: THREE.DstColorFactor,
    blendDst: THREE.SrcColorFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.ZeroFactor,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -10,
    visible: false
  })
  material.userData.bright = true
  return material
}

/**
 * Every block being broken: `set(breaker, pos, stage)` for a breaker's block at a stage (0 to 9; any other, or none,
 * takes it away: ClientboundBlockDestructionPacket); `update(modelAt)` draws each with its block's faces as
 * `modelAt(x, y, z)` gives them (null while not known).
 */
class BlockCracks {
  constructor (scene, version) {
    this.scene = scene
    this.version = version
    this.cracks = new Map() // breaker -> { pos, stage, mesh, faces }
  }

  set (breaker, pos, stage) {
    const known = this.cracks.get(breaker)
    const breaking = Number.isInteger(stage) && stage >= 0 && stage < 10
    // (a breaker breaks one block at a time: LevelRenderer.destroyBlockProgress)
    if (known && (!breaking || known.pos.x !== pos.x || known.pos.y !== pos.y || known.pos.z !== pos.z)) {
      this.remove(breaker)
    }
    if (!breaking) return
    const crack = this.cracks.get(breaker) ?? { pos: { x: pos.x, y: pos.y, z: pos.z }, stage: -1, mesh: null, faces: null }
    this.cracks.set(breaker, crack)
    if (crack.stage === stage) return
    crack.stage = stage
    if (!crack.mesh) {
      crack.mesh = new THREE.Mesh(new THREE.BufferGeometry(), crackMaterial())
      crack.mesh.position.set(pos.x, pos.y, pos.z)
      crack.mesh.renderOrder = 2
      this.scene.add(crack.mesh)
    }
    stageTexture(this.version, stage, (map) => {
      if (crack.stage !== stage || !crack.mesh) return
      crack.mesh.material.map = map
      crack.mesh.material.visible = true
      crack.mesh.material.needsUpdate = true
    })
  }

  remove (breaker) {
    const crack = this.cracks.get(breaker)
    if (!crack) return
    this.cracks.delete(breaker)
    if (crack.mesh) {
      this.scene.remove(crack.mesh)
      crack.mesh.geometry.dispose()
      crack.mesh.material.dispose()
    }
  }

  // Each crack over its block as the block now is (its faces asked for until known)
  update (modelAt) {
    for (const crack of this.cracks.values()) {
      const faces = modelAt(crack.pos.x, crack.pos.y, crack.pos.z)
      if (!faces || faces === crack.faces) continue
      crack.faces = faces
      crack.mesh.geometry.dispose()
      crack.mesh.geometry = crackGeometry(faces)
    }
  }

  clear () {
    for (const breaker of [...this.cracks.keys()]) this.remove(breaker)
  }
}

module.exports = { BlockCracks, crackUv, nearestFace }
