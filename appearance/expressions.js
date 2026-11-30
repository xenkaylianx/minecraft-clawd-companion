'use strict'
// ===== Clawd 动态表情 =====
// 原理：资源包里每个表情是一个单独的物品模型 clawd:crab_<表情>（身体一样，只换脸的贴图）。
// 切表情 = 用 /item replace 把头上的纸换成另一个 item_model。临时表情到点自动变回来。
// 只在「螃蟹模式真的开着」并且「表情确实变了」的时候才发命令，并且走全局限速。
const log = require('../src/log')

const EXPRESSIONS = ['normal', 'blink', 'hurt', 'happy', 'dead', 'sleepy', 'surprised', 'angry', 'crying', 'eating', 'eating_chew']
const POSES = ['idle', 'walk0', 'walk1', 'walk2', 'walk3', 'dig0', 'dig1', 'hold', 'look']
const WALK_POSES = ['walk0', 'walk1', 'walk2', 'walk3']
const WALK_MS = 400 // 走路 4 帧一圈约 1.6 秒，看起来像在迈步
const DIG_MS = 300
const CN = { normal: '平常', blink: '眨眼', hurt: '受伤 > <', happy: '开心 ^ ^', dead: '晕倒 x x', sleepy: '没血/困 - -', surprised: '吃惊 O O', angry: '生气', crying: '委屈流泪', eating: '吃东西', eating_chew: '吃东西' }
// 优先级高的临时表情不会被低的打断
const PRIORITY = { dead: 9, eating: 6, eating_chew: 6, hurt: 5, crying: 4, angry: 4, surprised: 4, happy: 3, sleepy: 2, normal: 1, blink: 0 }
const DEFAULT_MS = { hurt: 1200, angry: 2500, happy: 2500, surprised: 2000, crying: 3000, sleepy: 3000, normal: 0, dead: 4000, eating: 2500, eating_chew: 2500 }

// 粒子：用 /particle 在 Clawd 身边冒出来（~ 是 Clawd 自己的位置；螃蟹高 0.96 格，所以爱心在 ~1.25 左右）
const PARTICLES = (process.env.EXPRESSION_PARTICLES || 'true').toLowerCase() !== 'false'
const PARTICLE = {
  heart: { cmd: '/particle minecraft:heart ~ ~1.25 ~ 0.35 0.15 0.35 0 4', cooldown: 2500 },
  poof: { cmd: '/particle minecraft:poof ~ ~0.4 ~ 0.4 0.25 0.4 0.03 30', cooldown: 1000 }, // 死掉冒白气
  angry: { cmd: '/particle minecraft:angry_villager ~ ~1.2 ~ 0.3 0.1 0.3 0 2', cooldown: 3000 },
  tear: { cmd: '/particle minecraft:falling_water ~ ~0.75 ~ 0.35 0.05 0.35 0 6', cooldown: 2500 }, // 委屈：滴眼泪
  sweat: { cmd: '/particle minecraft:splash ~ ~1.0 ~ 0.3 0.1 0.3 0.1 6', cooldown: 3000 } // 受伤冒小水花
}
const EXPR_PARTICLE = { happy: 'heart', angry: 'angry', hurt: 'sweat', crying: 'tear' }
const MUST_PARTICLE = { heart: true, angry: true } // 爱心、怒气一定发（有冷却，不会刷）；受伤水花可有可无
const LOW_HEALTH = Number(process.env.SLEEPY_HEALTH || 6)
const BLINK = (process.env.EXPRESSION_BLINK || 'true').toLowerCase() !== 'false'
const BLINK_MS = 260
const MAX_PER_MIN = 40 // 表情 + 粒子命令每分钟上限（眨眼、嚼嚼也算）
const KEEP_FOR_IMPORTANT = 12 // 剩余额度少于这个数时，眨眼/嚼嚼这种可有可无的帧就不发了

function modelName (expr, pose) {
  if (!pose || pose === 'idle') return `clawd:crab_${expr}`
  return `clawd:crab_${expr}_${pose}`
}
function headItem (expr, pose = 'idle') {
  // 消失诅咒：死了不会掉；关掉附魔光效
  return `minecraft:paper[minecraft:item_model="${modelName(expr, pose)}",minecraft:enchantments={"minecraft:vanishing_curse":1},minecraft:enchantment_glint_override=false]`
}
function headCommand (expr, pose = 'idle') { return `/item replace entity @s armor.head with ${headItem(expr, pose)}` }

