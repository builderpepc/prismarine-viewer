// Display entities as DisplayRenderer draws them: a block, an item or text, turned by the entity's own look or
// to the camera (its billboard), then by its transformation; and blocks drawn by entities (falling blocks), from
// the faces of the block's model as the mesher's workers know them (models.js blockModelFaces).
const THREE = require('three')

// Display.BillboardConstraints, by number
const BILLBOARDS = ['fixed', 'vertical', 'horizontal', 'center']

// ItemDisplayContext, by number, as the models file names the poses it has
const ITEM_DISPLAYS = ['none', 'lefthand', 'hand', 'firstperson_lefthand', 'firstperson_righthand', 'head', 'gui', 'ground', 'fixed', 'on_shelf']

const DEGREES = Math.PI / 180

/**
 * How a display is turned (DisplayRenderer.calculateOrientation): by the entity's yaw and pitch (the game's,
 * degrees), or towards the camera's (cameraYaw, cameraPitch, the game's) about the upright, across, or both.
 */
function displayOrientation (billboard, yaw, pitch, cameraYaw, cameraPitch) {
  const kind = typeof billboard === 'number' ? BILLBOARDS[billboard] ?? 'fixed' : billboard ?? 'fixed'
  const y = kind === 'vertical' || kind === 'center' ? cameraYaw - 180 : yaw
  const x = kind === 'horizontal' || kind === 'center' ? -cameraPitch : pitch
  // (Quaternionf.rotationYXZ: about y, then x)
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(x * DEGREES, -y * DEGREES, 0, 'YXZ'))
}

// A vector or a quaternion as the metadata has it ({ x, y, z[, w] } or an array)
const vector = (value, fallback) => Array.isArray(value) ? value : value && typeof value === 'object' ? [value.x, value.y, value.z, value.w].filter((v) => v !== undefined) : fallback

/** A display's transformation (Transformation: translation, left rotation, scale, right rotation) as a matrix. */
function displayTransformation (meta = {}) {
  const [tx, ty, tz] = vector(meta.translation, [0, 0, 0])
  const [sx, sy, sz] = vector(meta.scale, [1, 1, 1])
  const left = vector(meta.left_rotation, [0, 0, 0, 1])
  const right = vector(meta.right_rotation, [0, 0, 0, 1])
  return new THREE.Matrix4().makeTranslation(tx, ty, tz)
    .multiply(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion(...left).normalize()))
    .multiply(new THREE.Matrix4().makeScale(sx, sy, sz))
    .multiply(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion(...right).normalize()))
}

// The light a display is drawn in where it says so itself (brightness_override: block light << 4 | sky light
// << 20, -1 for none): [block, sky], or null
function brightnessOverride (meta = {}) {
  const value = meta.brightness_override
  if (typeof value !== 'number' || value === -1) return null
  return [(value >> 4) & 15, (value >> 20) & 15]
}

/**
 * A block model as an entity draws it (BlockFeatureRenderer: each quad tinted by its layer, lit as entities are,
 * no shade baked in): `faces` from models.js blockModelFaces, `atlas` the terrain atlas. Its corner at the
 * origin, a block across.
 */
function blockModelMesh (faces, atlas) {
  const group = new THREE.Group()
  const owned = []
  for (const translucent of [false, true]) {
    const chosen = faces.filter((face) => face.translucent === translucent)
    if (chosen.length === 0) continue
    const positions = []
    const normals = []
    const uvs = []
    const colors = []
    const indices = []
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    const c = new THREE.Vector3()
    for (const face of chosen) {
      const first = positions.length / 3
      // (the face's normal, from the first of the two triangles it is drawn as)
      a.fromArray(face.positions, 0)
      b.fromArray(face.positions, face.otherDiagonal ? 9 : 3)
      c.fromArray(face.positions, 6)
      const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize()
      for (let i = 0; i < 4; i++) {
        positions.push(face.positions[i * 3], face.positions[i * 3 + 1], face.positions[i * 3 + 2])
        normals.push(normal.x, normal.y, normal.z)
        uvs.push(face.uvs[i * 2], face.uvs[i * 2 + 1])
        colors.push(face.tint[0], face.tint[1], face.tint[2])
      }
      if (face.otherDiagonal) indices.push(first, first + 3, first + 2, first, first + 1, first + 3)
      else indices.push(first, first + 1, first + 2, first + 2, first + 1, first + 3)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geometry.setIndex(indices)
    const material = new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true, transparent: translucent, alphaTest: translucent ? 0 : 0.1, side: THREE.FrontSide })
    material.userData.tint = [1, 1, 1]
    owned.push(geometry, material)
    group.add(new THREE.Mesh(geometry, material))
  }
  group.dispose = () => owned.forEach((thing) => thing.dispose())
  return group
}

/**
 * Text cut into lines no wider than `width` (Font.split, StringSplitter: at the last space before a line would be
 * too wide, which goes with neither line; inside a word too long for a line; at each newline): lists of runs.
 */
