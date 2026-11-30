'use strict'
// 自检：npm run check
// 1) 能不能连上游戏（局域网端口对不对）  2) 大模型 key 能不能用
const mc = require('minecraft-protocol')
const config = require('./config')

;(async () => {
  console.log(`\n① 检查游戏连接 ${config.host}:${config.port} ...`)
  try {
    const r = await mc.ping({ host: config.host, port: config.port, closeTimeout: 5000 })
    const desc = typeof r.description === 'string' ? r.description : (r.description && (r.description.text || JSON.stringify(r.description)))
    console.log(`   ✅ 连上了！版本 ${r.version && r.version.name}（协议 ${r.version && r.version.protocol}），在线 ${r.players && r.players.online} 人，描述：${desc}`)
    if (r.version && r.version.protocol !== 775) console.log('   ⚠ 这不是 26.1.x（协议 775），把 .env 里 MC_VERSION 改成 auto 试试')
  } catch (e) {
    console.log(`   ❌ 连不上：${e.code || ''} ${e.message}`)
    console.log('   👉 确认：游戏里已经"对局域网开放"，并且 .env 的 MC_PORT 和游戏里显示的端口一样。')
  }

  console.log(`\n② 检查大模型 ${config.llm.baseURL}  模型 ${config.llm.model} ...`)
  if (!config.llm.apiKey) {
    console.log('   ⏭ 没填 LLM_API_KEY，跳过（Clawd 会用关键词模式）')
  } else {
    try {
      const res = await fetch(`${config.llm.baseURL}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.llm.apiKey}` },
        body: JSON.stringify({ model: config.llm.model, messages: [{ role: 'user', content: '用一句话打个招呼' }], max_tokens: 30 }),
        signal: AbortSignal.timeout(20000)
      })
      const txt = await res.text()
      if (!res.ok) throw new Error(`HTTP ${res.status} ${txt.slice(0, 200)}`)
      const data = JSON.parse(txt)
      console.log('   ✅ 大模型能用！它说：', data.choices[0].message.content)
    } catch (e) {
      console.log('   ❌ 大模型调用失败：', e.message)
      console.log('   👉 检查 LLM_API_KEY 有没有填对、账户有没有余额、LLM_BASE_URL 和 LLM_MODEL 是不是配套的。')
    }
  }
  console.log('')
  process.exit(0)
})()