const PRAISE = /真棒|好棒|好厉害|厉害|真乖|好乖|乖乖|可爱|爱你|喜欢你|谢谢|多谢|辛苦|干得好|做得好|nice|good|thx|thanks|摸摸/i
const SCARE = /吓|哇!|哇！|boo|惊喜|小心/i
const SCOLD = /笨|坏蟹|讨厌|打你|滚|骂|坏蛋|没用|讨人厌|烦死/

class Expressions {
  /**
   * @param bot mineflayer bot（已经装了全局限速 bot._chatGate）
   * @param isActive () => boolean   螃蟹模式是否开着
   */
  constructor (bot, isActive) {
    this.bot = bot
    this.isActive = isActive
    this.current = null // 头上现在戴的表情（我们最后一次发出去的）
    this.temp = null // { expr, until }
    this.blinkUntil = 0
    this.dead = false
    this.waitingApply = true // 外观还没戴好之前不发表情命令
    this.sentTimes = []
    this.retryTimer = null
    this.revertTimer = null
    this.blinkTimer = null
    this.lastCreeperFace = 0
    this.stats = { sent: 0, dropped: 0 }
    this.pose = 'idle'
    this.lookPoseUntil = 0
    this.selfSwingUntil = 0
    this._hook()
  }

  isMoving () {
    const bot = this.bot
    try { if (bot.pathfinder && bot.pathfinder.isMoving && bot.pathfinder.isMoving()) return true } catch {}
    const v = bot.entity && bot.entity.velocity
    if (v && Math.hypot(v.x, v.z) > 0.05) return true
    return false
  }

  desiredPose () {
    if (this.dead) return 'idle'
    const now = Date.now()
    if (this.bot.targetDigBlock || now < this.selfSwingUntil) {
      return (Math.floor(now / DIG_MS) % 2 === 0) ? 'dig0' : 'dig1'
    }
    if (now < this.lookPoseUntil) return 'look'
    if (this.isMoving()) return WALK_POSES[Math.floor(now / WALK_MS) % WALK_POSES.length]
    if (this.bot.heldItem && this.bot.heldItem.name && this.bot.heldItem.name !== 'air') return 'hold'
    return 'idle'
  }

  setLookPose (ms = 1800) {
    this.lookPoseUntil = Date.now() + Math.max(400, ms)
    this.update()
  }

  // ---------- 状态 → 应该显示哪个表情 ----------
  base () {
    if (this.dead) return 'dead'
    const h = this.bot.health
    return (typeof h === 'number' && h > 0 && h <= LOW_HEALTH) ? 'sleepy' : 'normal'
  }

  desired () {
    if (this.dead) return 'dead'
    const now = Date.now()
    if (this.temp && now < this.temp.until) return this.temp.expr
    this.temp = null
    if (now < this.blinkUntil) return 'blink'
    return this.base()
  }

  /** 外部调用：临时显示某个表情 ms 毫秒，然后自动回到平常/困 */
  show (expr, ms) {
    if (!EXPRESSIONS.includes(expr)) return { ok: false, msg: `没有「${expr}」这个表情` }
    if (expr === 'blink') return this.blink()
    if (expr === 'eating' || expr === 'eating_chew') { this.startEating(true); setTimeout(() => this.stopEating(false), Math.min(Number(ms) || 2500, 6000)); return { ok: true, msg: '啊呜～' } }
    if (ms == null) ms = DEFAULT_MS[expr] || 2000
    ms = Math.max(300, Math.min(Number(ms) || 2000, 15000))
    const now = Date.now()
    const cur = this.temp && now < this.temp.until ? this.temp : null
    if (cur && PRIORITY[cur.expr] > PRIORITY[expr]) return { ok: true, msg: '在忙别的表情' }
    if (cur && cur.expr === expr) cur.until = Math.max(cur.until, now + ms) // 连续受击：只延长，不重复发命令
    else this.temp = { expr, until: now + ms }
    this.blinkUntil = 0
    this.update()
    this._scheduleRevert()
    if (EXPR_PARTICLE[expr]) this.particle(EXPR_PARTICLE[expr], !!MUST_PARTICLE[EXPR_PARTICLE[expr]])
    return { ok: true, msg: `换成${CN[expr] || expr}的表情～` }
  }

