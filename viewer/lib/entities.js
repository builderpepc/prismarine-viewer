const THREE = require('three')
const { boltGeometry, boltMaterial, Bolt } = require('./lightning')
const { displayOrientation, displayTransformation, brightnessOverride, blockModelMesh, textDisplayMesh, ITEM_DISPLAYS } = require('./display')
const { loadFont, layoutText } = require('./gameFont')
const TWEEN = require('@tweenjs/tween.js')

const Entity = require('./entity/Entity')
const { getItemMesh, animateItem } = require('./entity/Item')
const { dispose3 } = require('./dispose')
const { javaRandom } = require('./blockRandom')
const { FishingLine, handPosition } = require('./fishing')
const { animateParts } = require('./keyframes')
const { loadTexture } = globalThis.isElectron ? require('./utils.electron.js') : require('./utils')
const { gameData, sortWind, sortQuads, buildLayers, gameEntity, gamePartCubes, slideSwirls, hasGameModel, gameModelFar, gameModelBox, variantNames, gameEntityMesh, poseGameModel, showSkinParts, hangCape, flapCape, rotateGameModelPart, faceGameModel, REST_AGE, withTexture, texturePath, saddle, wearOnBody } = require('./gameModels')
const { flameMesh, faceFlames } = require('./entity/flame')
const { leashMesh, placeLeash, turnedOffset } = require('./entity/leash')
const { wearArmour, holdItems, thrustSpear, kineticOf, swingOf, undress, itemName, glints, lookOf, heldItemKey } = require('./wearing')
const { humanoidPose, armPoses } = require('./humanoid')
const { Living, fallen } = require('./living')
const { NameTag, tagHeight, tagKey, quadsMesh, glyphCorners } = require('./nameTag')
const { hurtOverlay } = require('./shading')

const unknownTypes = new Set()

// The built-in registries the wire numbers villagers by (net.minecraft.world.entity.npc.villager
// VillagerType and VillagerProfession, in the order they are registered)
const VILLAGER_TYPES = ['desert', 'jungle', 'plains', 'savanna', 'snow', 'swamp', 'taiga']
const VILLAGER_PROFESSIONS = ['none', 'armorer', 'butcher', 'cartographer', 'cleric', 'farmer', 'fisherman', 'fletcher', 'leatherworker', 'librarian', 'mason', 'nitwit', 'shepherd', 'toolsmith', 'weaponsmith']
// Types whose `variant` metadata is a member of a data pack registry
const REGISTRY_VARIANTS = new Set(['cat', 'wolf', 'cow', 'pig', 'chicken', 'frog'])
const NUMBERED_VARIANTS = new Set(['llama', 'trader_llama', 'parrot', 'axolotl'])

// A registry member's number as entity metadata carries it (a bare number, or { variantId })
function registryIndex (value) {
  if (typeof value === 'number') return value
  if (value && typeof value === 'object') return value.variantId ?? value.id
  return undefined
}

/**
 * The game model (gameModels.js) for an entity of a type with this look-deciding metadata
 * (worldView.js's `meta`), most particular first: `sheep#c14#baby`, else `sheep#baby`, else `sheep`.
 * A mob that is about to strike or shoot has its arms up, by what it holds (`equipment`: zombie#aggressive,
 * skeleton#aggressive#bow). Undefined when the game's models have none.
 */
function gameModelKey (name, meta = {}, equipment) {
  const baby = meta.baby ? '#baby' : ''
  const looks = []
  if (name === 'sheep' && typeof meta.wool === 'number') {
    // Sheep: the low four bits are the wool's colour, 16 is shorn
    looks.push((meta.wool & 16) ? '#sheared' : `#c${meta.wool & 15}`)
  } else if ((name === 'villager' || name === 'zombie_villager') && meta.villager_data) {
    const data = meta.villager_data
    // (a young one's picture is its biome's alone, whatever its trade: VillagerProfessionLayer; but the trade's hat, which
    // it does not wear, still takes the place of the biome's)
    const type = VILLAGER_TYPES[data.villagerType ?? data.type]
    if (meta.baby) looks.push(...(hidesTypeHat(type, VILLAGER_PROFESSIONS[data.villagerProfession ?? data.profession]) ? [`#${type}#hatless`] : []), `#${type}`)
    else looks.push(`#${VILLAGER_TYPES[data.villagerType ?? data.type]}#${VILLAGER_PROFESSIONS[data.villagerProfession ?? data.profession]}`)
  } else if (name === 'horse' && typeof meta.type_variant === 'number') {
    // Horse.getTypeVariant: the low byte is the coat, the next the markings over it (HorseMarkingLayer)
    const markings = (meta.type_variant >> 8) & 255
    if (markings > 0) looks.push(`#${meta.type_variant & 255}#${markings}`)
    looks.push(`#${meta.type_variant & 255}`)
  } else if (REGISTRY_VARIANTS.has(name) && registryIndex(meta.variant) !== undefined) {
    looks.push(`#${variantNames(name)[registryIndex(meta.variant)]}`)
  } else if (NUMBERED_VARIANTS.has(name) && typeof meta.variant === 'number') {
    looks.push(`#${meta.variant}`)
  } else if (name === 'painting' && registryIndex(meta.painting_variant) !== undefined) {
    looks.push(`#${variantNames(name)[registryIndex(meta.painting_variant)]}`)
  } else if (name === 'mooshroom' && (meta.type === 1 || meta.type === 'brown')) {
    looks.push('#brown')
  } else if (name === 'fox' && (meta.type === 1 || meta.type === 'snow')) {
    looks.push('#snow')
  } else if (name === 'panda' && typeof meta.main_gene === 'number') {
    // (Panda.Gene.getVariantFromGenes: a recessive main gene, brown's or weak's, shows only where the hidden one is the same)
    const gene = meta.main_gene === meta.hidden_gene || !(meta.main_gene === 4 || meta.main_gene === 5) ? meta.main_gene : 0
    const variant = PANDA_GENES[gene]
    if (variant && variant !== 'normal') looks.push(`#${variant}`)
  } else if (name === 'rabbit' && typeof meta.type === 'number') {
    looks.push(`#${meta.type}`)
  } else if ((name === 'slime' || name === 'magma_cube') && typeof meta.size === 'number') {
    looks.push(`#${meta.size - 1}`)
  } else if (name === 'pufferfish' && typeof meta.puff_state === 'number') {
    looks.push(`#${meta.puff_state}`)
  } else if (name === 'shulker' && typeof meta.color === 'number' && meta.color < 16) {
    looks.push(`#c${meta.color}`)
  } else if (name === 'tropical_fish' && typeof meta.type_variant === 'number') {
    // TropicalFish.packVariant: the shape in the low byte, the pattern in the next (its colours above them:
    // tropicalFishColours)
    looks.push(`#${meta.type_variant & 255}#${(meta.type_variant >> 8) & 255}`)
  } else if (name === 'creeper' && meta.is_powered) {
    looks.push('#charged')
  } else if (name === 'wither' && typeof meta.health === 'number' && meta.health <= 150) {
    // (WitherBoss.isPowered: at half its health of 300, or less)
    looks.push('#armor')
  } else if (name === 'armor_stand' && typeof meta.client_flags === 'number') {
    // ArmorStand: 1 small, 4 arms, 8 no base plate
    const flags = meta.client_flags
    looks.push(`${flags & 4 ? '#arms' : ''}${flags & 8 ? '#nobase' : ''}${flags & 1 ? '#small' : ''}`)
  }
  // (a tamed wolf, TamableAnimal's flags bit 4: its variant's tamed picture, and a collar)
  if (name === 'wolf' && typeof meta.flags === 'number' && (meta.flags & 4) !== 0) looks.unshift(looks.length > 0 ? `${looks[0]}#tame` : '#tame')
  const arms = raisedArms(name, meta, itemName(equipment?.[0]), equipment?.[0])
  const keys = [...arms.map(look => name + look + baby), ...arms.map(look => name + look), ...looks.map(look => name + look + baby), ...looks.map(look => name + look), name + baby, name]
  return keys.find(hasGameModel)
}

// The looks of a mob whose arms are posed by its anger and its weapon, most particular first
// (SkeletonModel, AnimationUtils.animateZombieArms, IllagerModel, PiglinModel; the mob flags' bit 4 is
// Mob.isAggressive)
// The hats the game's villager pictures declare (their .mcmeta files' villager.hat): the type's shows unless the
// trade's is full, or partial over a full one (VillagerProfessionLayer)
const FULL_HAT_TRADES = new Set(['farmer', 'fisherman', 'fletcher', 'librarian', 'shepherd'])
const FULL_HAT_TYPES = new Set(['desert', 'snow'])
function hidesTypeHat (type, profession) {
  return FULL_HAT_TRADES.has(profession) || (profession === 'butcher' && FULL_HAT_TYPES.has(type))
}

const PANDA_GENES = ['normal', 'lazy', 'worried', 'playful', 'brown', 'weak', 'aggressive']

const zombieArmMobs = new Set(['zombie', 'husk', 'drowned', 'zombie_villager', 'zombified_piglin'])

function raisedArms (name, meta, weapon, item) {
  // (AnimationUtils.animateZombieArms: a young one holding something lets its arms hang)
  if (zombieArmMobs.has(name) && meta.baby && weapon) return ['#armed']
  if (name === 'pillager') return weapon === 'crossbow' ? ['#crossbow'] : []
  if (name === 'piglin' && weapon === 'crossbow' && item.charged) return ['#charged']
  if (typeof meta.mob_flags !== 'number' || !(meta.mob_flags & 4)) return []
  if (name === 'piglin' || name === 'piglin_brute') return weapon && /_(sword|axe|spear)$/.test(weapon) ? ['#aggressive#melee'] : []
  if (weapon === 'bow' || weapon === 'trident') return [`#aggressive#${weapon}`, '#aggressive']
  return ['#aggressive']
}

/**
 * How far off an entity is still drawn, in blocks, as the game decides it (Entity.shouldRenderAtSqrDistance):
 * what the game's models file says for its type where there is one, else the rule most types have, 64
 * times the mean side of its box. Times `viewScale` (Options: the render distance over 8 chunks, held
 * between 1 and 2.5, times the Entity Distance setting). A dropped item, a quarter of a block across,
 * is gone at 16 blocks.
 */
function drawDistance (name, width, height, viewScale = 1) {
  const far = (name && gameModelFar(name)) ?? ((2 * (width ?? 1) + (height ?? 1)) / 3) * 64
  return far * viewScale
}

// Entities that hang on a block: the server sends the block they are in, not where they are
const HANGING = new Set(['item_frame', 'glow_item_frame', 'painting'])

/**
 * Where a hanging entity is, from the block the server names for it, as the game works it out
 * (BlockAttachedEntity.recalculateBoundingBox with ItemFrame.createBoundingBox and
 * Painting.calculateBoundingBox): the block's middle moved 0.46875 back against the wall, and a painting
 * of even width or height half a block to its left or up. `yaw` and `pitch` are the viewer's (a frame on
 * a floor or a ceiling looks straight up or down); `box` is the entity's size facing south.
 */
function hangingPosition (name, block, yaw = 0, pitch = 0, box) {
  const vertical = Math.abs(pitch) > 1
  const facing = vertical ? [0, Math.sign(pitch), 0] : [Math.round(-Math.sin(yaw)), 0, Math.round(-Math.cos(yaw))]
  const at = [Math.floor(block.x) + 0.5 - facing[0] * 0.46875, Math.floor(block.y) + 0.5 - facing[1] * 0.46875, Math.floor(block.z) + 0.5 - facing[2] * 0.46875]
  if (name === 'painting' && box && !vertical) {
    // (Direction.getCounterClockWise of the way it faces)
    const left = [facing[2], 0, -facing[0]]
    const across = Math.round(box[0]) % 2 === 0 ? 0.5 : 0
    at[0] += left[0] * across
    at[2] += left[2] * across
    if (Math.round(box[1]) % 2 === 0) at[1] += 0.5
  }
  return { x: at[0], y: at[1], z: at[2] }
}

// An armour stand's pose metadata and the model parts each turns (ArmorStandModel.setupAnim: the sticks
// turn with the body)
const STAND_POSES = {
  head_pose: ['head'],
  body_pose: ['body', 'left_body_stick', 'right_body_stick', 'shoulder_stick'],
  left_arm_pose: ['left_arm'],
  right_arm_pose: ['right_arm'],
  left_leg_pose: ['left_leg'],
  right_leg_pose: ['right_leg']
}

// Dress a game model in what its entity wears and has in its hands. (What an item in use looks like changes
// as it is used: Entities.animate keeps that up.)
function dress (mesh, entity) {
  const meta = entity.meta ?? {}
  const equipment = entity.equipment
  if (equipment || mesh.armour) {
    const changed = wearArmour(mesh, equipment, entity.version, entity.cape)
    const chest = itemName(equipment?.[4])
    if (changed) hangCape(mesh, chest === 'elytra' ? 'wings' : /_chestplate$/.test(chest) ? 'armour' : undefined)
  }
  mesh.holds = { main: equipment?.[0] ?? null, off: equipment?.[1] ?? null, head: equipment?.[5] ?? null }
  // (Avatar: 0 is the left hand; Mob's flags have bit 2 for the left-handed)
  mesh.mainArm = meta.player_main_hand === 0 || (typeof meta.mob_flags === 'number' && (meta.mob_flags & 2)) ? 'left' : 'right'
  if (mesh.gameModel.avatar) showSkinParts(mesh, meta.player_mode_customisation ?? 127)
  // (EnderMan's DATA_CREEPY: angry)
  mesh.creepy = !!meta.creepy
  // (a bat's: resting)
  mesh.batFlags = meta.flags
  holdWhat(mesh)
}

// Put into a mesh's hands what its entity holds at this moment (`use`: { using, useTicks })
function holdWhat (mesh, use = mesh.use ?? {}) {
  mesh.use = use
  if (mesh.holds) holdItems(mesh, mesh.holds, { mainArm: mesh.mainArm, fishing: !!mesh.fishing, ...use }, mesh.version)
}

// LivingEntity's flags: 1 is using an item, 2 with the off hand
function usedHand (meta = {}) {
  const flags = meta.living_entity_flags
  return typeof flags === 'number' && (flags & 1) ? (flags & 2 ? 'off' : 'main') : null
}

