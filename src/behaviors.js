'use strict'
// Clawd 的身体：跟随、过来、停下、守护打怪、挖方块、看人、自动吃东西……
// 每个动作都是 Brain 上的一个方法，LLM 和关键词指令都调用这里。
const { goals, Movements } = require('mineflayer-pathfinder')
const config = require('./config')
const log = require('./log')
const { kao } = require('./kaomoji')
const { resolveBlockIds, resolveMobName, BLOCK_ALIASES, cnName } = require('./names')
const click = require('./clickwork')

const HOSTILE_FALLBACK = new Set([
  'zombie', 'zombie_villager', 'husk', 'drowned', 'skeleton', 'stray', 'bogged', 'creeper', 'spider',
  'cave_spider', 'witch', 'slime', 'magma_cube', 'phantom', 'pillager', 'vindicator', 'evoker',
  'ravager', 'vex', 'silverfish', 'endermite', 'blaze', 'ghast', 'hoglin', 'zoglin', 'piglin_brute',
  'wither_skeleton', 'guardian', 'elder_guardian', 'breeze', 'creaking', 'parched'
])

const WEAPON_ORDER = [
  'netherite_sword', 'diamond_sword', 'netherite_axe', 'diamond_axe', 'iron_sword', 'iron_axe',
  'stone_sword', 'stone_axe', 'golden_sword', 'wooden_sword', 'golden_axe', 'wooden_axe'
]

class Brain {
  constructor (bot, say) {
    this.bot = bot
    this.say = say
    this.mode = 'follow' // 默认跟着主人，不用先说「跟我来」。idle | follow | guard | stay
    this.targetName = config.owner || null // 跟随/保护的玩家
    this.task = null // 正在进行的一次性任务，如 { type: 'collect' }
    this.combatTarget = null
    this.huntName = null // 指定要打的怪
    this.huntUntil = 0
    this.lastAttack = 0
    this.eating = false
    this.lastGoalKey = ''
    this.retreating = false
    this.retreatUntil = 0
    this.retreatCooldownUntil = 0
    this.retreatSaid = false
    this.assistTarget = null
    this.assistUntil = 0
    this.clickState = { lastAt: 0, lastKey: '' }
    this._clickSwingTimer = null
    this.idleKind = null // glance | wander | null
    this.glanceUntil = 0
    this.wanderUntil = 0
    this.nextGlanceAt = 0
    this.nextWanderAt = 0
    this.ownerStillSince = null
    this._ownerLastPos = null
    this._ownerPosAt = 0
    this._ownerSwungAt = 0
    this.hurtByOwnerUntil = 0
    this.ownerHits = 0
    this.ownerHitsAt = 0
    this._lastHealth = null

    const mcData = bot.registry
    this.followMoves = new Movements(bot, mcData)
    this.followMoves.canDig = config.behavior.allowDigWhileFollowing
    this.followMoves.allow1by1towers = false
    this.followMoves.allowParkour = true
    this.followMoves.allowSprinting = true
    this.workMoves = new Movements(bot, mcData)
    this.workMoves.canDig = true
    this.workMoves.allow1by1towers = true

    bot.pathfinder.setMovements(this.followMoves)
    this.timer = setInterval(() => this.tick().catch(e => log.debug('tick 出错', e.message)), 250)
    bot.on('health', () => this.maybeEat())
    this.installClickWatch()
    this._lastHealth = bot.health
    bot.on('health', () => this.onSelfHealth())
    bot.once('end', () => {
      clearInterval(this.timer)
      clearTimeout(this._clickSwingTimer)
    })
  }

  // ---------- 工具函数 ----------
  playerEntity (name) {
    const n = name || this.targetName
    if (n && this.bot.players[n] && this.bot.players[n].entity) return this.bot.players[n].entity
    if (n) return null
    return this.nearestPlayer()
  }

  nearestPlayer () {
    let best = null; let bestD = Infinity
    for (const p of Object.values(this.bot.players)) {
      if (!p.entity || p.username === this.bot.username) continue
      const d = p.entity.position.distanceTo(this.bot.entity.position)
      if (d < bestD) { bestD = d; best = p.entity }
    }
    return best
  }

  isHostile (e) {
    if (!e || e === this.bot.entity || e.type === 'player') return false
    const name = (e.name || '').toLowerCase()
    return e.type === 'hostile' || HOSTILE_FALLBACK.has(name)
  }

  findMob (filter, radius) {
    const me = this.bot.entity.position
    let best = null; let bestD = Infinity
    for (const e of Object.values(this.bot.entities)) {
      if (!e || !e.position || e === this.bot.entity || !filter(e)) continue
      const d = e.position.distanceTo(me)
      if (d <= radius && d < bestD) { bestD = d; best = e }
    }
    return best
  }

