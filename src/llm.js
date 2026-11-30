'use strict'
// 大模型聊天 + 工具调用。用的是 OpenAI 兼容的 /chat/completions 接口，
// 所以 DeepSeek、通义千问(DashScope)、Kimi(Moonshot)、xAI 等都能用，只要改 .env。
const config = require('./config')
const log = require('./log')
const { systemPrompt } = require('./persona')

const TOOLS = [
  fn('follow', '一直跟着玩家走（会顺便打靠近的怪）', { player: str('要跟随的玩家名，不填就是说话的人') }),
  fn('come_here', '走到玩家身边然后原地等着', { player: str('玩家名，不填就是说话的人') }),
  fn('stop', '停下所有动作，原地待命', {}),
  fn('guard', '守护模式：跟着玩家，主动攻击周围的敌对生物', { player: str('要保护的玩家名，不填就是说话的人') }),
  fn('attack', '去攻击附近的生物。不填 mob 就打最近的敌对怪', { mob: str('生物英文 id 或中文名，例如 zombie / 僵尸') }),
  fn('collect', '去挖/采集附近的某种方块', {
    block: str('方块英文 id（如 oak_log, stone, coal_ore, iron_ore）或中文名'),
    count: { type: 'integer', description: '要挖几个，默认 1，最多 32' }
  }, ['block']),
  fn('look_at_player', '转头看着玩家', { player: str('玩家名') }),
  fn('give_items', '把背包里的东西扔给玩家', {
    item: str('物品英文 id 或中文名，填"全部"就是全部'),
    count: { type: 'integer', description: '数量，不填就是全部' }
  }, ['item']),
  fn('status', '查看自己的血量、饥饿、背包和附近的怪', {}),
  fn('set_appearance', '切换外观：crab=螃蟹形态，skin=人形皮肤', { mode: { type: 'string', enum: ['crab', 'skin'] } }, ['mode']),
  fn('set_expression', '螃蟹形态下临时换脸上的表情（几秒后自动变回平常）。被夸/开心用 happy（会冒爱心），害羞或吓到用 surprised，生气用 angry，被骂/委屈用 crying（会流泪），疼用 hurt，困了用 sleepy', {
    expression: { type: 'string', enum: ['happy', 'surprised', 'angry', 'crying', 'hurt', 'sleepy', 'blink', 'eating', 'normal'] },
    seconds: { type: 'number', description: '持续秒数，1~10，默认 2.5' }
  }, ['expression'])
]

function str (description) { return { type: 'string', description } }
function fn (name, description, properties, required = []) {
  return { type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } }
}

class LLMChat {
  constructor (botName) {
    this.botName = botName
    this.history = [] // { role, content }
    this.callTimes = []
    this.lastCall = 0
  }

  rateLimited () {
    const now = Date.now()
    this.callTimes = this.callTimes.filter(t => now - t < 60000)
    if (this.callTimes.length >= config.llm.maxPerMinute) return 'minute'
    return false
  }

  remember (role, content) {
    this.history.push({ role, content })
    const max = config.llm.memoryTurns * 2
    if (this.history.length > max) this.history.splice(0, this.history.length - max)
  }

  /**
   * 发给大模型，返回 { text, toolCalls: [{name, args}] }
   * statusObj 是当前状态，拼到 system prompt 里，这样问“你血量多少”不用再多调一次。
   */
  async ask (username, message, statusObj) {
    const wait = this.lastCall + config.llm.minIntervalMs - Date.now()
    if (wait > 0) await new Promise(r => setTimeout(r, wait))
    this.lastCall = Date.now()
    this.callTimes.push(this.lastCall)

    const sys = systemPrompt(this.botName, config.owner || username) +
      `\n当前状态：${JSON.stringify(statusObj)}`
    const messages = [
      { role: 'system', content: sys },
      ...this.history,
      { role: 'user', content: `${username}: ${message}` }
    ]
    const body = {
      model: config.llm.model,
      messages,
      tools: TOOLS,
      tool_choice: 'auto',
      temperature: config.llm.temperature,
      max_tokens: 200
    }
    const ctrl = new AbortController()
    const to = setTimeout(() => ctrl.abort(), config.llm.timeoutMs)
    let res
    try {
      res = await fetch(`${config.llm.baseURL}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.llm.apiKey}` },
        body: JSON.stringify(body),
        signal: ctrl.signal
      })
    } finally { clearTimeout(to) }
    const raw = await res.text()
    if (!res.ok) throw new Error(`LLM HTTP ${res.status}: ${raw.slice(0, 300)}`)
    const data = JSON.parse(raw)
    const msg = (data.choices && data.choices[0] && data.choices[0].message) || {}
    const toolCalls = (msg.tool_calls || []).map(tc => {
      let args = {}
      try { args = JSON.parse(tc.function.arguments || '{}') } catch {}
      return { name: tc.function.name, args }
    })
    const text = (msg.content || '').trim()

    this.remember('user', `${username}: ${message}`)
    const note = toolCalls.length ? `（执行了：${toolCalls.map(t => t.name).join(',')}）` : ''
    this.remember('assistant', (text || '好的') + note)
    log.debug('LLM 返回', JSON.stringify({ text, toolCalls }))
    return { text, toolCalls }
  }
}

module.exports = { LLMChat, TOOLS }