  /** 冒粒子。可有可无的（爱心/怒气/水花）发不出去就算了；死掉的白气一定排队发 */
  particle (kind, must = false) {
    const p = PARTICLE[kind]
    if (!PARTICLES || !p || !this.isActive() || !this.bot._chatGate) return false
    const now = Date.now()
    this.lastParticle = this.lastParticle || {}
    if (now - (this.lastParticle[kind] || 0) < p.cooldown) return false
    if (!must && (this._budgetLeft() < 3 || this.bot._chatGate.available() < 2)) { this.stats.dropped++; return false }
    const gate = this.bot._chatGate
    let cmd = p.cmd
    if (kind === 'poof' && this.deathPos) { const d = this.deathPos; cmd = cmd.replace('~ ~0.4 ~', `${d.x.toFixed(2)} ${(d.y + 0.4).toFixed(2)} ${d.z.toFixed(2)}`) }
    const ok = kind === 'poof' ? gate.sendFirst(cmd, 'particle:' + kind) : must ? gate.send(cmd, 'particle:' + kind) : gate.trySendNow(cmd, 'particle:' + kind)
    log.debug(`粒子 ${kind} ${ok ? '已发' : '没发出去'}`) // DEBUG=true 时看得到
    if (ok) { this.lastParticle[kind] = now; this.sentTimes.push(now); this.stats.particles = (this.stats.particles || 0) + 1 }
    return ok
  }

  /** 开始吃东西：嘴一张一合（两帧交替，换帧发不出去就跳过，不排队） */
  startEating (explicit = false) {
    if (this.dead) return
    const reserve = explicit ? 1 : 4 // 玩家点名要「啊呜」时，嚼嚼帧几乎不省
    clearInterval(this.chewTimer)
    this.temp = { expr: 'eating', until: Date.now() + 8000 }
    this.blinkUntil = 0
    this.update()
    this.chewTimer = setInterval(() => {
      if (!this.temp || !this.temp.expr.startsWith('eating')) return clearInterval(this.chewTimer)
      if (this.current !== this.temp.expr) return // 上一帧还没发出去，先不换
      this.temp.expr = this.temp.expr === 'eating' ? 'eating_chew' : 'eating'
      this.update(true, reserve) // 嚼嚼是吃东西的重点，额度只留几条就行
    }, 600)
  }

  /** 吃完：闭上嘴；吃到了就开心 + 冒爱心 */
  stopEating (ate = true) {
    clearInterval(this.chewTimer)
    if (this.temp && this.temp.expr.startsWith('eating')) this.temp = null
    if (ate) { this.show('happy', 2500); this.particle('heart', true) } // 吃饱了：一定冒爱心（排队发）
    else this.update()
  }

  blink () {
    if (!BLINK || this.dead || !this.isActive()) return { ok: false }
    if (this.desired() !== 'normal') return { ok: false } // 只在平常脸的时候眨眼
    const gate = this.bot._chatGate
    // 眨眼可有可无：要发 2 条命令（闭眼+睁眼），预算不够就跳过，不排队
    if (!gate || gate.available() < 4 || this._budgetLeft() < KEEP_FOR_IMPORTANT) { this.stats.dropped++; return { ok: false } }
    this.blinkUntil = Date.now() + BLINK_MS
    this.update(true)
    this._scheduleRevert()
    return { ok: true }
  }

  _budgetLeft () {
    const now = Date.now()
    while (this.sentTimes.length && now - this.sentTimes[0] > 60000) this.sentTimes.shift()
    return MAX_PER_MIN - this.sentTimes.length
  }

  /** 把头上的表情和姿势同步成 desired()；没变化就什么都不发 */
  update (droppable = false, reserve = KEEP_FOR_IMPORTANT) {
    if (!this.isActive() || !this.bot.entity || this.waitingApply || !this.bot._chatGate) return
    const want = this.desired()
    const pose = this.desiredPose()
    if (want === this.current && pose === this.pose) return
    const poseOnly = (want === this.current && pose !== this.pose)
    const gate = this.bot._chatGate
    if (!poseOnly && droppable && this._budgetLeft() < reserve) { this.stats.dropped++; return }
    if (!poseOnly && this._budgetLeft() <= 0 && want !== 'dead') {
      this.stats.dropped++
      this._retry(3000)
      return
    }
    const cmd = headCommand(want, pose)
    // 走路换姿势走同一个 key，队列里只留最新一帧；表情变化照常排队
    const ok = (droppable && !poseOnly) ? gate.trySendNow(cmd, 'expr') : gate.send(cmd, 'expr')
    if (!ok) { this.stats.dropped++; if (!droppable && !poseOnly) this._retry(1000); return }
    this.current = want
    this.pose = pose
    if (!poseOnly) this.sentTimes.push(Date.now())
    this.stats.sent++
    log.debug(`表情 → ${want} 姿势 → ${pose}`)
  }