  async equipWeapon () {
    const inv = this.bot.inventory.items()
    for (const name of WEAPON_ORDER) {
      const it = inv.find(i => i.name === name)
      if (it) {
        if (this.bot.heldItem && this.bot.heldItem.name === name) return
        try { await this.bot.equip(it, 'hand') } catch {}
        return
      }
    }
  }

  setGoal (goal, key, dynamic = false) {
    if (key && key === this.lastGoalKey && this.bot.pathfinder.goal) return
    this.lastGoalKey = key || ''
    this.bot.pathfinder.setGoal(goal, dynamic)
  }

  clearGoal () {
    this.lastGoalKey = ''
    try { this.bot.pathfinder.setGoal(null) } catch {}
  }

  // ---------- 每 250ms 跑一次的主循环 ----------
  async tick () {
    const bot = this.bot
    if (!bot.entity || this.eating) return
    const hunting = this.huntName && Date.now() < this.huntUntil
    if (!hunting) this.huntName = null
    if (this.assistUntil && Date.now() > this.assistUntil) { this.assistTarget = null; this.assistUntil = 0 }
    if (this.assistTarget && (this.assistTarget.isValid === false || this.assistTarget === bot.entity)) { this.assistTarget = null; this.assistUntil = 0 }

    // 打不过就跑回主人身边（挖矿中途血太少也会放下活先撤）
    if (this.mode !== 'stay' && this.shouldRetreat(hunting)) {
      if (this.task) this.cancelTask()
      return this.retreatToOwner()
    }
    if (this.retreating) return this.retreatToOwner()
    if (Date.now() < this.hurtByOwnerUntil) return

    if (this.task) {
      // 干活的时候也要自卫：怪贴脸了就原地砍它（不打断挖矿的寻路）
      const near = this.findMob(e => this.isHostile(e), 3.2)
      if (near && Date.now() - this.lastAttack > 620) {
        if (Date.now() - this.lastAttack > 3000) bot.emit('clawd:emote', 'angry', 2000)
        this.lastAttack = Date.now()
        try { await bot.lookAt(near.position.offset(0, (near.height || 1.6) * 0.8, 0), true); bot.attack(near) } catch {}
      }
      return
    }

    // 1) 打怪：跟着/守护时自动打威胁自己或主人的怪；主人正在打的怪会优先一起上；或者正在执行“打 X”
    let foe = null
    if (hunting) {
      foe = this.findMob(e => e.name === this.huntName || (this.huntName === 'hostile' && this.isHostile(e)), 24)
      if (!foe) { this.huntName = null; bot.emit('clawd:emote', 'happy', 2500); this.say(this.pick([`打完啦！咔嚓咔嚓～ ${kao('proud')}`, '附近没有怪了，安全！', `本蟹赢了！${kao('happy')}`])) }
    } else if (this.mode === 'guard' || this.mode === 'follow') {
      if (Date.now() < this.retreatCooldownUntil) {
        foe = null // 刚撤回来，先缓几秒，别立刻又冲上去
      } else {
        foe = this.pickFoe()
      }
    }
    if (foe) return this.fight(foe)
    this.combatTarget = null

    // 2) 跟随 + 对视抬头 + 附近转转（当成一个有好奇心、但听玩家话的小伙伴）
    if (this.mode === 'follow' || this.mode === 'guard') {
      return this.tickFollowAndIdle()
    }

    // 3) 闲着：偶尔看看主人
    if (this.mode === 'idle' || this.mode === 'stay') {
      const p = this.playerEntity()
      if (p && p.position.distanceTo(bot.entity.position) < 8 && !bot.pathfinder.isMoving()) {
        bot.lookAt(p.position.offset(0, p.height || 1.6, 0)).catch(() => {})
      }
    }
  }

  // 跟着时：自己身边的敌对，或主人身边的敌对，或主人正在打的那个
  pickFoe () {
    const bot = this.bot
    const owner = this.playerEntity()
    const selfR = this.mode === 'guard' ? config.behavior.guardRadius : 8
    const ownerR = this.mode === 'guard' ? config.behavior.guardRadius : 12
    if (this.assistTarget && Date.now() < this.assistUntil) {
      const a = this.assistTarget
      if (a && a.position && this.isHostile(a) && a.position.distanceTo(bot.entity.position) <= 24) return a
    }
    const aroundSelf = this.findMob(e => this.isHostile(e), selfR)
    let aroundOwner = null
    if (owner) {
      let best = null; let bestD = Infinity
      for (const e of Object.values(bot.entities)) {
        if (!this.isHostile(e) || !e.position) continue
        const d = e.position.distanceTo(owner.position)
        if (d <= ownerR && d < bestD) { bestD = d; best = e }
      }
      aroundOwner = best
    }
    // 更近的优先；同样近时优先护着主人那边
    if (aroundOwner && aroundSelf) {
      const ds = aroundSelf.position.distanceTo(bot.entity.position)
      const dob = aroundOwner.position.distanceTo(bot.entity.position)
      return dob <= ds + 1 ? aroundOwner : aroundSelf
    }
    return aroundOwner || aroundSelf
  }

