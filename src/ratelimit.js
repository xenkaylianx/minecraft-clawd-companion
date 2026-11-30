'use strict'
// 全局发言/命令限速：所有 bot.chat（聊天 + /命令）都从这里过。
// 原版服务器：每条聊天或命令 +20 分，每 tick 减 1，超过 200 踢人（OP 免踢，但不 OP 的服务器会踢）。
// 所以长期 ≤1 条/秒、短时间 ≤10 条 是安全线。这里更保守：10 秒内最多 8 条、两条之间至少 250ms。
const log = require('./log')

// 螃蟹模式下 Clawd 一定有 OP（开了作弊），原版服务器对 OP 不做刷屏踢人（ServerGamePacketListenerImpl.detectRateSpam 里 isOp 直接跳过），
// 这时放宽到 10 秒 28 条，让走路换腿、表情跟得上；没有 OP 时保持保守的 8 条。
const WINDOW_MS = 10000
const MAX_IN_WINDOW = 8
const MAX_IN_WINDOW_OP = 28
const MIN_GAP_MS = 250
const MIN_GAP_MS_OP = 120
const MAX_QUEUE = 12

function installChatLimiter (bot) {
  if (bot._chatGate) return bot._chatGate
  if (typeof bot.chat !== 'function') throw new Error('installChatLimiter: 要在 login 之后调用')
  const raw = bot.chat.bind(bot)
  const sent = [] // 时间戳
  const queue = []
  let timer = null
  let total = 0
  let max = MAX_IN_WINDOW
  let gap = MIN_GAP_MS

  function prune (now) { while (sent.length && now - sent[0] > WINDOW_MS) sent.shift() }
  function waitMs (now) {
    prune(now)
    let w = 0
    if (sent.length) w = Math.max(w, sent[sent.length - 1] + gap - now)
    if (sent.length >= max) w = Math.max(w, sent[sent.length - max] + WINDOW_MS - now)
    return Math.max(0, w)
  }
  function pump () {
    timer = null
    if (!queue.length) return
    const now = Date.now()
    const w = waitMs(now)
    if (w > 0) { timer = setTimeout(pump, w + 5); return }
    const msg = queue.shift().text
    sent.push(now)
    total++
    try { raw(msg) } catch (e) { log.debug('chat 发送失败', e.message) }
    if (queue.length) timer = setTimeout(pump, gap)
  }

  const gate = {
    /** 现在马上还能发几条（不排队） */
    available () { const now = Date.now(); prune(now); return queue.length ? 0 : Math.max(0, max - sent.length) },
    /** 有 OP（螃蟹模式开着）时放宽 */
    setOp (isOp) { max = isOp ? MAX_IN_WINDOW_OP : MAX_IN_WINDOW; gap = isOp ? MIN_GAP_MS_OP : MIN_GAP_MS },
    canSendNow () { return queue.length === 0 && waitMs(Date.now()) === 0 && gate.available() > 0 },
    /** 排队发送；队列满了就丢掉（返回 false）。
     *  key：同一个 key 的旧消息还没发出去就直接替换（比如表情只需要发最新的那个） */
    send (msg, key = null) {
      if (key) {
        const old = queue.find(q => q.key === key)
        if (old) { old.text = msg; return true }
      }
      if (queue.length >= MAX_QUEUE) { log.debug('发送队列满，丢弃:', msg); return false }
      queue.push({ text: msg, key })
      if (!timer) pump()
      return true
    },
    /** 只有能立刻发出去才发，不然直接放弃（眨眼这种可有可无的用） */
    trySendNow (msg, key = null) {
      if (!gate.canSendNow()) return false
      gate.send(msg, key)
      return true
    },
    /** 把还在排队的某类消息扔掉（比如复活了，死前排队的表情/粒子就没意义了） */
    /** 插队：放到队首（死掉时的白气要马上发） */
    sendFirst (msg, key = null) { if (key) gate.drop(key); queue.unshift({ text: msg, key }); if (!timer) pump(); return true },
    drop (key) { for (let i = queue.length - 1; i >= 0; i--) if (queue[i].key && (queue[i].key === key || (key.endsWith(':') && queue[i].key.startsWith(key)))) queue.splice(i, 1) },
    stats () { return { total, inWindow: sent.length, queued: queue.length } }
  }
  bot.chat = (msg) => { gate.send(msg) }
  bot._chatGate = gate
  return gate
}

module.exports = { installChatLimiter, WINDOW_MS, MAX_IN_WINDOW, MIN_GAP_MS }
