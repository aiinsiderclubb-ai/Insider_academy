import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import os from 'node:os'

process.env.DATABASE_URL = ''
process.env.LMS_TEST_DB = path.join(os.tmpdir(), `lms-intake-${Date.now()}.sqlite`)
process.env.JWT_SECRET = 'test-jwt-secret'
process.env.PRELAUNCH_MODE = '0'

const { resetDatabase, getDb } = await import('../db/index.js')
resetDatabase()
const { initDatabase } = await import('../db.js')
await initDatabase()
const { backfillAcceptedAccess, ACCELERATOR_COURSE_ID } = await import('../services/applicationAccept.js')

test('every accepted applicant ends up with Path Finder open, once', async () => {
  const db = getDb()
  const apply = (id, email, status) => db.run(
    'INSERT INTO accelerator_applications (id, first_name, last_name, email, status, date) VALUES (?, ?, ?, ?, ?, ?)',
    [id, 'A', 'B', email, status, new Date().toISOString()]
  )
  await db.run("INSERT INTO users (email, password_hash, name) VALUES ('has@example.test', 'x', 'Has')")
  await db.run("INSERT INTO users (email, password_hash, name) VALUES ('missing@example.test', 'x', 'Missing')")
  const has = await db.get("SELECT id FROM users WHERE email = 'has@example.test'")
  await db.run('INSERT INTO purchases (user_id, course_id, payment_provider) VALUES (?, ?, ?)', [has.id, ACCELERATOR_COURSE_ID, 'application_accept'])
  await apply('a1', 'has@example.test', 'accepted')
  await apply('a2', 'Missing@Example.test', 'accepted')
  await apply('a3', 'noaccount@example.test', 'accepted')
  await apply('a4', 'pending@example.test', 'new')

  const first = await backfillAcceptedAccess(db)
  assert.deepEqual({ ...first, ranAt: null }, { ranAt: null, accepted: 3, alreadyOpen: 1, granted: 2, failed: 0 })
  const owns = async (email) => Boolean(await db.get(
    'SELECT p.id FROM purchases p JOIN users u ON u.id = p.user_id WHERE lower(u.email) = ? AND p.course_id = ?',
    [email, ACCELERATOR_COURSE_ID]
  ))
  assert.ok(await owns('missing@example.test'))
  assert.ok(await owns('noaccount@example.test'))
  assert.equal(await owns('pending@example.test'), false, 'only accepted applications')

  const second = await backfillAcceptedAccess(db)
  assert.equal(second.granted, 0)
  assert.equal(second.alreadyOpen, 3)
})