  countHostilesNear (radius) {
    const me = this.bot.entity.position
    let n = 0
    for (const e of Object.values(this.bot.entities)) {
      if (this.isHostile(e) && e.position && e.position.distanceTo(me) <= radius) n++
    }
    return n
  }

  shouldRetreat (hunting = false) {
    const bot = this.bot
    if (!bot.entity) return false
    if (this.mode === 'stay') return false
    const hp = bot.health
    if (hp <= config.behavior.retreatHealth) return true
    // 血也不多，还被好几只围着：打不过，先撤
    if (!hunting && hp <= 10 && this.countHostilesNear(8) >= 3) return true
    return false
  }

  retreatToOwner () {
    const bot = this.bot
    const p = this.playerEntity()
    if (!this.retreating) {
      this.retreating = true
      this.retreatUntil = Date.now() + 8000
      this.combatTarget = null
      this.huntName = null
      this.assistTarget = null
      this.clearGoal()
      bot.emit('clawd:emote', 'hurt', 1500)
      if (!this.retreatSaid) {
        this.retreatSaid = true
        this.say(this.pick([`先撤！回到你身边 ${kao('sad')}`, `打不过…小蟹跑回来啦 ${kao('sad')}`, '好痛，先回去！']))
      }
      log.info('🏃 血量低，跑回主人身边')
    }
    if (!p) {
      if (Date.now() > this.retreatUntil) this.finishRetreat()
      return
    }
    bot.pathfinder.setMovements(this.followMoves)
    this.setGoal(new goals.GoalFollow(p, 2), 'retreat:' + p.id, true)
    const d = p.position.distanceTo(bot.entity.position)
    if (d <= 3.2 || Date.now() > this.retreatUntil) this.finishRetreat()
  }

  finishRetreat () {
    this.retreating = false
    this.retreatCooldownUntil = Date.now() + 4000
    this.retreatSaid = false
    this.lastGoalKey = ''
    if (this.mode === 'idle') this.mode = 'follow'
  }

  async fight (foe) {
    const bot = this.bot
    if (this.combatTarget !== foe) {
      this.combatTarget = foe
      log.info(`⚔ 攻击 ${foe.name}`)
      bot.emit('clawd:emote', 'angry', 2500)
      await this.equipWeapon()
    }
    bot.pathfinder.setMovements(this.followMoves)
    this.setGoal(new goals.GoalFollow(foe, 1.5), 'fight:' + foe.id, true)
    const d = foe.position.distanceTo(bot.entity.position)
    if (d < 3.3 && Date.now() - this.lastAttack > 620) {
      this.lastAttack = Date.now()
      try {
        await bot.lookAt(foe.position.offset(0, (foe.height || 1.6) * 0.8, 0), true)
        bot.attack(foe)
      } catch {}
    }
  }

  // ---------- 自动吃东西 ----------
  async maybeEat () {
    const bot = this.bot
    if (!config.behavior.autoEat || this.eating || bot.food >= config.behavior.eatBelow) return
    const foods = bot.registry.foodsByName || {}
    const bad = new Set(['rotten_flesh', 'spider_eye', 'poisonous_potato', 'pufferfish', 'suspicious_stew', 'chorus_fruit'])
    const items = bot.inventory.items().filter(i => foods[i.name] && !bad.has(i.name))
    if (!items.length) return
    items.sort((a, b) => (foods[b.name].foodPoints || 0) - (foods[a.name].foodPoints || 0))
    this.eating = true
    try {
      await bot.equip(items[0], 'hand')
      bot.emit('clawd:eat', 'start') // 螃蟹张嘴嚼嚼
      await bot.consume()
      log.info(`🍖 吃了 ${items[0].name}`)
      bot.emit('clawd:eat', 'end', true) // 吃完：开心 ^ ^ + 冒爱心
    } catch (e) { bot.emit('clawd:eat', 'end', false); log.debug('吃东西失败', e.message) } finally {
      this.eating = false
      this.equipWeapon().catch(() => {})
    }
  }

  pick (arr) { return arr[Math.floor(Math.random() * arr.length)] }

  // =============== 对外的动作（LLM 工具 / 关键词指令都调这些） ===============
  cancelTask () {
    if (this.task) {
      try { this.bot.collectBlock && this.bot.collectBlock.cancelTask() } catch {}
      this.task = null
    }
    this.idleKind = null
  }

