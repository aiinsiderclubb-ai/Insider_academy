/** Активные розыгрыши (whitelist для API). Синхронизируйте с src/data/giveaways.js */
export const SERVER_GIVEAWAYS = {
  'claude-pro': {
    id: 'claude-pro',
    status: 'active',
    endsAt: process.env.GIVEAWAY_CLAUDE_ENDS_AT || '2026-12-18T23:59:59+03:00',
    // AI Insider, a private channel (invite t.me/+ECZbsUy0bD03NGFk), so it goes by its numeric id.
    // The bot must stay an admin there or getChatMember cannot see subscribers.
    telegramChannel: process.env.TELEGRAM_GIVEAWAY_CHANNEL || '-1002328574332',
    // +1 chance each, see GIVEAWAY_SOCIALS.
    socials: ['instagram', 'threads', 'youtube'],
  },
}

export function getServerGiveaway(slug) {
  return SERVER_GIVEAWAYS[slug] || null
}

export function isGiveawayOpen(meta, now = Date.now()) {
  if (!meta || meta.status !== 'active') return false
  if (!meta.endsAt) return true
  const end = new Date(meta.endsAt).getTime()
  return Number.isFinite(end) && end > now
}

export function publicGiveawayStatus(meta, now = Date.now()) {
  if (!meta) return null
  if (isGiveawayOpen(meta, now)) return 'active'
  if (meta.status === 'draft') return 'draft'
  return 'finished'
}