// Entity's flags: 2 is the sneak key held (which a name tag goes by), 32 invisible. The pose (5 is
// crouching) is what the body goes by.
const isSneaking = (meta = {}) => (Number(meta.shared_flags ?? 0) & 2) !== 0
const isInvisible = (meta = {}) => (Number(meta.shared_flags ?? 0) & 32) !== 0
// (1: on fire, which the client shows by its flames: Entity.isOnFire, displayFireAnimation; 64 glowing)
const isOnFire = (meta = {}) => (Number(meta.shared_flags ?? 0) & 1) !== 0
const isGlowing = (meta = {}) => (Number(meta.shared_flags ?? 0) & 64) !== 0
const CROUCHING = 5
const isCrouching = (meta = {}) => meta.pose === undefined ? isSneaking(meta) : meta.pose === CROUCHING || meta.pose === 'crouching'

// What an entity's metadata and equipment do to a game model beyond choosing it
// A villager's badge, by its level (VillagerProfessionLayer: stone, iron, gold, emerald, diamond); the file has
// the first
const LEVEL_BADGES = ['stone', 'iron', 'gold', 'emerald', 'diamond']
function levelBadge (mesh, level, version) {
  const badge = LEVEL_BADGES[Math.min(5, Math.max(1, level)) - 1]
  mesh.traverse(({ material }) => {
    const texture = material?.userData.texture
    if (typeof texture !== 'string' || !/\/profession_level\/[a-z]+\.png$/.test(texture)) return
    const wanted = texture.replace(/[a-z]+\.png$/, `${badge}.png`)
    if (wanted === texture) return
    material.userData.texture = wanted
    withTexture(texturePath(version, wanted), (map) => {
      // (unless it has been changed again meanwhile)
      if (material.userData.texture !== wanted) return
      material.map = map
      material.needsUpdate = true
    })
  })
}

function applyLook (mesh, entity) {
  const meta = entity.meta ?? {}
  dress(mesh, entity)
  if (entity.name === 'wolf') dressWolf(mesh, meta)
  // (a pet told to sit: TamableAnimal's flags bit 1)
  if (mesh.gameModel) mesh.gameModel.sitting = SITTERS.has(entity.name) && typeof meta.flags === 'number' && (meta.flags & 1) !== 0
  // (a saddle, in its slot: EquipmentSlot.SADDLE)
  saddle(mesh, entity.name, !!entity.equipment?.[7], entity.version)
  // (and what it wears on its body: EquipmentSlot.BODY)
  wearOnBody(mesh, entity.name, entity.equipment?.[6] ?? null, entity.version)
  if ((entity.name === 'villager' || entity.name === 'zombie_villager') && typeof meta.villager_data?.level === 'number') levelBadge(mesh, meta.villager_data.level, entity.version)
  if (entity.name === 'tropical_fish' && typeof meta.type_variant === 'number') {
    // the body takes the variant's base colour, the pattern its pattern's (TropicalFishRenderer, TropicalFishPatternLayer)
    const colours = [(meta.type_variant >> 16) & 255, (meta.type_variant >>> 24) & 255].map(dye => hexRgb(DYE_COLOURS[dye] ?? DYE_COLOURS[0]))
    mesh.traverse(({ material }) => {
      const colour = colours[material?.userData.layer]
      if (colour) material.userData.tint = colour
    })
  }
  // ExperienceOrbRenderer: the orb's picture is one of eleven, by how much it is worth (ExperienceOrb.getIcon); the
  // file's is the first
  if (entity.name === 'experience_orb' && typeof meta.value === 'number' && mesh.orbIcon !== orbIcon(meta.value)) {
    const shift = [(orbIcon(meta.value) % 4 - (mesh.orbIcon ?? 0) % 4) * 0.25, (Math.floor(orbIcon(meta.value) / 4) - Math.floor((mesh.orbIcon ?? 0) / 4)) * 0.25]
    mesh.orbIcon = orbIcon(meta.value)
    mesh.traverse(({ geometry }) => {
      const uv = geometry?.attributes.uv
      if (!uv) return
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + shift[0], uv.getY(i) + shift[1])
      uv.needsUpdate = true
    })
  }
  // PhantomRenderer.scale
  if (entity.name === 'phantom') mesh.children[0].scale.setScalar(1 + 0.15 * (meta.size ?? 0))
  if (entity.name === 'armor_stand') {
    for (const [key, parts] of Object.entries(STAND_POSES)) {
      const pose = meta[key]
      if (!pose) continue
      // (net.minecraft.core.Rotations x, y, z, which minecraft-protocol names pitch, yaw, roll)
      for (const part of parts) rotateGameModelPart(mesh, part, [pose.pitch ?? pose.x ?? 0, pose.yaw ?? pose.y ?? 0, pose.roll ?? pose.z ?? 0])
    }
  }
  const framing = JSON.stringify([entity.frameItem ?? null, meta.rotation ?? 0, entity.frameGlint, entity.frameLook, !!entity.mapShown])
  if ((entity.name === 'item_frame' || entity.name === 'glow_item_frame') && mesh.framed !== framing) {
    mesh.framed = framing
    if (mesh.framedItem) {
      mesh.framedItem.parent.remove(mesh.framedItem)
      dispose3(mesh.framedItem)
      mesh.framedItem = null
    }
    const map = entity.mapShown ? entity.maps?.get(entity.frameLook?.map) : undefined
    if (map) {
      // ItemFrameRenderer.submit for a map: as an item is placed, then turned a quarter for each two steps of the
      // frame's rotation and half round, the map's 128 pixels to the block, a little before the frame
      const holder = new THREE.Group()
      holder.position.set(0, 0, 0.46875)
      holder.rotation.set(0, Math.PI, 0)
      const inner = new THREE.Group()
      inner.position.set(0, 0, isInvisible(meta) ? 0.5 : 0.4375)
      inner.rotation.set(0, 0, ((meta.rotation ?? 0) % 4) * Math.PI / 2)
      const material = new THREE.MeshBasicMaterial({ map: map.texture, alphaTest: 0.1 })
      // (a glow frame's map at block light 13: ItemFrameRenderer.getLightCoords; setLight)
      if (entity.name === 'glow_item_frame') material.userData.glowFrame = true
      inner.add(new THREE.Mesh(MAP_QUAD, material))
      // (and the markers a frame shows: MapRenderer.render)
      const markers = mapMarkers(map.icons, entity.version, entity.name === 'glow_item_frame')
      inner.add(markers)
      holder.add(inner)
      holder.dispose = () => {
        material.dispose()
        markers.dispose()
      }
      mesh.children[0].add(holder)
      mesh.framedItem = holder
    } else if (entity.frameItem) {
      // ItemFrameRenderer.submit, for a frame facing south as the model is: out to the wall's face
      // (0.46875), turned half round, back by 0.4375, turned an eighth for each step of the item's
      // rotation, at half size
      const shown = { name: entity.frameItem, glint: entity.frameGlint, ...entity.frameLook }
      const item = getItemMesh(heldItemKey(shown), entity.version, () => new THREE.Object3D(), 'fixed', { glint: glints(shown), patterned: lookOf(shown) })
      const holder = new THREE.Group()
      holder.position.set(0, 0, 0.46875)
      holder.rotation.set(0, Math.PI, 0)
      const inner = new THREE.Group()
      inner.position.set(0, 0, 0.4375)
      inner.rotation.set(0, 0, (meta.rotation ?? 0) * Math.PI / 4)
      inner.scale.setScalar(0.5)
      inner.add(item)
      holder.add(inner)
      holder.dispose = () => dispose3(item)
      mesh.children[0].add(holder)
      mesh.framedItem = holder
    }
  }
}

// The file's model for an entity: a player's by the width of their arms, any other's by its metadata
function modelKey (entity) {
  // (a frame holding a map the client has: the frame ItemFrameRenderer draws about a map)
  if ((entity.name === 'item_frame' || entity.name === 'glow_item_frame') && entity.mapShown && hasGameModel(`${entity.name}#map`)) return `${entity.name}#map`
  if (entity.name !== 'player') return entity.name ? gameModelKey(entity.name, entity.meta, entity.equipment) : undefined
  return ['player#slim', 'player'].slice(entity.skinModel === 'slim' ? 0 : 1).find(hasGameModel)
}

function defaultSkinPath (entity, version) {
  if (!entity.defaultSkin) return undefined
  return `textures/${version}/entity/player/${entity.skinModel === 'slim' ? 'slim' : 'wide'}/${entity.defaultSkin}.png`
}

function getEntityMesh (entity, scene, version) {
  // A dropped item is its own item's model, and the stack only arrives after the spawn.
  if (entity.itemName) {
    const shown = { name: entity.itemName, glint: entity.itemGlint, ...entity.itemLook }
    const mesh = getItemMesh(heldItemKey(shown), version, () => missingModel(entity), 'ground', { count: entity.itemCount, seed: entity.itemId, glint: glints(shown), patterned: lookOf(shown) })
    if (entity.name === 'ominous_item_spawner' && mesh.item) mesh.item.spawner = true
    return mesh
  }
  if (entity.name === 'item' || entity.name === 'ominous_item_spawner') return null
  // (what the game draws nothing of: an interaction, an area effect cloud, a marker, NoopRenderer)
  if (NOTHING_DRAWN.has(entity.name) || gameEntity(entity.name)?.renderer === 'NoopRenderer') return new THREE.Object3D()
  if (entity.name === 'lightning_bolt') return boltMesh()
  if (DISPLAYED.has(entity.name)) return displayMesh(entity.name)
  // The game's own model where the game's models have been loaded
  const key = modelKey(entity)
  if (key) {
    const worn = entity.name === 'player' ? { skin: entity.skin ?? defaultSkinPath(entity, version), cape: entity.cape } : {}
    const mesh = gameEntityMesh(key, version, worn)
    mesh.modelKey = key
    mesh.version = version
    // (the entity's own layers, before anything is put on it: what invisibility hides)
    mesh.traverse(({ material }) => { if (material?.userData.layer !== undefined) material.userData.own = true })
    // (what is alive walks, strikes and is hurt: the file marks what reddens. An armour stand stands as its
    // own metadata has it.)
    if (entity.name !== 'armor_stand' && (mesh.gameModel.avatar || mesh.gameModel.moving.length > 0 || gameEntity(key).layers.some(layer => layer.ov))) mesh.living = new Living()
    return mesh
  }
  if (entity.name) {
    try {
      const textures = {}
      if (entity.skin) textures.default = entity.skin
      // (a player without a skin of their own: the game's default skin for their UUID)
      else if (entity.name === 'player' && entity.defaultSkin) textures.default = defaultSkinPath(entity, version)
      if (entity.cape) textures.cape = entity.cape
      const model = entity.name === 'player' && entity.skinModel === 'slim' ? 'player_slim' : entity.name
      const e = new Entity('1.16.4', model, scene, textures)

      const limbs = {}
      for (const name of ['leftArm', 'rightArm', 'leftLeg', 'rightLeg']) limbs[name] = e.mesh.getObjectByName(name)
      if (Object.values(limbs).every(Boolean)) {
        e.mesh.limbs = limbs
        e.mesh.zombieArms = zombieArmMobs.has(entity.name)
      }
      e.mesh.living = new Living()

      return e.mesh
    } catch (err) {
      // An entity type with no model here is drawn as a plain box: say so once per type, not with a
      // stack trace every time one comes into view
      if (!unknownTypes.has(entity.name)) {
        unknownTypes.add(entity.name)
        console.log(`prismarine-viewer: no model for entity "${entity.name}" (${err.message}); drawing a box`)
      }
    }
  }

  return missingModel(entity)
}

const NOTHING_DRAWN = new Set(['interaction', 'area_effect_cloud', 'marker'])

function missingModel (entity) {
  const geometry = new THREE.BoxGeometry(entity.width, entity.height, entity.width)
  geometry.translate(0, entity.height / 2, 0)
  const material = new THREE.MeshBasicMaterial({ color: 0xff00ff })
  const cube = new THREE.Mesh(geometry, material)
  return cube
}

// The entities drawn as a display is (display.js): what they show is put in once it is known
const DISPLAYED = new Set(['block_display', 'item_display', 'text_display', 'falling_block', 'tnt'])

function displayMesh (kind) {
  const root = new THREE.Group()
  const orient = new THREE.Group()
  const transform = new THREE.Group()
  transform.matrixAutoUpdate = false
  root.add(orient)
  orient.add(transform)
  root.display = { kind, orient, transform, content: null, shows: undefined }
  root.dispose = () => root.display.content?.dispose?.()
  return root
}

// Put in what a display shows, where that has changed: a block (once its model is known), an item, text.
// `record`: what is known of the entity; `blockModelOf(stateId)`, `blockAtlas()`: the viewer's
function fillDisplay (mesh, record, version, blockModelOf, blockAtlas) {
  const display = mesh.display
  const meta = record?.meta ?? {}
  // (FallingBlockRenderer: the block about its middle at the bottom; a display's at its corner, transformed;
  // primed TNT's, swelling as its fuse runs out: placeTnt)
  if (display.kind === 'falling_block') display.transform.matrix.makeTranslation(-0.5, 0, -0.5)
  else if (display.kind !== 'tnt') display.transform.matrix.copy(displayTransformation(meta))
  display.transform.matrixWorldNeedsUpdate = true
  let shows
  if (display.kind === 'block_display' || display.kind === 'falling_block' || display.kind === 'tnt') {
    const state = display.kind === 'falling_block' ? record?.blockState : meta.block_state
    shows = typeof state === 'number' && state !== 0 ? `block:${state}` : null
  } else if (display.kind === 'item_display') {
    // (its item: a name, or with what else it shows, as shownItem has it)
    const item = meta.item_stack
    shows = itemName(item) ? JSON.stringify(['item', item, meta.item_display ?? 0]) : null
  } else if (display.kind === 'text_display') {
    shows = JSON.stringify(['text', meta.text ?? [], meta.line_width, meta.background_color, meta.text_opacity, meta.style_flags])
  }
  if (shows === display.shows && (display.content || shows === null)) return
  if (display.content) {
    display.transform.remove(display.content)
    display.content.dispose?.()
    display.content = null
  }
  display.shows = shows
  if (!shows) return
  if (display.kind === 'text_display') {
    // (once the font has loaded, if the text is still the same)
    loadFont(version, (font) => {
      if (display.shows !== shows || display.content) return
      display.content = textDisplayMesh(meta, font)
      display.transform.add(display.content)
    })
    return
  }
  if (shows.startsWith('block:')) {
    const faces = blockModelOf?.(Number(shows.slice(6)))
    const atlas = blockAtlas?.()
    // (not known yet: asked again each frame, Entities.animate)
    if (!faces || !atlas) {
      display.shows = undefined
      return
    }
    display.content = blockModelMesh(faces, atlas)
  } else {
    // (ItemDisplayRenderer: the item turned half round, in the pose its context gives it)
    const item = meta.item_stack
    const context = ITEM_DISPLAYS[meta.item_display ?? 0] ?? 'none'
    const holder = new THREE.Group()
    holder.rotation.y = Math.PI
    const made = getItemMesh(heldItemKey(item), version, () => new THREE.Object3D(), context, { glint: glints(item), patterned: lookOf(item) })
    holder.add(made)
    holder.dispose = () => made.dispose?.()
    display.content = holder
  }
  display.transform.add(display.content)
}

