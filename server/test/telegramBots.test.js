import test from 'node:test'
import assert from 'node:assert/strict'

process.env.TELEGRAM_API_BASE = 'http://tg.test'
process.env.TELEGRAM_BOT_TOKEN = 'team-token'
process.env.TELEGRAM_BOT_NOTIFICATION_ACADEMY = 'academy-token'
process.env.TELEGRAM_BOT_USERNAME = 'InsiderAcademyNotifyBot'
process.env.TELEGRAM_ADMIN_CHAT_ID = '-100500'

const { botToken, hasSeparateTeamBot, sendTelegramMessage } = await import('../services/telegram.js')
const { handleTelegramUpdate } = await import('../services/telegramBotHandlers.js')
const { getTelegramWebhookUrl } = await import('../services/telegramWebhookSetup.js')

function captureFetch() {
  const calls = []
  const original = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: init?.body ? JSON.parse(init.body) : null })
    return new Response(JSON.stringify({ ok: true, result: {} }), { status: 200 })
  }
  return { calls, restore: () => { globalThis.fetch = original } }
}

const message = (chatId, text, type = 'private') => ({ message: { chat: { id: chatId, type }, from: { id: chatId }, text } })

test('learners get the academy bot and the team its own, when both tokens are set', async () => {
  assert.equal(botToken('academy'), 'academy-token')
  assert.equal(botToken('team'), 'team-token')
  assert.equal(hasSeparateTeamBot(), true)
  assert.equal(getTelegramWebhookUrl('team'), `${getTelegramWebhookUrl('academy')}/team`)

  const { calls, restore } = captureFetch()
  try {
    await sendTelegramMessage('1', 'hi')
    await sendTelegramMessage('-100500', 'sale', {}, { bot: 'team' })
  } finally {
    restore()
  }
  assert.match(calls[0].url, /\/botacademy-token\/sendMessage$/)
  assert.match(calls[1].url, /\/botteam-token\/sendMessage$/)
})

test('a learner who writes to the team bot is pointed at the academy bot, by the team bot', async () => {
  const { calls, restore } = captureFetch()
  try {
    await handleTelegramUpdate(message(42, '/start'), { bot: 'team' })
  } finally {
    restore()
  }
  assert.equal(calls.length, 1)
  assert.match(calls[0].url, /\/botteam-token\/sendMessage$/)
  assert.match(calls[0].body.text, /@InsiderAcademyNotifyBot/)
})

test('/chatid answers through the bot that was asked', async () => {
  const { calls, restore } = captureFetch()
  try {
    await handleTelegramUpdate(message(-200, '/chatid', 'group'), { bot: 'academy' })
  } finally {
    restore()
  }
  assert.match(calls[0].url, /\/botacademy-token\/sendMessage$/)
})

test('with only TELEGRAM_BOT_TOKEN one bot does both jobs', async () => {
  const saved = process.env.TELEGRAM_BOT_NOTIFICATION_ACADEMY
  delete process.env.TELEGRAM_BOT_NOTIFICATION_ACADEMY
  try {
    assert.equal(botToken('academy'), 'team-token')
    assert.equal(hasSeparateTeamBot(), false)
  } finally {
    process.env.TELEGRAM_BOT_NOTIFICATION_ACADEMY = saved
  }
})
