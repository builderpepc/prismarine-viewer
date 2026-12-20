const THREE = require('three')
const { loadTexture } = globalThis.isElectron ? require('./utils.electron.js') : require('./utils')

// Entities' shadows as the game casts them with Entity Shadows on (EntityRenderer.extractShadow,
// ShadowFeatureRenderer): a round dark patch (misc/shadow.png) laid on the tops of the whole blocks under an entity,
// as wide as its renderer says, fainter the deeper the block is below it, the darker the place and the farther the
// camera (none beyond 16 blocks); the entity's own strength scales it. Blended over the world, writing no depth.

// What one entity's shadow lies on: [{ x, y, z, alpha }], the block places above the blocks it lies on (it lies at
// their bottom), for an entity at `at` with its `radius` and `strength`, seen from `distanceSq` away. `shapesAt` and
// `lightAt` as AskedWorld has them (null while not known); `skyDarken` (Level.getSkyDarken) and `ambient` (the
// dimension's ambient_light) for the light's brightness (Lightmap.getBrightness).
function shadowPieces (at, radius, strength, distanceSq, { shapesAt, lightAt, skyDarken = 0, ambient = 0 }) {
  const pieces = []
  radius = Math.min(radius, 32)
  if (!(radius > 0)) return pieces
  const pow = (1 - distanceSq / 256) * strength
  if (pow <= 0) return pieces
  const depth = Math.min(pow / 0.5 - 1, radius)
  const y0 = Math.floor(at.y - depth)
  const y1 = Math.floor(at.y)
  for (let z = Math.floor(at.z - radius); z <= Math.floor(at.z + radius); z++) {
    for (let x = Math.floor(at.x - radius); x <= Math.floor(at.x + radius); x++) {
      for (let y = y0; y <= y1; y++) {
        const powerAtDepth = pow - (at.y - y) * 0.5
        // (on a block below whose collision shape is a whole block: isCollisionShapeFullBlock)
        const below = shapesAt(x, y - 1, z)
        if (!below || below.length !== 1 || below[0].join() !== '0,0,0,1,1,1') continue
        // (where it is light enough: Level.getMaxLocalRawBrightness above 3)
        const light = lightAt({ x, y, z })
        if (!light) continue
        const brightness = Math.max(light.block, light.sky - skyDarken)
        if (brightness <= 3) continue
        const alpha = Math.min(1, Math.max(0, powerAtDepth * 0.5 * lightBrightness(brightness, ambient)))
        pieces.push({ x, y, z, alpha })
      }
    }
  }
  return pieces
}

// Lightmap.getBrightness: a light level's brightness, curved, lifted by the dimension's ambient light
function lightBrightness (level, ambient) {
  const v = level / 15
  const curved = v / (4 - 3 * v)
  return curved + (1 - curved) * ambient
}

// The triangles of pieces of a shadow (ShadowFeatureRenderer.renderTranslucent): a square on each, the picture
// centred on the entity and `radius` from its middle to its edge; into `out` ({ position, uv, color })
function shadowTriangles (out, at, radius, pieces) {
  for (const { x, y, z, alpha } of pieces) {
    const x0 = x - at.x
    const x1 = x + 1 - at.x
    const z0 = z - at.z
    const z1 = z + 1 - at.z
    const u = (dx) => -dx / 2 / radius + 0.5
    const corners = [[x0, z0], [x0, z1], [x1, z1], [x1, z0]]
    for (const index of [0, 1, 2, 0, 2, 3]) {
      const [dx, dz] = corners[index]
      out.position.push(at.x + dx, y, at.z + dz)
      out.uv.push(u(dx), u(dz))
      out.color.push(1, 1, 1, alpha)
    }
  }
}

// Every entity's shadow, as one mesh drawn anew each frame
class EntityShadows {
  constructor (scene, version) {
    // (lying on the blocks' tops, which the world's sections place from their own origins: a little before them, or
    // at a glancing angle the rounding of either would hide it)
    this.material = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, vertexColors: true, visible: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
    this.material.userData.bright = true
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material)
    this.mesh.frustumCulled = false
    // (after the world, as the game draws them among what is translucent)
    this.mesh.renderOrder = 1
    scene.add(this.mesh)
    loadTexture(`textures/${version}/misc/shadow.png`, (texture) => {
      const map = texture.clone()
      map.needsUpdate = true
      map.flipY = false
      map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping
      map.magFilter = map.minFilter = THREE.NearestFilter
      this.material.map = map
      this.material.visible = true
      this.material.needsUpdate = true
    })
  }

  // `casters`: [{ at, radius, strength }]; `camera` where it is seen from; `world` as shadowPieces takes it
  update (casters, camera, world) {
    const out = { position: [], uv: [], color: [] }
    for (const { at, radius, strength } of casters) {
      const distanceSq = (at.x - camera.x) ** 2 + (at.y - camera.y) ** 2 + (at.z - camera.z) ** 2
      shadowTriangles(out, at, Math.min(radius, 32), shadowPieces(at, radius, strength, distanceSq, world))
    }
    this.mesh.geometry.dispose()
    this.mesh.geometry = new THREE.BufferGeometry()
    this.mesh.geometry.setAttribute('position', new THREE.Float32BufferAttribute(out.position, 3))
    this.mesh.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2))
    this.mesh.geometry.setAttribute('color', new THREE.Float32BufferAttribute(out.color, 4))
    this.mesh.visible = out.position.length > 0
  }

  dispose () {
    this.mesh.parent?.remove(this.mesh)
    this.mesh.geometry.dispose()
    this.material.map?.dispose()
    this.material.dispose()
  }
}

module.exports = { EntityShadows, shadowPieces, lightBrightness }
