const THREE = require('three')

// A fishing line as FishingHookRenderer draws it: from just above the bobber to its owner's hand, sagging, in
// sixteen black pieces of the game's lines (rendertype_lines: each piece a band of the window's line width across the
// screen, Window.getAppropriateLineWidth, drawn a 256th nearer the camera).

// The hand a player fishes with (FishingHookRenderer.getPlayerHandPos, as seen by anyone but the player through their
// own eyes), from where they stand (feet), the game's yaw of their body in radians, the side it is on (1 right,
// -1 left), whether they crouch, and their scale
function handPosition (feet, bodyYaw, side, crouching = false, scale = 1) {
  const sin = Math.sin(bodyYaw)
  const cos = Math.cos(bodyYaw)
  const right = side * 0.35 * scale
  const forward = 0.8 * scale
  // (Player's eye height: standing 1.62, crouching 1.27, times its scale)
  const eye = (crouching ? 1.27 : 1.62) * scale
  return {
    x: feet.x - cos * right - sin * forward,
    y: feet.y + eye + (crouching ? -0.1875 : 0) - 0.45 * scale,
    z: feet.z - sin * right + cos * forward
  }
}

// The line's points, from just above the bobber (`hook`, its place) to `hand` (FishingHookRenderer.stringVertex):
// seventeen [x, y, z], relative to the bobber
function linePoints (hook, hand) {
  const xa = hand.x - (hook.x)
  const ya = hand.y - (hook.y + 0.25)
  const za = hand.z - (hook.z)
  const points = []
  for (let i = 0; i <= 16; i++) {
    const a = i / 16
    points.push([xa * a, ya * (a * a + a) * 0.5 + 0.25, za * a])
  }
  return points
}

const vertexShader = `
  attribute vec3 other;
  attribute float side;
  uniform vec2 screenSize;
  uniform float lineWidth;
  #include <fog_pars_vertex>
  void main () {
    // (rendertype_lines.vsh: VIEW_SCALE, then each end of a piece pushed across the screen by half the width)
    const float SHRINK = 1.0 - (1.0 / 256.0);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vec4 start = projectionMatrix * vec4(mvPosition.xyz * SHRINK, 1.0);
    vec4 end = projectionMatrix * vec4((modelViewMatrix * vec4(other, 1.0)).xyz * SHRINK, 1.0);
    vec3 ndc1 = start.xyz / start.w;
    vec3 ndc2 = end.xyz / end.w;
    vec2 direction = normalize((ndc2.xy - ndc1.xy) * screenSize);
    vec2 offset = vec2(-direction.y, direction.x) * lineWidth / screenSize;
    if (offset.x < 0.0) offset *= -1.0;
    gl_Position = vec4((ndc1 + vec3(offset * side, 0.0)) * start.w, start.w);
    #include <fog_vertex>
  }`

const fragmentShader = `
  #include <fog_pars_fragment>
  void main () {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    #include <fog_fragment>
  }`

// The material of the game's black lines, for a window `size` wide and high
function lineMaterial () {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { screenSize: { value: new THREE.Vector2(640, 360) }, lineWidth: { value: 2.5 } }]),
    vertexShader,
    fragmentShader,
    fog: true,
    side: THREE.DoubleSide
  })
}

// The triangles of a line through `points`: each piece a band, both its ends pushed either way across the screen
function lineGeometry (points) {
  const position = []
  const other = []
  const side = []
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i]
    const b = points[i + 1]
    // (a+, a-, b-; a+, b-, b+)
    for (const [at, to, s] of [[a, b, 1], [a, b, -1], [b, a, -1], [a, b, 1], [b, a, -1], [b, a, 1]]) {
      position.push(...at)
      other.push(...to)
      side.push(s)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('other', new THREE.Float32BufferAttribute(other, 3))
  geometry.setAttribute('side', new THREE.Float32BufferAttribute(side, 1))
  return geometry
}

// A bobber's line, drawn anew as it and its owner move: `show(hook, hand, size)`
class FishingLine extends THREE.Mesh {
  constructor () {
    super(new THREE.BufferGeometry(), lineMaterial())
    this.material.userData.bright = true
    this.frustumCulled = false
  }

  show (hook, hand, { width, height }) {
    this.geometry.dispose()
    this.geometry = lineGeometry(linePoints(hook, hand))
    this.material.uniforms.screenSize.value.set(width, height)
    // (Window.getAppropriateLineWidth)
    this.material.uniforms.lineWidth.value = Math.max(2.5, width / 1920 * 2.5)
  }

  dispose () {
    this.geometry.dispose()
    this.material.dispose()
  }
}

module.exports = { FishingLine, handPosition, linePoints }