// EndCrystalRenderer.getY: how far the crystal hangs below its middle, by its age
function crystalY (age) {
  const hh = Math.sin(age * 0.2) / 2 + 0.5
  return (hh * hh + hh) * 0.4 - 1.4
}

const SIN_45 = Math.sin(Math.PI / 4)
const CRYSTAL_AXIS = new THREE.Vector3(SIN_45, 0, SIN_45)
const UP = new THREE.Vector3(0, 1, 0)

// An end crystal at an age (EndCrystalModel.setupAnim): its glass and cube bob and spin, each about a tilted axis;
// its base only where it shows one
function poseEndCrystal (mesh, age, showsBottom) {
  const parts = mesh.gameModel.parts
  const tilt = new THREE.Quaternion().setFromAxisAngle(CRYSTAL_AXIS, Math.PI / 3)
  const spin = new THREE.Quaternion().setFromAxisAngle(UP, age * 3 * DEGREE)
  for (const group of parts.outer_glass ?? []) {
    group.position.y = (24 + crystalY(age) * 16 / 2) / 16
    group.quaternion.copy(spin).multiply(tilt)
  }
  for (const group of [...(parts.inner_glass ?? []), ...(parts.cube ?? [])]) group.quaternion.copy(tilt).multiply(spin)
  for (const group of parts.base ?? []) group.visible = showsBottom
}

// The triangles of an end crystal's beam to the block it aims at (EnderDragonRenderer.submitCrystalBeams, as
// EndCrystalRenderer gives it): from two blocks above the block's middle, narrow and dark, to the crystal, wide and
// light, the texture running along it with the crystal's age. `offset`: the block's middle less the crystal's place.
// { position, normal, uv, color } in the crystal's place, the world's axes
function crystalBeam (offset, age) {
  const dx = -offset.x
  const dy = -offset.y + crystalY(age)
  const dz = -offset.z
  const horizontal = Math.sqrt(dx * dx + dz * dz)
  const length = Math.sqrt(dx * dx + dy * dy + dz * dz)
  const pose = new THREE.Matrix4().makeTranslation(offset.x, offset.y + 2, offset.z)
    .multiply(new THREE.Matrix4().makeRotationY(-Math.atan2(dz, dx) - Math.PI / 2))
    .multiply(new THREE.Matrix4().makeRotationX(-Math.atan2(horizontal, dy) - Math.PI / 2))
  const normal = new THREE.Vector3(0, -1, 0).transformDirection(pose)
  const v0 = -age * 0.01
  const v1 = length / 32 - age * 0.01
  const out = { position: [], normal: [], uv: [], color: [] }
  let lastSin = 0
  let lastCos = 0.75
  let lastU = 0
  for (let i = 1; i <= 8; i++) {
    const sin = Math.sin(i * Math.PI * 2 / 8) * 0.75
    const cos = Math.cos(i * Math.PI * 2 / 8) * 0.75
    const u = i / 8
    const corners = [[lastSin * 0.2, lastCos * 0.2, 0, lastU, v0, 0], [lastSin, lastCos, length, lastU, v1, 1], [sin, cos, length, u, v1, 1], [sin * 0.2, cos * 0.2, 0, u, v0, 0]]
    for (const index of [0, 1, 2, 0, 2, 3]) {
      const [x, y, z, cu, cv, shade] = corners[index]
      const at = new THREE.Vector3(x, y, z).applyMatrix4(pose)
      out.position.push(at.x, at.y, at.z)
      out.normal.push(normal.x, normal.y, normal.z)
      out.uv.push(cu, cv)
      out.color.push(shade, shade, shade)
    }
    lastSin = sin
    lastCos = cos
    lastU = u
  }
  return out
}

// Where an end crystal's beam aims, as metadata has it (an optional block position), or null
function beamTarget (value) {
  if (!value || typeof value !== 'object') return null
  const [x, y, z] = Array.isArray(value) ? value : [value.x, value.y, value.z]
  return [x, y, z].every((n) => typeof n === 'number') ? { x, y, z } : null
}

// Draw an end crystal as it is at an age: posed, and its beam where it has a target
function showEndCrystal (mesh, meta, age, version) {
  poseEndCrystal(mesh, age, meta?.show_bottom ?? true)
  const target = beamTarget(meta?.beam_target)
  if (!target) {
    if (mesh.crystalBeam) mesh.crystalBeam.visible = false
    return
  }
  if (!mesh.crystalBeam) {
    const material = new THREE.MeshLambertMaterial({ vertexColors: true, alphaTest: 0.1, side: THREE.DoubleSide })
    const beam = mesh.crystalBeam = new THREE.Mesh(new THREE.BufferGeometry(), material)
    beam.frustumCulled = false
    mesh.add(beam)
    loadTexture(texturePath(version, 'minecraft:textures/entity/end_crystal/end_crystal_beam.png'), (texture) => {
      const map = texture.clone()
      map.needsUpdate = true
      map.flipY = false
      map.wrapS = map.wrapT = THREE.RepeatWrapping
      map.magFilter = map.minFilter = THREE.NearestFilter
      material.map = map
      material.needsUpdate = true
    })
    const dispose = mesh.dispose
    mesh.dispose = () => {
      dispose?.()
      beam.geometry.dispose()
      material.map?.dispose()
      material.dispose()
    }
  }
  const beam = mesh.crystalBeam
  const offset = { x: target.x + 0.5 - mesh.position.x, y: target.y + 0.5 - mesh.position.y, z: target.z + 0.5 - mesh.position.z }
  const { position, normal, uv, color } = crystalBeam(offset, age)
  beam.geometry.dispose()
  beam.geometry = new THREE.BufferGeometry()
  beam.geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  beam.geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  beam.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  beam.geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  // (in the world's axes, whatever way the crystal is turned)
  beam.rotation.y = -mesh.rotation.y
  beam.visible = !!beam.material.map
}

// A map in a frame (MapRenderer.render, under ItemFrameRenderer's turn half round, scale and shift): a square a block
// across, its first row of pixels at the top, a hundredth of a pixel before the map's back
const MAP_QUAD = (() => {
  const z = -1.01 / 128
  const corners = [[0.5, -0.5, 0, 1], [-0.5, -0.5, 1, 1], [-0.5, 0.5, 1, 0], [0.5, 0.5, 0, 0]]
  const position = []
  const uv = []
  for (const index of [0, 1, 2, 0, 2, 3]) {
    position.push(corners[index][0], corners[index][1], z)
    uv.push(corners[index][2], corners[index][3])
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  return geometry
})()

// Where a point of a map, in its pixels (0 to 128, z towards the viewer the less it is), is in a frame's map square
// (as MAP_QUAD: turned half round, a block across, the map's back a pixel behind)
const mapPoint = (x, y, z) => [-(x - 64) / 128, -(y - 64) / 128, (z - 1) / 128]

// The markers of a map in a frame (MapRenderer.render with showOnlyFrame: those of a kind a frame shows), each a square
// of its kind's picture, four pixels of the map across, where it is on the map and turned by its rotation (sixteenths of
// a turn), a little before the map and each before the last
function mapMarkers (icons, version, glow) {
  const kinds = gameData()?.mapDecorations ?? []
  const group = new THREE.Group()
  const owned = []
  let count = 0
  for (const icon of icons ?? []) {
    const kind = kinds[icon.type]
    if (!kind?.frame) continue
    const pose = new THREE.Matrix4().makeTranslation(icon.x / 2 + 64, icon.z / 2 + 64, -0.02)
      .multiply(new THREE.Matrix4().makeRotationZ((icon.rotation ?? 0) * 2 * Math.PI / 16))
      .multiply(new THREE.Matrix4().makeScale(4, 4, 3))
      .multiply(new THREE.Matrix4().makeTranslation(-0.125, 0.125, 0))
    const z = count * -0.001
    const corners = [[-1, 1, 0, 0], [1, 1, 1, 0], [1, -1, 1, 1], [-1, -1, 0, 1]]
    const position = []
    const uv = []
    for (const index of [0, 1, 2, 0, 2, 3]) {
      const [x, y, u, v] = corners[index]
      const at = new THREE.Vector3(x, y, z).applyMatrix4(pose)
      position.push(...mapPoint(at.x, at.y, at.z))
      uv.push(u, v)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    const material = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.1, side: THREE.DoubleSide, visible: false })
    if (glow) material.userData.glowFrame = true
    loadTexture(`textures/${version}/map/decorations/${kind.asset}.png`, (texture) => {
      const map = texture.clone()
      map.needsUpdate = true
      map.flipY = false
      map.magFilter = map.minFilter = THREE.NearestFilter
      material.map = map
      material.visible = true
      material.needsUpdate = true
      owned.push(map)
    })
    owned.push(geometry, material)
    group.add(new THREE.Mesh(geometry, material))
    if (icon.name?.length > 0) markerName(group, owned, icon, version, glow)
    count++
  }
  group.dispose = () => { for (const thing of owned) thing.dispose() }
  return group
}

// A marker's name below it on a map (MapRenderer.render): white in the game's font on a half-dark ground, shrunk to
// at most 25 pixels of the map across (and two thirds at most), centred, in front of the markers; once the font is in
const MARKER_NAME_GROUND = 0x80000000 | 0
function markerName (group, owned, icon, version, glow) {
  loadFont(version, (font) => {
    const line = layoutText(icon.name, font)
    const scale = Math.min(Math.max(25 / Math.max(line.width, 1), 0), 6 / 9)
    const left = icon.x / 2 + 64 - line.width * scale / 2
    const top = icon.z / 2 + 64 + 4
    // (translate, scale by (scale, scale, -1), translate by 0.1 towards the back: Font's place in the map's pixels)
    const place = (corner) => {
      const [x, y, z, u, v] = corner
      return [...mapPoint(left + x * scale, top + y * scale, -0.025 - (0.1 + z)), u, v]
    }
    const quads = (list) => list.map((quad) => ({ ...quad, corners: quad.corners.map(place) }))
    const ground = quadsMesh(quads([{ corners: [[-1, 9, 0, 0, 0], [line.width, 9, 0, 0, 0], [line.width, -1, 0, 0, 0], [-1, -1, 0, 0, 0]], color: 0, alpha: ((MARKER_NAME_GROUND >>> 24) & 255) / 255 }]), null, false, 0)
    const bySheet = new Map()
    for (const placed of line.glyphs) {
      if (!bySheet.has(placed.glyph.sheet)) bySheet.set(placed.glyph.sheet, [])
      bySheet.get(placed.glyph.sheet).push({ corners: glyphCorners(placed, 0, 0, 0.01), color: placed.color ?? 0xffffff, alpha: 1 })
    }
    for (const mesh of [ground, ...[...bySheet].map(([sheet, list]) => quadsMesh(quads(list), font.sheets[sheet], false, 1))]) {
      mesh.material.userData.tint = [1, 1, 1]
      if (glow) mesh.material.userData.glowFrame = true
      owned.push(mesh.geometry, mesh.material)
      group.add(mesh)
    }
  })
}

// A map's picture from its colour bytes (MapTextureManager: MapColor.getColorFromPackedId, by the models file's
// mapColours), into `texture` where it has one already
function mapTexture (colors, texture) {
  const palette = gameData()?.mapColours
  const pixels = texture?.image.data ?? new Uint8Array(128 * 128 * 4)
  for (let i = 0; i < 128 * 128; i++) {
    const argb = palette[colors[i] & 255] ?? 0
    pixels[i * 4] = argb >> 16 & 255
    pixels[i * 4 + 1] = argb >> 8 & 255
    pixels[i * 4 + 2] = argb & 255
    pixels[i * 4 + 3] = argb >>> 24
  }
  if (texture) {
    texture.needsUpdate = true
    return texture
  }
  const made = new THREE.DataTexture(pixels, 128, 128, THREE.RGBAFormat)
  made.magFilter = made.minFilter = THREE.NearestFilter
  made.needsUpdate = true
  return made
}

// The keyframe animations an entity plays at a moment, as its model's setupAnim has them: [[animation, millis, scale]].
// A breeze always idles (Breeze.tick: from its first tick; in a frozen world it never ticks, so never starts). A bat
// flies, or rests (its flags' bit 1), each from when it began to (Bat.setupAnimationStates).
function keyframeAnimations (mesh, moment) {
  const animations = gameData()?.animations
  if (!animations) return []
  if (mesh.entityName === 'breeze') return [[animations['BreezeAnimation.IDLE'], Math.max(0, moment.age - 1) * 50]]
  if (mesh.entityName === 'bat') {
    const resting = (Number(mesh.batFlags ?? 0) & 1) !== 0
    if (mesh.batState?.resting !== resting) mesh.batState = { resting, since: moment.age }
    return [[animations[resting ? 'BatAnimation.BAT_RESTING' : 'BatAnimation.BAT_FLYING'], Math.max(0, moment.age - mesh.batState.since) * 50]]
  }
  return []
}

// WitherBossModel.setupAnim: a wither's ribcage and tail swing with its age
function swingWither (mesh, age) {
  const anim = Math.cos(age * 0.1)
  const ribcage = (0.065 + 0.05 * anim) * Math.PI
  for (const group of mesh.gameModel.parts.ribcage ?? []) group.rotation.x = ribcage
  for (const group of mesh.gameModel.parts.tail ?? []) {
    group.position.set(-2 / 16, (6.9 + Math.cos(ribcage) * 10) / 16, (-0.5 + Math.sin(ribcage) * 10) / 16)
    group.rotation.x = (0.265 + 0.1 * anim) * Math.PI
  }
}

// A guardian's eye, which looks at the camera (GuardianRenderer.getEntityToLookAt, GuardianModel.setupAnim): high or
// low as the camera is above or below its own eyes, and across by the root of how far the camera is off to its side
// of where it faces
function lookGuardianEye (mesh, record, camera) {
  const eyes = mesh.gameModel.parts.eye
  if (!eyes?.length || !record) return
  const eyeY = mesh.position.y + (gameEntity(mesh.modelKey)?.eye ?? 0)
  // (Entity.getViewVector, across the ground: the game's yaw is pi less the viewer's)
  const yaw = Math.PI - (record.yaw ?? 0)
  const pitch = record.pitch ?? 0
  const view = [-Math.sin(yaw) * Math.cos(pitch), Math.cos(yaw) * Math.cos(pitch)]
  const dx = mesh.position.x - camera.x
  const dz = mesh.position.z - camera.z
  const length = Math.hypot(dx, dz) || 1
  // (normalized, then Vec3.yRot a quarter turn)
  const across = [dz / length, -dx / length]
  const dot = view[0] * across[0] + view[1] * across[1]
  for (const group of eyes) {
    group.position.x = Math.sqrt(Math.abs(dot)) * 2 * Math.sign(dot) / 16
    group.position.y = (camera.y - eyeY > 0 ? 0 : 1) / 16
  }
}

