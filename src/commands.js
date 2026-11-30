'use strict'
const { kao, pick } = require('./kaomoji')
// 不用大模型也能用的关键词指令。LLM 开着时，短指令也先走这里（更快、省钱）。

const CN_NUM = { 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 几: 3 }
function parseCount (s) {
  if (!s) return null
  if (/^\d+$/.test(s)) return Number(s)
  if (s === '十') return 10
  const m = s.match(/^([一二两三四五六七八九])?十([一二三四五六七八九])?$/)
  if (m) return (m[1] ? CN_NUM[m[1]] : 1) * 10 + (m[2] ? CN_NUM[m[2]] : 0)
  return CN_NUM[s] || null
}

/**
 * 把一句话解析成动作。认不出来返回 null。
 * 返回 { action, args, reply }
 */
function parseCommand (text) {
  const t = String(text).trim().replace(/[!！。.,，~～?？\s]+$/g, '').replace(/^(clawd|Clawd|小螃蟹|螃蟹)[,，:：\s]*/i, '')
  if (!t) return null

  if (/^(停|停下|停止|别动|站住|不要动|等等|等一下|stop)$/i.test(t) || /^(停|别).{0,3}(下|动|了)$/.test(t)) {
    return { action: 'stop', args: {}, reply: pick(['好～本蟹原地待命！', `停住啦，不乱跑 ${kao('cute')}`, '咔嚓，定住了！']) }
  }
  if (/(跟我来|跟着我|跟上|跟我走|跟紧|follow)/i.test(t)) {
    return { action: 'follow', args: {}, reply: pick([`来啦来啦，横着走也跟得上！${kao('crab')}`, '跟紧你！别把小蟹弄丢哦～', `咔嚓咔嚓，出发！${kao('happy')}`]) }
  }
  if (/^(过来|来这|来这里|到我这|到我这来|来我这|come)/i.test(t)) {
    return { action: 'come_here', args: {}, reply: pick([`咔嚓咔嚓，马上到！${kao('crab')}`, '等等我～小短腿在努力了！', `来了来了 ${kao('happy')}`]) }
  }
  if (/(保护我|守护|护卫|guard)/i.test(t)) {
    return { action: 'guard', args: {}, reply: pick([`交给我！谁敢靠近就夹谁！${kao('proud')}`, '守护模式启动！钳子已就位～', `有本蟹在，怪物别想过来 ${kao('angry')}`]) }
  }
  let m = t.match(/^(?:去)?(?:打|杀|攻击|揍)(?:一下|掉)?(.*)$/)
  if (m) {
    const target = m[1].replace(/^(那个|这个|这只|那只)/, '').trim()
    if (!target || /^(怪|怪物|怪们|敌人)$/.test(target)) {
      return { action: 'attack', args: {}, reply: pick([`冲呀！钳子准备！${kao('proud')}`, '看本蟹的螃蟹钳！', `咔嚓！上了 ${kao('angry')}`]) }
    }
    return { action: 'attack', args: { mob: target }, reply: pick([`去打${target}！${kao('proud')}`, `${target}看钳！`]) }
  }
  if (/^(打怪|杀怪)/.test(t)) return { action: 'attack', args: {}, reply: `冲呀！${kao('proud')}` }
  if (/^砍(树|木头)/.test(t)) {
    const c = t.match(/(\d+|[一二两三四五六七八九十]+)/)
    return { action: 'collect', args: { block: '木头', count: parseCount(c && c[1]) || 5 }, reply: pick([`去砍树～${kao('happy')}`, '木头木头，小蟹来啦！']) }
  }
  m = t.match(/^(?:帮我|给我|去)?(?:挖|采|收集|采集)(?:点|些|一些|一点)?(\d+|[一二两三四五六七八九十]+)?(?:个|块)?(.+)$/)
  if (m) {
    const block = m[2].trim()
    return { action: 'collect', args: { block, count: parseCount(m[1]) || 1 }, reply: pick([`去挖${block}！${kao('proud')}`, `${block}交给小蟹～`, `挖挖挖！${block}在哪里 ${kao('cute')}`]) }
  }
  if (/^(看我|看着我|看这里|look)/i.test(t)) {
    return { action: 'look_at_player', args: {}, reply: pick([`在看你呀～${kao('cute')}`, '盯——（认真脸）', `一直在看你哦 ${kao('cute')}`]) }
  }
  m = t.match(/^(?:把)?(.+?)给我$/) || t.match(/^给我(.+)$/)
  if (m && !/^(看|讲|说)/.test(m[1])) {
    return { action: 'give_items', args: { item: m[1].replace(/^(你的|所有的?|全部)/, '').trim() }, reply: pick([`给你～${kao('happy')}`, '拿好啦，小蟹的心意！']) }
  }
  if (/^(变成?螃蟹|变身|螃蟹模式|crab)$/i.test(t)) return { action: 'set_appearance', args: { mode: 'crab' }, reply: null }
  if (/^(变回?人形|变回来|人形模式|skin)$/i.test(t)) return { action: 'set_appearance', args: { mode: 'skin' }, reply: null }
  m = t.match(/^(?:做个?|来个?|换个?|表情)?(开心|笑一个|笑|生气|吃惊|惊讶|委屈|哭一个|哭|流泪|疼|困|眨眼|眨眨眼|正常|吃东西|啊呜|比心|爱心)(?:的)?(?:表情|脸)?$/)
  if (m && (/表情|脸|做|来|换/.test(t) || /^(笑一个|哭一个|眨眨眼|眨眼|啊呜|比心|比个心)$/.test(t))) {
    const map = { 开心: 'happy', 笑一个: 'happy', 笑: 'happy', 生气: 'angry', 吃惊: 'surprised', 惊讶: 'surprised', 委屈: 'crying', 哭一个: 'crying', 哭: 'crying', 流泪: 'crying', 疼: 'hurt', 困: 'sleepy', 眨眼: 'blink', 眨眨眼: 'blink', 正常: 'normal', 吃东西: 'eating', 啊呜: 'eating', 比心: 'happy', 爱心: 'happy' }
    const expression = map[m[1]]
    return { action: 'set_expression', args: { expression, seconds: 3 }, reply: { happy: `嘿嘿～ ${kao('happy')}`, angry: `哼！${kao('angry')}`, surprised: '诶？！', hurt: `呜… ${kao('sad')}`, crying: `呜呜… ${kao('sad')}`, sleepy: `好困… ${kao('sleepy')}`, blink: '眨眨～', normal: '好～', eating: '啊呜啊呜～' }[expression] }
  }
  if (/^(状态|血量|你怎么样|背包|status)$/i.test(t)) {
    return { action: 'status', args: {}, reply: null }
  }
  return null
}

module.exports = { parseCommand, parseCount }
