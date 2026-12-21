const THREE = require('three')
const { loadTexture } = globalThis.isElectron ? require('./utils.electron.js') : require('./utils')

// A beacon's beam as BeaconRenderer draws it: for each section of it (World.beamAt), from where the last ended (the
// last up to 2048 blocks), a solid beam a fifth of a block across, turned by the world's age, and about it a glow a
// quarter across in an eighth of its colour; the texture runs up both as the world ages. Both at full light; the solid
// beam writes depth and blends nothing, the glow is blended over what is behind it and writes no depth.

const TOP = 2048

// The quads of one part, as BeaconRenderer.renderPart: four sides, each between two of the corners [x, z] (wn en,
// es ws, en es, ws wn), from `start` to `end`, v from vv2 at the bottom to vv1 at the top
function partQuads (out, colour, alpha, start, end, [wn, en, ws, es], vv1, vv2) {
  for (const [a, b] of [[wn, en], [es, ws], [en, es], [ws, wn]]) {
    // (renderQuad: the top of a, its bottom, the bottom of b, the top of b)
    const corners = [[end, a, 1, vv1], [start, a, 1, vv2], [start, b, 0, vv2], [end, b, 0, vv1]]
    for (const index of [0, 1, 2, 0, 2, 3]) {
      const [y, [x, z], u, v] = corners[index]
      out.position.push(x + 0.5, y, z + 0.5)
      out.uv.push(u, v)
      out.color.push((colour >> 16 & 255) / 255, (colour >> 8 & 255) / 255, (colour & 255) / 255, alpha)
    }
  }
}

// One beam as BeaconRenderer.submitBeaconBeam draws it, into `solid` and `glow`: from `start` up by `height` (down,
// where it is less than nought), `color`, the solid beam `solidRadius` from its middle and turned by the time, the glow
// `glowRadius`, the texture running along it, `scale` times as fast along the solid part as across
function beamSegment (solid, glow, { start, height, color, time, solidRadius, glowRadius, scale = 1 }) {
  const end = start + height
  const turn = (time * 2.25 - 45) * Math.PI / 180
  // (Axis.YP: [x, z] turned about the beam's middle)
  const turned = ([x, z]) => [x * Math.cos(turn) + z * Math.sin(turn), -x * Math.sin(turn) + z * Math.cos(turn)]
  const scroll = height < 0 ? time : -time
  const offset = frac(scroll * 0.2 - Math.floor(scroll * 0.1))
  const vv2 = -1 + offset
  const r = solidRadius
  const g = glowRadius
  partQuads(solid, color, 1, start, end, [[0, r], [r, 0], [-r, 0], [0, -r]].map(turned), height * scale * (0.5 / r) + vv2, vv2)
  partQuads(glow, color, 32 / 255, start, end, [[-g, -g], [g, -g], [-g, g], [g, g]], height * scale + vv2, vv2)
}

/**
 * The triangles of a beam ({ solid, glow }: each { position, uv, color } arrays), in the beacon's own space (its
 * corner at the origin). `sections`: [[colour, height], ...]; `time`: BeaconRenderState.animationTime (the world's
 * age modulo 40, and the part of a tick); `scale`: beamRadiusScale (wider far off: the horizontal distance over 96,
 * at least 1).
 */
function beamTriangles (sections, time, scale = 1) {
  const solid = { position: [], uv: [], color: [] }
  const glow = { position: [], uv: [], color: [] }
  let start = 0
  sections.forEach(([color, sectionHeight], index) => {
    const height = index === sections.length - 1 ? TOP : sectionHeight
    beamSegment(solid, glow, { start, height, color, time, solidRadius: 0.2 * scale, glowRadius: 0.25 * scale })
    start += height
  })
  return { solid, glow }
}

