import { Router } from 'express'
import crypto from 'node:crypto'
import { getDb } from '../db.js'
import { requireAdmin } from '../middleware/auth.js'
import { getServerGiveaway } from '../data/giveaways.js'
import { nowIso } from '../db/time.js'
import { logAudit } from '../services/auditLog.js'
import { ENTRY_BONUS_CHANCES_SQL, GIVEAWAY_SOCIALS, totalGiveawayChances } from '../data/giveawayChances.js'

const router = Router()

function csvCell(value) {
  const text = String(value ?? '')
  return `"${text.replace(/"/g, '""')}"`
}

/** Each entrant's named handles, with links the team opens to check a follow. */
async function getSocialsByUser(db, slug, userId = null) {
  const rows = await db.all(
    `SELECT user_id AS userId, network, handle FROM giveaway_social_follows
     WHERE giveaway_id = ?${userId ? ' AND user_id = ?' : ''} ORDER BY network`,
    userId ? [slug, userId] : [slug]
  )
  const byUser = new Map()
  for (const row of rows) {
    const social = GIVEAWAY_SOCIALS[row.network]
    const list = byUser.get(Number(row.userId)) || []
    list.push({
      network: row.network,
      label: social?.label || row.network,
      handle: row.handle,
      url: social ? social.profileUrl(row.handle) : null,
    })
    byUser.set(Number(row.userId), list)
  }
  return byUser
}

async function getResult(db, slug) {
  const result = await getResultRow(db, slug)
  if (!result) return result
  const socials = await getSocialsByUser(db, slug, result.winnerUserId)
  return { ...result, winnerSocials: socials.get(Number(result.winnerUserId)) || [] }
}

async function getResultRow(db, slug) {
  return db.get(
    `SELECT giveaway_id AS giveawayId, winner_entry_id AS winnerEntryId,
      winner_user_id AS winnerUserId, winner_email AS winnerEmail,
      winner_telegram_username AS winnerTelegramUsername,
      participant_count AS participantCount, selection_index AS selectionIndex,
      selection_ticket AS selectionTicket, total_chances AS totalChances,
      winner_chances AS winnerChances,
      drawn_at AS drawnAt, drawn_by AS drawnBy, published_at AS publishedAt, status
     FROM giveaway_results WHERE giveaway_id = ?`,
    [slug]
  )
}

router.get('/giveaways/:slug/entries', async (req, res) => {
  if (!getServerGiveaway(req.params.slug)) return res.status(404).json({ error: 'Giveaway not found' })
  const db = getDb()
  const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 100))
  const offset = Math.max(0, Number(req.query.offset) || 0)
  const total = await db.get('SELECT COUNT(*) AS c FROM giveaway_entries WHERE giveaway_id = ?', [req.params.slug])
  const entries = await db.all(
    `SELECT id, user_id AS userId, email, telegram_username AS telegramUsername,
      telegram_verified AS telegramVerified, created_at AS createdAt, disqualified_at AS disqualifiedAt,
      ${ENTRY_BONUS_CHANCES_SQL} AS bonusChances,
      COALESCE((SELECT COUNT(*) FROM giveaway_bonus_actions a
        WHERE a.giveaway_id = giveaway_entries.giveaway_id
          AND a.beneficiary_user_id = giveaway_entries.user_id
          AND a.action_type = 'referral'), 0) AS referralCount,
      COALESCE((SELECT COUNT(*) FROM giveaway_bonus_actions a
        WHERE a.giveaway_id = giveaway_entries.giveaway_id
          AND a.beneficiary_user_id = giveaway_entries.user_id
          AND a.action_type = 'share'), 0) AS shareCount
     FROM giveaway_entries WHERE giveaway_id = ? ORDER BY created_at ASC, id ASC LIMIT ? OFFSET ?`,
    [req.params.slug, limit, offset]
  )
  const socials = await getSocialsByUser(db, req.params.slug)
  res.json({
    total: Number(total?.c || 0), limit, offset,
    entries: entries.map((entry) => ({
      ...entry,
      bonusChances: Number(entry.bonusChances || 0),
      referralCount: Number(entry.referralCount || 0),
      shared: Number(entry.shareCount || 0) > 0,
      chances: totalGiveawayChances(entry.bonusChances),
      socials: socials.get(Number(entry.userId)) || [],
    })),
  })
})

