import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export const config = {
  // Secure default: a missing flag must never expose paid or unfinished LMS flows.
  prelaunchMode: process.env.PRELAUNCH_MODE !== '0',
  /**
   * Courses stay out of sight — the public catalogue endpoints answer empty
   * and the assistant does not name them — until COURSES_PUBLIC=1. Studio
   * still sees everything. The web front end has a matching flag.
   */
  coursesPublic: process.env.COURSES_PUBLIC === '1',
  port: Number(process.env.PORT) || 3001,
  corsOrigin: process.env.CORS_ORIGIN
    || 'http://localhost:5173,http://localhost:5174,http://127.0.0.1:5173,http://127.0.0.1:5174',
  appUrl: process.env.APP_URL || (process.env.NODE_ENV === 'production' ? 'https://myinsideracademy.com' : 'http://localhost:5173'),
  jwtSecret: process.env.JWT_SECRET || 'dev-secret',
  adminPassword: process.env.ADMIN_PASSWORD || '',
  editorPassword: process.env.EDITOR_PASSWORD || '',
  moderatorPassword: process.env.MODERATOR_PASSWORD || '',
  adminEmail: process.env.ADMIN_EMAIL || '',
  adminDigestEnabled: process.env.ADMIN_DIGEST !== '0',
  adminJwtSecret: process.env.ADMIN_JWT_SECRET || 'dev-admin-secret',
  databaseUrl: process.env.DATABASE_URL || '',
  uploadsDir: process.env.UPLOADS_DIR || path.join(__dirname, 'uploads'),
  storage: {
    driver: process.env.STORAGE_DRIVER || 'local',
    s3: {
      bucket: process.env.S3_BUCKET || '',
      region: process.env.S3_REGION || 'eu-central-1',
      accessKey: process.env.S3_ACCESS_KEY || '',
      secretKey: process.env.S3_SECRET_KEY || '',
      endpoint: process.env.S3_ENDPOINT || '',
    },
  },
  stripe: {
    secretKey: process.env.STRIPE_SECRET_KEY || '',
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',
    currency: process.env.STRIPE_CURRENCY || 'eur',
  },
  paddle: {
    /** `sandbox` until live verification passes, then `production`. */
    env: process.env.PADDLE_ENV === 'production' ? 'production' : 'sandbox',
    apiKey: process.env.PADDLE_API_KEY || '',
    webhookSecret: process.env.PADDLE_WEBHOOK_SECRET || '',
  },
  gumroad: {
    /** Settings → Advanced → Applications → Generate access token. */
    accessToken: process.env.GUMROAD_ACCESS_TOKEN || '',
    /** Settings → Advanced → Sign pings. */
    pingSecret: process.env.GUMROAD_PING_SECRET || '',
  },
  liqpay: {
    publicKey: process.env.LIQPAY_PUBLIC_KEY || '',
    privateKey: process.env.LIQPAY_PRIVATE_KEY || '',
  },
  email: {
    from: process.env.EMAIL_FROM || 'AI Insider Academy <info@myinsideracademy.com>',
    smtp: {
      host: process.env.SMTP_HOST || '',
      port: Number(process.env.SMTP_PORT) || 587,
      secure: process.env.SMTP_SECURE === '1' || process.env.SMTP_SECURE === 'true',
      user: process.env.SMTP_USER || '',
      pass: process.env.SMTP_PASS || '',
    },
  },
  openai: {
    apiKey: process.env.OPENAI_API_KEY || '',
    model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    /** Overridable so tests can stand up a local stand-in for the API. */
    baseUrl: (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, ''),
  },
  assistant: {
    /**
     * Guests share the budget with nobody but each other, so they get less —
     * and a cap on all guest messages per day, so a scraper walking through
     * addresses cannot run up the OpenAI bill. Counted in memory: a restart
     * resets them, which errs towards answering.
     */
    guestPerWindow: Number(process.env.ASSISTANT_GUEST_PER_15M) || 12,
    guestPerDay: Number(process.env.ASSISTANT_GUEST_PER_DAY) || 40,
    guestTotalPerDay: Number(process.env.ASSISTANT_GUEST_TOTAL_PER_DAY) || 1500,
    userPerWindow: Number(process.env.ASSISTANT_USER_PER_15M) || 40,
    userPerDay: Number(process.env.ASSISTANT_USER_PER_DAY) || 200,
  },
  telegram: {
    botToken: process.env.TELEGRAM_BOT_TOKEN || '',
    webhookSecret: process.env.TELEGRAM_WEBHOOK_SECRET || '',
    botUsername: process.env.TELEGRAM_BOT_USERNAME || '',
    botServiceUrl: process.env.TELEGRAM_BOT_SERVICE_URL || '',
    botServiceSecret: process.env.TELEGRAM_BOT_SERVICE_SECRET || process.env.BOT_SERVICE_SECRET || '',
  },
  googleSheets: {
    enabled: process.env.GOOGLE_SHEETS_ENABLED !== '0' && Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_JSON),
    serviceAccount: process.env.GOOGLE_SERVICE_ACCOUNT_JSON || '',
    folderId: process.env.GOOGLE_DRIVE_FOLDER_ID || '1JlbsIBxryW8dSemF4XSySdcVabqwxghh',
  },
  oauth: {
    google: {
      // Trimmed: a value pasted into a dashboard often carries a newline, and Google then rejects the id.
      clientId: (process.env.GOOGLE_OAUTH_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || '').trim(),
    },
    apple: {
      /** Services ID, e.g. com.aiinsider.academy.web */
      clientId: (process.env.APPLE_OAUTH_CLIENT_ID || process.env.VITE_APPLE_CLIENT_ID || '').trim(),
    },
  },
  tribute: {
    apiKey: process.env.TRIBUTE_API_KEY || '',
    shopId: process.env.TRIBUTE_SHOP_ID ? Number(process.env.TRIBUTE_SHOP_ID) : null,
    defaultProductId: process.env.TRIBUTE_DEFAULT_PRODUCT_ID ? Number(process.env.TRIBUTE_DEFAULT_PRODUCT_ID) : null,
    currency: (process.env.TRIBUTE_CURRENCY || 'eur').toLowerCase(),
    webhookSkipVerify: process.env.TRIBUTE_WEBHOOK_SKIP_VERIFY === '1',
    webhookUrl: process.env.TRIBUTE_WEBHOOK_URL || '',
    /** JSON map courseId -> tribute product id, e.g. {"ai-chatbot-engineer":456} */
    productMap: (() => {
      try {
        return process.env.TRIBUTE_PRODUCT_MAP ? JSON.parse(process.env.TRIBUTE_PRODUCT_MAP) : {}
      } catch {
        return {}
      }
    })(),
  },
}

