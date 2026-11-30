export const GIVEAWAY_BASE_CHANCES = 1
export const GIVEAWAY_TELEGRAM_CHANCES = 1
export const GIVEAWAY_SHARE_CHANCES = 2
export const GIVEAWAY_REFERRAL_CHANCES = 3
export const GIVEAWAY_SOCIAL_CHANCES = 1

/**
 * Brand profiles an entrant can follow for a bonus chance. No network tells a
 * site who follows an account, so the entrant names their own handle and the
 * team checks the winner's handles by hand before announcing (and redraws if
 * the winner does not follow).
 */
export const GIVEAWAY_SOCIALS = {
  instagram: {
    label: 'Instagram',
    url: 'https://www.instagram.com/ai_insiderrr',
    profileUrl: (handle) => `https://www.instagram.com/${encodeURIComponent(handle)}`,
  },
  threads: {
    label: 'Threads',
    url: 'https://www.threads.com/@ai_insiderrr',
    profileUrl: (handle) => `https://www.threads.com/@${encodeURIComponent(handle)}`,
  },
  youtube: {
    label: 'YouTube',
    url: 'https://www.youtube.com/@aiinsider_ai',
    profileUrl: (handle) => `https://www.youtube.com/@${encodeURIComponent(handle)}`,
  },
}

/** "@Name", "name" or a profile link → "name"; null when it cannot be a handle. */
export function normalizeSocialHandle(raw) {
  let text = String(raw || '').trim()
  if (!text) return null
  if (/^https?:\/\//i.test(text) || /\.(com|net)\//i.test(text)) {
    try {
      const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`)
      text = url.pathname.split('/').filter(Boolean)[0] || ''
    } catch {
      return null
    }
  }
  const handle = text.replace(/^@+/, '').toLowerCase()
  return /^[\p{L}\p{N}._-]{1,60}$/u.test(handle) ? handle : null
}

export function totalGiveawayChances(bonusChances = 0) {
  return GIVEAWAY_BASE_CHANCES + GIVEAWAY_TELEGRAM_CHANCES + Math.max(0, Number(bonusChances) || 0)
}

/** Bonus chances of the giveaway_entries row in scope: friends, shares and follows. */
export const ENTRY_BONUS_CHANCES_SQL = `(
  COALESCE((SELECT SUM(a.chances) FROM giveaway_bonus_actions a
    WHERE a.giveaway_id = giveaway_entries.giveaway_id
      AND a.beneficiary_user_id = giveaway_entries.user_id), 0)
  + COALESCE((SELECT SUM(f.chances) FROM giveaway_social_follows f
    WHERE f.giveaway_id = giveaway_entries.giveaway_id
      AND f.user_id = giveaway_entries.user_id), 0))`
