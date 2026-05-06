'use strict'
/**
 * verify-logic.js — Fast unit checks for Bug 1 and Bug 2, no rendering required.
 *
 * Bug 1: stone_brick_stairs / oak_stairs must have non-empty elements in the
 *        prerendered JSON (proving the air-substring fix in models.js works).
 *
 * Bug 2: BlockEntities registry must recognise chest / ender_chest / shulker_box
 *        and reject ordinary blocks like stone.
 */

const path = require('path')
const { isBlockEntity, BLOCK_ENTITY_NAMES } = require('../viewer/lib/blockEntities')

let failures = 0

function assert (condition, msg) {
  if (condition) {
    console.log('  PASS:', msg)
  } else {
    console.error('  FAIL:', msg)
    failures++
  }
}

// ---------------------------------------------------------------------------
// Stage 1 — Bug 1: prerendered blocksStates for 1.21.4
// ---------------------------------------------------------------------------
console.log('\nStage 1 — Bug 1 (stair blocks have geometry in prerendered JSON)')

let blockStates
try {
  blockStates = require(path.join(__dirname, '../public/blocksStates/1.21.4.json'))
} catch (e) {
  console.error('  ERROR: Could not load public/blocksStates/1.21.4.json —', e.message)
  console.error('  Run `node viewer/prerender.js` first.')
  process.exit(1)
}

function firstVariantElements (name) {
  const state = blockStates[name]
  if (!state) return null
  if (state.variants) {
    const v = Object.values(state.variants)[0]
    if (!v) return null
    const variant = Array.isArray(v) ? v[0] : v
    return variant && variant.model && variant.model.elements
  }
  if (state.multipart) {
    const part = state.multipart[0]
    const apply = Array.isArray(part.apply) ? part.apply[0] : part.apply
    return apply && apply.model && apply.model.elements
  }
  return null
}

for (const stairName of ['stone_brick_stairs', 'oak_stairs', 'dark_oak_stairs', 'warped_stairs']) {
  const elems = firstVariantElements(stairName)
  if (elems === null) {
    // Some block names may not exist in all versions — skip
    console.log('  SKIP:', stairName, '(not in 1.21.4 blockStates)')
    continue
  }
  assert(elems.length > 0, `${stairName} has ${elems.length} elements (expected > 0)`)
}

// Air-family blocks should still be empty
for (const airName of ['cave_air', 'void_air']) {
  const elems = firstVariantElements(airName)
  if (elems === null) {
    console.log('  SKIP:', airName, '(not in blockStates)')
    continue
  }
  assert(elems.length === 0, `${airName} correctly has 0 elements`)
}

// ---------------------------------------------------------------------------
// Stage 2 — Bug 2: BlockEntities registry
// ---------------------------------------------------------------------------
console.log('\nStage 2 — Bug 2 (BlockEntities registry recognises block entity names)')

// Known block entities
for (const name of ['chest', 'trapped_chest', 'ender_chest', 'shulker_box', 'white_shulker_box', 'black_shulker_box']) {
  assert(isBlockEntity(name), `isBlockEntity('${name}') === true`)
}

// Non-entity blocks must be rejected
for (const name of ['stone', 'oak_log', 'grass_block', 'air', 'stone_brick_stairs']) {
  assert(!isBlockEntity(name), `isBlockEntity('${name}') === false`)
}

// Sanity check: total count of block entity names
assert(BLOCK_ENTITY_NAMES.size >= 19, `Registry has ${BLOCK_ENTITY_NAMES.size} entries (expected ≥19: chests + 17 shulker variants)`)

// ---------------------------------------------------------------------------
// Stage 3 — Bug 2: entity texture files exist for key block entity types
// ---------------------------------------------------------------------------
console.log('\nStage 3 — Bug 2 (entity texture files exist after prerender)')

const fs = require('fs')
const texBase = path.join(__dirname, '../public/textures/1.21.4/entity')
const expectedTextures = [
  'chest/normal.png',
  'chest/trapped.png',
  'chest/ender.png',
  'shulker/shulker.png',
  'shulker/shulker_white.png',
  'shulker/shulker_black.png'
]
for (const rel of expectedTextures) {
  const full = path.join(texBase, rel)
  assert(fs.existsSync(full), `Texture exists: entity/${rel}`)
}

// ---------------------------------------------------------------------------
// Result
// ---------------------------------------------------------------------------
console.log('\n---')
if (failures === 0) {
  console.log('All logic checks PASSED')
  process.exit(0)
} else {
  console.log(`${failures} check(s) FAILED`)
  process.exit(1)
}