  follow (player) {
    if (player) this.targetName = player
    this.cancelTask()
    this.huntName = null
    this.retreating = false
    this.idleKind = null
    this.mode = 'follow'
    this.lastGoalKey = ''
    const p = this.playerEntity()
    return p ? { ok: true, msg: `跟着 ${p.username}` } : { ok: false, msg: `我看不到你，离我近一点嘛 ${kao('sad')}` }
  }

  guard (player) {
    if (player) this.targetName = player
    this.cancelTask()
    this.mode = 'guard'
    this.lastGoalKey = ''
    return { ok: true, msg: '守护模式开启，附近的怪交给我' }
  }

  stop () {
    this.cancelTask()
    this.huntName = null
    this.combatTarget = null
    this.assistTarget = null
    this.retreating = false
    this.idleKind = null
    this.mode = 'stay'
    this.clearGoal()
    this.bot.clearControlStates()
    return { ok: true, msg: '停下了' }
  }

  comeHere (player) {
    const p = this.playerEntity(player)
    if (!p) return { ok: false, msg: `小蟹找不到你在哪… ${kao('sad')}` }
    if (player) this.targetName = player
    this.cancelTask()
    this.idleKind = null
    this.mode = 'stay'
    this.bot.pathfinder.setMovements(this.followMoves)
    this.setGoal(new goals.GoalNear(p.position.x, p.position.y, p.position.z, 1.5), 'come:' + Date.now())
    return { ok: true, msg: '这就过来' }
  }

  attack (mobName) {
    const name = mobName ? resolveMobName(mobName) : 'hostile'
    const filter = e => (name === 'hostile' ? this.isHostile(e) : e.name === name)
    const foe = this.findMob(filter, 24)
    if (!foe) return { ok: false, msg: name === 'hostile' ? `附近没看到怪，很安全 ${kao('cute')}` : `附近没有${mobName}哦` }
    this.cancelTask()
    this.huntName = name
    this.huntUntil = Date.now() + 60000
    return { ok: true, msg: `去打 ${foe.name}` }
  }

  lookAtPlayer (player) {
    const p = this.playerEntity(player)
    if (!p) return { ok: false, msg: '看不到你' }
    this.bot.lookAt(p.position.offset(0, p.height || 1.6, 0)).catch(() => {})
    return { ok: true, msg: '在看你呀' }
  }

  async collect (blockName, count = 1) {
    const bot = this.bot
    const ids = resolveBlockIds(bot, blockName)
    if (!ids.length) return { ok: false, msg: `「${blockName}」是什么呀？小蟹不认识 ${kao('confused')}` }
    count = Math.max(1, Math.min(Number(count) || 1, 32))
    blockName = cnName(blockName)
    const found = bot.findBlocks({ matching: ids, maxDistance: 48, count: Math.max(count, 1) })
    if (!found.length) return { ok: false, msg: `附近 48 格内没找到${blockName}` }
    this.cancelTask()
    const prevMode = this.mode
    const task = { type: 'collect', name: blockName, resume: prevMode === 'stay' ? 'stay' : 'follow' }
    this.task = task
    this.clearGoal()
    bot.pathfinder.setMovements(this.workMoves)
    // 后台执行，马上返回，挖完再在聊天里汇报
    ;(async () => {
      let got = 0
      try {
        for (let i = 0; i < count && this.task === task; i++) {
          const pos = bot.findBlock({ matching: ids, maxDistance: 48 })
          if (!pos) break
          await bot.collectBlock.collect(pos, { ignoreNoPath: true })
          got++
        }
        if (this.task === task && got) bot.emit('clawd:emote', 'happy', 2500)
        if (this.task === task) this.say(got ? this.pick([`挖到 ${got} 个${blockName}啦～ ${kao('happy')}`, `${got} 个${blockName}到手！快夸我`]) : `没挖到${blockName}… ${kao('sad')}`)
      } catch (e) {
        log.warn('挖方块出错:', e.message)
        if (this.task === task) this.say(got ? `挖了 ${got} 个，后面挖不动了 ${kao('sad')}` : `挖不到… 路不通或者没工具 ${kao('sad')}`)
      } finally {
        this.finishCollect(task)
      }
    })()
    return { ok: true, msg: `去挖${blockName}啦，目标 ${count} 个～` }
  }

  finishCollect (task) {
    if (this.task !== task) return
    this.task = null
    this.bot.pathfinder.setMovements(this.followMoves)
    this.lastGoalKey = ''
    // 聊天叫它挖的：停着就开始挖就还是停下；点方块开工的：挖完回到默认跟随
    const resume = (task && task.resume) || 'follow'
    this.mode = resume === 'stay' ? 'stay' : (resume === 'idle' ? 'idle' : 'follow')
  }

