module.exports = {
  mineflayer: require('./lib/mineflayer'),
  standalone: require('./lib/standalone'),
  headless: require('./lib/headless'),
  forkRenderer: require('./lib/forkRenderer').forkRenderer,
  viewer: require('./viewer'),
  supportedVersions: require('./viewer').supportedVersions,
  readGameData: require('./lib/gameData').readGameData,
  // What the server tells a bot once, as it joins, kept for a viewer started later (the world's ticking state, the
  // maps in frames): call right after mineflayer.createBot
  rememberWorld: (bot) => {
    const { rememberTicking, rememberMaps, rememberSpawnHeads } = require('./viewer/lib/worldView')
    rememberTicking(bot)
    rememberMaps(bot)
    rememberSpawnHeads(bot)
  }
}
