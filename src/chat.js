'use strict'
// 往游戏聊天框发消息：自动截断、分行、限速，防止刷屏被踢。
const config = require('./config')
const log = require('./log')

// 把 Minecraft 聊天框显示不了 / 会被服务器拒绝的字符去掉：
// § 格式码、控制字符、组合附加符号（•́ 的那一撇）、零宽字符、emoji 等 BMP 以外的字符。
// 颜文字里常用的 * > ^ _ 都保留。
function cleanText (text) {
  return String(text || '')
    .replace(/[\r\t]/g, ' ')
    .replace(/§/g, '')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '')
    .replace(/\p{M}|\p{Cf}/gu, '')
    .replace(/[\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/\*\*|__|`+/g, '') // markdown 粗体 / 代码
    .replace(/^\s*(#+|>)\s*/gm, '') // markdown 标题 / 引用
    .replace(/ {2,}/g, ' ')
    .trim()
}

function splitForChat (text) {
  const { maxLen, maxLines } = config.chat
  const lines = []
  for (const para of cleanText(text).split('\n').map(s => s.trim()).filter(Boolean)) {
    let s = para
    while (s.length > 0 && lines.length < maxLines) {
      lines.push(s.slice(0, maxLen))
      s = s.slice(maxLen)
    }
    if (lines.length >= maxLines) break
  }
  return lines
}

function createSayer (bot) {
  const queue = []
  let busy = false
  async function pump () {
    if (busy) return
    busy = true
    while (queue.length) {
      const line = queue.shift()
      try { bot.chat(line) } catch (e) { log.warn('发消息失败:', e.message) }
      log.info(`💬 ${bot.username}: ${line}`)
      await new Promise(r => setTimeout(r, 700))
    }
    busy = false
  }
  return function say (text) {
    const lines = splitForChat(text)
    if (!lines.length) return
    queue.push(...lines)
    if (queue.length > 6) queue.splice(0, queue.length - 6)
    pump()
  }
}

module.exports = { createSayer, splitForChat, cleanText }