  // 玩家轻点原木：砍这棵树。
  collectFromClick (block, kind) {
    if (!block || !block.position) return { ok: false, msg: '没看到你点的方块' }
    if (kind !== 'chop') return { ok: false, msg: '这个不会去挖' }
    const name = click.bareName(block.name)
    const label = click.kindLabel(kind, name)
    const cap = click.clusterCap('chop', name)
    const positions = click.connectedInWorld(this.bot, block.position, name, cap)
    if (!positions.length) return { ok: false, msg: `这棵树好像没了 ${kao('confused')}` }
    return this.collectPositions(positions, label, { resume: 'follow', clicked: true, kind: 'chop' })
  }

  // 点草地/泥土/岩石：打断当前工作（砍树、打架、闲逛等），回到默认跟随。已经「停」着就继续待着。
  interruptByClick () {
    const busy = !!(this.task || this.huntName || this.combatTarget || this.retreating || this.idleKind === 'wander')
    if (this.mode === 'stay' && !busy) return { ok: true, interrupted: false }
    this.cancelTask()
    this.huntName = null
    this.combatTarget = null
    this.assistTarget = null
    this.retreating = false
    this.idleKind = null
    this.clearGoal()
    try { this.bot.clearControlStates() } catch {}
    this.bot.pathfinder.setMovements(this.followMoves)
    this.lastGoalKey = ''
    if (this.mode !== 'stay') this.mode = 'follow'
    if (busy) log.info('👆 点地面，打断当前动作，回到跟随')
    return {
      ok: true,
      interrupted: busy,
      msg: busy ? this.pick(['好～先停下，回来啦', '不干了，跟着你～', `好的，小蟹回来了 ${kao('cute')}`]) : null
    }
  }

  collectPositions (positions, blockName, opts = {}) {
    const bot = this.bot
    if (!positions || !positions.length) return { ok: false, msg: `附近没有${blockName}` }
    this.cancelTask()
    const task = { type: 'collect', name: blockName, resume: opts.resume || 'follow' }
    this.task = task
    this.clearGoal()
    bot.pathfinder.setMovements(this.workMoves)
    const startMsg = opts.kind === 'chop'
      ? this.pick([`去砍这棵树～ ${kao('happy')}`, '木头木头，小蟹来啦！'])
      : this.pick([`去挖${blockName}！${kao('proud')}`, `${blockName}交给小蟹～`])
    ;(async () => {
      let got = 0
      try {
        for (const pos of positions) {
          if (this.task !== task) break
          const b = bot.blockAt(pos)
          if (!b || b.name === 'air') continue
          await bot.collectBlock.collect(b, { ignoreNoPath: true })
          got++
        }
        if (this.task === task && got) bot.emit('clawd:emote', 'happy', 2500)
        if (this.task === task) {
          if (got) this.say(this.pick([`挖到 ${got} 个${blockName}啦～ ${kao('happy')}`, `${got} 个${blockName}到手！快夸我`]))
          else this.say(`没挖到${blockName}… 方块没了或者走不到 ${kao('sad')}`)
        }
      } catch (e) {
        log.warn('挖方块出错:', e.message)
        if (this.task === task) this.say(got ? `挖了 ${got} 个，后面挖不动了 ${kao('sad')}` : `挖不到… 路不通或者没工具 ${kao('sad')}`)
      } finally {
        this.finishCollect(task)
      }
    })()
    return { ok: true, msg: startMsg }
  }

  isOwnerStill (p) {
    if (!p || !p.position) return false
    const now = Date.now()
    const last = this._ownerLastPos
    const v = p.velocity
    const moved = (v && Math.hypot(v.x, v.z) > 0.04) || (last && p.position.distanceTo(last) > 0.2)
    if (!this._ownerPosAt || now - this._ownerPosAt > 200) {
      this._ownerLastPos = p.position.clone()
      this._ownerPosAt = now
    }
    if (moved) { this.ownerStillSince = null; return false }
    if (!this.ownerStillSince) this.ownerStillSince = now
    return true
  }

  isOwnerLookingAtMe (p) {
    if (!p || !this.bot.entity) return false
    const origin = click.eyePos(p)
    const dir = click.viewDir(p)
    const mid = this.bot.entity.position.offset(0, 0.5, 0)
    const to = mid.minus(origin)
    const dist = Math.hypot(to.x, to.y, to.z)
    if (dist > 8 || dist < 0.2) return false
    const inv = dist || 1
    const dot = (dir.x * to.x + dir.y * to.y + dir.z * to.z) / inv
    return dot > 0.9
  }

