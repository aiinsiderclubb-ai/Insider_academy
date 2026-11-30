import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import path from 'node:path'
import os from 'node:os'

// A stand-in for api.telegram.org that keeps every message the bot sends.
const sent = []
const telegram = http.createServer((req, res) => {
  let body = ''
  req.on('data', (chunk) => { body += chunk })
  req.on('end', () => {
    if (req.url.endsWith('/sendMessage')) sent.push(JSON.parse(body))
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify({ ok: true, result: {} }))
  })
})
await new Promise((resolve) => telegram.listen(0, resolve))

process.env.DATABASE_URL = ''
process.env.LMS_TEST_DB = path.join(os.tmpdir(), `lms-giveaway-${Date.now()}.sqlite`)
process.env.JWT_SECRET = 'test-jwt-secret'
process.env.ADMIN_JWT_SECRET = 'test-admin-jwt'
process.env.ADMIN_PASSWORD = 'AdminTest-2026-Only!'
process.env.EDITOR_PASSWORD = 'EditorTest-2026-Only!'
process.env.MODERATOR_PASSWORD = 'ModeratorTest-2026!'
process.env.GIVEAWAY_TELEGRAM_BYPASS = '1'
process.env.TELEGRAM_BOT_TOKEN = 'test-token'
process.env.TELEGRAM_API_BASE = `http://127.0.0.1:${telegram.address().port}`
process.env.TELEGRAM_ADMIN_CHAT_ID = ''

const { resetDatabase, getDb } = await import('../db/index.js')
resetDatabase()
const { createApp } = await import('../app.js')
const { signUserToken } = await import('../middleware/auth.js')

const settle = () => new Promise((resolve) => setTimeout(resolve, 150))

test('entering, a friend entering by the link and sharing each earn chances and a bot message', async (t) => {
  const app = await createApp()
  const server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)) })
  t.after(() => { server.close(); telegram.close() })
  const base = `http://127.0.0.1:${server.address().port}/api/giveaways/claude-pro`

  const db = getDb()
  async function user(email, chatId) {
    await db.run('INSERT INTO users (email, password_hash, name, email_verified, telegram_chat_id) VALUES (?, ?, ?, 1, ?)', [email, 'x', email, chatId])
    const row = await db.get('SELECT * FROM users WHERE email = ?', [email])
    return signUserToken(row)
  }
  const call = async (token, action, body = {}) => {
    const res = await fetch(`${base}/${action}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    })
    return { status: res.status, json: await res.json() }
  }

  const anna = await user('anna@example.test', '1001')
  const boris = await user('boris@example.test', '1002')

  const first = await call(anna, 'enter')
  assert.equal(first.status, 201)
  assert.equal(first.json.chances, 2)
  assert.ok(first.json.shareCode)
  await settle()
  const welcome = sent.find((m) => m.chat_id === '1001')
  assert.ok(welcome, 'the entrant hears from the bot')
  assert.match(welcome.text, /Вы в розыгрыше Claude Pro/)
  assert.match(welcome.text, new RegExp(`from=${first.json.shareCode}`))

  const second = await call(boris, 'enter', { referralCode: first.json.shareCode })
  assert.equal(second.status, 201)
  assert.equal(second.json.referralApplied, true)
  await settle()
  assert.match(sent.find((m) => m.chat_id === '1002').text, /пригласил друг/)
  const credit = sent.filter((m) => m.chat_id === '1001').at(-1)
  assert.match(credit.text, /По вашей ссылке пришёл друг/)
  assert.match(credit.text, /Всего у вас <b>5<\/b> шансов/)

  const shared = await call(anna, 'share')
  assert.equal(shared.status, 201)
  assert.equal(shared.json.chances, 7)
  await settle()
  assert.match(sent.filter((m) => m.chat_id === '1001').at(-1).text, /Спасибо, что поделились/)

  // A second share earns nothing and sends nothing.
  const before = sent.length
  const again = await call(anna, 'share')
  assert.equal(again.json.chances, 7)
  await settle()
  assert.equal(sent.length, before)

  // Following a brand profile: +1 per network, with the handle the team will check.
  const social = (token, network, handle) => call(token, 'social', { network, handle })
  const followed = await social(anna, 'instagram', 'https://www.instagram.com/Anna_IG/?hl=ru')
  assert.equal(followed.status, 201)
  assert.equal(followed.json.chances, 8)
  assert.equal(followed.json.socials.instagram, 'anna_ig')
  assert.deepEqual(followed.json.socialTargets.map((s) => s.network), ['instagram', 'threads', 'youtube'])

  const fixedTypo = await social(anna, 'instagram', '@anna_ig2')
  assert.equal(fixedTypo.status, 200)
  assert.equal(fixedTypo.json.chances, 8, 'a corrected handle earns nothing more')
  assert.equal(fixedTypo.json.socials.instagram, 'anna_ig2')

  assert.equal((await social(boris, 'instagram', 'anna_ig2')).status, 409, 'one handle, one entrant')
  assert.equal((await social(anna, 'tiktok', 'anna')).status, 400)
  assert.equal((await social(anna, 'threads', 'not a handle!')).status, 400)
  assert.equal((await social(anna, 'youtube', '@AnnaTube')).json.chances, 9)

  // The draw counts follows; a winner who does not qualify is set aside and drawn again.
  const { SERVER_GIVEAWAYS } = await import('../data/giveaways.js')
  const endsAt = SERVER_GIVEAWAYS['claude-pro'].endsAt
  SERVER_GIVEAWAYS['claude-pro'].endsAt = '2020-01-01T00:00:00Z'
  t.after(() => { SERVER_GIVEAWAYS['claude-pro'].endsAt = endsAt })
  const login = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: 'AdminTest-2026-Only!' }),
  }).then((r) => r.json())
  const admin = (action) => fetch(`http://127.0.0.1:${server.address().port}/api/admin/giveaways/claude-pro/${action}`, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${login.token}` }, body: '{}',
  }).then(async (r) => ({ status: r.status, json: await r.json() }))

  const draw = await admin('draw')
  assert.equal(draw.status, 201)
  assert.equal(draw.json.result.totalChances, 9 + 2)
  const firstWinner = draw.json.result.winnerEmail
  if (firstWinner === 'anna@example.test') {
    assert.deepEqual(draw.json.result.winnerSocials.map((s) => s.url), [
      'https://www.instagram.com/anna_ig2',
      'https://www.youtube.com/@annatube',
    ])
  }
  const redraw = await admin('redraw')
  assert.equal(redraw.status, 201)
  assert.notEqual(redraw.json.result.winnerEmail, firstWinner, 'the set-aside winner cannot win again')
  assert.equal(redraw.json.result.participantCount, 1)

  assert.equal((await admin('publish')).status, 200)
  assert.equal((await admin('redraw')).status, 409, 'a published result stays')
})