// The colour of a potion's contents (PotionContents.getColor): its own colour, else its effects' mixed by
// strength, the visible ones (its potion's from the models file: potionEffects), else water's
const POTION_DEFAULT = 0x385dc6
function potionColour (potion) {
  if (!potion) return POTION_DEFAULT
  if (potion.color !== undefined) return potion.color
  const file = gameData()
  // (a potion's own effects, then those added: getAllEffects)
  const effects = [...(potion.id === undefined ? [] : file?.potionEffects?.[potion.id] ?? []), ...(potion.effects ?? [])]
  let red = 0
  let green = 0
  let blue = 0
  let weight = 0
  const add = (colour, strength) => {
    red += strength * (colour >> 16 & 255)
    green += strength * (colour >> 8 & 255)
    blue += strength * (colour & 255)
    weight += strength
  }
  for (const [effect, amplifier, visible] of effects) {
    const colour = file?.effectColours?.[effect]
    if (visible && typeof colour === 'number') add(colour, amplifier + 1)
  }
  if (weight === 0) return POTION_DEFAULT
  return Math.floor(red / weight) << 16 | Math.floor(green / weight) << 8 | Math.floor(blue / weight)
}

// A thrown potion's bottle tinted as its contents (ThrownItemRenderer's item: the overlay takes the colour)
function potionTint (mesh, potion) {
  const colour = potionColour(potion)
  mesh.traverse((part) => {
    if (!part.isMesh || !/potion_overlay/.test(part.userData.texture ?? '')) return
    const colours = part.geometry.getAttribute('color')
    if (!colours) return
    for (let at = 0; at < colours.count; at++) colours.setXYZ(at, (colour >> 16 & 255) / 255, (colour >> 8 & 255) / 255, (colour & 255) / 255)
    colours.needsUpdate = true
  })
}

// What flies point first, as ArrowRenderer, LlamaSpitRenderer and ThrownTridentRenderer turn it: about y by its
// yaw less a quarter, then about z by its pitch
const SHOT_PROJECTILES = new Set(['arrow', 'spectral_arrow', 'llama_spit', 'trident'])
// (how high it is turned about: LlamaSpitRenderer lifts it first)
const SHOT_LIFT = { llama_spit: 0.15 }
const UNTURNED_PROJECTILES = new Set(['shulker_bullet', 'wind_charge', 'breeze_wind_charge'])
const Y_AXIS = new THREE.Vector3(0, 1, 0)
const X_AXIS = new THREE.Vector3(1, 0, 0)
// (the file has it at a yaw and pitch of nought, under the quarter turn: so it is turned by the game's yaw about y
// and by its pitch about x before that, the model's own half turn taken back, gameEntityMesh)
function shotTurn (mesh, yaw, pitch, lift = 0) {
  const gameYaw = Math.PI - yaw
  // (mineflayer's pitch is the game's, negated)
  mesh.quaternion.setFromAxisAngle(Y_AXIS, gameYaw)
    .multiply(new THREE.Quaternion().setFromAxisAngle(X_AXIS, pitch))
    .multiply(new THREE.Quaternion().setFromAxisAngle(Y_AXIS, Math.PI))
  // (about a point so high: the model moved by where that point goes less where it was)
  const turned = mesh.gameModel?.turned
  if (turned) turned.position.set(0, lift, 0).applyQuaternion(mesh.quaternion.clone().invert()).sub(new THREE.Vector3(0, lift, 0))
}

// Evoker fangs, unseen till they bite (EvokerFangsRenderer draws nothing before), then rising, snapping and sinking
// over twenty ticks (EvokerFangs.getAnimationProgress, EvokerFangsModel.setupAnim)
function biteFangs (mesh, ticks) {
  const model = mesh.gameModel
  if (model.turned) model.turned.visible = mesh.bitten !== undefined
  if (mesh.bitten === undefined) return
  mesh.bitten += ticks
  const progress = Math.min(1, Math.max(0, mesh.bitten / 20))
  const bite = Math.min(progress * 2, 1)
  const open = 1 - bite * bite * bite
  const scale = progress > 0.9 ? (1 - progress) / 0.1 : 1
  for (const group of model.parts.upper_jaw ?? []) group.rotation.set(0, 0, Math.PI - open * 0.35 * Math.PI, 'ZYX')
  for (const group of model.parts.lower_jaw ?? []) group.rotation.set(0, Math.PI, Math.PI + open * 0.35 * Math.PI, 'ZYX')
  for (const group of model.parts.base ?? []) group.position.y = (24 - (progress + Math.sin(progress * 2.7)) * 7.2) / 16
  for (const group of model.parts.root ?? []) {
    group.position.y = (24 - 20 * scale) / 16
    group.scale.setScalar(Math.max(scale, 1e-4))
  }
}

// A creature's body turned towards its yaw (LivingEntity.tickHeadTurn: three tenths of the way each tick), from where
// it was; held while the world is frozen
function turnBody (mesh, yaw, ticks) {
  if (yaw === undefined || !(ticks > 0)) return
  mesh.bodyTicks = (mesh.bodyTicks ?? 0) + ticks
  for (; mesh.bodyTicks >= 1; mesh.bodyTicks--) {
    const diff = Math.atan2(Math.sin(yaw - mesh.bodyYaw), Math.cos(yaw - mesh.bodyYaw))
    mesh.bodyYaw += diff * 0.3
  }
  mesh.rotation.y = mesh.bodyYaw
}

// WitherBoss.rotlerp: from one angle towards another by at most `max` degrees
function rotlerp (from, to, max) {
  const diff = ((((to - from) % 360) + 540) % 360) - 180
  return from + Math.max(-max, Math.min(max, diff))
}

// Whether a model has a swirl over it (EnergySwirlLayer)
function hasSwirl (mesh) {
  let found = false
  mesh.traverse((part) => { if (part.material?.userData.swirl) found = true })
  return found
}

// PlayerModel.bodyParts, in its order
const BODY_PARTS = ['head', 'body', 'left_arm', 'right_arm', 'left_leg', 'right_leg']

// Where each of `count` things stuck in a player is (StuckInBodyLayer, from a generator its id seeds): the part, and
// the pose in the part's space (translated into a random cube of it, at a random point within it or, `onSurface`,
// on a face, and turned to point out from its middle), as a matrix
function stuckPlaces (key, id, count, onSurface = false) {
  const random = javaRandom(BigInt(Math.trunc(Number(id) || 0)))
  const places = []
  for (let i = 0; i < count; i++) {
    const part = BODY_PARTS[random.nextInt(BODY_PARTS.length)]
    const cubes = gamePartCubes(key, part)
    const cube = cubes[random.nextInt(Math.max(1, cubes.length))] ?? [0, 0, 0, 0, 0, 0]
    const mid = [random.nextFloat(), random.nextFloat(), random.nextFloat()]
    if (onSurface) {
      const plane = random.nextInt(3)
      mid[plane] = mid[plane] > 0.5 ? 1 : 0.5
    }
    const [x, y, z] = mid.map((value, axis) => (cube[axis] + (cube[axis + 3] - cube[axis]) * value) / 16)
    const [dx, dy, dz] = mid.map((value) => -(value * 2 - 1))
    const yRot = Math.atan2(dx, dz)
    const xRot = Math.atan2(dy, Math.sqrt(dx * dx + dz * dz))
    const pose = new THREE.Matrix4().makeTranslation(x, y, z)
      .multiply(new THREE.Matrix4().makeRotationY(yRot - Math.PI / 2))
      .multiply(new THREE.Matrix4().makeRotationZ(xRot))
    places.push({ part, pose })
  }
  return places
}

// The models stuck in players, each as its layers (ArrowLayer: the arrow's own model, without the turn ArrowRenderer
// gives it; BeeStingerLayer: the stinger's, which the file has apart), and where they go (ON_SURFACE for stingers)
const STUCK_KINDS = [
  { key: 'arrows', layers: () => gameEntity('arrow')?.layers, onSurface: false },
  { key: 'stingers', layers: () => gameData()?.stuck?.stinger && [gameData().stuck.stinger], onSurface: true }
]
const NO_POSE = new THREE.Matrix4().toArray()

// What is stuck in a player: its arrows and bee stingers, as many as its metadata counts, in its parts
function stickInBody (mesh, id, counts, version) {
  const is = JSON.stringify([id, counts.arrows, counts.stingers])
  if (mesh.stuck?.is === is) return
  for (const holder of mesh.stuck?.holders ?? []) {
    holder.parent?.remove(holder)
    holder.dispose()
  }
  mesh.stuck = { is, holders: [] }
  for (const { key, layers: layersOf, onSurface } of STUCK_KINDS) {
    const count = Math.min(counts[key] ?? 0, 64)
    const layers = count > 0 ? layersOf() : null
    if (!layers) continue
    for (const { part, pose } of stuckPlaces(mesh.modelKey, id, count, onSurface)) {
      const group = mesh.gameModel.parts[part]?.[0]
      if (!group) continue
      const owned = []
      const ownedGeometries = []
      const model = buildLayers(layers, version, { parts: {}, moving: [] }, owned, ownedGeometries, layers.map(() => NO_POSE))
      const holder = new THREE.Group()
      holder.matrixAutoUpdate = false
      holder.matrix.copy(pose)
      holder.add(model)
      holder.dispose = () => {
        for (const material of owned) material.dispose()
        for (const geometry of ownedGeometries) geometry.dispose()
      }
      group.add(holder)
      mesh.stuck.holders.push(holder)
    }
  }
  if (!mesh.freesStuck) {
    mesh.freesStuck = true
    const dispose = mesh.dispose
    mesh.dispose = () => {
      dispose?.()
      for (const holder of mesh.stuck?.holders ?? []) holder.dispose()
    }
  }
}

// Where a block is drawn in an entity, in its model's own space (from the pose of its layer `index`, or of the first
// whose texture matches): what an enderman carries (CarriedBlockLayer: held out before it at half size, a fifth of a
// turn up and an eighth round); what is in a minecart (AbstractMinecartRenderer: at three quarters, its offset in
// sixteenths above the minecart's middle, before the minecart's model is turned over)
const DEGREE = Math.PI / 180
const CARRIED_POSES = {
  enderman: {
    layer: 0,
    pose: () => new THREE.Matrix4().makeTranslation(0, 0.6875, -0.75)
      .multiply(new THREE.Matrix4().makeRotationX(20 * DEGREE))
      .multiply(new THREE.Matrix4().makeRotationY(45 * DEGREE))
      .multiply(new THREE.Matrix4().makeTranslation(0.25, 0.1875, 0.25))
      .multiply(new THREE.Matrix4().makeScale(-0.5, -0.5, 0.5))
      .multiply(new THREE.Matrix4().makeRotationY(90 * DEGREE))
  },
  minecart: {
    layer: /entity\/minecart\//,
    pose: (meta) => new THREE.Matrix4().makeScale(-1, -1, 1)
      .multiply(new THREE.Matrix4().makeScale(0.75, 0.75, 0.75))
      .multiply(new THREE.Matrix4().makeTranslation(-0.5, ((meta?.display_offset ?? 6) - 8) / 16, 0.5))
      .multiply(new THREE.Matrix4().makeRotationY(90 * DEGREE))
  }
}

function carriedState (name, meta) {
  if (name === 'enderman') return meta?.carry_state
  if (name?.endsWith('minecart')) return meta?.display_block
  return undefined
}

// The block an entity has, once the block's model is known
function carryBlock (mesh, meta, blockModelOf, blockAtlas) {
  const state = carriedState(mesh.entityName, meta)
  const wanted = typeof state === 'number' && state !== 0 ? state : null
  const carried = mesh.carried
  // (made again when the block, or how high it sits, changes)
  const offset = meta?.display_offset
  if (carried && carried.state === wanted && carried.offset === offset && (carried.holder || wanted === null)) return
  if (carried?.holder) {
    carried.holder.parent?.remove(carried.holder)
    carried.holder.dispose?.()
  }
  mesh.carried = { state: wanted, offset, holder: null }
  if (wanted === null) return
  const faces = blockModelOf?.(wanted)
  const atlas = blockAtlas?.()
  const carrying = CARRIED_POSES[mesh.entityName === 'enderman' ? 'enderman' : 'minecart']
  const layers = gameEntity(mesh.modelKey)?.layers ?? []
  const layer = typeof carrying.layer === 'number' ? layers[carrying.layer] : layers.find((layer) => carrying.layer.test(layer.tex ?? ''))
  if (!faces || !atlas || !layer?.m || !mesh.children[0]) return
  const block = blockModelMesh(faces, atlas)
  const holder = new THREE.Group()
  holder.matrixAutoUpdate = false
  holder.matrix.fromArray(layer.m).multiply(carrying.pose(meta))
  holder.add(block)
  holder.dispose = () => block.dispose()
  mesh.children[0].add(holder)
  mesh.carried.holder = holder
  // (freed with the enderman)
  if (!mesh.freesCarried) {
    mesh.freesCarried = true
    const dispose = mesh.dispose
    mesh.dispose = () => {
      dispose?.()
      mesh.carried?.holder?.dispose?.()
    }
  }
}

// Primed TNT (TntRenderer): its block about its middle, swelling over the last ten ticks of its fuse, flashing
// white every five (TntMinecartRenderer.submitWhiteSolidBlock: OverlayTexture's white at a quarter of the block's
// own). `fuse`: the ticks left, as told when it was, counted down since (held in a still picture)
function placeTnt (mesh, record, still) {
  const display = mesh.display
  const told = record?.meta?.fuse
  if (typeof told === 'number' && display.fuseTold !== told) {
    display.fuseTold = told
    display.fuseAt = performance.now()
  }
  const fuse = (display.fuseTold ?? 80) - (still ? 0 : (performance.now() - (display.fuseAt ?? performance.now())) / 50)
  const { scale: s, white } = tntLook(fuse)
  display.transform.matrix.makeTranslation(0, 0.5, 0).multiply(new THREE.Matrix4().makeScale(s, s, s)).multiply(new THREE.Matrix4().makeTranslation(-0.5, -0.5, -0.5))
  display.transform.matrixWorldNeedsUpdate = true
  display.content?.traverse(({ material }) => {
    if (!material?.isMeshLambertMaterial) return
    if (!material.userData.overlay) material.userData.overlay = { value: new THREE.Vector4(0, 0, 0, 0) }
    const share = white ? 1 - 63 / 255 : 0
    const light = mesh.light ?? [1, 1, 1]
    material.userData.overlay.value.set(share * light[0], share * light[1], share * light[2], share)
  })
}