  glanceAtOwner (p) {
    this.idleKind = 'glance'
    this.glanceUntil = Date.now() + 1800
    this.clearGoal()
    this.bot.lookAt(p.position.offset(0, (p.height || 1.6) * 0.9, 0)).catch(() => {})
    if (this.bot._clawdExpr && this.bot._clawdExpr.setLookPose) this.bot._clawdExpr.setLookPose(1800)
    if (Math.random() < 0.5) this.bot.emit('clawd:emote', Math.random() < 0.5 ? 'happy' : 'blink', 1400)
  }

  pickWanderTarget (owner) {
    const bot = this.bot
    const leash = config.behavior.wanderLeash || 10
    const interesting = n => /_log$|_ore$|_flower$|tulip|orchid|dandelion|poppy|allium|lily|oxeye|cornflower|mushroom|pumpkin|melon|amethyst|lantern|torch|crop|wheat|carrot|potato/.test(n)
    try {
      const found = bot.findBlocks({
        matching: b => b && interesting(b.name),
        maxDistance: 8,
        count: 8
      }) || []
      const shuffled = found.slice().sort(() => Math.random() - 0.5)
      for (const pos of shuffled) {
        if (pos.distanceTo(owner.position) <= leash - 1 && pos.distanceTo(bot.entity.position) > 2) return pos
      }
    } catch {}
    for (let i = 0; i < 8; i++) {
      const ang = Math.random() * Math.PI * 2
      const r = 3 + Math.random() * 4
      const dest = owner.position.offset(Math.cos(ang) * r, 0, Math.sin(ang) * r)
      if (dest.distanceTo(owner.position) <= leash) return dest
    }
    return null
  }

  startWander (owner) {
    const dest = this.pickWanderTarget(owner)
    if (!dest) return false
    this.idleKind = 'wander'
    this.wanderUntil = Date.now() + 4000 + Math.random() * 2500
    this.bot.pathfinder.setMovements(this.followMoves)
    this.setGoal(new goals.GoalNear(dest.x, dest.y, dest.z, 1.2), 'wander:' + Date.now())
    log.debug('好奇：去附近转转')
    return true
  }

  tickFollowAndIdle () {
    const bot = this.bot
    const p = this.playerEntity()
    if (!p) return
    const now = Date.now()
    const d = p.position.distanceTo(bot.entity.position)
    const leash = config.behavior.wanderLeash || 10
    const still = this.isOwnerStill(p)

    if (d > leash || (!still && this.idleKind === 'wander')) this.idleKind = null

    if (still && d <= 8 && now >= this.nextGlanceAt && this.isOwnerLookingAtMe(p)) {
      this.glanceAtOwner(p)
      this.nextGlanceAt = now + 5000 + Math.random() * 4000
      return
    }

    if (this.mode === 'follow' && still && this.ownerStillSince && now - this.ownerStillSince > 3500 &&
        now >= this.nextWanderAt && d < leash - 1 && this.idleKind !== 'glance') {
      if (this.startWander(p)) {
        this.nextWanderAt = now + 9000 + Math.random() * 8000
        return
      }
    }

    if (this.idleKind === 'wander') {
      if (now > this.wanderUntil || d > leash) { this.idleKind = null; this.lastGoalKey = '' }
      else return
    }
    if (this.idleKind === 'glance') {
      if (now > this.glanceUntil) this.idleKind = null
      else return
    }

    bot.pathfinder.setMovements(this.followMoves)
    this.setGoal(new goals.GoalFollow(p, config.behavior.followDistance), 'follow:' + p.id, true)
  }

  onSelfHealth () {
    const bot = this.bot
    const prev = this._lastHealth
    this._lastHealth = bot.health
    if (typeof prev !== 'number' || typeof bot.health !== 'number') return
    if (bot.health >= prev || bot.health <= 0) return
    const owner = this.playerEntity()
    if (!owner || !bot.entity) return
    const close = owner.position.distanceTo(bot.entity.position) < 5
    const looked = this.isOwnerLookingAtMe(owner)
    const recentSwing = this._ownerSwungAt && Date.now() - this._ownerSwungAt < 800
    const nearHostile = this.findMob(e => this.isHostile(e), 5)
    if (close && (looked || recentSwing) && (!nearHostile || looked && recentSwing)) this.onHitByOwner()
  }

  onHitByOwner () {
    const now = Date.now()
    if (now - this.ownerHitsAt > 8000) this.ownerHits = 0
    this.ownerHits++
    this.ownerHitsAt = now
    this.hurtByOwnerUntil = now + 1400
    this.combatTarget = null
    this.clearGoal()
    const cry = this.ownerHits >= 2
    this.bot.emit('clawd:emote', cry ? 'crying' : 'hurt', cry ? 2500 : 1200)
    if (cry) this.say(this.pick([`呜呜…不要打小蟹嘛 ${kao('sad')}`, `好痛…我很乖的 ${kao('sad')}`]))
    try {
      this.bot.setControlState('back', true)
      setTimeout(() => { try { this.bot.setControlState('back', false) } catch {} }, 380)
    } catch {}
    log.info('被主人打了一下，不还手')
  }

