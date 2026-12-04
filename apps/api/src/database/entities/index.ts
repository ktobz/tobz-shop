export * from './address.entity';
export * from './audit.entity';
export * from './cart.entity';
export * from './catalog.entity';
export * from './inventory.entity';
export * from './order.entity';
export * from './payment.entity';
export * from './promotion.entity';
export * from './review.entity';
export * from './support.entity';
export * from './user.entity';
export * from './wishlist.entity';

import { Address } from './address.entity';
import { AuditLog } from './audit.entity';
import { Cart, CartItem } from './cart.entity';
import { Category, Product, ProductImage, Variant } from './catalog.entity';
import { Inventory, StockReservation } from './inventory.entity';
import { Order, OrderItem } from './order.entity';
import { Payment, Refund, WebhookEvent } from './payment.entity';
import { Coupon } from './promotion.entity';
import { Review } from './review.entity';
import { SupportTicket } from './support.entity';
import {
  EmailVerificationToken,
  PasswordResetToken,
  RefreshToken,
  Role,
  User,
} from './user.entity';
import { Wishlist } from './wishlist.entity';

export const ALL_ENTITIES = [
  User,
  Role,
  RefreshToken,
  PasswordResetToken,
  EmailVerificationToken,
  Address,
  Category,
  Product,
  ProductImage,
  Variant,
  Inventory,
  StockReservation,
  Cart,
  CartItem,
  Coupon,
  Wishlist,
  Review,
  Order,
  OrderItem,
  Payment,
  Refund,
  WebhookEvent,
  AuditLog,
  SupportTicket,
];
