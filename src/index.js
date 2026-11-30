'use strict'
// Clawd 陪玩 agent 入口：连进游戏 → 装插件 → 听聊天 → 执行动作 → 掉线自动重连
const mineflayer = require('mineflayer')
const { pathfinder } = require('mineflayer-pathfinder')
const collectBlock = require('mineflayer-collectblock').plugin
const config = require('./config')
const log = require('./log')
const { createSayer } = require('./chat')
const { Brain } = require('./behaviors')
const { parseCommand } = require('./commands')
const { LLMChat } = require('./llm')
const appearance = require('../appearance')
const { kao } = require('./kaomoji')
const { installChatLimiter } = require('./ratelimit')
const locator = require('./map')

const llm = config.llm.active ? new LLMChat(config.username) : null
let reconnectTimer = null
let attempt = 0

const GREETINGS = () => [`咔嚓咔嚓！Clawd 上线啦～ ${kao('crab')}`, `小螃蟹报到！今天去哪玩？${kao('happy')}`, '我来啦！横着走也要跟紧你～']
const IDLE_REPLIES = () => [`咔嚓？没听懂… 说"停""打怪"，或者轻点一棵树，小蟹就去砍 ${kao('confused')}`, '钳子挠挠头…可以说"过来"，或者轻点一棵树哦', `小蟹还在学说话，先用简单的指令嘛 ${kao('sad')}`]

function pick (a) { return a[Math.floor(Math.random() * a.length)] }

