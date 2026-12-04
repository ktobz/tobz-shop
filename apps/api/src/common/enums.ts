export const ROLE_KEYS = [
  'owner',
  'manager',
  'support',
  'warehouse',
  'seller',
  'customer',
] as const;
export type RoleKey = (typeof ROLE_KEYS)[number];

export const PERMISSIONS = [
  'catalog:read',
  'catalog:write',
  'inventory:read',
  'inventory:write',
  'order:read',
  'order:write',
  'payment:read',
  'payment:refund',
  'user:read',
  'user:write',
  'analytics:read',
  'audit:read',
  'support:read',
  'support:write',
  'settings:write',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<RoleKey, Permission[]> = {
  owner: [...PERMISSIONS],
  manager: [
    'catalog:read',
    'catalog:write',
    'inventory:read',
    'inventory:write',
    'order:read',
    'order:write',
    'payment:read',
    'payment:refund',
    'user:read',
    'user:write',
    'analytics:read',
    'audit:read',
    'support:read',
    'support:write',
  ],
  support: ['catalog:read', 'order:read', 'order:write', 'payment:read', 'user:read', 'support:read', 'support:write'],
  warehouse: ['catalog:read', 'inventory:read', 'inventory:write', 'order:read', 'order:write'],
  seller: ['catalog:read', 'catalog:write', 'inventory:read', 'inventory:write', 'order:read', 'analytics:read'],
  customer: [],
};

export const ORDER_STATUSES = [
  'pending',
  'paid',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
  'returned',
  'refunded',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['paid', 'cancelled'],
  paid: ['processing', 'shipped', 'cancelled', 'refunded'],
  processing: ['shipped', 'cancelled', 'refunded'],
  shipped: ['delivered', 'returned'],
  delivered: ['returned', 'refunded'],
  cancelled: [],
  returned: ['refunded'],
  refunded: [],
};

export const PAYMENT_STATUSES = [
  'requires_payment',
  'processing',
  'succeeded',
  'failed',
  'refunded',
  'partially_refunded',
  'cancelled',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_PROVIDERS = ['stripe', 'paystack', 'manual'] as const;
export type PaymentProvider = (typeof PAYMENT_PROVIDERS)[number];

export const REFUND_STATUSES = ['pending', 'approved', 'rejected', 'processed'] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];

export const PRODUCT_STATUSES = ['draft', 'active', 'archived'] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const REVIEW_STATUSES = ['pending', 'approved', 'rejected'] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const COUPON_TYPES = ['percentage', 'fixed'] as const;
export type CouponType = (typeof COUPON_TYPES)[number];

export const CART_STATUSES = ['active', 'converted', 'abandoned'] as const;
export type CartStatus = (typeof CART_STATUSES)[number];

export const USER_STATUSES = ['active', 'suspended', 'deleted'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const SUPPORT_STATUSES = ['open', 'pending', 'resolved', 'closed'] as const;
export type SupportStatus = (typeof SUPPORT_STATUSES)[number];

export const SUPPORT_PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export type SupportPriority = (typeof SUPPORT_PRIORITIES)[number];

export const RESERVATION_STATUSES = ['reserved', 'committed', 'released'] as const;
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];

export const AUDIT_ACTIONS = [
  'auth.login',
  'auth.register',
  'auth.logout',
  'auth.refresh_reuse',
  'product.create',
  'product.update',
  'product.delete',
  'inventory.adjust',
  'order.create',
  'order.transition',
  'order.cancel',
  'payment.succeeded',
  'payment.failed',
  'payment.refund_requested',
  'payment.refund_approved',
  'payment.refund_rejected',
  'user.update',
  'user.export',
  'user.delete',
  'coupon.create',
  'coupon.update',
  'review.moderate',
  'settings.update',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];