// A gateway's beam (TheEndGatewayRenderer): while it is new (TheEndGatewayBlockEntity.isSpawning, its first 200 ticks)
// magenta, up and down from it as far as the sine of how far through those ticks it is (in a half turn) makes it of
// the world's height; else while it cools down after sending something through (40 ticks: `cooldown`, those left)
// purple, as far as that sine of 50 blocks; its texture as much slower. { solid, glow } as beamTriangles
function gatewayBeamTriangles (age, worldHeight, time, cooldown = 0) {
  const solid = { position: [], uv: [], color: [] }
  const glow = { position: [], uv: [], color: [] }
  const spawning = age < 200
  if (!spawning && !(cooldown > 0)) return { solid, glow }
  const percent = spawning ? Math.min(1, Math.max(0, age / 200)) : 1 - Math.min(1, Math.max(0, cooldown / 40))
  const scale = Math.sin(percent * Math.PI)
  const height = Math.floor(scale * (spawning ? worldHeight : 50))
  if (height > 0) beamSegment(solid, glow, { start: -height, height: height * 2, color: spawning ? 0xC74EBD : 0x8932B8, time, solidRadius: 0.15, glowRadius: 0.175, scale })
  return { solid, glow }
}

// Mth.frac
function frac (value) {
  return value - Math.floor(value)
}

const sharedTextures = new Map()

// The beam's texture, repeated up the beam, as the game samples it (v down the picture)
function beamTexture (version, ready, picture = 'entity/beacon/beacon_beam.png') {
  const path = `textures/${version}/${picture}`
  const known = sharedTextures.get(path)
  if (known) return ready(known)
  loadTexture(path, (texture) => {
    const map = texture.clone()
    map.needsUpdate = true
    map.flipY = false
    map.wrapS = THREE.RepeatWrapping
    map.wrapT = THREE.RepeatWrapping
    map.magFilter = THREE.NearestFilter
    map.minFilter = THREE.NearestFilter
    sharedTextures.set(path, map)
    ready(map)
  })
}

// The beam of one beacon: `show(sections, time, scale)` draws it as it is now (nothing for no sections)
class BeaconBeam extends THREE.Group {
  constructor (version, picture) {
    super()
    this.solid = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true }))
    this.glow = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }))
    for (const part of [this.solid, this.glow]) {
      // (at full light: setLight leaves them be; fogged by how far in front of the camera)
      part.material.userData.bright = true
      part.material.defines = { MC_FOG_DEPTH: '' }
      part.frustumCulled = false
      part.visible = false
      this.add(part)
    }
    beamTexture(version, (map) => {
      for (const part of [this.solid, this.glow]) {
        part.material.map = map
        part.material.needsUpdate = true
        part.visible = part.geometry.attributes.position?.count > 0
      }
    }, picture)
  }

  show (sections, time, scale) {
    this.showTriangles(beamTriangles(sections ?? [], time, scale))
  }

  // As show, of the triangles given ({ solid, glow })
  showTriangles (triangles) {
    for (const name of ['solid', 'glow']) {
      const { position, uv, color } = triangles[name]
      const mesh = this[name]
      // (the same buffers while the beam has as many sections: a new geometry, the old one freed, when not)
      if (mesh.geometry.attributes.position?.array.length !== position.length) {
        mesh.geometry.dispose()
        mesh.geometry = new THREE.BufferGeometry()
        mesh.geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
        mesh.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
        mesh.geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 4))
      } else {
        for (const [key, values] of [['position', position], ['uv', uv], ['color', color]]) {
          const attribute = mesh.geometry.attributes[key]
          attribute.array.set(values)
          attribute.needsUpdate = true
        }
      }
      mesh.visible = position.length > 0 && !!mesh.material.map
    }
  }

  dispose () {
    this.solid.geometry.dispose()
    this.solid.material.dispose()
    this.glow.geometry.dispose()
    this.glow.material.dispose()
  }
}

module.exports = { BeaconBeam, beamTriangles, gatewayBeamTriangles }
