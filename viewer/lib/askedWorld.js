// What a viewer with no world of its own (a page) has to know of the world it draws: how light it is where an
// entity stands, what falls from the sky down to where, and whether the camera is in water. The mesher's workers have the world, but answer
// later: what is asked for the first time is null, and from then on what the last answer said.

// Answers are asked for again this often: blocks and light change
const AGAIN_MS = 250

class AskedWorld {
  // ask({ epoch, lights: [x, y, z, ...], columns: [x, z, ...], waters: [x, y, z, ...] }) sends a question
  constructor (ask) {
    this.ask = ask
    this.epoch = 0
    this.forget()
  }

  // Another world: what was known is not about it, nor is an answer still on its way
  forget () {
    this.epoch++
    this.lights = new Map() // 'x,y,z' -> { at, answer, used, asked }
    this.columns = new Map() // 'x,z' -> the same
    this.waters = new Map() // 'x,y,z' -> the same
    this.shapes = new Map() // 'x,y,z' -> the same
    this.bits = new Map() // 'state,x,y,z' -> the same
    this.models = new Map() // 'state' -> the same
    this.beams = new Map() // 'x,y,z' -> the same
    this.placed = new Map() // 'x,y,z' -> the same
    this.wasInWater = false
    this.refreshed = -Infinity
  }

  look (known, at) {
    const key = at.join()
    let entry = known.get(key)
    if (!entry) known.set(key, entry = { at, answer: null, used: true, asked: false })
    entry.used = true
    return entry.answer
  }

  // { block, sky } (0..15) at a place, as World.lightAt has it
  lightAt ({ x, y, z }) {
    return this.look(this.lights, [Math.floor(x), Math.floor(y), Math.floor(z)])
  }

  // { top, kind } of a column of blocks, as World.precipitationAt has it
  precipitationAt (x, z) {
    return this.look(this.columns, [x, z])
  }

  // A block's collision boxes, as World.shapesAt has them; null while not known
  shapesAt (x, y, z) {
    return this.look(this.shapes, [Math.floor(x), Math.floor(y), Math.floor(z)])
  }

  // What a block state's bits look like at a place (models.js particleOf); null while not known
  particleOf (stateId, x, y, z) {
    return this.look(this.bits, [stateId, Math.floor(x), Math.floor(y), Math.floor(z)])
  }

  // A block state's model as an entity draws it (models.js blockModelFaces); null while not known
  blockModel (stateId) {
    return this.look(this.models, [stateId])
  }

  // The model of the block at a place (models.js blockModelFaces, for its state there); null while not known
  blockModelAt (x, y, z) {
    return this.look(this.placed, [x, y, z])
  }

  // A beacon's beam, as World.beamAt has it; null while not known
  beamAt (x, y, z) {
    return this.look(this.beams, [x, y, z])
  }

  // What fills a block, as World.fluidAt has it (false for nothing); null while not known
  fluidAt (x, y, z) {
    return this.look(this.waters, [Math.floor(x), Math.floor(y), Math.floor(z)])
  }

  // As World.inWater. Where it is not known yet, as it was: the camera has moved on by a block, most often
  inWater (at) {
    return this.fogTypeAt(at) === 'water'
  }

  // As World.fogTypeAt. Where it is not known yet, as it was
  fogTypeAt ({ x, y, z }) {
    const fluid = this.look(this.waters, [Math.floor(x), Math.floor(y), Math.floor(z)])
    if (fluid !== null) this.wasIn = fluid && y - Math.floor(y) < fluid.level ? fluid.kind : null
    return this.wasIn ?? null
  }

  // Once a frame: send for what was asked anew and, now and then, for all that is still looked at
  update (now = performance.now()) {
    const again = now - this.refreshed > AGAIN_MS
    if (again) this.refreshed = now
    const question = { epoch: this.epoch, lights: [], columns: [], waters: [], shapes: [], bits: [], models: [], beams: [], placed: [] }
    for (const name of ['lights', 'columns', 'waters', 'shapes', 'bits', 'models', 'beams', 'placed']) {
      for (const [key, entry] of this[name]) {
        if (again && !entry.used) this[name].delete(key)
        else if (again || !entry.asked) question[name].push(...entry.at)
        entry.asked = true
        if (again) entry.used = false
      }
    }
    if (question.lights.length + question.columns.length + question.waters.length + question.shapes.length + question.bits.length + question.models.length + question.beams.length + question.placed.length > 0) this.ask(question)
  }

  // The answer to a question: an array of what was found for each place, in its order
  hear ({ epoch, question, lights, columns, waters, shapes = [], bits = [], models = [], beams = [], placed = [] }) {
    if (epoch !== this.epoch) return
    placed.forEach((answer, i) => this.learn(this.placed, question.placed.slice(i * 3, i * 3 + 3), answer))
    beams.forEach((answer, i) => this.learn(this.beams, question.beams.slice(i * 3, i * 3 + 3), answer))
    models.forEach((answer, i) => this.learn(this.models, question.models.slice(i, i + 1), answer))
    bits.forEach((answer, i) => this.learn(this.bits, question.bits.slice(i * 4, i * 4 + 4), answer))
    shapes.forEach((answer, i) => this.learn(this.shapes, question.shapes.slice(i * 3, i * 3 + 3), answer))
    lights.forEach((answer, i) => this.learn(this.lights, question.lights.slice(i * 3, i * 3 + 3), answer))
    columns.forEach((answer, i) => this.learn(this.columns, question.columns.slice(i * 2, i * 2 + 2), answer))
    waters.forEach((answer, i) => this.learn(this.waters, question.waters.slice(i * 3, i * 3 + 3), answer))
  }

  learn (known, at, answer) {
    const entry = known.get(at.join())
    if (entry) entry.answer = answer
  }
}

/**
 * The answer to a question, from a World (world.js) and, for what blocks' bits look like, `bitsOf(stateId, x, y,
 * z)`, and for blocks' models as entities draw them, `modelOf(stateId)`.
 */
function answer (world, question, bitsOf = () => null, modelOf = () => null) {
  const { epoch, lights, columns, waters, shapes = [], bits = [], models = [], beams = [], placed = [] } = question
  const found = { epoch, question, lights: [], columns: [], waters: [], shapes: [], bits: [], models: [], beams: [], placed: [] }
  for (let i = 0; i < placed.length; i += 3) {
    const stateId = world.stateAt(placed[i], placed[i + 1], placed[i + 2])
    found.placed.push(stateId === undefined ? null : modelOf(stateId))
  }
  for (let i = 0; i < beams.length; i += 3) found.beams.push(world.beamAt(beams[i], beams[i + 1], beams[i + 2]))
  for (const stateId of models) found.models.push(modelOf(stateId))
  for (let i = 0; i < bits.length; i += 4) found.bits.push(bitsOf(bits[i], bits[i + 1], bits[i + 2], bits[i + 3]))
  for (let i = 0; i < shapes.length; i += 3) found.shapes.push(world.shapesAt(shapes[i], shapes[i + 1], shapes[i + 2]))
  for (let i = 0; i < lights.length; i += 3) found.lights.push(world.lightAt(lights[i], lights[i + 1], lights[i + 2]))
  for (let i = 0; i < columns.length; i += 2) found.columns.push(world.precipitationAt(columns[i], columns[i + 1]))
  // (false for nothing there: null is what is not known yet)
  for (let i = 0; i < waters.length; i += 3) found.waters.push(world.fluidAt(waters[i], waters[i + 1], waters[i + 2]) ?? false)
  return found
}

module.exports = { AskedWorld, answer }