function start () {
  reconnectTimer = null
  log.info(`🦀 正在连接 ${config.host}:${config.port}  版本=${config.version || '自动'}  名字=${config.username}`)
  const bot = mineflayer.createBot({
    host: config.host,
    port: config.port,
    username: config.username,
    auth: 'offline',
    version: config.version || false,
    checkTimeoutInterval: 60000,
    respawn: false, // 自己控制复活：先让螃蟹 x x + 冒白气，1.5 秒后再复活
    hideErrors: false
  })
  bot.loadPlugin(pathfinder)
  bot.loadPlugin(collectBlock)
  // 连上以后：所有聊天 + 命令统一限速（防刷屏被踢）；装好表情系统（受伤/死亡/低血/眨眼 等事件自动挂好）
  bot.once('login', () => { installChatLimiter(bot); appearance.setup(bot) })

  let brain = null
  let say = createSayer(bot)
  let pending = null
  let thinking = false
  let lastMood = null // 这句话触发的表情：happy / surprised / angry

  // 每次出生（进服、复活）都穿上外观（复活后隐身效果会消失）
  bot.on('spawn', () => {
    appearance.onSpawn(bot, (t) => say(t))
      .then(() => {
        try { bot.chat('/gamerule pvp true') } catch {}
        try { bot.chat('/gamemode survival @s') } catch {}
        const owner = config.owner || (brain && brain.targetName)
        setTimeout(() => locator.ensureLocatorMap(bot, owner).catch(e => log.warn('地图发放失败', e.message)), 1200)
      })
      .catch(e => log.warn('外观设置失败', e.message))
  })

  bot.once('spawn', () => {
    attempt = 0
    brain = new Brain(bot, say)
    log.info(`✅ 已进入世界！位置 ${bot.entity.position.floored()}  LLM=${llm ? config.llm.model : '关闭(关键词模式)'}`)
    setTimeout(() => {
      say(pick(GREETINGS()))
      // 进来就跟着主人（或附近最近的玩家），不用先说「跟我来」
      brain.follow(config.owner || undefined)
    }, 1500)
  })

  bot.on('playerJoined', (p) => {
    if (!brain || p.username === bot.username) return
    setTimeout(() => say(pick([`欢迎 ${p.username}！咔嚓咔嚓～ ${kao('happy')}`, `${p.username} 来啦！小蟹等你好久了`])), 1500)
  })

  let died = false
  bot.on('death', () => {
    died = true
    log.warn('💀 Clawd 挂了，正在重生…')
    setTimeout(() => { try { bot.respawn() } catch {} }, 1500)
  })
  bot.on('spawn', () => {
    if (!died || !brain) return
    died = false
    brain.combatTarget = null
    brain.huntName = null
    setTimeout(() => { if (brain) { say(pick([`呜…我又回来了！${kao('sad')}`, '复活！小蟹不会认输的～', `痛痛… 不过我回来啦 ${kao('sad')}`])); if (brain.mode !== 'stay') brain.follow() } }, 1500)
  })

  bot.on('chat', (username, message) => {
    if (!brain || username === bot.username) return
    if (config.owner && username !== config.owner) return
    log.info(`🗨 ${username}: ${message}`)
    if (bot._clawdExpr) lastMood = bot._clawdExpr.onChat(message) // 被夸 → ^ ^，被吓 → O O（只在螃蟹模式下真的换脸）
    const mentioned = new RegExp(`${config.username}|小螃蟹|螃蟹`, 'i').test(message)
    if (config.replyMode === 'mention' && !mentioned) return
    handleMessage(username, message)
  })
  bot.on('whisper', (username, message) => {
    if (!brain || username === bot.username) return
    if (config.owner && username !== config.owner) return
    handleMessage(username, message)
  })

  async function runAction (name, args, username) {
    const a = args || {}
    const who = a.player || username
    switch (name) {
      case 'follow': return brain.follow(who)
      case 'come_here': return brain.comeHere(who)
      case 'stop': return brain.stop()
      case 'guard': return brain.guard(who)
      case 'attack': return brain.attack(a.mob)
      case 'collect': return brain.collect(a.block, a.count)
      case 'look_at_player': return brain.lookAtPlayer(who)
      case 'give_items': return brain.giveItems(a.item, a.count, who)
      case 'status': return brain.status()
      case 'set_appearance': return appearance.setMode(bot, a.mode, say)
      case 'set_expression': return appearance.setExpression(bot, a.expression, a.seconds)
      default: return { ok: false, msg: `不会 ${name}` }
    }
  }

  function statusText (s) {
    return `血${s.health}/20 饱食${s.food}/20，${s.mode}${s.health < 8 ? ' 好痛… ' + kao('sad') : ''}。背包：${s.inventory}`
  }

  async function handleMessage (username, message) {
    // 1) 短指令直接执行（不花 LLM 的钱，也更快）
    const cmd = parseCommand(message)
    const isShort = message.trim().length <= 12
    if (cmd && (!llm || isShort)) {
      const r = await runAction(cmd.action, cmd.args, username)
      if (cmd.action === 'status') return say(statusText(r))
      return say(r.ok ? (r.note || cmd.reply || r.msg) : r.msg)
    }
    if (!llm) {
      // 没开大模型：被夸/被吓/被凶 也给个可爱的回应
      if (lastMood === 'happy') return say(pick([`嘿嘿，被夸了～ ${kao('happy')}`, `本蟹最棒啦！${kao('proud')}`, `咔嚓咔嚓，好开心 ${kao('cute')}`]))
      if (lastMood === 'surprised') return say(pick(['诶？！吓我一跳！', `钳子都竖起来了 ${kao('confused')}`]))
      if (lastMood === 'crying') return say(pick([`呜呜…小蟹很努力了 ${kao('sad')}`, `不要骂我嘛… ${kao('sad')}`, '钳子都垂下来了…']))
      return say(pick(IDLE_REPLIES()))
    }

    // 2) 交给大模型
    if (thinking) { pending = { username, message }; return }
    if (llm.rateLimited()) return say(`说太快啦，让小钳子歇一下～ ${kao('sleepy')}`)
    thinking = true
    try {
      const { text, toolCalls } = await llm.ask(username, message, brain.status())
      const results = []
      for (const tc of toolCalls) {
        log.info(`🔧 ${tc.name} ${JSON.stringify(tc.args)}`)
        results.push(await runAction(tc.name, tc.args, username))
      }
      let reply = text.replace(/（执行了[^）]*）/g, '').trim()
      const failed = results.find(r => r && r.ok === false)
      if (failed) reply = failed.msg
      else if (!reply && results.length) {
        const st = toolCalls.findIndex(t => t.name === 'status')
        reply = st >= 0 ? statusText(results[st]) : (results[0].msg || '好～')
      }
      if (reply) say(reply)
    } catch (e) {
      log.error('LLM 调用失败:', e.message)
      if (cmd) {
        const r = await runAction(cmd.action, cmd.args, username)
        say(r.ok ? (cmd.reply || r.msg) : r.msg)
      } else {
        say(`脑子短路了一下… ${kao('sad')}（大模型连不上，看看控制台）`)
      }
    } finally {
      thinking = false
      if (pending) { const p = pending; pending = null; handleMessage(p.username, p.message) }
    }
  }

  bot.on('kicked', (reason) => {
    const r = textOf(reason)
    log.warn('被服务器踢出:', r)
    explain(r)
  })
  bot.on('error', (err) => {
    log.error('连接出错:', err.code || '', err.message)
    explain(String(err.code || '') + ' ' + err.message)
  })
  bot.on('end', (reason) => {
    log.warn(`连接断开 (${reason})`)
    brain = null
    say = () => {}
    scheduleReconnect()
  })
}

