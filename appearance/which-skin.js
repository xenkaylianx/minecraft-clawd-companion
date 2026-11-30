'use strict'
// 离线模式下，没有皮肤的玩家会按 UUID 分到 18 个默认皮肤之一（游戏代码 DefaultPlayerSkin.get）。
// 这个脚本算出某个名字会分到哪一个，资源包就替换那一个文件。
// 用法： node appearance/which-skin.js Clawd 你的游戏名
const crypto = require('crypto')
const SKINS = ['slim/alex', 'slim/ari', 'slim/efe', 'slim/kai', 'slim/makena', 'slim/noor', 'slim/steve', 'slim/sunny', 'slim/zuri',
  'wide/alex', 'wide/ari', 'wide/efe', 'wide/kai', 'wide/makena', 'wide/noor', 'wide/steve', 'wide/sunny', 'wide/zuri']
function offlineUUID (name) {
  const h = crypto.createHash('md5').update('OfflinePlayer:' + name, 'utf8').digest()
  h[6] = (h[6] & 0x0f) | 0x30; h[8] = (h[8] & 0x3f) | 0x80
  return h
}
function defaultSkin (name) {
  const u = offlineUUID(name)
  const hilo = u.readBigInt64BE(0) ^ u.readBigInt64BE(8)
  const hash = Number(BigInt.asIntN(32, hilo >> 32n)) ^ Number(BigInt.asIntN(32, hilo))
  return SKINS[((hash % 18) + 18) % 18]
}
module.exports = { defaultSkin }
if (require.main === module) {
  for (const n of process.argv.slice(2)) {
    console.log(`${n} → assets/minecraft/textures/entity/player/${defaultSkin(n)}.png`)
  }
}
