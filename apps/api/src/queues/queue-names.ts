export const QUEUE_EMAILS = 'emails';
export const QUEUE_INVOICES = 'invoices';
export const QUEUE_IMAGES = 'images';
export const QUEUE_SEARCH_INDEX = 'search-index';
export const QUEUE_LOW_STOCK = 'low-stock';
export const QUEUE_WEBHOOK_RETRY = 'webhook-retry';

export const ALL_QUEUES = [
  QUEUE_EMAILS,
  QUEUE_INVOICES,
  QUEUE_IMAGES,
  QUEUE_SEARCH_INDEX,
  QUEUE_LOW_STOCK,
  QUEUE_WEBHOOK_RETRY,
];

export interface EmailJob {
  to: string;
  subject: string;
  html: string;
  text?: string;
  template?: string;
  metadata?: Record<string, unknown>;
}