// How primed TNT looks with `fuse` ticks left: how much bigger (the last ten ticks), whether flashing white
// (every other five: the fuse's whole ticks)
function tntLook (fuse) {
  const g = Math.pow(Math.min(1, Math.max(0, 1 - fuse / 10)), 4)
  return { scale: fuse < 10 ? 1 + g * 0.3 : 1, white: Math.trunc(Math.trunc(fuse) / 5) % 2 === 0 }
}

// A display turned as its billboard says, to the camera if need be (DisplayRenderer.calculateOrientation)
function orientDisplay (mesh, record, camera, still) {
  const display = mesh.display
  if (display.kind === 'falling_block' || display.kind === 'tnt') {
    display.orient.quaternion.identity()
    if (display.kind === 'tnt') placeTnt(mesh, record, still)
    return
  }
  // (the viewer's yaw is pi less the game's, its pitch the game's negated; the camera's look, as the game's)
  const yaw = 180 - (record?.yaw ?? 0) * 180 / Math.PI
  const pitch = -(record?.pitch ?? 0) * 180 / Math.PI
  let cameraYaw = 0
  let cameraPitch = 0
  if (camera) {
    const look = camera.getWorldDirection(new THREE.Vector3())
    cameraYaw = Math.atan2(-look.x, look.z) * 180 / Math.PI
    cameraPitch = Math.asin(Math.max(-1, Math.min(1, -look.y))) * 180 / Math.PI
  }
  display.orient.quaternion.copy(displayOrientation(record?.meta?.billboard_render_constraints ?? 0, yaw, pitch, cameraYaw, cameraPitch))
}

// A bolt of lightning, as it is drawn from its seed (lightning.js), and its own clock
// (ticks taken at once, at most, after the page was away)
const MOST_FLASH_TICKS = 20
const BOLT_MATERIAL = { material: null }
function boltMesh () {
  if (!BOLT_MATERIAL.material) BOLT_MATERIAL.material = boltMaterial()
  const group = new THREE.Group()
  group.bolt = new Bolt()
  group.boltTicks = 0
  const shape = new THREE.Mesh(boltGeometry(group.bolt.seed), BOLT_MATERIAL.material)
  shape.frustumCulled = false
  group.add(shape)
  group.boltShape = shape
  group.dispose = () => shape.geometry.dispose()
  return group
}

// A bolt's ticks: a new shape for each new flash, nothing once it is over
function tickBolt (mesh) {
  const seed = mesh.bolt.seed
  const there = mesh.bolt.tick()
  mesh.visible = there
  if (there && mesh.bolt.seed !== seed) {
    mesh.boltShape.geometry.dispose()
    mesh.boltShape.geometry = boltGeometry(mesh.bolt.seed)
  }
}

// Pose a mesh as it is at a moment (living.js `moment`, with headYaw and headPitch)
function poseLiving (mesh, moment) {
  if (mesh.gameModel) {
    const { holds = {}, mainArm = 'right' } = mesh
    const hand = moment.attackHand === 'off' ? holds.off : holds.main
    const swing = swingOf(hand)
    const attackArm = (moment.attackHand === 'off') === (mainArm === 'right') ? 'left' : 'right'
    const state = { ...moment, attackArm, swing: swing.type }
    if (mesh.gameModel.avatar) {
      const charged = { main: !!holds.main?.charged, off: !!holds.off?.charged }
      Object.assign(state, armPoses({ main: itemName(holds.main), off: itemName(holds.off), mainArm, usingHand: moment.using, charged, swinging: moment.swinging }))
      // (HumanoidRenderState.isUsingItem and useItemHand; a name of its own for "using")
      Object.assign(state, { using: !!moment.using, useHand: moment.using ?? 'main', mainArm })
      // (the timing of a spear in either hand, for its charge)
      const rightHand = mainArm === 'right' ? holds.main : holds.off
      const leftHand = mainArm === 'right' ? holds.off : holds.main
      Object.assign(state, { rightKinetic: kineticOf(rightHand), leftKinetic: kineticOf(leftHand) })
    }
    poseGameModel(mesh, state)
    // (a swirl slides by the entity's age: EnergySwirlLayer)
    mesh.hasSwirls ??= hasSwirl(mesh)
    if (mesh.hasSwirls) slideSwirls(mesh, moment.age)
    if (mesh.entityName === 'wither') swingWither(mesh, moment.age)
    // (the game's keyframe animations an entity plays: keyframes.js)
    const playing = mesh.worldFrozen ? [] : keyframeAnimations(mesh, moment)
    if (playing.length > 0 || mesh.animated) {
      mesh.animated = playing.length > 0
      animateParts(mesh.gameModel.parts, playing)
    }
    // (EndermanModel.setupAnim: an enderman carrying a block holds its arms out under it)
    if (mesh.carried?.state && mesh.entityName === 'enderman') {
      rotateGameModelPart(mesh, 'right_arm', [-0.5 / DEGREE, 0, 0.05 / DEGREE])
      rotateGameModelPart(mesh, 'left_arm', [-0.5 / DEGREE, 0, -0.05 / DEGREE])
    }
    // (and one angry, isCreepy, opens its jaw: its head five sixteenths up, the hat, which is its jaw, left where it was)
    if (mesh.entityName === 'enderman') {
      const creepy = mesh.creepy ? 5 / 16 : 0
      for (const [name, by] of [['head', -creepy], ['hat', creepy]]) {
        for (const group of mesh.gameModel.parts[name] ?? []) {
          group.userData.restY ??= group.position.y
          group.position.y = group.userData.restY + by
        }
      }
    }
    if (moment.using || mesh.use?.using) holdWhat(mesh, { using: moment.using, useTicks: moment.useTicks })
    // (HumanoidRenderState.ticksUsingItem(arm): the arm whose hand uses its item, a spear's charge drawn on it)
    const usingArm = moment.using ? ((moment.using === 'main') === (mainArm === 'right') ? 'right' : 'left') : null
    const usingKinetic = usingArm && state[usingArm === 'right' ? 'rightPose' : 'leftPose'] === 'SPEAR' ? state[usingArm === 'right' ? 'rightKinetic' : 'leftKinetic'] : null
    thrustSpear(mesh, attackArm, moment.attackTime, swing.type === 'STAB' ? swing.reach : undefined, usingKinetic ? { arm: usingArm, kinetic: usingKinetic, time: moment.useTicks, attackTime: moment.attackTime } : undefined)
    // LivingEntityRenderer.setupRotations: the dying fall over on their side (within the half turn the
    // model is under, which Z comes after)
    mesh.children[0].rotation.order = 'ZYX'
    mesh.children[0].rotation.z = fallen(moment.deathTime) * (FALLS_OVER.has(mesh.entityName) ? Math.PI : Math.PI / 2)
    return
  }
  if (!mesh.limbs) return
  // The built-in shapes: y runs up in them, so turns about x and z are the other way round
  const pose = humanoidPose({ ...moment, attackArm: moment.attackHand === 'off' ? 'left' : 'right', using: false })
  const { leftArm, rightArm, leftLeg, rightLeg } = mesh.limbs
  for (const [limb, { xRot, yRot, zRot }] of [[leftArm, pose.left_arm], [rightArm, pose.right_arm], [leftLeg, pose.left_leg], [rightLeg, pose.right_leg]]) {
    limb.rotation.set(-xRot, yRot, -zRot, 'ZYX')
  }
  if (mesh.head) mesh.head.rotation.set(-(moment.headPitch ?? 0), moment.headYaw ?? 0, 0, 'ZYX')
  if (mesh.zombieArms) {
    const age = moment.age
    leftArm.rotation.set(Math.PI / 2.25 + Math.sin(age * 0.067) * 0.05, 0.1, Math.cos(age * 0.09) * 0.05 + 0.05)
    rightArm.rotation.set(Math.PI / 2.25 - Math.sin(age * 0.067) * 0.05, -0.1, -(Math.cos(age * 0.09) * 0.05 + 0.05))
  }
}

// The turn of a glider from where it looks to where it moves, flat (AvatarRenderer.extractFlightData), from its
// motion in a tick ([x, y, z]) and its look (the game's yaw and pitch, radians): none for either too short
function flyingYRot (motion, yaw, pitch) {
  if (!motion) return 0
  // (Entity.calculateViewVector)
  const look = [Math.sin(-yaw) * Math.cos(pitch), Math.cos(-yaw) * Math.cos(pitch)]
  const [mx, , mz] = motion
  const movement = Math.hypot(mx, mz)
  const sight = Math.hypot(look[0], look[1])
  if (movement * movement <= 1e-5 || sight * sight <= 1e-5) return 0
  const dot = (mx * look[0] + mz * look[1]) / (movement * sight)
  const sign = mx * look[1] - mz * look[0]
  return Math.sign(sign) * Math.acos(Math.min(1, Math.abs(dot)))
}

// How long a swing takes (LivingEntity.getCurrentSwingDuration): the item's swing, shorter by one and the
// amplifier with haste, else longer by twice one and the amplifier with mining fatigue
function swingTicks (ticks, { swingHaste, swingFatigue } = {}) {
  // (a tick at least, however great the haste)
  if (swingHaste !== undefined) return Math.max(1, ticks - (1 + swingHaste))
  if (swingFatigue !== undefined) return ticks + (1 + swingFatigue) * 2
  return ticks
}

// Pose: FALL_FLYING, SLEEPING, SWIMMING; and the shared flag of gliding (Entity.FLAG_FALL_FLYING)
const FALL_FLYING = 1
const SLEEPING = 2
const SWIMMING = 3
const GLIDING_FLAG = 0x80
const isSleeping = (meta = {}) => meta.pose === SLEEPING || meta.pose === 'sleeping'
const isFallFlying = (meta = {}) => typeof meta.shared_flags === 'number' && (meta.shared_flags & GLIDING_FLAG) !== 0
// (LivingEntity.isVisuallySwimming: the swimming pose, or the gliding one without gliding)
const isVisuallySwimming = (meta = {}) => meta.pose === SWIMMING || meta.pose === 'swimming' || (!isFallFlying(meta) && (meta.pose === FALL_FLYING || meta.pose === 'fall_flying'))

// The beds' facings: the turn one asleep in it lies under (LivingEntityRenderer.sleepDirectionToRotation), and
// the way to its head end
const BED_FACINGS = { south: [90, [0, 1]], west: [0, [-1, 0]], north: [270, [0, -1]], east: [180, [1, 0]] }
const degrees = (value) => value * Math.PI / 180

/**
 * Turn and move a living entity's body as its renderer's setupRotations does where that is more than its yaw:
 * - gliding (AvatarRenderer): tipped forward by up to a quarter turn less its pitch, as it has glided for ten ticks;
 * - swimming (AvatarRenderer): tipped forward by a quarter turn as the swim comes on (less its pitch in
 *   water), and moved down a block and on 0.3 in the swimming pose;
 * - asleep (LivingEntityRenderer): not turned to its yaw but to its bed (or, with none, to its body's yaw), on
 *   its side as it falls when it dies, and moved to the bed's head end by its standing eye height less a tenth.
 * Anything else is left as poseLiving and the yaw put it, and taken back from the above.
 */
function placeBody (mesh, record, moment, body, inWater) {
  const inner = mesh.children[0]
  const meta = record.meta ?? {}
  const avatar = mesh.gameModel?.avatar
  // (the pitch as the game counts it: degrees, positive down)
  const xRot = -(record.pitch ?? 0) * 180 / Math.PI
  const turn = new THREE.Matrix4()
  let moved = new THREE.Vector3()
  let worldYaw
  if (avatar && isFallFlying(meta)) {
    const scale = Math.min(1, Math.max(0, (moment.fallFlyingTicks ?? 0) ** 2 / 100))
    turn.makeRotationX(degrees(scale * (-90 - xRot)))
    // (and turned to where it flies from where it looks: AvatarRenderer.extractFlightData)
    const flying = flyingYRot(moment.motion, Math.PI - (record.headYaw ?? record.yaw ?? 0), xRot * Math.PI / 180)
    if (flying !== 0) turn.multiply(new THREE.Matrix4().makeRotationY(flying))
  } else if (avatar && (moment.swimAmount ?? 0) > 0) {
    const target = inWater?.(mesh.position) ? -90 - xRot : -90
    turn.makeRotationX(degrees(moment.swimAmount * target))
    if (isVisuallySwimming(meta)) moved = new THREE.Vector3(0, -1, 0.3).applyMatrix4(turn)
  } else if (isSleeping(meta)) {
    const bed = BED_FACINGS[record.bedFacing]
    // (to the body's yaw, as the game counts it, where there is no bed: the viewer's is pi less it)
    const angle = bed ? degrees(bed[0]) : Math.PI - (body ?? 0)
    const flip = FALLS_OVER.has(mesh.entityName) ? 180 : 90
    turn.makeRotationY(angle).multiply(new THREE.Matrix4().makeRotationZ(degrees(flip))).multiply(new THREE.Matrix4().makeRotationY(degrees(270)))
    worldYaw = 0
    if (bed) {
      const reach = (gameEntity(mesh.modelKey)?.eye ?? record.height ?? 0) - 0.1
      moved = new THREE.Vector3(-bed[1][0] * reach, 0, -bed[1][1] * reach)
    }
  } else {
    if (mesh.bodyPlaced) {
      mesh.bodyPlaced = false
      inner.position.x = inner.position.z = 0
      inner.rotation.x = 0
      if (body !== undefined) mesh.rotation.y = body
    }
    return
  }
  mesh.bodyPlaced = true
  if (worldYaw !== undefined) mesh.rotation.y = worldYaw
  // (the file's pose has the game's half turn for a yaw of 0 in it, which the inner group takes back as ever;
  // the turn comes before it, the death's fall before both)
  const fall = new THREE.Matrix4().makeRotationZ(inner.rotation.z)
  const matrix = fall.multiply(turn).multiply(new THREE.Matrix4().makeRotationY(Math.PI))
  inner.quaternion.setFromRotationMatrix(matrix)
  inner.position.set(moved.x, inner.position.y + moved.y, moved.z)
}

// Those whose renderer's getFlipDegrees is 180: they die on their backs
const FALLS_OVER = new Set(['spider', 'cave_spider', 'silverfish', 'endermite'])