export function isStripeEnabled() {
  return Boolean(config.stripe.secretKey)
}

export function isGumroadEnabled() {
  return Boolean(config.gumroad.accessToken)
}

export function isPaddleEnabled() {
  return Boolean(config.paddle.apiKey)
}

export function isLiqPayEnabled() {
  return Boolean(config.liqpay.publicKey && config.liqpay.privateKey)
}

export function isS3Enabled() {
  return config.storage.driver === 's3' && Boolean(config.storage.s3.bucket)
}

export function isEmailEnabled() {
  return Boolean(config.email.smtp.host && config.email.smtp.user && config.email.smtp.pass)
}

export function isOpenAIEnabled() {
  return Boolean(config.openai.apiKey)
}

export function isTelegramEnabled() {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN || config.telegram.botToken || process.env.TELEGRAM_BOT_NOTIFICATION_ACADEMY)
}

export function isTributeEnabled() {
  return !config.prelaunchMode && Boolean(config.tribute.apiKey)
}

export function areCoursesPublic() {
  return config.coursesPublic
}

export function isPrelaunchMode() {
  return config.prelaunchMode
}

export function isGoogleSheetsEnabled() {
  return Boolean(config.googleSheets.enabled && config.googleSheets.serviceAccount)
}

export function isGoogleOAuthEnabled() {
  return Boolean(config.oauth.google.clientId)
}

export function isAppleOAuthEnabled() {
  return Boolean(config.oauth.apple.clientId)
}