// 把踢出原因（可能是 JSON / NBT 对象）变成人能看的文字
function textOf (x) {
  if (x == null) return ''
  if (typeof x === 'string') {
    try { return textOf(JSON.parse(x)) } catch { return x }
  }
  if (Array.isArray(x)) return x.map(textOf).join('')
  if (typeof x === 'object') {
    if (x.type && 'value' in x) return textOf(x.value)
    let s = textOf(x.text) + textOf(x.translate)
    if (x.with) s += ' ' + textOf(x.with)
    if (x.extra) s += textOf(x.extra)
    return s || JSON.stringify(x)
  }
  return String(x)
}

function explain (r) {
  if (/ECONNREFUSED/.test(r)) log.warn('👉 连不上：检查 .env 里的 MC_PORT 是不是游戏里显示的端口，世界有没有"对局域网开放"。')
  else if (/ETIMEDOUT|EHOSTUNREACH/.test(r)) log.warn('👉 超时：MC_HOST 填 127.0.0.1（同一台电脑），或检查防火墙。')
  else if (/verify|authenticat|multiplayer\.disconnect\.unverified|not authenticated/i.test(r)) {
    log.warn('👉 这个世界开了正版验证，离线机器人进不去。看 README 的「问题 2」：用 HMCL 离线账号开局域网，或者用本地服务器(online-mode=false)。')
  } else if (/version|outdated|incompatible/i.test(r)) log.warn('👉 版本不对：.env 里 MC_VERSION 改成 26.1（或 auto）再试。')
  else if (/name|duplicate|already/i.test(r)) log.warn('👉 名字冲突：改 .env 里的 BOT_NAME。')
}

function scheduleReconnect () {
  if (reconnectTimer) return
  attempt++
  const delay = Math.min(config.reconnectDelayMs * Math.min(attempt, 6), 60000)
  log.info(`⏳ ${Math.round(delay / 1000)} 秒后重连（第 ${attempt} 次）… 按 Ctrl+C 退出`)
  reconnectTimer = setTimeout(start, delay)
}

process.on('unhandledRejection', (e) => log.debug('unhandledRejection', e && e.message))
process.on('uncaughtException', (e) => log.error('未捕获的错误:', e && e.stack))

if (!config.llm.active) log.warn('没有配置 LLM_API_KEY → 关键词模式（进来就跟着你；停/过来/打怪/挖 X，或轻点原木砍树，点草地/岩石打断）。想让它会聊天，去 .env 填 key。')
start()
