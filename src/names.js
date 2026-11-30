'use strict'
// 中文名 → Minecraft 方块 id。挖东西的时候用。可以自己往里加。
// 值可以是一个 id 或一组 id（比如“木头”对应所有原木）。
const BLOCK_ALIASES = {
  木头: ['oak_log', 'birch_log', 'spruce_log', 'jungle_log', 'acacia_log', 'dark_oak_log', 'mangrove_log', 'cherry_log', 'pale_oak_log', 'stripped_oak_log', 'stripped_birch_log', 'stripped_spruce_log', 'stripped_jungle_log', 'stripped_acacia_log', 'stripped_dark_oak_log', 'stripped_mangrove_log', 'stripped_cherry_log', 'stripped_pale_oak_log', 'crimson_stem', 'warped_stem', 'stripped_crimson_stem', 'stripped_warped_stem'],
  原木: ['oak_log', 'birch_log', 'spruce_log', 'jungle_log', 'acacia_log', 'dark_oak_log', 'mangrove_log', 'cherry_log', 'pale_oak_log'],
  树: ['oak_log', 'birch_log', 'spruce_log', 'jungle_log', 'acacia_log', 'dark_oak_log', 'mangrove_log', 'cherry_log', 'pale_oak_log'],
  橡木: ['oak_log'],
  白桦: ['birch_log'],
  云杉: ['spruce_log'],
  石头: ['stone', 'cobblestone', 'granite', 'andesite', 'diorite'],
  圆石: ['cobblestone', 'stone'],
  花岗岩: ['granite'],
  安山岩: ['andesite'],
  闪长岩: ['diorite'],
  深板岩: ['deepslate', 'cobbled_deepslate'],
  泥土: ['dirt', 'grass_block'],
  土: ['dirt', 'grass_block'],
  草方块: ['grass_block'],
  沙子: ['sand'],
  沙: ['sand'],
  沙砾: ['gravel'],
  砂砾: ['gravel'],
  黏土: ['clay'],
  煤: ['coal_ore', 'deepslate_coal_ore'],
  煤矿: ['coal_ore', 'deepslate_coal_ore'],
  铁: ['iron_ore', 'deepslate_iron_ore'],
  铁矿: ['iron_ore', 'deepslate_iron_ore'],
  铜: ['copper_ore', 'deepslate_copper_ore'],
  铜矿: ['copper_ore', 'deepslate_copper_ore'],
  金: ['gold_ore', 'deepslate_gold_ore'],
  金矿: ['gold_ore', 'deepslate_gold_ore'],
  钻石: ['diamond_ore', 'deepslate_diamond_ore'],
  钻石矿: ['diamond_ore', 'deepslate_diamond_ore'],
  红石: ['redstone_ore', 'deepslate_redstone_ore'],
  青金石: ['lapis_ore', 'deepslate_lapis_ore'],
  绿宝石: ['emerald_ore', 'deepslate_emerald_ore'],
  南瓜: ['pumpkin'],
  西瓜: ['melon'],
  甘蔗: ['sugar_cane'],
  树叶: ['oak_leaves', 'birch_leaves', 'spruce_leaves'],
  羊毛: ['white_wool'],
  雪: ['snow_block', 'snow']
}

// 中文怪物名 → 实体名（打指定的怪时用）
const MOB_ALIASES = {
  僵尸: 'zombie', 骷髅: 'skeleton', 苦力怕: 'creeper', 爬行者: 'creeper', 蜘蛛: 'spider',
  末影人: 'enderman', 女巫: 'witch', 史莱姆: 'slime', 溺尸: 'drowned', 尸壳: 'husk',
  幻翼: 'phantom', 猪: 'pig', 牛: 'cow', 羊: 'sheep', 鸡: 'chicken'
}

/** 把用户说的方块名（中文或英文 id）解析成一组 id，过滤掉当前版本不存在的 */
function resolveBlockIds (bot, name) {
  if (!name) return []
  let raw = String(name).trim().replace(/^minecraft:/, '').toLowerCase()
  let ids = BLOCK_ALIASES[raw] || BLOCK_ALIASES[name.trim()]
  if (!ids) {
    // 再试一次：去掉“块/方块/矿石”等后缀
    const stripped = name.trim().replace(/(方块|块|矿石)$/, '')
    ids = BLOCK_ALIASES[stripped] || BLOCK_ALIASES[stripped + '矿']
  }
  if (!ids) ids = [raw.replace(/\s+/g, '_')]
  const reg = bot.registry
  const out = []
  for (const id of ids) {
    const b = reg.blocksByName[id]
    if (b) out.push(b.id)
    // 顺带加上深板岩变种
    if (id.endsWith('_ore') && !id.startsWith('deepslate_')) {
      const d = reg.blocksByName['deepslate_' + id]
      if (d && !out.includes(d.id)) out.push(d.id)
    }
  }
  return out
}

function resolveMobName (name) {
  if (!name) return null
  const n = String(name).trim()
  return MOB_ALIASES[n] || n.replace(/^minecraft:/, '').toLowerCase()
}

/** 英文 id → 好听的中文名（找不到就原样返回），用于聊天回复 */
function cnName (name) {
  const id = String(name || '').replace(/^minecraft:/, '').toLowerCase()
  let best = null
  for (const [cn, ids] of Object.entries(BLOCK_ALIASES)) {
    if (ids[0] === id || ids.includes(id)) {
      if (!best || cn.length < best.length) best = cn
    }
  }
  return best || name
}

module.exports = { BLOCK_ALIASES, MOB_ALIASES, resolveBlockIds, resolveMobName, cnName }
