'use strict'
// 玩家「轻点一下」方块：只有点原木/树才会去砍树；点草地、泥土或普通岩石是打断当前动作。
// 纯判断 + 射线，方便单测。箱子等功能方块、木板/石砖等建筑方块，以及矿石、沙子等，都不会因此开始采集。
const Vec3 = require('vec3')

const CLICK_REACH = 6
const COALESCE_MS = 400
const SAME_BLOCK_MS = 1000
const TREE_MAX = 32
const VEIN_MAX = 16
const BUILD_MAX = 8
const STONE_BATCH = 8 // 兼容旧测试名

const LOG_RE = /^(stripped_)?(oak|spruce|birch|jungle|acacia|dark_oak|mangrove|cherry|pale_oak)_log$/
const STEM_RE = /^(stripped_)?(crimson|warped)_stem$/

const FORBIDDEN = new Set([
  'chest', 'trapped_chest', 'ender_chest', 'barrel', 'hopper', 'dropper', 'dispenser',
  'furnace', 'blast_furnace', 'smoker', 'campfire', 'soul_campfire',
  'crafting_table', 'cartography_table', 'fletching_table', 'smithing_table',
  'loom', 'grindstone', 'stonecutter', 'enchanting_table',
  'anvil', 'chipped_anvil', 'damaged_anvil',
  'brewing_stand', 'lectern', 'jukebox', 'beacon', 'conduit', 'bell', 'composter',
  'decorated_pot', 'lodestone', 'respawn_anchor',
  'spawner', 'trial_spawner', 'vault', 'ominous_vault',
  'end_portal', 'end_portal_frame', 'end_gateway', 'nether_portal',
  'command_block', 'chain_command_block', 'repeating_command_block',
  'structure_block', 'jigsaw', 'barrier', 'bedrock', 'light', 'structure_void',
  'moving_piston', 'piston_head', 'piston', 'sticky_piston',
  'water', 'lava', 'bubble_column', 'fire', 'soul_fire',
  'air', 'cave_air', 'void_air', 'cake'
])

function bareName (name) {
  return String(name || '').replace(/^minecraft:/, '').toLowerCase()
}

function isForbidden (name) {
  const n = bareName(name)
  if (!n || FORBIDDEN.has(n)) return true
  if (/shulker_box$|^bed$|_bed$|_sign$|_hanging_sign$|_skull$|_head$|_banner$|_command_block$|_cake$|_spawn_egg$/.test(n)) return true
  if (n.endsWith('_chest') || n.includes('portal')) return true
  return false
}

function isBuild (name) {
  const n = bareName(name)
  if (/_planks$|_stairs$|_slab$|_fence$|_fence_gate$|_wall$|_door$|_trapdoor$|_button$|_pressure_plate$|_carpet$|_wool$|_pane$|_bars$/.test(n)) return true
  if (/stone_bricks|mossy_stone_brick|cracked_stone_brick|chiseled_stone|polished_|cut_copper|cut_sandstone|cut_red_sandstone|smooth_quartz|smooth_red_sandstone|prismarine_bricks|dark_prismarine|purpur_|nether_bricks|red_nether_bricks|end_stone_bricks|mud_bricks|tuff_bricks|resin_bricks|^bricks$|_bricks$/.test(n)) return true
  if (n === 'glass' || n.endsWith('_glass') || n === 'smooth_stone' || n === 'quartz_block' || n === 'quartz_pillar') return true
  if (n.endsWith('_concrete') || n.endsWith('_concrete_powder') || n.endsWith('_glazed_terracotta')) return true
  return false
}

// 点这些方块 = 打断当前工作（不开始采集）。只含草地/泥土/普通地基和岩石，不含原木、矿石、沙子、建筑方块。
const INTERRUPT_BLOCKS = new Set([
  'grass', 'short_grass', 'tall_grass', 'fern', 'large_fern',
  'dirt', 'grass_block', 'podzol', 'farmland', 'dirt_path', 'coarse_dirt', 'rooted_dirt',
  'mycelium', 'mud',
  'moss_block', 'moss_carpet', 'pale_moss_block', 'pale_moss_carpet',
  'stone', 'cobblestone', 'granite', 'andesite', 'diorite',
  'deepslate', 'cobbled_deepslate', 'tuff',
  'sandstone', 'red_sandstone',
  'netherrack', 'blackstone', 'end_stone', 'calcite', 'dripstone_block'
])

