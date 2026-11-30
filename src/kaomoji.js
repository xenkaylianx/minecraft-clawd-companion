'use strict'
// Clawd 的颜文字库。
// 这里每一个都检查过：所有字符都在 Minecraft 26.1 默认字体（ascii 位图 + unifont）里有字形，
// 不含组合附加符号（比如 •́ 里那个́）、不含 emoji（🦀 这种在聊天里会显示成方块或乱码）。
// 想加新的：只用"普通"字符，别用 emoji；加完可以在游戏里发一下看看。
const KAOMOJI = {
  happy: ['(≧▽≦)', '(*^▽^*)', 'ヽ(✿ﾟ▽ﾟ)ノ', '٩(ˊᗜˋ*)و', '(๑•ㅂ•)و✧', '╰(*°▽°*)╯'],
  proud: ['(｀・ω・´)', '(๑•ㅂ•)و✧', '(｀・ω・´)ゞ'],
  crab: ['(V)(;,,;)(V)', '(V)(°,,,°)(V)', '(V)(^,,^)(V)'],
  cute: ['ʕ•ᴥ•ʔ', '(｡･ω･｡)', '(=^･ω･^=)', "(ฅ'ω'ฅ)", '(っ˘ω˘ς)'],
  sad: ['(｡•︿•｡)', '(╥﹏╥)', '(｡>﹏<｡)'],
  angry: ['(｀へ´)', '(╬￣皿￣)'],
  confused: ['(・_・?)', '(｡･ω･)?', '(¬‿¬)'],
  sleepy: ['(っ˘ω˘ς)', '(－_－) zzZ']
}

function pick (arr) { return arr[Math.floor(Math.random() * arr.length)] }

/** 随机取一个某种心情的颜文字 */
function kao (mood = 'happy') {
  return pick(KAOMOJI[mood] || KAOMOJI.happy)
}

/** 有一定概率在句尾加一个颜文字（默认 50%），这样不会每句都有，显得自然 */
function maybeKao (text, mood = 'happy', prob = 0.5) {
  if (!text || Math.random() >= prob) return text
  return `${text} ${kao(mood)}`
}

const ALL = [...new Set(Object.values(KAOMOJI).flat())]

module.exports = { KAOMOJI, ALL, kao, maybeKao, pick }
