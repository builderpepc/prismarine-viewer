const THREE = require('three')
const { loadTexture } = globalThis.isElectron ? require('./utils.electron.js') : require('./utils')

// The surfaces of end portals and end gateways as TheEndPortalRenderer and TheEndGatewayRenderer draw them, with
// rendertype_end_portal: the end sky and then layer on layer of the portal's stars, each projected on the screen
// (not on the block), turned, scaled and drifting with the game time, in its own colour. An end portal shows its
// top and bottom, between three eighths and three quarters up its block; a gateway each face not hidden by the
// block beside it.

// rendertype_end_portal.fsh's COLORS
const COLORS = [
  [0.022087, 0.098399, 0.110818], [0.011892, 0.095924, 0.089485], [0.027636, 0.101689, 0.100326], [0.046564, 0.109883, 0.114838],
  [0.064901, 0.117696, 0.097189], [0.063761, 0.086895, 0.123646], [0.084817, 0.111994, 0.166380], [0.097489, 0.154120, 0.091064],
  [0.106152, 0.131144, 0.195191], [0.097721, 0.110188, 0.187229], [0.133516, 0.138278, 0.148582], [0.070006, 0.243332, 0.235792],
  [0.196766, 0.142899, 0.214696], [0.047281, 0.315338, 0.321970], [0.204675, 0.390010, 0.302066], [0.080955, 0.314821, 0.661491]
]

const vertexShader = `
  #include <fog_pars_vertex>
  varying vec4 texProj0;
  void main () {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    // (projection.glsl's projection_from_position)
    texProj0 = gl_Position * 0.5;
    texProj0.xy = vec2(texProj0.x + texProj0.w, texProj0.y + texProj0.w);
    texProj0.zw = gl_Position.zw;
    #include <fog_vertex>
  }`

const fragmentShader = `
  #include <fog_pars_fragment>
  uniform sampler2D sky;
  uniform sampler2D stars;
  uniform float gameTime;
  uniform int layers;
  uniform vec3 colors[16];
  varying vec4 texProj0;

  const mat4 SCALE_TRANSLATE = mat4(
    0.5, 0.0, 0.0, 0.25,
    0.0, 0.5, 0.0, 0.25,
    0.0, 0.0, 1.0, 0.0,
    0.0, 0.0, 0.0, 1.0
  );

  mat2 rotateZ (float angle) {
    return mat2(cos(angle), -sin(angle), sin(angle), cos(angle));
  }

  mat4 portalLayer (float layer) {
    mat4 translate = mat4(
      1.0, 0.0, 0.0, 17.0 / layer,
      0.0, 1.0, 0.0, (2.0 + layer / 1.5) * (gameTime * 1.5),
      0.0, 0.0, 1.0, 0.0,
      0.0, 0.0, 0.0, 1.0
    );
    mat2 rotate = rotateZ(radians((layer * layer * 4321.0 + layer * 9.0) * 2.0));
    mat2 scale = mat2((4.5 - layer / 4.0) * 2.0);
    mat2 turned = scale * rotate;
    return mat4(turned[0][0], turned[0][1], 0.0, 0.0, turned[1][0], turned[1][1], 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0) * translate * SCALE_TRANSLATE;
  }

  void main () {
    vec3 color = texture2DProj(sky, texProj0).rgb * colors[0];
    for (int i = 0; i < 16; i++) {
      if (i >= layers) break;
      color += texture2DProj(stars, texProj0 * portalLayer(float(i + 1))).rgb * colors[i];
    }
    gl_FragColor = vec4(color, 1.0);
    #include <fog_fragment>
  }`

const sharedTextures = new Map()

// A texture as the game samples these (repeated, nearest)
function repeatedTexture (path, ready) {
  const known = sharedTextures.get(path)
  if (known) return ready(known)
  loadTexture(path, (texture) => {
    const map = texture.clone()
    map.needsUpdate = true
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.magFilter = map.minFilter = THREE.NearestFilter
    // (v from the picture's first row, as the game uploads it)
    map.flipY = false
    sharedTextures.set(path, map)
    ready(map)
  })
}

// The material of a portal's surface: `layers` 15 for an end portal, 16 for a gateway (PORTAL_LAYERS)
function portalMaterial (version, layers) {
  const material = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      sky: { value: null },
      stars: { value: null },
      gameTime: { value: 0 },
      layers: { value: layers },
      colors: { value: COLORS.map((rgb) => new THREE.Vector3(...rgb)) }
    }]),
    vertexShader,
    fragmentShader,
    fog: true
  })
  material.userData.bright = true
  repeatedTexture(`textures/${version}/environment/end_sky.png`, (map) => { material.uniforms.sky.value = map })
  repeatedTexture(`textures/${version}/entity/end_portal/end_portal.png`, (map) => { material.uniforms.stars.value = map })
  return material
}

// The corners of each face of a box from `low` to `high` (FaceInfo's order: seen from outside, counter-clockwise)
const FACE_CORNERS = {
  down: ([x0, y0, z0], [x1, y1, z1]) => [[x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1]],
  up: ([x0, y0, z0], [x1, y1, z1]) => [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]],
  north: ([x0, y0, z0], [x1, y1, z1]) => [[x1, y1, z0], [x1, y0, z0], [x0, y0, z0], [x0, y1, z0]],
  south: ([x0, y0, z0], [x1, y1, z1]) => [[x0, y1, z1], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1]],
  west: ([x0, y0, z0], [x1, y1, z1]) => [[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]],
  east: ([x0, y0, z0], [x1, y1, z1]) => [[x1, y1, z1], [x1, y0, z1], [x1, y0, z0], [x1, y1, z0]]
}

// The triangles of the faces named, of a box (in its block)
function boxFaces (faces, low, high) {
  const position = []
  for (const face of faces) {
    const corners = FACE_CORNERS[face](low, high)
    for (const index of [0, 1, 2, 0, 2, 3]) position.push(...corners[index])
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  return geometry
}

const FACES = ['down', 'up', 'north', 'south', 'west', 'east']

// An end portal's surface or a gateway's: `faces`, those a gateway shows (all, unless said)
class PortalSurface extends THREE.Mesh {
  constructor (blockName, version, faces = FACES) {
    const portal = blockName === 'end_portal'
    // (TheEndPortalRenderer.TRANSFORMATION: from 0.375 up to 0.75, its top and bottom only)
    super(portal ? boxFaces(['down', 'up'], [0, 0.375, 0], [1, 0.75, 1]) : boxFaces(faces, [0, 0, 0], [1, 1, 1]), portalMaterial(version, portal ? 15 : 16))
    this.portal = portal
  }

  // The faces a gateway shows, as they change (Block.shouldRenderFace against what is beside it)
  showFaces (faces) {
    if (this.portal) return
    const key = faces.join()
    if (this.faces === key) return
    this.faces = key
    this.geometry.dispose()
    this.geometry = boxFaces(faces, [0, 0, 0], [1, 1, 1])
  }

  // GlobalSettingsUniform's GameTime: the world's age within a day, over a day
  setGameTime (age) {
    const whole = Math.floor(age)
    this.material.uniforms.gameTime.value = ((((whole % 24000) + 24000) % 24000) + (age - whole)) / 24000
  }

  dispose () {
    this.geometry.dispose()
    this.material.dispose()
    this.beam?.dispose()
  }
}

module.exports = { PortalSurface, FACES }
