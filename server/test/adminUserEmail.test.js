import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import os from 'node:os'

process.env.DATABASE_URL = ''
process.env.LMS_TEST_DB = path.join(os.tmpdir(), `lms-user-email-${Date.now()}.sqlite`)
process.env.JWT_SECRET = 'test-jwt-secret'
process.env.ADMIN_JWT_SECRET = 'test-admin-jwt'
process.env.ADMIN_PASSWORD = 'AdminTest-2026-Only!'
process.env.EDITOR_PASSWORD = 'EditorTest-2026-Only!'
process.env.MODERATOR_PASSWORD = 'ModeratorTest-2026!'

const { resetDatabase, getDb } = await import('../db/index.js')
resetDatabase()
const { createApp } = await import('../app.js')

test('the Studio moves an accepted learner to another address, access and all', async (t) => {
  const app = await createApp()
  const server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)) })
  t.after(() => server.close())
  const base = `http://127.0.0.1:${server.address().port}/api`
  const db = getDb()

  await db.run("INSERT INTO users (email, password_hash, name) VALUES ('daniyar@yandex.ru', 'x', 'Daniyar')")
  await db.run("INSERT INTO users (email, password_hash, name) VALUES ('other@example.test', 'x', 'Other')")
  const user = await db.get("SELECT id FROM users WHERE email = 'daniyar@yandex.ru'")
  await db.run("INSERT INTO purchases (user_id, course_id, payment_provider) VALUES (?, 'find-your-ai', 'application')", [user.id])

  const { token } = await fetch(`${base}/admin/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: 'AdminTest-2026-Only!' }),
  }).then((r) => r.json())
  const move = (email) => fetch(`${base}/admin/users/${user.id}/email`, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ email }),
  }).then(async (r) => ({ status: r.status, json: await r.json() }))

  assert.equal((await move('not-an-email')).status, 400)
  assert.equal((await move('Other@example.test')).status, 409, 'an address another account holds stays theirs')

  const moved = await move(' Gig.Telematic@Gmail.com ')
  assert.equal(moved.status, 200)
  assert.equal(moved.json.email, 'gig.telematic@gmail.com')
  assert.equal(moved.json.previousEmail, 'daniyar@yandex.ru')

  const row = await db.get('SELECT email, email_verified FROM users WHERE id = ?', [user.id])
  assert.equal(row.email, 'gig.telematic@gmail.com')
  assert.equal(Number(row.email_verified), 1)
  assert.ok(await db.get('SELECT id FROM purchases WHERE user_id = ? AND course_id = ?', [user.id, 'find-your-ai']))
  const link = await db.get("SELECT expires_at FROM email_tokens WHERE email = 'gig.telematic@gmail.com' AND type = 'reset' AND used = 0")
  assert.ok(link, 'the new address gets a set-password link')
  assert.ok(new Date(link.expires_at).getTime() > Date.now() + 48 * 3600_000)
})
