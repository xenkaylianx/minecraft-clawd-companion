'use strict'
// 读取 .env 配置。所有可改的东西都在 .env 里，代码里只放默认值。
const path = require('path')
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true })

function num (v, d) {
  const n = Number(v)
  return Number.isFinite(n) && v !== '' && v !== undefined ? n : d
}
function bool (v, d) {
  if (v === undefined || v === '') return d
  return /^(1|true|yes|on|是)$/i.test(String(v).trim())
}

const config = {
  host: process.env.MC_HOST || '127.0.0.1',
  port: num(process.env.MC_PORT, 25565),
  // 26.1.x（含 26.1.2）协议相同，填 26.1 最稳；留空 = 自动检测
  version: process.env.MC_VERSION === 'auto' ? false : (process.env.MC_VERSION || '26.1'),
  username: process.env.BOT_NAME || 'Clawd',
  // 主人的游戏名；填了以后 Clawd 只听主人的话、默认跟着主人
  owner: (process.env.OWNER || '').trim(),
  replyMode: (process.env.REPLY_MODE || 'all').toLowerCase(), // all | mention

  llm: {
    enabled: bool(process.env.LLM_ENABLED, true),
    baseURL: (process.env.LLM_BASE_URL || 'https://api.deepseek.com').replace(/\/+$/, ''),
    apiKey: (process.env.LLM_API_KEY || '').trim(),
    model: process.env.LLM_MODEL || 'deepseek-chat',
    temperature: num(process.env.LLM_TEMPERATURE, 0.8),
    timeoutMs: num(process.env.LLM_TIMEOUT_MS, 20000),
    minIntervalMs: num(process.env.LLM_MIN_INTERVAL_MS, 2500),
    maxPerMinute: num(process.env.LLM_MAX_PER_MINUTE, 12),
    memoryTurns: num(process.env.LLM_MEMORY_TURNS, 8)
  },

  chat: {
    maxLen: num(process.env.CHAT_MAX_LEN, 80), // 一条聊天最多多少字
    maxLines: num(process.env.CHAT_MAX_LINES, 2)
  },

  behavior: {
    followDistance: num(process.env.FOLLOW_DISTANCE, 4),
    guardRadius: num(process.env.GUARD_RADIUS, 12),
    autoEat: bool(process.env.AUTO_EAT, true),
    eatBelow: num(process.env.EAT_BELOW, 14),
    retreatHealth: num(process.env.RETREAT_HEALTH, 6),
    allowDigWhileFollowing: bool(process.env.ALLOW_DIG_WHILE_FOLLOWING, false),
    wanderLeash: num(process.env.WANDER_LEASH, 10)
  },

  reconnectDelayMs: num(process.env.RECONNECT_DELAY_MS, 5000),
  debug: bool(process.env.DEBUG, false)
}

config.llm.active = config.llm.enabled && !!config.llm.apiKey

module.exports = config