// Redden what reddens of a mesh while it is hurt (armour and what it holds do not)
function redden (mesh) {
  mesh.traverse(({ material }) => {
    if (material && (mesh.gameModel ? material.userData.reddens : true)) hurtOverlay(THREE, material, !!mesh.hurt, mesh.light)
  })
}

// The moment of its life an entity is held at in a still picture: at rest but for what `hold` names
function heldMoment (moment, { age = REST_AGE, attack = 0, attackArm = 'right', hurt = false, death = 0, walk = [0, 0] }) {
  return { ...moment, age, attackTime: attack, attackHand: attackArm === 'left' ? 'off' : 'main', swinging: false, hurt: hurt || death > 0, deathTime: death, walkPos: walk[0], walkSpeed: walk[1] }
}

// DyeColor's textureDiffuseColor, by the dye's number
const DYE_COLOURS = [16383998, 16351261, 13061821, 3847130, 16701501, 8439583, 15961002, 4673362, 10329495, 1481884, 8991416, 3949738, 8606770, 6192150, 11546150, 1908001]
const hexRgb = (colour) => [(colour >> 16 & 255) / 255, (colour >> 8 & 255) / 255, (colour & 255) / 255]

// LivingEntityRenderer.isShaking, as each renderer has it: who shivers, turning into something else
function shivers (name, meta, piglinsZombify) {
  // (Hoglin.isConverting and AbstractPiglin's: not one without its AI, the mob flags' bit 1)
  if (typeof meta.mob_flags === 'number' && meta.mob_flags & 1) return false
  if (name === 'piglin' || name === 'piglin_brute' || name === 'hoglin') return piglinsZombify && !meta.immune_to_zombification
  return zombieArmMobs.has(name) && !!meta.drowned_conversion
}

// PhantomModel.setupAnim: a phantom's wings beat, and its tail with them, by a time of its own
// (PhantomRenderer: Phantom.getUniqueFlapTickOffset, its id times three, and its age)
function phantomFlapTime (id, age) {
  return (Number(id) || 0) * 3 + age
}

function flapPhantom (mesh, flapTime) {
  const anim = flapTime * 7.448451 * Math.PI / 180
  const wing = Math.cos(anim) * 16 * Math.PI / 180
  const tail = -(5 + Math.cos(anim * 2) * 5) * Math.PI / 180
  for (const [name, axis, angle] of [['left_wing_base', 'z', wing], ['left_wing_tip', 'z', wing], ['right_wing_base', 'z', -wing], ['right_wing_tip', 'z', -wing], ['tail_base', 'x', tail], ['tail_tip', 'x', tail]]) {
    for (const group of mesh.gameModel.parts[name] ?? []) group.rotation[axis] = angle
  }
}

// LivingEntityRenderer: an invisible entity's own body is not drawn, nor its layers that ask whether it is
// invisible (the file marks those that do not: `iv`, such as eyes); what it wears and holds is. To a spectator
// (Entity.isInvisibleTo) the body is drawn see-through instead, at 0x26 of 0xFF.
const SEEN_THROUGH = 0x26 / 0xff
function showInvisible (mesh, invisible, spectator = false) {
  if (!!mesh.invisible === invisible && !!mesh.seenBySpectator === spectator) return
  mesh.invisible = invisible
  mesh.seenBySpectator = spectator
  mesh.traverse((object) => {
    const { material } = object
    if (!material?.userData.own) return
    const data = material.userData
    if (!data.seen) data.seen = { transparent: material.transparent, opacity: material.opacity, depthWrite: material.depthWrite, side: material.side }
    const affected = invisible && !data.shownInvisible
    const faint = affected && spectator && data.layer === 0
    data.hidden = affected && !faint
    // (one whose texture has yet to come is shown when it comes: gameModels.js layerMaterial)
    material.visible = !data.hidden && !!material.map
    // (the see-through body before what is still drawn over it, such as eyes, as the game submits them; else in its
    // own order, such as a swirl's after the rest)
    object.userData.ownOrder ??= object.renderOrder
    object.renderOrder = faint ? -1 : object.userData.ownOrder
    material.transparent = faint || data.seen.transparent
    material.opacity = faint ? SEEN_THROUGH : data.seen.opacity
    // (writing depth, as RenderPipelines.ENTITY_TRANSLUCENT_CULL does: a translucent thing it holds is hidden where
    // it is behind it, what is cut out or solid is drawn before it)
    material.depthWrite = faint ? true : data.seen.depthWrite
    // (RenderTypes.entityTranslucentCullItemTarget: its back faces culled)
    material.side = faint ? THREE.FrontSide : data.seen.side
    material.needsUpdate = true
  })
}

// The body yaw of one riding a creature (LivingEntityRenderer.solveBodyRot): the creature's, but within 85
// degrees of where its head looks, and a fifth of the difference more past 50. In the viewer's radians (pi less
// the game's), as are `vehicleBody` and `head`.
function seatedBodyYaw (vehicleBody, head) {
  const toGame = (yaw) => (Math.PI - yaw) * 180 / Math.PI
  const headRot = toGame(head)
  const bodyRot = toGame(vehicleBody)
  const wrap = (degrees) => ((degrees + 180) % 360 + 360) % 360 - 180
  const headDiff = Math.max(-85, Math.min(85, wrap(headRot - bodyRot)))
  let body = headRot - headDiff
  if (Math.abs(headDiff) > 50) body += headDiff * 0.2
  return Math.PI - body * Math.PI / 180
}

// The pets that sit when told to (TamableAnimal), with sitting poses of their own
const SITTERS = new Set(['wolf', 'cat', 'parrot'])

// A wolf's collar in its colour (WolfCollarLayer: the collar_color dye), and its tail held as Wolf.getTailAngle
// has it: high when angry, by its health when tamed (a tamed wolf's most is 40), else a fifth of a half turn
function dressWolf (mesh, meta) {
  const model = mesh.gameModel
  if (!model) return
  const collar = gameEntity(mesh.modelKey)?.layers.findIndex((layer) => /wolf_collar/.test(layer.tex ?? '')) ?? -1
  if (collar >= 0 && typeof meta.collar_color === 'number') {
    const colour = hexRgb(DYE_COLOURS[meta.collar_color] ?? DYE_COLOURS[14])
    mesh.traverse(({ material }) => { if (material?.userData.layer === collar) material.userData.tint = colour })
  }
  const tame = typeof meta.flags === 'number' && (meta.flags & 4) !== 0
  const angry = typeof meta.anger_end_time === 'number' && meta.anger_end_time > 0
  const health = typeof meta.health === 'number' ? meta.health : 40
  const tail = angry ? 1.5393804 : tame ? (0.55 - (40 - health) / 40 * 0.4) * Math.PI : Math.PI / 5
  for (const group of model.parts.tail ?? []) {
    group.rotation.x = tail
    const moving = model.moving.find((part) => part.group === group)
    if (moving) moving.rest[0] = tail
  }
}

// How far a passenger in a boat may turn its head from the boat's way (AbstractBoat.clampRotation)
const BOAT_TURN = 105 * Math.PI / 180

const ORB_STEPS = [2477, 1237, 617, 307, 149, 73, 37, 17, 7, 3]
function orbIcon (value) {
  const step = ORB_STEPS.findIndex(least => value >= least)
  return step < 0 ? 0 : 10 - step
}

class Entities {
  constructor (scene) {
    this.scene = scene
    this.entities = {}
    // What the spawn said about each dropped item, since later partial updates carry only the id
    this.items = {}
    // What is known of each entity that has a game model: later updates carry only what changed
    this.known = {}
    this.lastAnimate = performance.now()
    // false hides players' name tags (the game hides them with the HUD)
    this.nameTags = true
    // true holds dropped items at the start of their spin and bob, and everything alive at one moment of
    // its life (for comparing pictures): `hold` says which, { age, attack, attackArm, hurt, death, walk:
    // [position, speed] }, what it leaves out being as it is at rest
    this.stillItems = false
    this.hold = null
    // The maps the client has, by id: { colors, texture }
    this.maps = new Map()
    // Entity.viewScale: stretches how far off entities are drawn (see drawDistance)
    this.viewScale = 1
    // whether piglins and hoglins turn into zombies here (the dimension's gameplay/piglins_zombify): they shiver
    this.piglinsZombify = true
    // whether the camera is a spectator's, to whom invisible entities show see-through (setSpectatorCamera)
    this.spectatorCamera = false
  }

  // Flames on an entity that is on fire, none on one that is not
  burn (mesh, record) {
    const burning = isOnFire(record?.meta) && record?.width !== undefined
    if (burning && !mesh.flames) {
      mesh.flames = flameMesh(record.width, record.height ?? record.width, this.version, withTexture, texturePath)
      mesh.add(mesh.flames)
    } else if (!burning && mesh.flames) {
      mesh.remove(mesh.flames)
      dispose3(mesh.flames)
      delete mesh.flames
    }
  }

  // The meshes of the entities that glow, each with its outlineColor
  glowing () {
    return Object.values(this.entities).filter((mesh) => mesh.glowing && mesh.visible)
  }

  setSpectatorCamera (spectator) {
    if (this.spectatorCamera === spectator) return
    this.spectatorCamera = spectator
    for (const [id, mesh] of Object.entries(this.entities)) {
      if (mesh.gameModel) showInvisible(mesh, isInvisible(this.known[id]?.meta), spectator)
    }
  }

  setVersion (version) {
    this.version = version
    this.clear()
  }

  // `camera`: the camera the picture is taken with, for what always faces it
  // Whether the sky is flashing with lightning
  get skyFlashing () {
    return this.skyFlashTime > 0
  }

  // Evoker fangs that begin to bite (worldView's 'bite')
  bite (id) {
    const mesh = this.entities[id]
    if (mesh && mesh.bitten === undefined) mesh.bitten = 0
  }

  animate (camera) {
    const now = performance.now()
    const ticks = (now - this.lastAnimate) / 50
    this.lastAnimate = now
    if (camera) {
      this.camera = camera
      // (who has a bobber out, by id)
      const fishers = new Set()
      for (const [id, mesh] of Object.entries(this.entities)) if (mesh.entityName === 'fishing_bobber' && this.known[id]?.owner !== undefined) fishers.add(String(this.known[id].owner))
      for (const [id, mesh] of Object.entries(this.entities)) {
        if (mesh.display) {
          // (what it shows, once known; turned to the camera where it is so)
          if (mesh.display.shows === undefined) fillDisplay(mesh, this.known[id], this.version, this.blockModelOf, this.blockAtlas)
          orientDisplay(mesh, this.known[id], camera, this.stillItems)
        }
        if (mesh.gameModel) faceGameModel(mesh, camera)
        if (mesh.entityName === 'fishing_bobber') this.fishLine(mesh, this.known[id])
        if ((mesh.entityName === 'guardian' || mesh.entityName === 'elder_guardian') && mesh.gameModel) lookGuardianEye(mesh, this.known[id], camera.position)
        if (mesh.gameModel && mesh.windSorted !== false) mesh.windSorted = sortWind(mesh, camera.position)
        sortQuads(mesh, camera.position)
        // (a player with a bobber out holds the rod cast)
        if (mesh.gameModel?.avatar) {
          const fishing = fishers.has(String(id))
          if (!!mesh.fishing !== fishing) {
            mesh.fishing = fishing
            holdWhat(mesh)
          }
        }
        // (an end crystal by its own clock, which starts where the client picks at random; a still picture holds it)
        if (mesh.entityName === 'end_crystal' && mesh.gameModel) {
          mesh.crystalClock ??= { start: Math.floor(Math.random() * 100000), at: performance.now() }
          const age = this.stillItems ? this.hold?.age ?? REST_AGE : mesh.crystalClock.start + (performance.now() - mesh.crystalClock.at) / 50
          showEndCrystal(mesh, this.known[id]?.meta, age, mesh.version ?? this.version)
        }
        // (what is stuck in a player; in a still picture, what the picture holds)
        if (mesh.gameModel?.avatar) {
          const meta = this.known[id]?.meta ?? {}
          const hold = this.stillItems ? this.hold ?? {} : {}
          stickInBody(mesh, hold.stuckId ?? id, { arrows: hold.arrows ?? meta.arrow_count ?? 0, stingers: hold.stingers ?? meta.stinger_count ?? 0 }, mesh.version ?? this.version)
        }
        if (mesh.gameModel && (mesh.entityName === 'enderman' || mesh.entityName?.endsWith('minecart'))) carryBlock(mesh, this.known[id]?.meta, this.blockModelOf, this.blockAtlas)
        if (mesh.flames) faceFlames(mesh.flames, camera, mesh.rotation.y)
        // (not drawn beyond its type's distance, as in the game)
        if (mesh.drawFar !== undefined) mesh.visible = !mesh.ownerless && mesh.position.distanceTo(camera.position) < mesh.drawFar * this.viewScale
      }
    }
    this.seatRiders()
    this.placeLeashes()
    if (ticks === 0) return
    for (const [id, mesh] of Object.entries(this.entities)) {
      if (mesh.living) this.animateLiving(mesh, this.known[id], ticks)
      if (mesh.entityName === 'wither' && mesh.gameModel) this.turnWitherHeads(mesh, this.known[id], this.ticking?.frozen ? 0 : ticks)
      if (mesh.bodyYaw !== undefined) turnBody(mesh, this.known[id]?.yaw, this.ticking?.frozen ? 0 : ticks)
      if (mesh.entityName === 'evoker_fangs' && mesh.gameModel) biteFangs(mesh, this.ticking?.frozen ? 0 : ticks)
      if (mesh.item) animateItem(mesh, ticks, this.stillItems)
    }
    // The sky flashes for two ticks after any bolt flashes (ClientLevel.tick counts skyFlashTime down, then a
    // bolt that flashes sets it to 2 again)
    this.flashClock = Math.min(MOST_FLASH_TICKS, (this.flashClock ?? 0) + ticks)
    while (this.flashClock >= 1) {
      this.flashClock--
      if (this.skyFlashTime > 0) this.skyFlashTime--
      for (const mesh of Object.values(this.entities)) {
        if (!mesh.bolt) continue
        tickBolt(mesh)
        if (mesh.bolt.flashing) this.skyFlashTime = 2
      }
    }
    if (camera) this.placeTags(camera)
  }

