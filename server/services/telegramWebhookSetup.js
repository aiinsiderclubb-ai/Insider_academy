import { config, isTelegramEnabled } from '../config.js'
import { setWebhook, getWebhookInfo, telegramWebhookSecret, hasSeparateTeamBot } from './telegram.js'

/** Where Telegram sends one bot's updates: the academy bot at /webhook, a separate team bot at /webhook/team. */
export function getTelegramWebhookUrl(bot = 'academy') {
  let base
  if (process.env.TELEGRAM_WEBHOOK_URL) {
    base = process.env.TELEGRAM_WEBHOOK_URL.replace(/\/$/, '')
  } else {
    const origin = (
      process.env.API_PUBLIC_URL
      || process.env.RENDER_EXTERNAL_URL
      || 'https://insider-academy.onrender.com'
    ).replace(/\/$/, '')
    base = `${origin}/api/telegram/webhook`
  }
  return bot === 'team' ? `${base}/team` : base
}

export async function ensureTelegramWebhook() {
  if (!isTelegramEnabled()) {
    console.log('[telegram] Bot token not set — webhook skipped')
    return
  }
  const bots = hasSeparateTeamBot() ? ['academy', 'team'] : ['academy']
  for (const bot of bots) {
    const url = getTelegramWebhookUrl(bot)
    try {
      const secret = telegramWebhookSecret()
      const result = await setWebhook(url, secret || undefined, { bot })
      const info = await getWebhookInfo({ bot })
      console.log(`[telegram] Webhook set (${bot}):`, url)
      if (result?.ok === false) console.warn(`[telegram] setWebhook (${bot}):`, result.description || result)
      if (info?.url && info.url !== url) {
        console.warn(`[telegram] Active webhook (${bot}):`, info.url)
      }
    } catch (err) {
      console.error(`[telegram] Webhook setup failed (${bot}):`, err.message)
    }
  }
}