  isOwnerEntity (ent) {
    const name = click.entityUsername(this.bot, ent)
    if (!name || name === this.bot.username) return false
    if (config.owner) return name === config.owner
    if (this.targetName) return name === this.targetName
    const near = this.nearestPlayer()
    return near && (near === ent || near.username === name)
  }

  rememberAssist (mob) {
    if (!mob || !this.isHostile(mob) || this.mode === 'stay') return
    const same = this.assistTarget === mob && Date.now() < this.assistUntil
    this.assistTarget = mob
    this.assistUntil = Date.now() + 8000
    if (!same) log.info(`⚔ 一起打 ${mob.name || '怪物'}`)
  }

  installClickWatch () {
    const bot = this.bot
    bot.on('entitySwingArm', (ent) => {
      if (!this.isOwnerEntity(ent)) return
      this.onOwnerSwing(ent)
    })
    bot.on('entityHurt', (ent) => {
      if (!ent || !this.isHostile(ent) || this.mode === 'stay') return
      const owner = this.playerEntity()
      if (!owner || !ent.position) return
      // 主人身边的怪受伤：当作主人在打它，一起上
      if (ent.position.distanceTo(owner.position) <= 8) this.rememberAssist(ent)
    })
    const onBreak = (packet) => {
      const id = click.packetEntityId(packet)
      const ent = id != null ? bot.entities[id] : null
      if (!this.isOwnerEntity(ent)) return
      const stage = click.packetDestroyStage(packet)
      if (stage === -1 || stage === 255) return
      const pos = click.packetBlockPos(packet)
      if (!pos) return
      const block = bot.blockAt(pos)
      this.onOwnerPunch(ent, block)
    }
    bot._client.on('block_break_animation', onBreak)
    bot._client.on('block_destruction', onBreak)
    bot.on('blockBreakProgressObserved', (block, _stage, entity) => {
      if (!this.isOwnerEntity(entity) || !block) return
      this.onOwnerPunch(entity, block)
    })
  }

  // 先等一丁点：破坏进度包会带上准确的方块位置，比只靠朝向射线稳
  onOwnerSwing (ent) {
    this._ownerSwungAt = Date.now()
    clearTimeout(this._clickSwingTimer)
    this._clickSwingTimer = setTimeout(() => this.onOwnerPunch(ent, null), 80)
  }

  onOwnerPunch (ent, hintedBlock) {
    if (!ent) return
    this._ownerSwungAt = Date.now()
    // 打的是小螃蟹自己：不当作点方块
    if (this.isOwnerLookingAtMe(ent) && ent.position && this.bot.entity &&
        ent.position.distanceTo(this.bot.entity.position) < 4) {
      const aimed = click.entityInLook(this.bot, ent, 4, e => e === this.bot.entity)
      if (aimed || !hintedBlock) return
    }
    // 朝向上是怪物：当作一起打架，不要误把身后的树当任务
    const mob = click.entityInLook(this.bot, ent, click.CLICK_REACH, e => this.isHostile(e))
    if (mob) {
      this.rememberAssist(mob)
      return
    }
    const block = (hintedBlock && hintedBlock.name && hintedBlock.name !== 'air')
      ? hintedBlock
      : click.blockInLook(this.bot, ent, click.CLICK_REACH)
    if (!block) return
    // 刚被主人打到时，挥拳也可能扫到脚下的草/土，不要误当成打断
    if (Date.now() < (this.hurtByOwnerUntil || 0)) return
    const kind = click.classifyBlock(block.name)
    if (!kind) return // 箱子、矿石、木板等：既不开工也不打断
    const key = click.blockKey(block)
    const { accept } = click.noteClick(this.clickState, key)
    if (!accept) return
    log.info(`👆 点到 ${block.name} @ ${key} → ${kind}`)
    if (kind === 'interrupt') {
      const r = this.interruptByClick()
      if (r && r.msg) this.say(r.msg)
      return
    }
    if (kind === 'chop') {
      const r = this.collectFromClick(block, kind)
      if (r && r.ok && r.msg) this.say(r.msg)
    }
  }