  // Sit every rider on what it rides, as the client does each tick (Entity.positionRider): the vehicle's place and
  // its seat for a passenger, less where on the rider it sits (both turned with their own entity; the file's)
  seatRiders () {
    for (const [id, mesh] of Object.entries(this.entities)) {
      const record = this.known[id]
      const vehicle = record?.vehicle !== undefined && record.vehicle !== null ? this.entities[record.vehicle] : undefined
      if (!vehicle) continue
      const seat = gameEntity(vehicle.modelKey ?? this.known[record.vehicle]?.name)?.seat
      const mount = gameEntity(mesh.modelKey ?? record.name)?.mount ?? [0, 0, 0]
      if (!seat) continue
      // (AbstractBoat.clampRotation: but for those that turn in boats, a passenger's body faces as the boat;
      // on a creature, as LivingEntityRenderer.solveBodyRot has it)
      const vehicleName = this.known[record.vehicle]?.name ?? ''
      delete mesh.boatYaw
      delete mesh.seatedBody
      if (/_(chest_)?(boat|raft)$/.test(vehicleName) && record.name !== 'breeze') mesh.boatYaw = vehicle.rotation.y
      else if (vehicle.living) mesh.seatedBody = seatedBodyYaw(vehicle.rotation.y, record.headYaw ?? record.yaw ?? vehicle.rotation.y)
      const on = turnedOffset(seat, Math.PI - vehicle.rotation.y)
      const at = turnedOffset(mount, Math.PI - mesh.rotation.y)
      mesh.position.set(vehicle.position.x + on[0] - at[0], vehicle.position.y + on[1] - at[1], vehicle.position.z + on[2] - at[2])
    }
  }

  // Lay every lead from its creature to what holds it (LeashFeatureRenderer), lit by `leashLight`'s
  // { levels(pos) -> { block, sky }, color(block, sky) -> [r, g, b] } (Viewer sets it)
  placeLeashes () {
    for (const [id, mesh] of Object.entries(this.entities)) {
      const record = this.known[id]
      const holder = record?.leashHolder !== undefined && record.leashHolder !== null ? this.entities[record.leashHolder] : undefined
      if (!holder || !this.leashLight) {
        this.untie(mesh)
        continue
      }
      const own = gameEntity(mesh.modelKey ?? record.name) ?? {}
      const held = gameEntity(holder.modelKey ?? this.known[record.leashHolder]?.name) ?? {}
      // (the viewer's yaw is pi less the game's)
      const offset = turnedOffset(own.leash ?? [0, (own.eye ?? (record.height ?? 1) * 0.85), (record.width ?? 0.6) * 0.4], Math.PI - mesh.rotation.y)
      const start = [mesh.position.x + offset[0], mesh.position.y + offset[1], mesh.position.z + offset[2]]
      const rope = turnedOffset(held.rope ?? [0, (held.eye ?? 0) * 0.7, 0], Math.PI - holder.rotation.y)
      const end = [holder.position.x + rope[0], holder.position.y + rope[1], holder.position.z + rope[2]]
      // (the light at either one's eyes, the levels taken between them)
      const levels = (at, entry, burning) => {
        const light = this.leashLight.levels({ x: Math.floor(at.position.x), y: Math.floor(at.position.y + (entry.eye ?? 0)), z: Math.floor(at.position.z) }) ?? { block: 0, sky: 15 }
        return { block: burning ? 15 : light.block, sky: light.sky }
      }
      const from = levels(mesh, own, !!mesh.flames)
      const to = levels(holder, held, !!holder.flames)
      const lightAt = (progress) => this.leashLight.color(Math.trunc(from.block + (to.block - from.block) * progress), Math.trunc(from.sky + (to.sky - from.sky) * progress))
      if (!mesh.leash) {
        mesh.leash = leashMesh()
        this.scene.add(mesh.leash)
      }
      placeLeash(mesh.leash, start, end, lightAt)
    }
  }

  untie (mesh) {
    if (!mesh.leash) return
    this.scene.remove(mesh.leash)
    dispose3(mesh.leash)
    delete mesh.leash
  }

  // Let a living entity's time go by and pose it as it is now
  animateLiving (mesh, record = {}, ticks) {
    const { living } = mesh
    const player = record.name === 'player'
    // (the viewer's yaw is pi less the game's; the head's as it came, till it is told of again)
    const look = record.headYaw ?? record.spawnHeadYaw ?? record.yaw
    living.advance(ticks, { x: mesh.position.x, y: mesh.position.y, z: mesh.position.z, yaw: player && look !== undefined ? Math.PI - (record.yaw ?? look) : undefined })
    let moment = living.moment()
    if (this.stillItems) moment = heldMoment(moment, this.hold ?? {})
    // (what the client does not tick in a frozen world, such as the keyframe animations it starts as it ticks)
    mesh.worldFrozen = !!this.ticking?.frozen
    // The head's yaw less the body's, as the game counts, and its pitch positive down: both the other way
    // round in the viewer's angles
    let body = mesh.bodyYaw ?? record.yaw
    if (player && moment.bodyYaw !== undefined) {
      body = Math.PI - moment.bodyYaw
      mesh.rotation.y = body
    }
    // (one in a boat faces the boat's way, its head turned from it by no more than 105 degrees; one on a
    // creature as its body has it: seatRiders)
    if (mesh.boatYaw !== undefined || mesh.seatedBody !== undefined) {
      body = mesh.boatYaw ?? mesh.seatedBody
      mesh.rotation.y = body
    }
    moment.headYaw = look === undefined || body === undefined ? 0 : Math.atan2(Math.sin(body - look), Math.cos(body - look))
    if (mesh.boatYaw !== undefined) moment.headYaw = Math.max(-BOAT_TURN, Math.min(BOAT_TURN, moment.headYaw))
    moment.headPitch = -(record.pitch ?? 0)
    moment.crouching = isCrouching(record.meta) && (player || record.name === 'mannequin')
    poseLiving(mesh, moment)
    if (player) flapCape(mesh, moment.capeSwing)
    // (held, at its age alone: Hold.java)
    if (record.name === 'phantom' && mesh.gameModel) flapPhantom(mesh, phantomFlapTime(this.stillItems ? 0 : record.id, moment.age))
    if (mesh.gameModel && !mesh.gameModel.facesCamera) {
      // (the game's degrees, to the body's yaw, which the viewer has the other way round)
      const shake = shivers(record.name, record.meta ?? {}, this.piglinsZombify) ? Math.cos(Math.floor(moment.age) * 3.25) * Math.PI * 0.4 * Math.PI / 180 : 0
      mesh.children[0].rotation.y = Math.PI - shake
      placeBody(mesh, record, moment, body, this.inWater)
    }
    if (mesh.hurt !== moment.hurt) {
      mesh.hurt = moment.hurt
      redden(mesh)
    }
  }

  // Where every player stands
  players () {
    return Object.entries(this.entities).filter(([id]) => this.known[id]?.name === 'player').map(([, mesh]) => ({ x: mesh.position.x, y: mesh.position.y, z: mesh.position.z }))
  }

  // The name tags, each over its entity and turned to the camera
  placeTags (camera) {
    for (const [id, mesh] of Object.entries(this.entities)) {
      const tag = mesh.nameTag
      if (!tag) continue
      const record = this.known[id] ?? {}
      const crouching = isCrouching(record.meta)
      // (someone crouching is 1.5 blocks tall and drawn an eighth lower)
      const top = crouching ? 1.5 - 0.125 : gameEntity(mesh.modelKey)?.tag ?? record.height ?? 1.8
      tag.position.set(mesh.position.x, mesh.position.y + tagHeight(top), mesh.position.z)
      tag.face(camera)
      // (an invisible entity's name is not shown, but to a spectator: Entity.isInvisibleTo)
      if ((!this.nameTags && !tag.content.team) || (isInvisible(record.meta) && !this.spectatorCamera) || mesh.visible === false) tag.visible = false
    }
  }

  // Give an entity the tag its record calls for, or none
  updateTag (mesh, record) {
    const content = record.nameTag ? { ...record.nameTag, sneaking: isSneaking(record.meta) } : null
    if ((mesh.nameTag ? mesh.nameTag.key : null) === tagKey(content)) return
    this.removeTag(mesh)
    if (!content) return
    mesh.nameTag = new NameTag(content, this.version)
    mesh.nameTag.visible = false // (until it has been placed)
    this.scene.add(mesh.nameTag)
  }

  removeTag (mesh) {
    if (!mesh.nameTag) return
    this.scene.remove(mesh.nameTag)
    mesh.nameTag.dispose()
    mesh.nameTag = undefined
  }

  // Do away with an entity's mesh and what goes with it
  // A wither's side heads (WitherBoss.aiStep, as the client turns them): each by a yaw of its own, from 0 when it
  // first comes, turned each tick towards its target (target_b, target_c) by up to 10 degrees, its pitch by up to 40,
  // or with no target towards the body; none while the world is frozen. WitherBossModel: each turned by its yaw less
  // the body's.
  turnWitherHeads (mesh, record, ticks) {
    const heads = mesh.witherHeads ??= { yaw: [0, 0], pitch: [0, 0], partial: 0 }
    const bodyYaw = (Math.PI - mesh.rotation.y) * 180 / Math.PI
    heads.partial += ticks
    for (; heads.partial >= 1; heads.partial--) {
      for (let i = 0; i < 2; i++) {
        const target = this.entities[record?.meta?.[i === 0 ? 'target_b' : 'target_c']]
        if (target) {
          // (WitherBoss.getHeadX, getHeadY, getHeadZ for head i + 1, and where the target's eyes are)
          const side = (bodyYaw + 180 * i) * Math.PI / 180
          const xd = target.position.x - (mesh.position.x + Math.cos(side) * 1.3)
          const yd = target.position.y + (gameEntity(target.modelKey)?.eye ?? 0) - (mesh.position.y + 2.2)
          const zd = target.position.z - (mesh.position.z + Math.sin(side) * 1.3)
          heads.pitch[i] = rotlerp(heads.pitch[i], -Math.atan2(yd, Math.sqrt(xd * xd + zd * zd)) * 180 / Math.PI, 40)
          heads.yaw[i] = rotlerp(heads.yaw[i], Math.atan2(zd, xd) * 180 / Math.PI - 90, 10)
        } else heads.yaw[i] = rotlerp(heads.yaw[i], bodyYaw, 10)
      }
    }
    rotateGameModelPart(mesh, 'right_head', [heads.pitch[0], heads.yaw[0] - bodyYaw, 0])
    rotateGameModelPart(mesh, 'left_head', [heads.pitch[1], heads.yaw[1] - bodyYaw, 0])
  }

  // A bobber's line to the hand its owner fishes with (FishingHookRenderer); a bobber with no player to hold it is not
  // drawn (FishingHookRenderer.shouldRender)
  fishLine (mesh, record) {
    const owner = this.entities[record?.owner]
    const ownerRecord = this.known[record?.owner]
    mesh.ownerless = !owner || ownerRecord?.name !== 'player'
    if (mesh.ownerless) {
      mesh.visible = false
      return
    }
    if (!mesh.fishingLine) {
      mesh.fishingLine = new FishingLine()
      mesh.add(mesh.fishingLine)
      const dispose = mesh.dispose
      mesh.dispose = () => {
        dispose?.()
        mesh.fishingLine.dispose()
      }
    }
    // (FishingHookRenderer.getHoldingArm: the main arm if a rod is in the main hand, else the other; the game's yaw of
    // the body, which the viewer turns the model by the other way round)
    const mainArm = owner.mainArm ?? 'right'
    const arm = itemName(owner.holds?.main) === 'fishing_rod' ? mainArm : (mainArm === 'right' ? 'left' : 'right')
    const hand = handPosition(owner.position, Math.PI - owner.rotation.y, arm === 'right' ? 1 : -1, isCrouching(ownerRecord?.meta))
    mesh.fishingLine.show(mesh.position, hand, this.screenSize ?? { width: 640, height: 360 })
    // (in the world's axes, the line's points being so: the bobber itself is not turned)
    mesh.fishingLine.position.set(0, 0, 0)
    mesh.fishingLine.rotation.y = -mesh.rotation.y
  }

  // What casts a shadow (EntityRenderer.getShadowRadius and getShadowStrength, as the models file has them for each
  // model; a dropped item's, the item entity's): [{ at, radius, strength }], none for the invisible or the unseen
  shadowCasters () {
    const casters = []
    for (const [id, mesh] of Object.entries(this.entities)) {
      if (!mesh.visible) continue
      const key = mesh.itemName !== undefined ? 'item' : mesh.modelKey
      const shadow = key && gameEntity(key)?.shadow
      if (!shadow || !(shadow[0] > 0) || isInvisible(this.known[id]?.meta)) continue
      casters.push({ at: mesh.position, radius: shadow[0], strength: shadow[1] })
    }
    return casters
  }

  // A map's colours, as the server has sent them (rememberMaps): its picture, and the frames that hold it drawn anew
  setMap (id, colors, icons = []) {
    const known = this.maps.get(id)
    if (!gameData()?.mapColours) return
    this.maps.set(id, { colors, icons, texture: mapTexture(colors, known?.texture) })
    // (its frames drawn anew where it is new or its markers changed)
    if (known && JSON.stringify(known.icons) === JSON.stringify(icons)) return
    if (known) {
      for (const [entityId, record] of Object.entries(this.known)) {
        if (record.frameItem !== 'filled_map' || record.frameLook?.map !== id || !this.entities[entityId]) continue
        this.entities[entityId].framed = null
        this.update({ id: Number(entityId), frameItem: record.frameItem, frameGlint: record.frameGlint, frameLook: record.frameLook })
      }
      return
    }
    for (const [entityId, record] of Object.entries(this.known)) {
      if (record.frameItem === 'filled_map' && record.frameLook?.map === id) this.update({ id: Number(entityId) })
    }
  }

  discard (id) {
    const mesh = this.entities[id]
    if (!mesh) return
    this.untie(mesh)
    this.removeTag(mesh)
    if (mesh.gameModel) undress(mesh)
    this.scene.remove(mesh)
    dispose3(mesh)
    delete this.entities[id]
  }