router.get('/giveaways/:slug/export.csv', async (req, res) => {
  const meta = getServerGiveaway(req.params.slug)
  if (!meta) return res.status(404).json({ error: 'Giveaway not found' })
  const db = getDb()
  const networks = meta.socials || []
  const socials = await getSocialsByUser(db, req.params.slug)
  const handleOf = (userId, network) => (socials.get(Number(userId)) || []).find((s) => s.network === network)?.handle || ''
  const rows = await db.all(
    `SELECT id, user_id, email, telegram_username, telegram_verified, created_at, disqualified_at,
      ${ENTRY_BONUS_CHANCES_SQL} AS bonus_chances
     FROM giveaway_entries WHERE giveaway_id = ? ORDER BY created_at ASC, id ASC`,
    [req.params.slug]
  )
  const lines = [
    ['entry_id', 'user_id', 'email', 'telegram_username', 'telegram_verified', 'created_at', 'disqualified_at', 'bonus_chances', 'total_chances', ...networks].map(csvCell).join(','),
    ...rows.map((row) => [row.id, row.user_id, row.email, row.telegram_username, row.telegram_verified, row.created_at, row.disqualified_at, row.bonus_chances, totalGiveawayChances(row.bonus_chances), ...networks.map((n) => handleOf(row.user_id, n))].map(csvCell).join(',')),
  ]
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="${req.params.slug}-participants.csv"`)
  res.send(`\uFEFF${lines.join('\n')}`)
})

router.get('/giveaways/:slug/result', async (req, res) => {
  if (!getServerGiveaway(req.params.slug)) return res.status(404).json({ error: 'Giveaway not found' })
  res.json({ result: await getResult(getDb(), req.params.slug) })
})

/**
 * Picks a winner among the entrants still in, weighted by chances, and stores
 * it. Returns { status, body } for the route to send.
 */
async function drawWinner(db, req, extraAudit = {}) {
  const slug = req.params.slug
  const existing = await getResult(db, slug)
  if (existing) return { status: 200, body: { ok: true, alreadyDrawn: true, result: existing } }
  const entries = await db.all(
    `SELECT giveaway_entries.*,
      ${ENTRY_BONUS_CHANCES_SQL} AS bonus_chances
     FROM giveaway_entries
     WHERE giveaway_id = ? AND disqualified_at IS NULL
     ORDER BY created_at ASC, id ASC`,
    [slug]
  )
  if (!entries.length) return { status: 409, body: { error: 'No participants' } }

  const weightedEntries = entries.map((entry) => ({
    ...entry,
    chances: totalGiveawayChances(entry.bonus_chances),
  }))
  const totalChances = weightedEntries.reduce((sum, entry) => sum + entry.chances, 0)
  const selectionTicket = crypto.randomInt(totalChances)
  let cursor = 0
  let selectionIndex = 0
  for (let index = 0; index < weightedEntries.length; index += 1) {
    cursor += weightedEntries[index].chances
    if (selectionTicket < cursor) {
      selectionIndex = index
      break
    }
  }
  const winner = weightedEntries[selectionIndex]
  const drawnAt = nowIso()
  try {
    await db.run(
      `INSERT INTO giveaway_results
       (giveaway_id, winner_entry_id, winner_user_id, winner_email, winner_telegram_username,
        participant_count, selection_index, selection_ticket, total_chances, winner_chances,
        drawn_at, drawn_by, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'drawn')`,
      [slug, winner.id, winner.user_id, winner.email, winner.telegram_username || null,
        entries.length, selectionIndex, selectionTicket, totalChances, winner.chances,
        drawnAt, req.adminEmail || `admin:${req.adminRole}`]
    )
  } catch (err) {
    const raced = await getResult(db, slug)
    if (raced) return { status: 200, body: { ok: true, alreadyDrawn: true, result: raced } }
    throw err
  }
  await logAudit({
    actorEmail: req.adminEmail || `admin:${req.adminRole}`,
    action: 'giveaway.draw', targetType: 'giveaway', targetId: slug,
    meta: {
      participantCount: entries.length,
      totalChances,
      winnerEntryId: winner.id,
      winnerChances: winner.chances,
      selectionIndex,
      selectionTicket,
      ...extraAudit,
    },
  })
  return { status: 201, body: { ok: true, result: await getResult(db, slug) } }
}

router.post('/giveaways/:slug/draw', requireAdmin('admin'), async (req, res) => {
  const meta = getServerGiveaway(req.params.slug)
  if (!meta) return res.status(404).json({ error: 'Giveaway not found' })
  if (!meta.endsAt || new Date(meta.endsAt).getTime() > Date.now()) {
    return res.status(409).json({ error: 'Giveaway is still active', endsAt: meta.endsAt })
  }
  const { status, body } = await drawWinner(getDb(), req)
  res.status(status).json(body)
})

/**
 * The drawn winner does not qualify (e.g. does not follow the profiles they
 * named): they are set aside for good and the server draws again. Only before
 * the result is published.
 */
router.post('/giveaways/:slug/redraw', requireAdmin('admin'), async (req, res) => {
  if (!getServerGiveaway(req.params.slug)) return res.status(404).json({ error: 'Giveaway not found' })
  const db = getDb()
  const existing = await getResultRow(db, req.params.slug)
  if (!existing) return res.status(409).json({ error: 'Draw result does not exist', errorRu: 'Победитель ещё не выбран' })
  if (existing.status === 'published') {
    return res.status(409).json({ error: 'Result already published', errorRu: 'Итоги уже опубликованы — переиграть нельзя' })
  }
  const reason = String(req.body?.reason || '').trim().slice(0, 300) || null
  await db.run('UPDATE giveaway_entries SET disqualified_at = ? WHERE id = ?', [nowIso(), existing.winnerEntryId])
  await db.run('DELETE FROM giveaway_results WHERE giveaway_id = ? AND winner_entry_id = ?', [req.params.slug, existing.winnerEntryId])
  await logAudit({
    actorEmail: req.adminEmail || `admin:${req.adminRole}`,
    action: 'giveaway.disqualify', targetType: 'giveaway', targetId: req.params.slug,
    meta: { entryId: existing.winnerEntryId, userId: existing.winnerUserId, reason },
  })
  const { status, body } = await drawWinner(db, req, { redrawAfter: existing.winnerEntryId })
  res.status(status).json({ ...body, disqualifiedEntryId: existing.winnerEntryId })
})

router.post('/giveaways/:slug/publish', requireAdmin('admin'), async (req, res) => {
  const db = getDb()
  const existing = await getResult(db, req.params.slug)
  if (!existing) return res.status(409).json({ error: 'Draw result does not exist' })
  if (existing.status !== 'published') {
    await db.run(
      `UPDATE giveaway_results SET status = 'published', published_at = ? WHERE giveaway_id = ?`,
      [nowIso(), req.params.slug]
    )
    await logAudit({
      actorEmail: req.adminEmail || `admin:${req.adminRole}`,
      action: 'giveaway.publish', targetType: 'giveaway', targetId: req.params.slug,
      meta: { winnerEntryId: existing.winnerEntryId },
    })
  }
  res.json({ ok: true, result: await getResult(db, req.params.slug) })
})

export default router