  async giveItems (itemName, count, player) {
    const bot = this.bot
    const p = this.playerEntity(player)
    const raw = String(itemName || '').trim()
    const name = raw.toLowerCase().replace(/^minecraft:/, '')
    const aliasIds = BLOCK_ALIASES[raw] || []
    const all = !raw || /^(东西|所有|全部|物品|all)$/i.test(raw)
    const items = bot.inventory.items().filter(i => all || aliasIds.includes(i.name) ||
      (name && i.name.includes(name)) || (i.displayName || '').toLowerCase().includes(name))
    if (!items.length) return { ok: false, msg: `我包里没有这个耶 ${kao('confused')}` }
    const task = { type: 'give', name: '给东西' }
    this.cancelTask()
    this.task = task // 让主循环先别抢方向
    const sleep = ms => new Promise(r => setTimeout(r, ms))
    let picked = 0
    let total = 0
    const wanted = new Set(items.map(i => i.name))
    const onCollect = (collector, collected) => {
      if (!p || collector.username !== p.username) return
      let it = null
      try { it = collected.getDroppedItem && collected.getDroppedItem() } catch {}
      if (!it || wanted.has(it.name)) picked++ // 只算我们扔出去的那种东西
    }
    bot.on('playerCollect', onCollect)
    try {
      // 1) 走到玩家身边：水平 ≤ 2 格，而且高度差 ≤ 1（刚挖完可能站在坑里，要先爬出来）
      const near = () => {
        const pp = this.playerEntity(player)
        if (!pp) return true
        const d = bot.entity.position.minus(pp.position)
        return Math.hypot(d.x, d.z) <= 2.2 && Math.abs(d.y) <= 1.1
      }
      for (let attempt = 0; p && attempt < 2 && !near(); attempt++) {
        const pp = this.playerEntity(player) || p
        // 第一次用跟随的走法；走不到（比如在坑里）就允许挖/垫方块出坑
        bot.pathfinder.setMovements(attempt === 0 ? this.followMoves : this.workMoves)
        const goal = new goals.GoalNear(pp.position.x, pp.position.y, pp.position.z, 1.5)
        await Promise.race([bot.pathfinder.goto(goal).catch(() => {}), sleep(9000)])
        bot.pathfinder.setGoal(null)
      }
      bot.pathfinder.setMovements(this.followMoves)
      bot.clearControlStates()
      await sleep(300)
      // 2) 朝玩家身体中间扔（不是脚底），物品会飞到玩家身上
      const aim = async () => {
        const pp = this.playerEntity(player)
        if (!pp) return
        bot.allowPitch = true // 螃蟹模式平时锁住俯仰，扔东西时要能低头/抬头
        await bot.lookAt(pp.position.offset(0, 0.6, 0), true).catch(() => {})
        await sleep(250) // 等朝向同步给服务器再扔
      }
      await aim()
      let left = count ? Number(count) : Infinity
      for (const it of items) {
        if (left <= 0) break
        const n = Math.min(it.count, left)
        try { await bot.toss(it.type, null, n); total += n } catch {}
        left -= n
      }
      // 3) 扔完往后退一步，免得自己又把东西捡回来，然后等玩家捡到（最多 4 秒）
      if (p) {
        bot.setControlState('back', true)
        await sleep(500)
        bot.setControlState('back', false)
        for (let t = 0; t < 20 && !picked; t++) await sleep(200)
      }
    } finally {
      bot.removeListener('playerCollect', onCollect)
      bot.allowPitch = false
      bot.clearControlStates()
      if (this.task === task) { this.task = null; this.lastGoalKey = '' }
    }
    if (p && total && !picked) return { ok: true, msg: `扔在你旁边啦，记得捡哦 ${kao('cute')}`, note: `扔在你旁边啦，记得捡哦 ${kao('cute')}` }
    return { ok: true, msg: '给你～' }
  }

  status () {
    const bot = this.bot
    const inv = {}
    for (const i of bot.inventory.items()) inv[i.name] = (inv[i.name] || 0) + i.count
    const invStr = Object.entries(inv).slice(0, 15).map(([k, v]) => `${k}x${v}`).join(', ') || '空'
    const pos = bot.entity ? bot.entity.position.floored() : null
    const foes = Object.values(bot.entities).filter(e => this.isHostile(e) && e.position.distanceTo(bot.entity.position) < 16)
      .map(e => e.name)
    const modeCn = { idle: '闲着', follow: '跟随', guard: '守护', stay: '原地待命' }[this.mode]
    return {
      ok: true,
      mode: this.task ? `正在挖${this.task.name}` : modeCn,
      health: Math.round(bot.health),
      food: bot.food,
      pos: pos ? `${pos.x},${pos.y},${pos.z}` : '?',
      time: bot.time && bot.time.isDay ? '白天' : '晚上',
      inventory: invStr,
      nearbyHostiles: foes.slice(0, 6).join(',') || '无',
      following: this.targetName || '最近的玩家'
    }
  }
}

module.exports = { Brain, click }