function isInterrupt (name) {
  const n = bareName(name)
  if (!n || isForbidden(n) || isBuild(n)) return false
  if (LOG_RE.test(n) || STEM_RE.test(n)) return false
  return INTERRUPT_BLOCKS.has(n)
}

/** @returns {'chop'|'interrupt'|null} */
function classifyBlock (name) {
  const n = bareName(name)
  if (!n || isForbidden(n)) return null
  if (LOG_RE.test(n) || STEM_RE.test(n)) return 'chop'
  if (isInterrupt(n)) return 'interrupt'
  return null
}

function clusterCap (kind, blockName) {
  if (kind === 'chop') return TREE_MAX
  if (kind === 'build') return BUILD_MAX
  const n = bareName(blockName)
  if (/_ore$|ancient_debris/.test(n)) return VEIN_MAX
  if (/dirt|grass|sand|gravel|clay|snow|netherrack|end_stone/.test(n)) return VEIN_MAX
  return VEIN_MAX
}

function kindLabel (kind, blockName) {
  if (kind === 'chop') return '木头'
  const n = bareName(blockName)
  const ores = { coal: '煤矿', iron: '铁矿', copper: '铜矿', gold: '金矿', redstone: '红石矿', lapis: '青金石矿', diamond: '钻石矿', emerald: '绿宝石矿', nether_gold: '金矿', nether_quartz: '下界石英矿' }
  const oreId = n.replace(/^deepslate_/, '').replace(/_ore$/, '')
  if (n.endsWith('_ore') && ores[oreId]) return ores[oreId]
  if (n.endsWith('_ore')) return oreId + '矿'
  const map = {
    stone: '石头', cobblestone: '圆石', deepslate: '深板岩', cobbled_deepslate: '深板岩',
    granite: '花岗岩', andesite: '安山岩', diorite: '闪长岩', tuff: '凝灰岩',
    ancient_debris: '远古残骸', dirt: '泥土', grass_block: '草方块', sand: '沙子',
    red_sand: '红沙', gravel: '沙砾', clay: '黏土', snow: '雪', snow_block: '雪块',
    ice: '冰', packed_ice: '浮冰', blue_ice: '蓝冰', netherrack: '下界岩',
    end_stone: '末地石', moss_block: '苔藓', terracotta: '陶瓦',
    wheat: '小麦', carrots: '胡萝卜', potatoes: '土豆', pumpkin: '南瓜', melon: '西瓜',
    oak_planks: '木板', spruce_planks: '木板', stone_bricks: '石砖'
  }
  if (map[n]) return map[n]
  if (n.endsWith('_planks')) return '木板'
  if (n.endsWith('_log')) return '木头'
  if (n.endsWith('_leaves')) return '树叶'
  return n.replace(/_/g, ' ')
}

function noteClick (state, key, now = Date.now(), coalesceMs = COALESCE_MS, sameMs = SAME_BLOCK_MS) {
  if (!state) return { accept: true, coalesce: false }
  const dt = now - (state.lastAt || 0)
  if (state.lastAt && dt < coalesceMs) {
    if (key && key !== state.lastKey) state.lastKey = key
    return { accept: false, coalesce: true }
  }
  if (state.lastAt && dt < sameMs && state.lastKey === key) {
    return { accept: false, coalesce: false }
  }
  state.lastAt = now
  state.lastKey = key
  return { accept: true, coalesce: false }
}

function blockKey (block) {
  if (!block) return ''
  const p = block.position || block
  return `${p.x},${p.y},${p.z}`
}

function eyePos (entity) {
  const h = (entity.eyeHeight != null ? entity.eyeHeight : (entity.height ? entity.height * 0.85 : 1.62))
  return entity.position.offset(0, h, 0)
}

function viewDir (entity) {
  const yaw = entity.yaw || 0
  const pitch = entity.pitch || 0
  return new Vec3(
    -Math.sin(yaw) * Math.cos(pitch),
    -Math.sin(pitch),
    Math.cos(yaw) * Math.cos(pitch)
  )
}

