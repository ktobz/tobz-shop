export type NodeEnv = 'development' | 'test' | 'production';

export interface AppConfig {
  nodeEnv: NodeEnv;
  port: number;
  frontendUrl: string;
  corsOrigins: string[];
  logLevel: string;
  database: {
    host: string;
    port: number;
    username: string;
    password: string;
    name: string;
    ssl: boolean;
    synchronize: boolean;
    logging: boolean;
  };
  redis: {
    host: string;
    port: number;
    password?: string;
    db: number;
  };
  jwt: {
    accessSecret: string;
    accessTtl: string;
    refreshSecret: string;
    refreshTtl: string;
  };
  cookies: {
    domain?: string;
    secure: boolean;
  };
  google: {
    clientId: string;
    clientSecret: string;
    callbackUrl: string;
  };
  stripe: {
    secretKey: string;
    webhookSecret: string;
    currency: string;
  };
  paystack: {
    secretKey: string;
    webhookSecret: string;
    currency: string;
  };
  business: {
    freeShippingThresholdCents: number;
    defaultShippingFlatCents: number;
    taxRateBps: number;
    refundApprovalThresholdCents: number;
    orderReservationTtlMinutes: number;
  };
  sentryDsn: string;
  metricsToken: string;
}

const int = (value: string | undefined, fallback: number): number => {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const bool = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback;
  return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
};

export default (): AppConfig => {
  const nodeEnv = (process.env.NODE_ENV as NodeEnv) ?? 'development';
  const frontendUrl = process.env.FRONTEND_URL ?? 'http://localhost:5173';
  return {
    nodeEnv,
    port: int(process.env.PORT, 4000),
    frontendUrl,
    corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:5173,http://localhost:8080')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    logLevel: process.env.LOG_LEVEL ?? (nodeEnv === 'production' ? 'info' : 'debug'),
    database: {
      host: process.env.DB_HOST ?? 'localhost',
      port: int(process.env.DB_PORT, 5432),
      username: process.env.DB_USER ?? 'tobzshop',
      password: process.env.DB_PASSWORD ?? 'tobzshop',
      name: process.env.DB_NAME ?? 'tobzshop',
      ssl: bool(process.env.DB_SSL, false),
      synchronize: bool(process.env.DB_SYNCHRONIZE, false),
      logging: bool(process.env.DB_LOGGING, false),
    },
    redis: {
      host: process.env.REDIS_HOST ?? 'localhost',
      port: int(process.env.REDIS_PORT, 6379),
      password: process.env.REDIS_PASSWORD || undefined,
      db: int(process.env.REDIS_DB, 0),
    },
    jwt: {
      accessSecret: process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret-change-me',
      accessTtl: process.env.JWT_ACCESS_TTL ?? '15m',
      refreshSecret: process.env.JWT_REFRESH_SECRET ?? 'dev-refresh-secret-change-me',
      refreshTtl: process.env.JWT_REFRESH_TTL ?? '30d',
    },
    cookies: {
      domain: process.env.COOKIE_DOMAIN || undefined,
      secure: bool(process.env.COOKIE_SECURE, nodeEnv === 'production'),
    },
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID ?? '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
      callbackUrl:
        process.env.GOOGLE_CALLBACK_URL ?? `${frontendUrl}/api/auth/google/callback`,
    },
    stripe: {
      secretKey: process.env.STRIPE_SECRET_KEY ?? '',
      webhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? '',
      currency: process.env.STRIPE_CURRENCY ?? 'usd',
    },
    paystack: {
      secretKey: process.env.PAYSTACK_SECRET_KEY ?? '',
      webhookSecret: process.env.PAYSTACK_WEBHOOK_SECRET ?? '',
      currency: process.env.PAYSTACK_CURRENCY ?? 'ngn',
    },
    business: {
      freeShippingThresholdCents: int(process.env.FREE_SHIPPING_THRESHOLD_CENTS, 7500),
      defaultShippingFlatCents: int(process.env.DEFAULT_SHIPPING_FLAT_CENTS, 799),
      taxRateBps: int(process.env.TAX_RATE_BPS, 750),
      refundApprovalThresholdCents: int(process.env.REFUND_APPROVAL_THRESHOLD_CENTS, 50000),
      orderReservationTtlMinutes: int(process.env.ORDER_RESERVATION_TTL_MINUTES, 30),
    },
    sentryDsn: process.env.SENTRY_DSN ?? '',
    metricsToken: process.env.METRICS_TOKEN ?? '',
  };
};
