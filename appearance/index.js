'use strict'
// ===== Clawd 外观 =====
// crab 模式（默认）：Clawd 给自己上永久隐身，再把带螃蟹 3D 模型的物品戴在头上。
//   - 需要：开局域网时「允许作弊」打开（或服务器上给 Clawd OP），并且你装了 appearance/resourcepack 资源包。
//   - 模型挂在头上，会跟着头的俯仰转动，所以螃蟹模式下锁住低头/抬头（只左右转），挖矿打怪不受影响。
// skin 模式 / 自动兜底：不隐身，显示 resourcepack 里的橙色人形皮肤（替换默认皮肤 Kai）。
//   如果没有作弊权限、命令执行失败，会自动退回 skin 模式。
const log = require('../src/log')
const { kao } = require('../src/kaomoji')
const { installChatLimiter } = require('../src/ratelimit')
const { Expressions, headItem } = require('./expressions')

const MODE = (process.env.APPEARANCE || 'crab').toLowerCase() // crab | skin
// 头上戴的纸：item_model = clawd:crab_normal（其它表情见 expressions.js）。消失诅咒：死了不会掉；关掉附魔光效
const HEAD_ITEM = headItem('normal')
// 切表情的命令会以「[Clawd: 替换了…]」灰字发给所有 OP（局域网开作弊时就是你），
// 所以螃蟹模式默认把 send_command_feedback 关掉，变回人形时再打开。.env 里 QUIET_COMMANDS=false 可以不关。
const QUIET = (process.env.QUIET_COMMANDS || 'true').toLowerCase() !== 'false'
const HELMET_SLOT = 5

const state = { wanted: MODE, active: 'skin', pitchLockInstalled: false }

function sleep (ms) { return new Promise(r => setTimeout(r, ms)) }

function installPitchLock (bot) {
  if (bot._clawdPitchLock) return
  bot._clawdPitchLock = true
  const origLook = bot.look.bind(bot)
  bot.allowPitch = false
  bot.look = (yaw, pitch, force) => origLook(yaw, (state.active === 'crab' && !bot.allowPitch) ? 0 : pitch, force)
}

function isCrabOn (bot) {
  const inv = bot.registry.effectsByName.Invisibility
  const hasInvis = !!(bot.entity && bot.entity.effects && inv && bot.entity.effects[inv.id])
  const head = bot.inventory.slots[HELMET_SLOT]
  return { hasInvis, hasHead: !!(head && head.name === 'paper') }
}

/** 每个 bot 装一次：全局限速 + 表情管理 */
function setup (bot) {
  installChatLimiter(bot)
  installPitchLock(bot)
  if (!bot._clawdExpr) bot._clawdExpr = new Expressions(bot, () => state.active === 'crab')
  return bot._clawdExpr
}

async function applyCrab (bot) {
  if (QUIET && !bot._clawdQuiet) { bot._clawdQuiet = true; bot.chat('/gamerule send_command_feedback false'); await sleep(300) } // 世界规则会保存，只用发一次
  bot.chat('/effect give @s minecraft:invisibility infinite 0 true')
  await sleep(400)
  bot.chat(`/item replace entity @s armor.head with ${HEAD_ITEM}`)
  // 命令可能在限速队列里排队（比如刚复活时消息多），所以最多等 8 秒看结果，而不是固定等一下
  for (let i = 0; i < 32; i++) {
    await sleep(250)
    const s = isCrabOn(bot)
    if (s.hasInvis && s.hasHead && i >= 2) return true
  }
  return false
}

async function removeCrab (bot) {
  if (bot._clawdExpr) bot._clawdExpr.onCrabRemoved()
  bot.chat('/effect clear @s minecraft:invisibility')
  await sleep(300)
  bot.chat('/item replace entity @s armor.head with minecraft:air')
  await sleep(800)
  if (QUIET && bot._clawdQuiet) { bot._clawdQuiet = false; bot.chat('/gamerule send_command_feedback true') }
}

/** 每次进服/复活都会调用 */
// 外观操作一个一个来（复活时自动穿 + 聊天里「变回人形」同时发生也不会打架）
let lock = Promise.resolve()
function serial (fn) { const p = lock.then(fn, fn); lock = p.catch(() => {}); return p }

function onSpawn (bot, say = () => {}) { return serial(() => doSpawn(bot, say)) }

async function doSpawn (bot, say = () => {}) {
  const expr = setup(bot)
  if (state.wanted !== 'crab') { state.active = 'skin'; return state.active }
  await sleep(800)
  const ok = await applyCrab(bot).catch(() => false)
  if (ok) {
    state.active = 'crab'
    if (bot._chatGate) bot._chatGate.setOp(true) // 能执行命令 = 有 OP，原版不会因刷屏踢 OP
    expr.onCrabApplied('normal')
    log.info('🦀 螃蟹外观已开启（隐身 + 头戴螃蟹模型，表情已就绪）')
  } else {
    state.active = 'skin'
    if (bot._chatGate) bot._chatGate.setOp(false)
    log.warn('螃蟹外观没开成：多半是没开「允许作弊」/没有 OP。先用人形橙色皮肤。')
    say(`没有作弊权限，变不成螃蟹… 先用人形皮肤啦 ${kao('sad')}`)
    await removeCrab(bot).catch(() => {})
  }
  return state.active
}

/** 聊天里切换：'crab' 或 'skin' */
function setMode (bot, mode, say = () => {}) {
  state.wanted = mode === 'crab' ? 'crab' : 'skin'
  return serial(() => doSetMode(bot, say))
}
async function doSetMode (bot, say) {
  if (state.wanted === 'skin') {
    if (state.active === 'crab' || isCrabOn(bot).hasHead) await removeCrab(bot)
    state.active = 'skin'
    return { ok: true, msg: `变回人形啦 ${kao('cute')}` }
  }
  if (state.active === 'crab' && isCrabOn(bot).hasHead) return { ok: true, msg: `已经是螃蟹啦 ${kao('crab')}` }
  const r = await doSpawn(bot, say)
  return r === 'crab' ? { ok: true, msg: `咔嚓！变身螃蟹 ${kao('crab')}` } : { ok: false, msg: '变不了螃蟹，要开「允许作弊」哦' }
}

/** 聊天 / LLM 调用：临时换表情 */
function setExpression (bot, expression, seconds) {
  const e = setup(bot)
  if (state.active !== 'crab') return { ok: false, msg: `要先变成螃蟹才有表情哦 ${kao('confused')}` }
  return e.show(expression, seconds ? seconds * 1000 : undefined)
}

module.exports = { onSpawn, setMode, isCrabOn, setExpression, setup, state, HEAD_ITEM }
