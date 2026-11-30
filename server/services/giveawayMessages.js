import { config } from '../config.js'
import { sendTelegramMessage } from './telegram.js'
import { escapeHtml } from './adminAlerts.js'

/**
 * What the academy bot tells a giveaway entrant: that they are in, when a
 * friend's entry earned them chances, and when a share did. Never throws —
 * a message that does not go out must not undo an entry.
 */

const TITLES = { 'claude-pro': 'Claude Pro' }

function siteBase() {
  return String(config.appUrl || 'https://myinsideracademy.com').replace(/\/$/, '')
}

export function giveawayLink(slug, shareCode = null) {
  const url = `${siteBase()}/ru/community/giveaways/${encodeURIComponent(slug)}`
  return shareCode ? `${url}?from=${encodeURIComponent(shareCode)}` : url
}

function drawDate(endsAt) {
  const date = new Date(endsAt)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'Europe/Moscow' })
}

function send(chatId, text, buttonLabel, url) {
  if (!chatId) return Promise.resolve(false)
  const extra = {
    disable_web_page_preview: true,
    ...(url ? { reply_markup: { inline_keyboard: [[{ text: buttonLabel, url }]] } } : {}),
  }
  return sendTelegramMessage(chatId, text, extra).catch(() => false)
}

export function sendEntryWelcome({ chatId, slug, endsAt, chances, shareCode, referred = false }) {
  const title = TITLES[slug] || slug
  const date = drawDate(endsAt)
  const link = giveawayLink(slug, shareCode)
  const text = [
    `🎟 <b>Вы в розыгрыше ${escapeHtml(title)}!</b>`,
    '',
    `Заявка принята, у вас <b>${chances}</b> ${plural(chances)}.${date ? ` Итоги — ${date}, победителю напишем сюда.` : ''}`,
    referred ? 'Вас пригласил друг — ему засчитаны бонусные шансы.' : null,
    '',
    '<b>Как увеличить шансы</b>',
    '• Поделитесь страницей розыгрыша — +2',
    '• Каждый друг, который примет участие по вашей ссылке, — +3',
    '• Подписка на наш Instagram, Threads и YouTube — +1 за каждую (укажите ник на странице розыгрыша)',
    '',
    'Ваша ссылка для друзей:',
    escapeHtml(link),
    '',
    'Удачи! Держим за вас кулачки 🤞',
  ].filter((line) => line !== null).join('\n')
  return send(chatId, text, 'Открыть розыгрыш', giveawayLink(slug))
}

export function sendReferralCredit({ chatId, slug, referralCount, chances, shareCode }) {
  const title = TITLES[slug] || slug
  const text = [
    '🙌 <b>По вашей ссылке пришёл друг!</b>',
    '',
    `Он принял участие в розыгрыше ${escapeHtml(title)} — вам +3 шанса.`,
    `Друзей по вашей ссылке: <b>${referralCount}</b>. Всего у вас <b>${chances}</b> ${plural(chances)}.`,
    '',
    'Пригласите ещё — ссылка та же:',
    escapeHtml(giveawayLink(slug, shareCode)),
  ].join('\n')
  return send(chatId, text, 'Открыть розыгрыш', giveawayLink(slug))
}

export function sendShareCredit({ chatId, slug, chances }) {
  const text = [
    `📣 <b>Спасибо, что поделились!</b> +2 шанса.`,
    `Теперь у вас <b>${chances}</b> ${plural(chances)}. Каждый друг, который примет участие по вашей ссылке, добавит ещё +3.`,
  ].join('\n')
  return send(chatId, text, 'Открыть розыгрыш', giveawayLink(slug))
}

function plural(n) {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return 'шанс'
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'шанса'
  return 'шансов'
}