function wrapRuns (runs, font, width) {
  const { charAdvance } = require('./gameFont')
  const chars = runs.flatMap((run) => [...run.text].map((char) => ({ char, run })))
  const lines = []
  const take = (from, to) => {
    const line = []
    for (const { char, run } of chars.slice(from, to)) {
      if (line.length > 0 && line[line.length - 1].style === run) line[line.length - 1].text += char
      else line.push({ ...run, text: char, style: run })
    }
    lines.push(line.map(({ style, ...piece }) => piece))
  }
  let start = 0
  let x = 0
  let lastSpace = -1
  for (let i = 0; i < chars.length; i++) {
    const { char, run } = chars[i]
    if (char === '\n') {
      take(start, i)
      start = i + 1
      x = 0
      lastSpace = -1
      continue
    }
    const advance = charAdvance(font, char, run.bold)
    // (a space is where the line may break, itself too: StringSplitter.LineBreakFinder notes it before it is
    // measured)
    if (char === ' ') lastSpace = i
    if (x + advance > width && i > start) {
      if (lastSpace >= start) {
        take(start, lastSpace)
        start = lastSpace + 1
      } else {
        take(start, i)
        start = i
      }
      lastSpace = -1
      x = 0
      for (let j = start; j < i; j++) x += charAdvance(font, chars[j].char, chars[j].run.bold)
      // (a line that starts at the space it broke on: the space is not part of it)
      if (start > i) continue
    }
    x += advance
  }
  take(start, chars.length)
  return lines
}

/**
 * A text display (TextDisplayRenderer.submitInner): its lines, wrapped at its line width, aligned left, right or
 * in the middle, over a background of its colour (or the game's own, a quarter black), with a shadow where it says
 * so, drawn through what is in front where it says so; standing on its place, a fortieth of a block a pixel.
 * `font` from gameFont.loadFont.
 */
function textDisplayMesh (meta, font) {
  const { layoutText } = require('./gameFont')
  const { quadsMesh, glyphCorners } = require('./nameTag')
  const flags = meta.style_flags ?? 0
  const shadow = (flags & 1) !== 0
  const seeThrough = (flags & 2) !== 0
  const align = (flags & 8) !== 0 ? 'left' : (flags & 16) !== 0 ? 'right' : 'center'
  const background = (flags & 4) !== 0 ? Math.floor(0.25 * 255) << 24 : meta.background_color ?? 0x40000000
  // (Font.adjustColor: a text alpha of 3 or less is taken as opaque)
  let opacity = (meta.text_opacity ?? -1) & 255
  if (opacity < 4) opacity = 255
  const lines = wrapRuns(meta.text ?? [], font, meta.line_width ?? 200).map((runs) => layoutText(runs, font))
  const width = Math.max(0, ...lines.map((line) => line.width))
  const height = lines.length * 10 - 1
  const group = new THREE.Group()
  // (turned half round and scaled by -0.025: x across, y down, the text's bottom on the place, then moved up by
  // its height and left by half its width, a pixel in)
  group.scale.set(0.025, -0.025, 0.025)
  const inner = new THREE.Group()
  inner.position.set(1 - width / 2, -height, 0)
  group.add(inner)
  const alpha = ((background >>> 24) & 255) / 255
  if (alpha > 0) {
    const corners = [[-1, height, 0, 0, 0], [width, height, 0, 0, 0], [width, -1, 0, 0, 0], [-1, -1, 0, 0, 0]]
    inner.add(quadsMesh([{ corners, color: background & 0xffffff, alpha }], null, seeThrough, 0))
  }
  const bySheet = new Map()
  const put = (sheet, quad) => {
    if (!bySheet.has(sheet)) bySheet.set(sheet, [])
    bySheet.get(sheet).push(quad)
  }
  lines.forEach((line, index) => {
    const left = align === 'left' ? 0 : align === 'right' ? width - line.width : width / 2 - line.width / 2
    const top = index * 10
    for (const placed of line.glyphs) {
      // (Font: the shadow a pixel down and across in a quarter of the colour, behind)
      if (shadow) put(placed.glyph.sheet, { corners: glyphCorners(placed, left + 1, top + 1, 0.02), color: (placed.color & 0xfcfcfc) >> 2, alpha: opacity / 255 })
      put(placed.glyph.sheet, { corners: glyphCorners(placed, left, top, 0.04), color: placed.color, alpha: opacity / 255 })
      if (placed.bold) put(placed.glyph.sheet, { corners: glyphCorners(placed, left, top, 0.045, 1), color: placed.color, alpha: opacity / 255 })
    }
  })
  for (const [sheet, quads] of bySheet) inner.add(quadsMesh(quads, font.sheets[sheet], seeThrough, 1))
  group.traverse((part) => { if (part.material) part.material.userData.tint = [1, 1, 1] })
  group.dispose = () => group.traverse((part) => {
    part.geometry?.dispose()
    part.material?.dispose()
  })
  return group
}

module.exports = { wrapRuns, textDisplayMesh, BILLBOARDS, ITEM_DISPLAYS, displayOrientation, displayTransformation, brightnessOverride, blockModelMesh }
