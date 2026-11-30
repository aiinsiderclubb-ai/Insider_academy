import crypto from 'crypto'
import { config, isTelegramEnabled } from '../config.js'

/**
 * The secret Telegram sends back with every webhook call. TELEGRAM_WEBHOOK_SECRET
 * wins; without it one is derived from JWT_SECRET, so the webhook is
 * authenticated anyway. The same value registers the webhook at startup and
 * checks each request, so either way the two always match.
 */
export function telegramWebhookSecret() {
  const explicit = String(config.telegram.webhookSecret || process.env.TELEGRAM_WEBHOOK_SECRET || '').trim()
  if (explicit) return explicit
  const base = process.env.JWT_SECRET
  if (!base) return ''
  return crypto.createHmac('sha256', base).update('telegram-webhook').digest('hex')
}

/**
 * Two bots, when both tokens are set:
 * - `academy` talks to learners: linking, notifications, the giveaway's
 *   channel check. TELEGRAM_BOT_NOTIFICATION_ACADEMY (@InsiderAcademyNotifyBot).
 * - `team` talks to the team chat: sales alerts, reports, /today.
 *   TELEGRAM_BOT_TOKEN.
 * With only TELEGRAM_BOT_TOKEN, one bot does both.
 */
export function botToken(bot = 'academy') {
  const team = process.env.TELEGRAM_BOT_TOKEN || config.telegram.botToken || ''
  const academy = process.env.TELEGRAM_BOT_NOTIFICATION_ACADEMY || ''
  return bot === 'team' ? team || academy : academy || team
}

/** True when learners and the team are served by different bots. */
export function hasSeparateTeamBot() {
  const academy = botToken('academy')
  const team = botToken('team')
  return Boolean(academy && team && academy !== team)
}

/** Tests point this at a local stand-in; production always talks to Telegram. */
function apiBase() {
  return (process.env.TELEGRAM_API_BASE || 'https://api.telegram.org').replace(/\/$/, '')
}

export async function sendTelegramMessage(chatId, text, extra = {}, { bot = 'academy' } = {}) {
  const token = botToken(bot)
  if (!token || !chatId) return false
  const url = `${apiBase()}/bot${token}/sendMessage`
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML', ...extra }),
  })
  if (!res.ok) {
    const detail = await res.json().then((d) => d?.description).catch(() => null)
    telegramDiagnostics.lastSendError = { at: new Date().toISOString(), bot, status: res.status, description: detail || null }
    console.warn('[telegram] sendMessage failed:', res.status, detail)
  } else {
    telegramDiagnostics.lastSendOkAt = new Date().toISOString()
  }
  return res.ok
}

/** What the bot last did, for /api/health/telegram: no chat ids, no text beyond the command word. */
export const telegramDiagnostics = { lastUpdate: null, lastSendOkAt: null, lastSendError: null }

export async function sendTelegramSticker(chatId, stickerFileId) {
  const token = botToken()
  if (!token || !chatId || !stickerFileId) return false
  const res = await fetch(`${apiBase()}/bot${token}/sendSticker`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, sticker: stickerFileId }),
  })
  return res.ok
}

export async function setWebhook(webhookUrl, secretToken, { bot = 'academy' } = {}) {
  const token = botToken(bot)
  if (!token) return { ok: false }
  const body = {
    url: webhookUrl,
    allowed_updates: ['message', 'callback_query'],
    // Every deploy sets the webhook again; dropping pending updates lost messages sent while it restarted.
    drop_pending_updates: false,
  }
  if (secretToken) body.secret_token = secretToken
  const res = await fetch(`${apiBase()}/bot${token}/setWebhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return res.json()
}

export async function getWebhookInfo({ bot = 'academy' } = {}) {
  const token = botToken(bot)
  if (!token) return null
  const res = await fetch(`${apiBase()}/bot${token}/getWebhookInfo`)
  const data = await res.json()
  return data.result || null
}

export function parseTelegramUpdate(body) {
  const msg = body?.message
  if (!msg) return null
  return {
    chatId: String(msg.chat.id),
    text: msg.text || '',
    username: msg.from?.username || '',
  }
}
