'use strict'
// 进世界后给主人一张定位地图（和小螃蟹共用同一个 map_id，双方都会显示在地图上）。
// 已经有「小螃蟹地图」就不再发新的，免得叠一堆。
const log = require('./log')
const { kao } = require('./kaomoji')

const MAP_NAME = '小螃蟹地图'
const sleep = ms => new Promise(r => setTimeout(r, ms))

function namedMapItem (id) {
  return `minecraft:filled_map[minecraft:map_id=${id},minecraft:custom_name="${MAP_NAME}",minecraft:enchantment_glint_override=false]`
}

function readMapId (item) {
  if (!item) return null
  const c = item.components || item.componentMap || {}
  const direct = c['minecraft:map_id'] ?? c.map_id ?? c['map_id']
  if (typeof direct === 'number') return direct
  if (direct && typeof direct === 'object' && direct.value != null) return Number(direct.value)
  const nbt = item.nbt || item.nbtValue
  if (nbt && nbt.map != null) return Number(nbt.map)
  if (item.nbt && typeof item.nbt === 'object') {
    try {
      const v = item.nbt.value && (item.nbt.value.map || item.nbt.value.map_id)
      if (v && v.value != null) return Number(v.value)
    } catch {}
  }
  return Number.isFinite(item.metadata) && item.name === 'filled_map' ? Number(item.metadata) : null
}

function isNamedClawdMap (item) {
  if (!item || item.name !== 'filled_map') return false
  const cn = (item.customName || item.displayName || '') + ''
  if (cn.includes(MAP_NAME)) return true
  const c = item.components || {}
  const name = c['minecraft:custom_name'] || c.custom_name
  if (name && String(name).includes(MAP_NAME)) return true
  return false
}

function findOurMap (bot) {
  const items = bot.inventory.items()
  return items.find(isNamedClawdMap) || items.find(i => i.name === 'filled_map') || null
}

async function makeFilledMap (bot) {
  bot.chat('/give @s minecraft:map')
  await sleep(600)
  let empty = bot.inventory.items().find(i => i.name === 'map')
  if (!empty) {
    // 有的版本直接给 filled_map
    const already = findOurMap(bot)
    if (already) return already
    await sleep(800)
    empty = bot.inventory.items().find(i => i.name === 'map')
  }
  if (empty) {
    try { await bot.equip(empty, 'hand') } catch {}
    try { bot.activateItem() } catch {}
    await sleep(800)
    try { bot.deactivateItem() } catch {}
  }
  return bot.inventory.items().find(i => i.name === 'filled_map') || null
}

/**
 * 给主人和 Clawd 各留一张同一个 id 的定位地图。
 * 优先放进主人副手（空的才放），否则用 /give 进背包空格。
 */
async function ensureLocatorMap (bot, ownerName) {
  if (!bot || !bot.entity) return false
  const owner = ownerName || Object.keys(bot.players).find(n => n !== bot.username)
  if (!owner) { log.debug('地图：还没看到主人，稍后再试'); return false }

  let item = findOurMap(bot)
  if (!item) item = await makeFilledMap(bot)
  if (!item) { log.warn('地图：没能做出一张填充地图'); return false }
  let id = readMapId(item)
  if (id == null) {
    // 兜底：用一个固定 id，至少双方能对上
    id = 10001
    log.debug('地图：读不到 map_id，用 10001')
  }

  const stack = namedMapItem(id)
  // 把 Clawd 自己那张也改成带名字的（放进背包，不当成手持/头上的东西）
  bot.chat(`/give @s ${stack}`)
  await sleep(400)
  // 头上要继续戴螃蟹，把刚拿到手里的地图塞回背包：清掉手持即可（地图还在背包里）
  try {
    if (bot.heldItem && bot.heldItem.name === 'filled_map') {
      const empty = bot.inventory.firstEmptyHotbarSlot() ?? bot.inventory.firstEmptyInventorySlot()
      if (empty != null) await bot.unequip('hand')
    }
  } catch {}

  // 已经有这张地图就不要再发；副手空就放副手，否则 give 到背包
  const has = `minecraft:filled_map[minecraft:custom_name="${MAP_NAME}"]`
  // 副手空：26.1 里空槽不能写成 minecraft:air，用 unless items ... * 判断
  bot.chat(`/execute as ${owner} unless items entity @s container.* ${has} unless items entity @s weapon.offhand ${has} unless items entity @s weapon.offhand * run item replace entity @s weapon.offhand with ${stack}`)
  await sleep(350)
  bot.chat(`/execute as ${owner} unless items entity @s container.* ${has} unless items entity @s weapon.* ${has} unless items entity @s weapon.offhand ${has} run give @s ${stack}`)
  log.info(`🗺 已为 ${owner} 准备「${MAP_NAME}」(map_id=${id})`)
  return true
}

module.exports = { ensureLocatorMap, namedMapItem, readMapId, MAP_NAME, isNamedClawdMap }
