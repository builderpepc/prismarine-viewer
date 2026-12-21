/* eslint-env jest */
const { sampleChannel, animationSeconds, catmullrom } = require('../viewer/lib/keyframes')

describe('keyframe animations (KeyframeAnimation, AnimationChannel)', () => {
  const linear = [[0, [0, 0, 0], [0, 0, 0], 'linear'], [1, [2, 4, 0], [2, 4, 0], 'linear'], [2, [0, 0, 0], [0, 0, 0], 'linear']]

  test('a straight line between keyframes, held at the last', () => {
    expect(sampleChannel(linear, 0.25)).toEqual([0.5, 1, 0])
    expect(sampleChannel(linear, 1.5)).toEqual([1, 2, 0])
    expect(sampleChannel(linear, 3)).toEqual([0, 0, 0])
    // (and scaled: a walk's speed)
    expect(sampleChannel(linear, 0.5, 0.5)).toEqual([0.5, 1, 0])
  })

  test('a Catmull-Rom curve through them where the keyframe gone towards says so (Mth.catmullrom)', () => {
    const curve = linear.map(([t, pre, post]) => [t, pre, post, 'catmullrom'])
    expect(sampleChannel(curve, 0.5)[0]).toBeCloseTo(catmullrom(0.5, 0, 0, 2, 0), 6)
    expect(catmullrom(0, 1, 2, 3, 4)).toBe(2)
    expect(catmullrom(1, 1, 2, 3, 4)).toBe(3)
  })

  test('a looping one starts over', () => {
    expect(animationSeconds({ length: 2, looping: true }, 4500)).toBeCloseTo(0.5, 6)
    expect(animationSeconds({ length: 2, looping: false }, 4500)).toBeCloseTo(4.5, 6)
  })
})