  // Tint every entity by the light where it stands. `colorAt(position)` gives the colour its
  // materials are multiplied by: the lightmap for the light at its position (entity.vsh multiplies
  // the two fixed lights' shade, which shading.js gives every Lambert material, by that).
  setLight (colorAt) {
    for (const [id, mesh] of Object.entries(this.entities)) {
      // (lit by the light at its eyes, Entity.getLightProbePosition; something on fire as block light 15 is
      // there, flames and all: EntityRenderer.getBlockLightLevel; a display by its own brightness, where it gives one)
      const eye = (mesh.modelKey && gameEntity(mesh.modelKey)?.eye) ?? 0.5
      // (an ominous item spawner's item at full light, OminousItemSpawnerRenderer)
      const override = mesh.display ? brightnessOverride(this.known[id]?.meta) : mesh.item?.spawner ? [15, 15] : null
      // (a glow frame at block light 5 at least: ItemFrameRenderer.getBlockLightLevel)
      const least = mesh.flames ? 15 : mesh.entityName === 'glow_item_frame' ? 5 : undefined
      const color = override && this.leashLight ? this.leashLight.color(override[0], override[1]) : colorAt({ x: mesh.position.x, y: mesh.position.y + eye, z: mesh.position.z }, least, mesh.entityName !== 'glow_item_frame')
      if (!color) continue
      // (a name is never quite dark: LightCoordsUtil.lightCoordsWithEmission(light, 2), but for someone sneaking)
      // (at the same place as the entity's own light: EntityRenderer's lightCoords)
      if (mesh.nameTag) mesh.nameTag.light(mesh.nameTag.content.sneaking ? color : colorAt({ x: mesh.position.x, y: mesh.position.y + eye, z: mesh.position.z }, 2) ?? color)
      mesh.light = color
      if (mesh.hurt) redden(mesh)
      mesh.traverse((part) => {
        if (!part.material || !part.material.color) return
        if (part.material.userData.flame) {
          part.material.color.setRGB(color[0], color[1], color[2])
          return
        }
        // (a map in a glow frame: at block light 13, ItemFrameRenderer.getLightCoords)
        if (part.material.userData.glowFrame) {
          const glow = this.leashLight?.color(13, 15) ?? color
          part.material.color.setRGB(glow[0], glow[1], glow[2])
          return
        }
        // (a game model's layer has a tint of its own under the light, and its glowing layers no light)
        const tint = part.material.userData.tint
        if (part.material.userData.bright) return
        if (tint) part.material.color.setRGB(color[0] * tint[0], color[1] * tint[1], color[2] * tint[2])
        else part.material.color.setRGB(color[0], color[1], color[2])
      })
      // (what a glow frame holds, at full light: ItemFrameRenderer.getLightCoords)
      if (mesh.entityName === 'glow_item_frame' && mesh.framedItem && this.leashLight) {
        const full = this.leashLight.color(15, 15)
        mesh.framedItem.traverse((part) => {
          if (!part.material?.color || part.material.userData.glowFrame || part.material.userData.bright) return
          const tint = part.material.userData.tint ?? [1, 1, 1]
          part.material.color.setRGB(full[0] * tint[0], full[1] * tint[1], full[2] * tint[2])
        })
      }
    }
  }

  clear () {
    for (const id of Object.keys(this.entities)) this.discard(id)
    this.entities = {}
    this.items = {}
    this.known = {}
  }

  update (entity) {
    // (a move says nothing of how it looks: what it wears is gone through only when told of, or anew)
    const looks = entity.meta !== undefined || entity.equipment !== undefined || entity.frameItem !== undefined || !this.entities[entity.id]
    if (entity.name === 'item') this.items[entity.id] = { name: entity.name, width: entity.width, height: entity.height }
    if (this.items[entity.id]) entity = { ...this.items[entity.id], ...entity }
    if (entity.delete) delete this.items[entity.id]
    if (entity.name && entity.name !== 'item') {
      const { name, width, height, username, skin, skinModel, cape, defaultSkin } = entity
      this.known[entity.id] = { id: entity.id, name, width, height, username, skin, skinModel, cape, defaultSkin, meta: {}, nameTag: username === undefined ? null : { text: [{ text: username }] } }
    }
    const record = this.known[entity.id]
    if (record) {
      if (entity.meta) record.meta = { ...record.meta, ...entity.meta }
      // (who holds its lead, by id: null for none; what it rides)
      if (entity.leashHolder !== undefined) record.leashHolder = entity.leashHolder
      if (entity.bedFacing !== undefined) record.bedFacing = entity.bedFacing
      if (entity.blockState !== undefined) record.blockState = entity.blockState
      // (who cast a bobber, by id)
      if (entity.owner !== undefined) record.owner = entity.owner
      // (the yaw its head had as it came, where its body starts: ClientboundAddEntityPacket.yHeadRot)
      if (entity.spawnHeadYaw !== undefined) record.spawnHeadYaw = entity.spawnHeadYaw
      if (entity.vehicle !== undefined) record.vehicle = entity.vehicle
      if (entity.frameItem !== undefined) {
        record.frameItem = entity.frameItem
        record.frameGlint = entity.frameGlint
        record.frameLook = entity.frameLook
      }
      // (a frame's map is drawn as a map once the client has its data: ItemFrameRenderer.extractRenderState)
      record.mapShown = record.frameItem === 'filled_map' && this.maps.has(record.frameLook?.map) && !!gameData()?.mapColours
      if (entity.equipment) record.equipment = entity.equipment
      if (entity.nameTag !== undefined) record.nameTag = entity.nameTag
      for (const key of ['pos', 'yaw', 'pitch', 'headYaw']) if (entity[key] !== undefined) record[key] = entity[key]
      if (entity.delete) delete this.known[entity.id]
      // A look that calls for another model (a sheep shorn, a villager given a trade, a skeleton drawing its
      // bow): build it anew. What it was in the middle of goes on.
      const shown = this.entities[entity.id]
      if (shown && shown.gameModel && !entity.delete && modelKey(record) !== shown.modelKey) {
        record.living = shown.living
        this.discard(entity.id)
      }
      const { name, width, height, meta, username, skin, skinModel, cape, defaultSkin } = record
      entity = { ...entity, name, width, height, meta, username, skin, skinModel, cape, defaultSkin, frameItem: record.frameItem, frameGlint: record.frameGlint, frameLook: record.frameLook, mapShown: record.mapShown, maps: this.maps, equipment: record.equipment, version: this.version }
      if (HANGING.has(record.name) && record.pos) {
        const key = gameModelKey(record.name, record.meta)
        if (key) entity.pos = hangingPosition(record.name, record.pos, record.yaw, record.pitch, gameModelBox(key))
      }
      // (the server gives a lead's knot as its fence's block; the client sets it on the post:
      // LeashFenceKnotEntity.recalculateBoundingBox)
      if (record.name === 'leash_knot' && entity.pos) entity.pos = { x: Math.floor(entity.pos.x) + 0.5, y: Math.floor(entity.pos.y) + 0.375, z: Math.floor(entity.pos.z) + 0.5 }
      if (!this.entities[entity.id] && !entity.delete) entity = { ...entity, pos: entity.pos ?? record.pos, yaw: entity.yaw ?? record.yaw, pitch: entity.pitch ?? record.pitch, headYaw: entity.headYaw ?? record.headYaw }
    }

    // A dropped item's stack arrives after its spawn and can change; its mesh is that stack's model.
    const known = this.entities[entity.id]
    if (known && entity.itemName !== undefined && (known.itemName !== entity.itemName || known.itemGlint !== entity.itemGlint || JSON.stringify(known.itemLook) !== JSON.stringify(entity.itemLook))) this.discard(entity.id)
    if (!this.entities[entity.id]) {
      if (!entity.pos) return
      const mesh = getEntityMesh(entity, this.scene, this.version)
      if (!mesh) return
      mesh.itemName = entity.itemName
      mesh.itemGlint = entity.itemGlint
      mesh.itemLook = entity.itemLook
      // (by the model it was given where it has one: a painting's distance goes by its size)
      if (entity.name !== 'player') mesh.drawFar = drawDistance(mesh.modelKey ?? entity.name, entity.width, entity.height)
      // (a bolt, within 64 blocks: LightningBolt.shouldRenderAtSqrDistance)
      if (mesh.bolt) mesh.drawFar = 64
      mesh.head = mesh.getObjectByName ? mesh.getObjectByName('head') : undefined
      // AvatarRenderer.scale: the game draws players at 15/16 of their model (the file's is so already)
      if (entity.name === 'player' && !mesh.gameModel) mesh.scale.setScalar(0.9375)
      mesh.entityName = entity.name
      if (record?.living) {
        mesh.living = record.living
        delete record.living
      }
      this.entities[entity.id] = mesh
      this.scene.add(mesh)
      if (entity.pos) mesh.position.set(entity.pos.x, entity.pos.y, entity.pos.z)
      // (a model that replaces another stands as that one stood; a creature's body starts where its head was as it came,
      // LivingEntity.recreateFromPacket, and turns towards its yaw as the world ticks: turnBodies)
      if (mesh.gameModel && entity.yaw !== undefined && !mesh.gameModel.facesCamera) mesh.rotation.y = entity.yaw
      if (mesh.gameModel && mesh.living && entity.name !== 'player' && record?.spawnHeadYaw !== undefined && mesh.bodyYaw === undefined) {
        mesh.bodyYaw = record.spawnHeadYaw
        mesh.rotation.y = mesh.bodyYaw
      }
    }

    const e = this.entities[entity.id]
    if (!entity.delete) {
      this.burn(e, record)
      // (Minecraft.shouldEntityAppearGlowing: outlined, in white but for its team's colour: outline.js)
      e.glowing = isGlowing(record?.meta)
      if (typeof entity.outlineColor === 'number') e.outlineColor = [(entity.outlineColor >> 16 & 255) / 255, (entity.outlineColor >> 8 & 255) / 255, (entity.outlineColor & 255) / 255]
    }
    if (e.gameModel && !entity.delete) {
      if (looks || e.modelKey !== e.dressedAs) applyLook(e, entity)
      if (looks || e.modelKey !== e.dressedAs) showInvisible(e, isInvisible(record?.meta), this.spectatorCamera)
      e.dressedAs = e.modelKey
      if (record && !e.living && record.name !== 'armor_stand' && (entity.pitch !== undefined || entity.headYaw !== undefined || entity.yaw !== undefined)) {
        // The viewer's yaw is pi less the game's and its pitch the game's negated: the head's yaw less
        // the body's, the way the game counts, is the body's less the head's here
        const turn = record.headYaw === undefined || record.yaw === undefined ? 0 : Math.atan2(Math.sin(record.yaw - record.headYaw), Math.cos(record.yaw - record.headYaw))
        poseGameModel(e, { headYaw: turn, headPitch: -(record.pitch ?? 0) })
      }
    }

    if (entity.delete) {
      this.discard(entity.id)
      return
    }
    if (record) this.updateTag(e, record)

    // (a rider sits where its vehicle carries it: seatRiders)
    if (entity.pos && !(record?.vehicle !== undefined && record.vehicle !== null && this.entities[record.vehicle])) {
      new TWEEN.Tween(e.position).to({ x: entity.pos.x, y: entity.pos.y, z: entity.pos.z }, 50).start()
    }
    if (e.living) {
      if (entity.riding !== undefined) e.living.riding = entity.riding
      if (entity.hurt) e.living.hurt()
      if (entity.dead) e.living.die()
      // (`swing`: the hand, 'main' or 'off'; a spear takes longer than a bare hand)
      if (entity.swing) e.living.swing(entity.swing, swingTicks(swingOf(record?.equipment?.[entity.swing === 'off' ? 1 : 0]).ticks, entity))
      e.living.use(usedHand(record?.meta))
      e.living.swimming = isVisuallySwimming(record?.meta)
      e.living.fallFlying = isFallFlying(record?.meta)
      e.living.baby = !!record?.meta?.baby
    }
    // (a thrown potion's colour, which comes with its item after the spawn)
    if (record && /^(splash|lingering)_potion$/.test(record.name) && e.gameModel && e.potionShown !== record.meta?.potion) {
      e.potionShown = record.meta?.potion
      potionTint(e, record.meta?.potion)
    }
    if (record && HANGING.has(record.name)) {
      // A frame on a floor or a ceiling: ItemFrameRenderer turns it a quarter about x under its half turn
      const pitch = record.pitch ?? 0
      if (Math.abs(pitch) > 1) e.rotation.set(-Math.sign(pitch) * Math.PI / 2, Math.PI, 0)
      else e.rotation.set(0, record.yaw ?? 0, 0)
    } else if (record?.name === 'armor_stand' && entity.yaw !== undefined) {
      // (its base plate keeps to the world: ArmorStandModel.setupAnim turns it back by the stand's yaw)
      e.rotation.y = entity.yaw
      rotateGameModelPart(e, 'base_plate', [0, -(Math.PI - entity.yaw) * 180 / Math.PI, 0])
    } else if (record?.name === 'shulker') {
      // (a shulker's body never turns: Shulker.recreateFromPacket)
      e.rotation.y = Math.PI
    } else if (e.display) {
      // (turned within, by its look or to the camera: orientDisplay)
      e.rotation.set(0, 0, 0)
      fillDisplay(e, record, this.version, this.blockModelOf, this.blockAtlas)
      orientDisplay(e, record, this.camera, this.stillItems)
    } else if (e.gameModel && e.gameModel.facesCamera) {
      // (turned to the camera each frame, not by its own yaw)
    } else if (e.item) {
      // (a dropped item is turned by its spin alone: ItemEntityRenderer never reads the entity's yaw,
      // which the game sets at random for a dropped item and mineflayer gives as pi less the game's)
    } else if (e.living && record?.name === 'player') {
      // (a player's body comes round after the head: animateLiving)
    } else if (e.gameModel && UNTURNED_PROJECTILES.has(record?.name)) {
      // (turned by nothing of its own: ShulkerBulletRenderer spins it by its age, WindChargeRenderer not at all; the
      // half turn the model is under taken back, gameEntityMesh)
      e.rotation.set(0, Math.PI, 0)
      // (a wind charge's wind slides by three hundredths a tick, WindChargeRenderer.xOffset: at the age the file has it)
      if (record.name !== 'shulker_bullet') {
        e.traverse((part) => {
          if (!part.material?.userData.swirl) return
          part.material.userData.offset = [(REST_AGE * 0.03) % 1, 0]
          part.material.map?.offset.set(...part.material.userData.offset)
        })
      }
    } else if (e.gameModel && SHOT_PROJECTILES.has(record?.name) && (entity.yaw ?? record?.yaw) !== undefined) {
      shotTurn(e, entity.yaw ?? record.yaw, entity.pitch ?? record.pitch ?? 0, SHOT_LIFT[record.name])
    } else if (e.bodyYaw !== undefined) {
      // (a creature's body comes round to its yaw as the world ticks: turnBodies)
    } else if (entity.yaw) {
      const da = (entity.yaw - e.rotation.y) % (Math.PI * 2)
      const dy = 2 * da % (Math.PI * 2) - da
      new TWEEN.Tween(e.rotation).to({ y: e.rotation.y + dy }, 50).start()
    }
  }
}

module.exports = { potionColour, shotTurn, biteFangs, Entities, gameModelKey, hangingPosition, drawDistance, phantomFlapTime, flapPhantom, showInvisible, swingTicks, flyingYRot, tntLook, stuckPlaces }