/** 从玩家眼睛沿朝向打射线，拿到看中的方块（原版局域网也能用：朝向来自实体包）。 */
function blockInLook (bot, entity, maxDistance = CLICK_REACH) {
  if (!bot || !entity || !entity.position) return null
  if (typeof bot.blockAtEntityCursor === 'function') {
    try {
      const b = bot.blockAtEntityCursor(entity, maxDistance)
      if (b && b.name && b.name !== 'air') return b
    } catch {}
  }
  if (!bot.world || typeof bot.world.raycast !== 'function') return null
  try {
    return bot.world.raycast(eyePos(entity), viewDir(entity), maxDistance)
  } catch {
    return null
  }
}

/** 朝向上最近的生物（用来区分「在打怪」和「在点方块」）。 */
function entityInLook (bot, viewer, maxDistance = CLICK_REACH, filter) {
  if (!bot || !viewer || !viewer.position) return null
  const origin = eyePos(viewer)
  const dir = viewDir(viewer)
  let best = null
  let bestT = Infinity
  for (const e of Object.values(bot.entities || {})) {
    if (!e || !e.position || e === viewer) continue
    if (filter && !filter(e)) continue
    const mid = e.position.offset(0, (e.height || 1.6) * 0.5, 0)
    const to = mid.minus(origin)
    const t = to.x * dir.x + to.y * dir.y + to.z * dir.z
    if (t < 0 || t > maxDistance) continue
    const closest = origin.plus(dir.scaled(t))
    const radius = Math.max(e.width || 0.6, 0.5) + 0.35
    if (closest.distanceTo(mid) <= radius && t < bestT) { bestT = t; best = e }
  }
  return best
}

/**
 * 从起点做 6 向连通，收集同名方块（一棵树的原木）。
 * getName(pos) 返回方块 id，没有则返回 null。
 */
function connectedSameBlocks (getName, startPos, name, max = TREE_MAX) {
  const want = bareName(name)
  const key = p => `${p.x},${p.y},${p.z}`
  const start = startPos.clone ? startPos.clone() : new Vec3(startPos.x, startPos.y, startPos.z)
  const seen = new Set([key(start)])
  const out = [start]
  const q = [start]
  const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
  while (q.length && out.length < max) {
    const p = q.shift()
    for (const [dx, dy, dz] of dirs) {
      const n = { x: p.x + dx, y: p.y + dy, z: p.z + dz }
      const k = key(n)
      if (seen.has(k)) continue
      seen.add(k)
      const nm = getName(n)
      if (!nm || bareName(nm) !== want) continue
      const v = n.clone ? n.clone() : new Vec3(n.x, n.y, n.z)
      out.push(v)
      q.push(v)
      if (out.length >= max) break
    }
  }
  return out
}

function connectedInWorld (bot, startPos, name, max = TREE_MAX) {
  return connectedSameBlocks(p => {
    const b = bot.blockAt(new Vec3(p.x, p.y, p.z))
    return b && b.name !== 'air' ? b.name : null
  }, startPos, name, max)
}

function packetBlockPos (packet) {
  if (!packet) return null
  const loc = packet.location || packet.position || packet.pos
  if (!loc || loc.x == null) return null
  return new Vec3(loc.x, loc.y, loc.z)
}

function packetEntityId (packet) {
  if (!packet) return null
  return packet.entityId ?? packet.entity_id ?? packet.eid
}

function packetDestroyStage (packet) {
  if (!packet) return undefined
  return packet.destroyStage ?? packet.destroy_stage ?? packet.progress
}

function entityUsername (bot, ent) {
  if (!ent) return null
  if (ent.username) return ent.username
  for (const p of Object.values(bot.players || {})) {
    if (p.entity === ent || (p.entity && ent.id != null && p.entity.id === ent.id)) return p.username
  }
  return null
}

module.exports = {
  CLICK_REACH,
  COALESCE_MS,
  SAME_BLOCK_MS,
  TREE_MAX,
  STONE_BATCH,
  TREE_MAX,
  VEIN_MAX,
  BUILD_MAX,
  STONE_BATCH,
  classifyBlock,
  kindLabel,
  clusterCap,
  isForbidden,
  isBuild,
  isInterrupt,
  INTERRUPT_BLOCKS,
  noteClick,
  blockKey,
  eyePos,
  viewDir,
  blockInLook,
  entityInLook,
  connectedSameBlocks,
  connectedInWorld,
  packetBlockPos,
  packetEntityId,
  packetDestroyStage,
  entityUsername,
  bareName
}
