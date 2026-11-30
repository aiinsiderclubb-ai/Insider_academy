import Database from 'better-sqlite3'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { config } from '../config.js'
import { MARKETPLACE_SCHEMA } from './marketplaceSchema.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const dataDir = path.join(__dirname, '..', 'data')
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true })

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  name TEXT,
  email_verified INTEGER DEFAULT 0,
  stripe_customer_id TEXT,
  streak_count INTEGER DEFAULT 0,
  last_activity_date TEXT,
  telegram_chat_id TEXT,
  avatar_url TEXT,
  profile_updated_at TEXT,
  password_changed_at TEXT,
  token_version INTEGER DEFAULT 0,
  personal_id TEXT UNIQUE,
  team_id INTEGER,
  locale TEXT DEFAULT 'ru',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS purchases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  course_id TEXT NOT NULL,
  purchased_at TEXT NOT NULL DEFAULT (datetime('now')),
  payment_provider TEXT,
  payment_id TEXT,
  UNIQUE(user_id, course_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS progress (
  user_id INTEGER NOT NULL,
  course_id TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, course_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS courses (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS blog_posts (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS calendar_events (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS registrations (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  name TEXT,
  personal_id TEXT,
  source TEXT,
  date TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS purchase_log (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  course_id TEXT,
  course_title TEXT,
  amount REAL,
  date TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS certificates (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  course_id TEXT,
  course_title TEXT,
  file_name TEXT,
  file_type TEXT,
  file_path TEXT,
  file_storage TEXT DEFAULT 'local',
  score REAL,
  date TEXT NOT NULL,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS homework (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  name TEXT,
  course_id TEXT,
  course_title TEXT,
  lesson_index INTEGER,
  lesson_title TEXT,
  content TEXT,
  file_name TEXT,
  file_type TEXT,
  file_path TEXT,
  file_storage TEXT DEFAULT 'local',
  status TEXT DEFAULT 'pending',
  score REAL,
  admin_comment TEXT,
  date TEXT NOT NULL,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  type TEXT,
  status TEXT,
  course_id TEXT,
  course_slug TEXT,
  course_title TEXT,
  lesson_title TEXT,
  lesson_index INTEGER,
  target_path TEXT,
  message TEXT,
  read INTEGER DEFAULT 0,
  date TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS referrals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  referrer_code TEXT,
  referrer_email TEXT,
  referred_email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  referred_purchased INTEGER DEFAULT 0,
  date TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS referral_discounts (
  email TEXT PRIMARY KEY COLLATE NOCASE,
  percent INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS analytics (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS webhook_events (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  event_name TEXT,
  status TEXT,
  payload TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_seen (
  type TEXT NOT NULL,
  item_key TEXT NOT NULL,
  PRIMARY KEY (type, item_key)
);

CREATE TABLE IF NOT EXISTS email_tokens (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  user_id INTEGER,
  email TEXT,
  course_id TEXT NOT NULL,
  course_title TEXT,
  amount REAL,
  currency TEXT DEFAULT 'EUR',
  provider TEXT NOT NULL,
  external_id TEXT,
  status TEXT DEFAULT 'pending',
  created_at TEXT NOT NULL,
  completed_at TEXT
);

CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL,
  user_id INTEGER,
  email TEXT NOT NULL,
  contact_email TEXT,
  user_name TEXT,
  rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
  text TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  date TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS teams (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  owner_id INTEGER NOT NULL,
  invite_code TEXT NOT NULL UNIQUE,
  max_seats INTEGER DEFAULT 10,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS team_members (
  team_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  role TEXT DEFAULT 'member',
  joined_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (team_id, user_id)
);

CREATE TABLE IF NOT EXISTS user_achievements (
  user_id INTEGER NOT NULL,
  achievement_id TEXT NOT NULL,
  unlocked_at TEXT NOT NULL,
  PRIMARY KEY (user_id, achievement_id)
);

CREATE TABLE IF NOT EXISTS lesson_reminders (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  course_id TEXT NOT NULL,
  lesson_index INTEGER,
  remind_at TEXT NOT NULL,
  sent INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS accelerator_applications (
  id TEXT PRIMARY KEY,
  user_id INTEGER,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  age INTEGER,
  country TEXT,
  telegram TEXT,
  email TEXT NOT NULL,
  current_activity TEXT,
  ai_experience TEXT,
  interests TEXT,
  source TEXT,
  motivation TEXT,
  future_goal TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  admin_note TEXT,
  date TEXT NOT NULL,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS promo_codes (
  code TEXT PRIMARY KEY,
  discount_percent INTEGER,
  discount_eur REAL,
  course_ids TEXT,
  max_uses INTEGER,
  used_count INTEGER DEFAULT 0,
  valid_from TEXT,
  valid_until TEXT,
  active INTEGER DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS marketplace_products (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  sku TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft', 'review', 'published', 'archived')),
  product_type TEXT NOT NULL DEFAULT 'marketplace' CHECK(product_type IN ('marketplace', 'vault')),
  category_id TEXT,
  title_ru TEXT NOT NULL,
  title_en TEXT,
  short_ru TEXT,
  short_en TEXT,
  description_ru TEXT,
  description_en TEXT,
  price_eur REAL NOT NULL DEFAULT 0 CHECK(price_eur >= 0),
  currency TEXT NOT NULL DEFAULT 'EUR',
  is_free INTEGER NOT NULL DEFAULT 0,
  creator_email TEXT,
  cover_image TEXT,
  metadata TEXT NOT NULL DEFAULT '{}',
  published_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS product_assets (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  label TEXT,
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL,
  file_size INTEGER NOT NULL DEFAULT 0,
  storage_key TEXT NOT NULL,
  file_storage TEXT NOT NULL DEFAULT 'local',
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'superseded', 'archived')),
  changelog TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(product_id, version),
  FOREIGN KEY (product_id) REFERENCES marketplace_products(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS marketplace_orders (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  product_id TEXT NOT NULL,
  sku TEXT NOT NULL,
  payment_id TEXT UNIQUE,
  provider TEXT NOT NULL,
  external_id TEXT,
  amount REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'EUR',
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'completed', 'failed', 'refunded')),
  created_at TEXT NOT NULL,
  completed_at TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES marketplace_products(id)
);

CREATE TABLE IF NOT EXISTS asset_entitlements (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  product_id TEXT NOT NULL,
  order_id TEXT,
  source TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'revoked', 'expired')),
  granted_at TEXT NOT NULL,
  expires_at TEXT,
  UNIQUE(user_id, product_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES marketplace_products(id),
  FOREIGN KEY (order_id) REFERENCES marketplace_orders(id)
);

CREATE TABLE IF NOT EXISTS asset_downloads (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  product_id TEXT NOT NULL,
  asset_id TEXT NOT NULL,
  order_id TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES marketplace_products(id),
  FOREIGN KEY (asset_id) REFERENCES product_assets(id)
);

CREATE INDEX IF NOT EXISTS marketplace_products_status_idx ON marketplace_products(status, product_type);
CREATE INDEX IF NOT EXISTS product_assets_product_idx ON product_assets(product_id, status);
CREATE INDEX IF NOT EXISTS marketplace_orders_user_idx ON marketplace_orders(user_id, status);
CREATE INDEX IF NOT EXISTS asset_entitlements_user_idx ON asset_entitlements(user_id, status);
CREATE INDEX IF NOT EXISTS asset_downloads_product_idx ON asset_downloads(product_id);

CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  actor_email TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  meta TEXT,
  created_at TEXT NOT NULL
);

-- Community forum. Timestamps are ISO strings written by the app (nowIso), so
-- ordering and comparison behave the same on SQLite and Postgres. Nothing is
-- deleted by moderation: is_hidden keeps the record for the audit trail.
CREATE TABLE IF NOT EXISTS forum_topics (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL,
  category TEXT NOT NULL,
  course_id TEXT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  is_pinned INTEGER NOT NULL DEFAULT 0,
  is_locked INTEGER NOT NULL DEFAULT 0,
  is_hidden INTEGER NOT NULL DEFAULT 0,
  solved_post_id TEXT,
  views INTEGER NOT NULL DEFAULT 0,
  reply_count INTEGER NOT NULL DEFAULT 0,
  last_activity_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS forum_topics_feed_idx ON forum_topics(is_hidden, is_pinned, last_activity_at);
CREATE INDEX IF NOT EXISTS forum_topics_category_idx ON forum_topics(category);

CREATE TABLE IF NOT EXISTS forum_posts (
  id TEXT PRIMARY KEY,
  topic_id TEXT NOT NULL,
  user_id INTEGER NOT NULL,
  body TEXT NOT NULL,
  is_hidden INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (topic_id) REFERENCES forum_topics(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS forum_posts_topic_idx ON forum_posts(topic_id, created_at);

-- One row per page a visitor opened. The visitor column is a hash of address and
-- browser salted per day, so it counts unique people within a day and cannot
-- be followed across days or turned back into an address.
CREATE TABLE IF NOT EXISTS page_views (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day TEXT NOT NULL,
  created_at TEXT NOT NULL,
  path TEXT NOT NULL,
  visitor TEXT NOT NULL,
  source TEXT,
  locale TEXT,
  user_id INTEGER
);
CREATE INDEX IF NOT EXISTS page_views_day_idx ON page_views(day);
CREATE TABLE IF NOT EXISTS login_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  email TEXT,
  personal_id TEXT,
  method TEXT,
  ip TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS login_events_user_idx ON login_events(user_id, created_at);
`

export function createSqliteDb() {
  const dbPath = process.env.LMS_TEST_DB || path.join(dataDir, 'lms.sqlite')
  const db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  db.exec(SCHEMA)
  db.exec(MARKETPLACE_SCHEMA)
  migrateColumns(db)
  const adapter = {
    driver: 'sqlite',
    raw: db,
    async query(sql, params = []) {
      const stmt = db.prepare(sql)
      if (/^\s*SELECT/i.test(sql)) {
        if (sql.includes('LIMIT 1') || /=\s*\?\s*$/.test(sql.trim())) {
          return stmt.get(...params)
        }
        return stmt.all(...params)
      }
      return stmt.run(...params)
    },
    async get(sql, params = []) { return db.prepare(sql).get(...params) },
    async all(sql, params = []) { return db.prepare(sql).all(...params) },
    async run(sql, params = []) { return db.prepare(sql).run(...params) },
    async exec(sql) { db.exec(sql) },
    async transaction(fn) {
      db.exec('BEGIN IMMEDIATE')
      try {
        const result = await fn(adapter)
        db.exec('COMMIT')
        return result
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
  }
  return adapter
}

function migrateColumns(db) {
  const cols = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name)
  const add = (sql) => { try { db.exec(sql) } catch (_) {} }
  if (!cols.includes('email_verified')) add('ALTER TABLE users ADD COLUMN email_verified INTEGER DEFAULT 0')
  if (!cols.includes('streak_count')) add('ALTER TABLE users ADD COLUMN streak_count INTEGER DEFAULT 0')
  if (!cols.includes('last_activity_date')) add('ALTER TABLE users ADD COLUMN last_activity_date TEXT')
  if (!cols.includes('streak_best')) add('ALTER TABLE users ADD COLUMN streak_best INTEGER DEFAULT 0')
  if (!cols.includes('telegram_chat_id')) add('ALTER TABLE users ADD COLUMN telegram_chat_id TEXT')
  if (!cols.includes('team_id')) add('ALTER TABLE users ADD COLUMN team_id INTEGER')
  if (!cols.includes('stripe_customer_id')) add('ALTER TABLE users ADD COLUMN stripe_customer_id TEXT')
  if (!cols.includes('avatar_url')) add('ALTER TABLE users ADD COLUMN avatar_url TEXT')
  if (!cols.includes('profile_updated_at')) add('ALTER TABLE users ADD COLUMN profile_updated_at TEXT')
  if (!cols.includes('password_changed_at')) add('ALTER TABLE users ADD COLUMN password_changed_at TEXT')
  if (!cols.includes('token_version')) add('ALTER TABLE users ADD COLUMN token_version INTEGER DEFAULT 0')
  if (!cols.includes('last_login_at')) add('ALTER TABLE users ADD COLUMN last_login_at TEXT')
  if (!cols.includes('personal_id')) add('ALTER TABLE users ADD COLUMN personal_id TEXT')
  if (!cols.includes('telegram_username')) add('ALTER TABLE users ADD COLUMN telegram_username TEXT')
  if (!cols.includes('auth_provider')) add('ALTER TABLE users ADD COLUMN auth_provider TEXT')
  if (!cols.includes('google_sub')) add('ALTER TABLE users ADD COLUMN google_sub TEXT')
  if (!cols.includes('apple_sub')) add('ALTER TABLE users ADD COLUMN apple_sub TEXT')
  if (!cols.includes('locale')) add("ALTER TABLE users ADD COLUMN locale TEXT DEFAULT 'ru'")
  add(`CREATE TABLE IF NOT EXISTS email_unsubscribes (
    email TEXT PRIMARY KEY,
    scope TEXT NOT NULL DEFAULT 'marketing',
    created_at TEXT NOT NULL
  )`)

  const regCols = db.prepare('PRAGMA table_info(registrations)').all().map((c) => c.name)
  if (!regCols.includes('personal_id')) add('ALTER TABLE registrations ADD COLUMN personal_id TEXT')
  if (!regCols.includes('source')) add('ALTER TABLE registrations ADD COLUMN source TEXT')

  const paymentCols = db.prepare('PRAGMA table_info(payments)').all().map((c) => c.name)
  if (paymentCols.length && !paymentCols.includes('plan')) add('ALTER TABLE payments ADD COLUMN plan TEXT')

  const userColsTemp = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name)
  if (userColsTemp.length && !userColsTemp.includes('password_temporary')) add('ALTER TABLE users ADD COLUMN password_temporary INTEGER DEFAULT 0')
  const promoCols = db.prepare('PRAGMA table_info(promo_codes)').all().map((c) => c.name)
  if (promoCols.length && !promoCols.includes('user_ids')) add('ALTER TABLE promo_codes ADD COLUMN user_ids TEXT')

  const purchaseCols = db.prepare('PRAGMA table_info(purchases)').all().map((c) => c.name)
  if (purchaseCols.length && !purchaseCols.includes('payment_provider')) {
    add('ALTER TABLE purchases ADD COLUMN payment_provider TEXT')
  }
  if (purchaseCols.length && !purchaseCols.includes('payment_id')) {
    add('ALTER TABLE purchases ADD COLUMN payment_id TEXT')
  }

  try {
    db.exec(`
CREATE TABLE IF NOT EXISTS support_messages (
  id TEXT PRIMARY KEY,
  user_id INTEGER,
  email TEXT NOT NULL,
  name TEXT,
  message TEXT NOT NULL,
  reply TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  date TEXT NOT NULL
)`)
  } catch (_) {}

  const reviewCols = db.prepare('PRAGMA table_info(reviews)').all().map((c) => c.name)
  if (!reviewCols.includes('status')) add("ALTER TABLE reviews ADD COLUMN status TEXT NOT NULL DEFAULT 'approved'")
  if (!reviewCols.includes('contact_email')) add('ALTER TABLE reviews ADD COLUMN contact_email TEXT')

  try {
    db.exec(`
CREATE TABLE IF NOT EXISTS promo_codes (
  code TEXT PRIMARY KEY COLLATE NOCASE,
  discount_percent INTEGER,
  discount_eur REAL,
  course_ids TEXT,
  max_uses INTEGER,
  used_count INTEGER DEFAULT 0,
  valid_from TEXT,
  valid_until TEXT,
  active INTEGER DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  actor_email TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  meta TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS email_queue (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  template TEXT NOT NULL,
  payload TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  send_after TEXT NOT NULL,
  sent_at TEXT,
  error TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS email_unsubscribes (
  email TEXT PRIMARY KEY COLLATE NOCASE,
  scope TEXT NOT NULL DEFAULT 'marketing',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS creator_payouts (
  id TEXT PRIMARY KEY,
  creator_email TEXT NOT NULL,
  product_id TEXT,
  amount_eur REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  note TEXT,
  created_at TEXT NOT NULL,
  paid_at TEXT
);
CREATE TABLE IF NOT EXISTS telegram_link_tokens (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  expires_at TEXT NOT NULL,
  used INTEGER DEFAULT 0,
  used_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS giveaway_entries (
  id TEXT PRIMARY KEY,
  giveaway_id TEXT NOT NULL,
  user_id INTEGER NOT NULL,
  email TEXT NOT NULL,
  telegram_username TEXT,
  telegram_verified INTEGER DEFAULT 0,
  created_at TEXT NOT NULL,
  disqualified_at TEXT,
  UNIQUE(giveaway_id, user_id)
);

CREATE TABLE IF NOT EXISTS giveaway_social_follows (
  id TEXT PRIMARY KEY,
  giveaway_id TEXT NOT NULL,
  user_id INTEGER NOT NULL,
  network TEXT NOT NULL,
  handle TEXT NOT NULL,
  chances INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT,
  UNIQUE(giveaway_id, user_id, network),
  UNIQUE(giveaway_id, network, handle)
);

CREATE TABLE IF NOT EXISTS giveaway_bonus_actions (
  id TEXT PRIMARY KEY,
  giveaway_id TEXT NOT NULL,
  beneficiary_user_id INTEGER NOT NULL,
  action_user_id INTEGER NOT NULL,
  action_type TEXT NOT NULL CHECK(action_type IN ('share', 'referral')),
  chances INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(giveaway_id, action_user_id, action_type)
);

CREATE TABLE IF NOT EXISTS giveaway_results (
  giveaway_id TEXT PRIMARY KEY,
  winner_entry_id TEXT NOT NULL,
  winner_user_id INTEGER NOT NULL,
  winner_email TEXT NOT NULL,
  winner_telegram_username TEXT,
  participant_count INTEGER NOT NULL,
  selection_index INTEGER NOT NULL,
  selection_ticket INTEGER,
  total_chances INTEGER,
  winner_chances INTEGER,
  drawn_at TEXT NOT NULL,
  drawn_by TEXT NOT NULL,
  published_at TEXT,
  status TEXT NOT NULL DEFAULT 'drawn'
);

CREATE TABLE IF NOT EXISTS peer_reviews (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL,
  lesson_index INTEGER NOT NULL,
  reviewer_user_id INTEGER NOT NULL,
  homework_id TEXT,
  rating INTEGER CHECK(rating >= 1 AND rating <= 5),
  comment TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL
);`)
  } catch (_) {}

  const giveawayResultCols = db.prepare('PRAGMA table_info(giveaway_results)').all().map((c) => c.name)
  if (giveawayResultCols.length && !giveawayResultCols.includes('selection_ticket')) add('ALTER TABLE giveaway_results ADD COLUMN selection_ticket INTEGER')
  if (giveawayResultCols.length && !giveawayResultCols.includes('total_chances')) add('ALTER TABLE giveaway_results ADD COLUMN total_chances INTEGER')
  if (giveawayResultCols.length && !giveawayResultCols.includes('winner_chances')) add('ALTER TABLE giveaway_results ADD COLUMN winner_chances INTEGER')
  const giveawayEntryCols = db.prepare('PRAGMA table_info(giveaway_entries)').all().map((c) => c.name)
  if (giveawayEntryCols.length && !giveawayEntryCols.includes('disqualified_at')) add('ALTER TABLE giveaway_entries ADD COLUMN disqualified_at TEXT')
}

export function parseJson(raw, fallback) {
  try { return raw ? JSON.parse(raw) : fallback } catch { return fallback }
}
