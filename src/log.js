'use strict'
const config = require('./config')
function ts () {
  return new Date().toLocaleTimeString('zh-CN', { hour12: false })
}
module.exports = {
  info: (...a) => console.log(`[${ts()}]`, ...a),
  warn: (...a) => console.warn(`[${ts()}] ⚠`, ...a),
  error: (...a) => console.error(`[${ts()}] ✖`, ...a),
  debug: (...a) => { if (config.debug) console.log(`[${ts()}] ·`, ...a) }
}
