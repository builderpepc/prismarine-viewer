// The game's keyframe animations (net.minecraft.client.animation: KeyframeAnimation, AnimationChannel), as the models
// file has them (`animations`, by class and field: 'BreezeAnimation.IDLE'): each channel of a part moves it from where
// it rests by what its keyframes give at a time, between them along a straight line or a Catmull-Rom curve.

// Mth.catmullrom
function catmullrom (a, p0, p1, p2, p3) {
  return 0.5 * (2 * p1 + (p2 - p0) * a + (2 * p0 - 5 * p1 + 4 * p2 - p3) * a * a + (3 * p1 - p0 - 3 * p2 + p3) * a * a * a)
}

// What a channel gives at a time in seconds, times `scale` (KeyframeAnimation.Entry.apply): [x, y, z]
function sampleChannel (keyframes, seconds, scale = 1) {
  // (Mth.binarySearch: the first keyframe at or after the time; the one before it, and the one after that)
  let first = keyframes.findIndex(([time]) => seconds <= time)
  if (first < 0) first = keyframes.length
  const prev = Math.max(0, first - 1)
  const next = Math.min(keyframes.length - 1, prev + 1)
  const alpha = next !== prev ? Math.min(1, Math.max(0, (seconds - keyframes[prev][0]) / (keyframes[next][0] - keyframes[prev][0]))) : 0
  // (the interpolation of the keyframe it goes towards)
  if (keyframes[next][3] === 'catmullrom') {
    const p0 = keyframes[Math.max(0, prev - 1)][2]
    const p1 = keyframes[prev][2]
    const p2 = keyframes[next][2]
    const p3 = keyframes[Math.min(keyframes.length - 1, next + 1)][2]
    return [0, 1, 2].map((i) => catmullrom(alpha, p0[i], p1[i], p2[i], p3[i]) * scale)
  }
  const from = keyframes[prev][2]
  const to = keyframes[next][1]
  return [0, 1, 2].map((i) => (from[i] + (to[i] - from[i]) * alpha) * scale)
}

// The time into an animation, in seconds, after so many milliseconds (looping ones start over)
function animationSeconds (animation, millis) {
  const seconds = millis / 1000
  return animation.looping ? seconds % animation.length : seconds
}

/**
 * Pose a game model's parts (gameModels.js `mesh.gameModel.parts`) by animations, each [animation, millis, scale]:
 * every part an animation moves is first put back where it rests (EntityModel.setupAnim resets them), then moved by
 * all of them in turn (ModelPart.offsetPos, offsetRotation, offsetScale; positions in sixteenths).
 */
function animateParts (parts, playing) {
  const moved = new Set()
  for (const [animation] of playing) for (const bone of Object.keys(animation?.bones ?? {})) moved.add(bone)
  for (const bone of moved) {
    for (const group of parts[bone] ?? []) {
      const rest = group.userData.rest ??= { position: group.position.clone(), rotation: group.rotation.clone(), scale: group.scale.clone() }
      group.position.copy(rest.position)
      group.rotation.copy(rest.rotation)
      group.scale.copy(rest.scale)
    }
  }
  for (const [animation, millis, scale = 1] of playing) {
    if (!animation) continue
    const seconds = animationSeconds(animation, millis)
    for (const [bone, channels] of Object.entries(animation.bones)) {
      for (const channel of channels) {
        const [x, y, z] = sampleChannel(channel.keyframes, seconds, scale)
        for (const group of parts[bone] ?? []) {
          if (channel.target === 'rotation') {
            group.rotation.x += x
            group.rotation.y += y
            group.rotation.z += z
          } else if (channel.target === 'position') {
            group.position.x += x / 16
            group.position.y += y / 16
            group.position.z += z / 16
          } else {
            group.scale.x += x
            group.scale.y += y
            group.scale.z += z
          }
        }
      }
    }
  }
}

module.exports = { animateParts, sampleChannel, animationSeconds, catmullrom }