  _retry (ms) {
    if (this.retryTimer) return
    this.retryTimer = setTimeout(() => { this.retryTimer = null; this.update() }, ms)
  }

  _scheduleRevert () {
    clearTimeout(this.revertTimer)
    const now = Date.now()
    const ends = [this.temp && this.temp.until, this.blinkUntil].filter(t => t && t > now)
    if (!ends.length) return
    this.revertTimer = setTimeout(() => { this.update(); this._scheduleRevert() }, Math.min(...ends) - now + 10)
  }

  _scheduleBlink () {
    clearTimeout(this.blinkTimer)
    if (!BLINK) return
    this.blinkTimer = setTimeout(() => { this.blink(); this._scheduleBlink() }, 5000 + Math.random() * 4000)
  }

  /** 螃蟹外观刚装好（appearance.onSpawn 用 normal 脸戴上） */
  onCrabApplied (expr = 'normal') {
    this.waitingApply = false
    this.current = expr
    this.pose = 'idle'
    this.update()
  }

  /** 头上的东西被摘了（变回人形） */
  onCrabRemoved () { this.current = null; this.waitingApply = true }

  // ---------- 聊天触发 ----------
  onChat (text) {
    if (PRAISE.test(text)) { this.show('happy', 3000); return 'happy' }
    if (SCARE.test(text)) { this.show('surprised', 2000); return 'surprised' }
    if (SCOLD.test(text)) { this.show('crying', 3000); return 'crying' } // 被骂 → 委屈流泪
    return null
  }

  // ---------- 游戏事件 ----------
  _hook () {
    const bot = this.bot
    bot.on('entityHurt', (e) => { if (bot.entity && e === bot.entity && bot.health > 0) this.show('hurt', 1200) })
    bot.on('entitySwingArm', (e) => { if (bot.entity && e === bot.entity) this.selfSwingUntil = Date.now() + 450 })
    bot.on('health', () => { if (bot.health > 0) this.update() }) // 低血 → 困/没血脸，回血 → 平常
    bot.on('death', () => {
      clearInterval(this.chewTimer)
      this.dead = true
      this.temp = null
      // 先换 x x 脸，再在死的位置冒一团白气（用死亡时的坐标，不用 ~，免得复活后冒在出生点）
      this.update()
      const p = bot.entity && bot.entity.position
      if (p) this.deathPos = p.clone()
      this.particle('poof', true)
    })
    bot.on('spawn', () => {
      // 复活：appearance.onSpawn 会重新戴上 normal 脸，再调用 onCrabApplied
      this.dead = false
      this.current = null
      this.temp = null
      this.waitingApply = true
      // 死前还在排队的表情/粒子（比如 x x、白气）复活后就别发了，不然会在复活点冒白气
      if (bot._chatGate) { bot._chatGate.drop('expr'); bot._chatGate.drop('particle:') }
    })
    bot.on('playerJoined', (p) => { if (p.username !== bot.username) setTimeout(() => this.show('surprised', 1500), 800) })
    bot.on('clawd:emote', (expr, ms) => this.show(expr, ms))
    bot.on('clawd:eat', (phase, ate) => phase === 'start' ? this.startEating() : this.stopEating(ate))
    // 苦力怕贴脸 → 吃惊
    this.creeperTimer = setInterval(() => {
      if (!bot.entity || !this.isActive()) return
      if (Date.now() - this.lastCreeperFace < 15000) return
      const c = bot.nearestEntity(e => e.name === 'creeper' && e.position.distanceTo(bot.entity.position) < 5)
      if (c) { this.lastCreeperFace = Date.now(); this.show('surprised', 2000) }
    }, 1000)
    bot.once('end', () => this.destroy())
    this._scheduleBlink()
    this.poseTimer = setInterval(() => { if (this.isActive() && !this.waitingApply && !this.dead) this.update() }, 200)
  }

  destroy () {
    clearInterval(this.chewTimer); clearTimeout(this.retryTimer); clearTimeout(this.revertTimer); clearTimeout(this.blinkTimer); clearInterval(this.creeperTimer); clearInterval(this.poseTimer)
  }
}

module.exports = { Expressions, EXPRESSIONS, POSES, CN, headItem, headCommand, modelName, PRAISE }
