import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1720000000000 implements MigrationInterface {
  name = 'InitialSchema1720000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm`);

    await queryRunner.query(`
      CREATE TABLE "roles" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "key" varchar(32) NOT NULL,
        "name" varchar(80) NOT NULL,
        "description" text,
        "permissions" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "is_system" boolean NOT NULL DEFAULT true,
        CONSTRAINT "pk_roles" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX "idx_roles_key" ON "roles" ("key")`);

    await queryRunner.query(`
      CREATE TABLE "users" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "email" varchar(320) NOT NULL,
        "email_verified_at" timestamptz,
        "password_hash" varchar(255),
        "first_name" varchar(80),
        "last_name" varchar(80),
        "phone" varchar(32),
        "avatar_url" text,
        "google_id" varchar(128),
        "status" varchar(20) NOT NULL DEFAULT 'active',
        "last_login_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_users" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX "idx_users_email" ON "users" ("email")`);
    await queryRunner.query(`CREATE UNIQUE INDEX "idx_users_google_id" ON "users" ("google_id")`);

    await queryRunner.query(`
      CREATE TABLE "user_roles" (
        "user_id" uuid NOT NULL,
        "role_id" uuid NOT NULL,
        CONSTRAINT "pk_user_roles" PRIMARY KEY ("user_id", "role_id"),
        CONSTRAINT "fk_user_roles_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_user_roles_role" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE INDEX "idx_user_roles_role" ON "user_roles" ("role_id")`);

    await queryRunner.query(`
      CREATE TABLE "refresh_tokens" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "token_hash" varchar(64) NOT NULL,
        "family_id" uuid NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "revoked_at" timestamptz,
        "replaced_by_hash" varchar(64),
        "user_agent" varchar(512),
        "ip" varchar(64),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_refresh_tokens" PRIMARY KEY ("id"),
        CONSTRAINT "fk_refresh_tokens_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX "idx_refresh_tokens_hash" ON "refresh_tokens" ("token_hash")`);
    await queryRunner.query(`CREATE INDEX "idx_refresh_tokens_user" ON "refresh_tokens" ("user_id")`);
    await queryRunner.query(`CREATE INDEX "idx_refresh_tokens_family" ON "refresh_tokens" ("family_id")`);

    await queryRunner.query(`
      CREATE TABLE "password_reset_tokens" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "token_hash" varchar(64) NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "used_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_password_reset_tokens" PRIMARY KEY ("id"),
        CONSTRAINT "fk_password_reset_tokens_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX "idx_password_reset_hash" ON "password_reset_tokens" ("token_hash")`);
    await queryRunner.query(`CREATE INDEX "idx_password_reset_user" ON "password_reset_tokens" ("user_id")`);

    await queryRunner.query(`
      CREATE TABLE "email_verification_tokens" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "token_hash" varchar(64) NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "used_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_email_verification_tokens" PRIMARY KEY ("id"),
        CONSTRAINT "fk_email_verification_tokens_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX "idx_email_verification_hash" ON "email_verification_tokens" ("token_hash")`);
    await queryRunner.query(`CREATE INDEX "idx_email_verification_user" ON "email_verification_tokens" ("user_id")`);

    await queryRunner.query(`
      CREATE TABLE "addresses" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid,
        "label" varchar(40) NOT NULL DEFAULT 'home',
        "full_name" varchar(160) NOT NULL,
        "phone" varchar(32),
        "line1" varchar(255) NOT NULL,
        "line2" varchar(255),
        "city" varchar(120) NOT NULL,
        "state" varchar(120),
        "postal_code" varchar(32) NOT NULL,
        "country" char(2) NOT NULL,
        "is_default_shipping" boolean NOT NULL DEFAULT false,
        "is_default_billing" boolean NOT NULL DEFAULT false,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_addresses" PRIMARY KEY ("id"),
        CONSTRAINT "fk_addresses_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE INDEX "idx_addresses_user" ON "addresses" ("user_id")`);

    await queryRunner.query(`
      CREATE TABLE "categories" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "slug" varchar(140) NOT NULL,
        "name" varchar(140) NOT NULL,
        "description" text,
        "parent_id" uuid,
        "image_url" text,
        "icon" varchar(40),
        "accent_color" varchar(9),
        "is_featured" boolean NOT NULL DEFAULT false,
        "sort_order" int NOT NULL DEFAULT 0,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_categories" PRIMARY KEY ("id"),
        CONSTRAINT "fk_categories_parent" FOREIGN KEY ("parent_id") REFERENCES "categories"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX "idx_categories_slug" ON "categories" ("slug")`);
    await queryRunner.query(`CREATE INDEX "idx_categories_parent_sort" ON "categories" ("parent_id", "sort_order")`);
    await queryRunner.query(`CREATE INDEX "idx_categories_featured_sort" ON "categories" ("is_featured", "sort_order")`);

    await queryRunner.query(`
      CREATE TABLE "products" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "slug" varchar(180) NOT NULL,
        "title" varchar(200) NOT NULL,
        "description" text NOT NULL DEFAULT '',
        "brand" varchar(120),
        "category_id" uuid,
        "seller_id" uuid,
        "status" varchar(20) NOT NULL DEFAULT 'draft',
        "price_cents" int NOT NULL DEFAULT 0,
        "compare_at_price_cents" int,
        "currency" char(3) NOT NULL DEFAULT 'USD',
        "cost_cents" int,
        "rating_avg" double precision NOT NULL DEFAULT 0,
        "rating_count" int NOT NULL DEFAULT 0,
        "sold_count" int NOT NULL DEFAULT 0,
        "is_featured" boolean NOT NULL DEFAULT false,
        "tags" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "meta_title" varchar(200),
        "meta_description" text,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_products" PRIMARY KEY ("id"),
        CONSTRAINT "fk_products_category" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE SET NULL,
        CONSTRAINT "fk_products_seller" FOREIGN KEY ("seller_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX "idx_products_slug" ON "products" ("slug")`);
    await queryRunner.query(`CREATE INDEX "idx_products_category_status_created" ON "products" ("category_id", "status", "created_at")`);
    await queryRunner.query(`CREATE INDEX "idx_products_status_featured" ON "products" ("status", "is_featured")`);
    await queryRunner.query(`CREATE INDEX "idx_products_brand" ON "products" ("brand")`);
    await queryRunner.query(`CREATE INDEX "idx_products_price" ON "products" ("price_cents")`);
    await queryRunner.query(`CREATE INDEX "idx_products_category" ON "products" ("category_id")`);
    await queryRunner.query(`CREATE INDEX "idx_products_title_trgm" ON "products" USING gin ("title" gin_trgm_ops)`);
    await queryRunner.query(`CREATE INDEX "idx_products_description_trgm" ON "products" USING gin ("description" gin_trgm_ops)`);

    await queryRunner.query(`
      CREATE TABLE "product_images" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "product_id" uuid NOT NULL,
        "url" text NOT NULL,
        "alt" varchar(255),
        "sort_order" int NOT NULL DEFAULT 0,
        "is_primary" boolean NOT NULL DEFAULT false,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_product_images" PRIMARY KEY ("id"),
        CONSTRAINT "fk_product_images_product" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE INDEX "idx_product_images_product_sort" ON "product_images" ("product_id", "sort_order")`);
    await queryRunner.query(`CREATE INDEX "idx_product_images_product" ON "product_images" ("product_id")`);

    await queryRunner.query(`
      CREATE TABLE "variants" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "product_id" uuid NOT NULL,
        "sku" varchar(80) NOT NULL,
        "barcode" varchar(80),
        "title" varchar(120) NOT NULL DEFAULT 'Default',
        "color" varchar(60),
        "color_hex" varchar(60),
        "size" varchar(60),
        "price_cents" int,
        "compare_at_price_cents" int,
        "weight_grams" int NOT NULL DEFAULT 0,
        "position" int NOT NULL DEFAULT 0,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_variants" PRIMARY KEY ("id"),
        CONSTRAINT "fk_variants_product" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX "idx_variants_sku" ON "variants" ("sku")`);
    await queryRunner.query(`CREATE INDEX "idx_variants_product_position" ON "variants" ("product_id", "position")`);
    await queryRunner.query(`CREATE INDEX "idx_variants_product_color_size" ON "variants" ("product_id", "color", "size")`);
    await queryRunner.query(`CREATE INDEX "idx_variants_product" ON "variants" ("product_id")`);

    await queryRunner.query(`
      CREATE TABLE "inventory" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "variant_id" uuid NOT NULL,
        "quantity" int NOT NULL DEFAULT 0,
        "reserved_quantity" int NOT NULL DEFAULT 0,
        "low_stock_threshold" int NOT NULL DEFAULT 5,
        "warning_sent_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_inventory" PRIMARY KEY ("id"),
        CONSTRAINT "fk_inventory_variant" FOREIGN KEY ("variant_id") REFERENCES "variants"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX "idx_inventory_variant" ON "inventory" ("variant_id")`);
    await queryRunner.query(`CREATE INDEX "idx_inventory_quantity" ON "inventory" ("quantity")`);
    await queryRunner.query(`CREATE INDEX "idx_inventory_low_threshold" ON "inventory" ("low_stock_threshold")`);

    await queryRunner.query(`
      CREATE TABLE "stock_reservations" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "order_id" uuid,
        "variant_id" uuid NOT NULL,
        "quantity" int NOT NULL,
        "status" varchar(20) NOT NULL DEFAULT 'reserved',
        "expires_at" timestamptz NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_stock_reservations" PRIMARY KEY ("id"),
        CONSTRAINT "fk_stock_reservations_variant" FOREIGN KEY ("variant_id") REFERENCES "variants"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE INDEX "idx_stock_reservations_order" ON "stock_reservations" ("order_id")`);
    await queryRunner.query(`CREATE INDEX "idx_stock_reservations_status_expires" ON "stock_reservations" ("status", "expires_at")`);
    await queryRunner.query(`CREATE INDEX "idx_stock_reservations_variant" ON "stock_reservations" ("variant_id")`);

    await queryRunner.query(`
      CREATE TABLE "coupons" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "code" varchar(40) NOT NULL,
        "description" varchar(160),
        "type" varchar(20) NOT NULL,
        "value" int NOT NULL,
        "min_subtotal_cents" int NOT NULL DEFAULT 0,
        "max_discount_cents" int,
        "max_redemptions" int,
        "times_redeemed" int NOT NULL DEFAULT 0,
        "per_user_limit" int,
        "starts_at" timestamptz,
        "ends_at" timestamptz,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_by" uuid,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_coupons" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX "idx_coupons_code" ON "coupons" ("code")`);
    await queryRunner.query(`CREATE INDEX "idx_coupons_active_window" ON "coupons" ("is_active", "starts_at", "ends_at")`);

    await queryRunner.query(`
      CREATE TABLE "carts" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid,
        "session_id" varchar(80),
        "currency" char(3) NOT NULL DEFAULT 'USD',
        "status" varchar(20) NOT NULL DEFAULT 'active',
        "coupon_id" uuid,
        "expires_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_carts" PRIMARY KEY ("id"),
        CONSTRAINT "fk_carts_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_carts_coupon" FOREIGN KEY ("coupon_id") REFERENCES "coupons"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`CREATE INDEX "idx_carts_user_status" ON "carts" ("user_id", "status")`);
    await queryRunner.query(`CREATE INDEX "idx_carts_session" ON "carts" ("session_id")`);

    await queryRunner.query(`
      CREATE TABLE "cart_items" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "cart_id" uuid NOT NULL,
        "variant_id" uuid NOT NULL,
        "quantity" int NOT NULL,
        "unit_price_cents" int NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_cart_items" PRIMARY KEY ("id"),
        CONSTRAINT "uq_cart_items_cart_variant" UNIQUE ("cart_id", "variant_id"),
        CONSTRAINT "fk_cart_items_cart" FOREIGN KEY ("cart_id") REFERENCES "carts"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_cart_items_variant" FOREIGN KEY ("variant_id") REFERENCES "variants"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE INDEX "idx_cart_items_cart" ON "cart_items" ("cart_id")`);

    await queryRunner.query(`
      CREATE TABLE "wishlists" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "product_id" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_wishlists" PRIMARY KEY ("id"),
        CONSTRAINT "uq_wishlists_user_product" UNIQUE ("user_id", "product_id"),
        CONSTRAINT "fk_wishlists_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_wishlists_product" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE INDEX "idx_wishlists_user_created" ON "wishlists" ("user_id", "created_at")`);

    await queryRunner.query(`
      CREATE TABLE "reviews" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "product_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "order_id" uuid,
        "rating" smallint NOT NULL,
        "title" varchar(160),
        "body" text NOT NULL DEFAULT '',
        "images" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "is_verified" boolean NOT NULL DEFAULT false,
        "status" varchar(20) NOT NULL DEFAULT 'pending',
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_reviews" PRIMARY KEY ("id"),
        CONSTRAINT "ck_reviews_rating" CHECK ("rating" BETWEEN 1 AND 5),
        CONSTRAINT "fk_reviews_product" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_reviews_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE INDEX "idx_reviews_product_status_created" ON "reviews" ("product_id", "status", "created_at")`);
    await queryRunner.query(`CREATE INDEX "idx_reviews_user_product" ON "reviews" ("user_id", "product_id")`);

    await queryRunner.query(`
      CREATE TABLE "orders" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "order_number" varchar(32) NOT NULL,
        "user_id" uuid,
        "email" varchar(320) NOT NULL,
        "status" varchar(20) NOT NULL DEFAULT 'pending',
        "subtotal_cents" int NOT NULL DEFAULT 0,
        "discount_cents" int NOT NULL DEFAULT 0,
        "shipping_cents" int NOT NULL DEFAULT 0,
        "tax_cents" int NOT NULL DEFAULT 0,
        "total_cents" int NOT NULL DEFAULT 0,
        "currency" char(3) NOT NULL DEFAULT 'USD',
        "coupon_id" uuid,
        "shipping_address" jsonb NOT NULL,
        "billing_address" jsonb NOT NULL,
        "idempotency_key" varchar(120),
        "notes" text,
        "tracking_number" varchar(80),
        "carrier" varchar(80),
        "placed_at" timestamptz NOT NULL DEFAULT now(),
        "paid_at" timestamptz,
        "shipped_at" timestamptz,
        "delivered_at" timestamptz,
        "cancelled_at" timestamptz,
        "returned_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_orders" PRIMARY KEY ("id"),
        CONSTRAINT "fk_orders_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "fk_orders_coupon" FOREIGN KEY ("coupon_id") REFERENCES "coupons"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX "idx_orders_number" ON "orders" ("order_number")`);
    await queryRunner.query(`CREATE UNIQUE INDEX "idx_orders_idempotency" ON "orders" ("idempotency_key")`);
    await queryRunner.query(`CREATE INDEX "idx_orders_user_created" ON "orders" ("user_id", "created_at")`);
    await queryRunner.query(`CREATE INDEX "idx_orders_status_created" ON "orders" ("status", "created_at")`);
    await queryRunner.query(`CREATE INDEX "idx_orders_email" ON "orders" ("email")`);

    await queryRunner.query(`
      CREATE TABLE "order_items" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "order_id" uuid NOT NULL,
        "product_id" uuid,
        "variant_id" uuid,
        "product_title" varchar(200) NOT NULL,
        "variant_label" varchar(160),
        "sku" varchar(80),
        "image_url" text,
        "quantity" int NOT NULL,
        "unit_price_cents" int NOT NULL,
        "total_cents" int NOT NULL,
        CONSTRAINT "pk_order_items" PRIMARY KEY ("id"),
        CONSTRAINT "fk_order_items_order" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_order_items_variant" FOREIGN KEY ("variant_id") REFERENCES "variants"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`CREATE INDEX "idx_order_items_order" ON "order_items" ("order_id")`);
    await queryRunner.query(`CREATE INDEX "idx_order_items_product" ON "order_items" ("product_id")`);

    await queryRunner.query(`
      CREATE TABLE "payments" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "order_id" uuid NOT NULL,
        "provider" varchar(20) NOT NULL,
        "provider_ref" varchar(120) NOT NULL,
        "provider_id" varchar(120),
        "status" varchar(30) NOT NULL DEFAULT 'requires_payment',
        "amount_cents" int NOT NULL,
        "currency" char(3) NOT NULL,
        "idempotency_key" varchar(120),
        "client_secret" text,
        "raw" jsonb,
        "failure_reason" text,
        "captured_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_payments" PRIMARY KEY ("id"),
        CONSTRAINT "fk_payments_order" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX "idx_payments_provider_ref" ON "payments" ("provider_ref")`);
    await queryRunner.query(`CREATE INDEX "idx_payments_order_status" ON "payments" ("order_id", "status")`);
    await queryRunner.query(`CREATE INDEX "idx_payments_provider_created" ON "payments" ("provider", "created_at")`);
    await queryRunner.query(`CREATE INDEX "idx_payments_idempotency" ON "payments" ("idempotency_key")`);

    await queryRunner.query(`
      CREATE TABLE "refunds" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "order_id" uuid NOT NULL,
        "payment_id" uuid,
        "amount_cents" int NOT NULL,
        "reason" text NOT NULL DEFAULT '',
        "status" varchar(20) NOT NULL DEFAULT 'pending',
        "requested_by" uuid,
        "approved_by" uuid,
        "provider_ref" varchar(120),
        "note" text,
        "processed_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_refunds" PRIMARY KEY ("id"),
        CONSTRAINT "fk_refunds_order" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_refunds_payment" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`CREATE INDEX "idx_refunds_order_status" ON "refunds" ("order_id", "status")`);
    await queryRunner.query(`CREATE INDEX "idx_refunds_payment" ON "refunds" ("payment_id")`);

    await queryRunner.query(`
      CREATE TABLE "webhook_events" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "provider" varchar(20) NOT NULL,
        "event_id" varchar(160) NOT NULL,
        "type" varchar(120) NOT NULL,
        "payload" jsonb NOT NULL,
        "status" varchar(20) NOT NULL DEFAULT 'received',
        "error" text,
        "received_at" timestamptz NOT NULL DEFAULT now(),
        "processed_at" timestamptz,
        CONSTRAINT "pk_webhook_events" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX "idx_webhook_provider_event" ON "webhook_events" ("provider", "event_id")`);
    await queryRunner.query(`CREATE INDEX "idx_webhook_status_received" ON "webhook_events" ("status", "received_at")`);

    await queryRunner.query(`
      CREATE TABLE "audit_logs" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "actor_id" uuid,
        "actor_email" varchar(320),
        "action" varchar(60) NOT NULL,
        "entity_type" varchar(60) NOT NULL,
        "entity_id" varchar(80),
        "before" jsonb,
        "after" jsonb,
        "ip" varchar(64),
        "user_agent" varchar(512),
        "request_id" varchar(64),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_audit_logs" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`CREATE INDEX "idx_audit_entity" ON "audit_logs" ("entity_type", "entity_id")`);
    await queryRunner.query(`CREATE INDEX "idx_audit_actor_created" ON "audit_logs" ("actor_id", "created_at")`);
    await queryRunner.query(`CREATE INDEX "idx_audit_action_created" ON "audit_logs" ("action", "created_at")`);

    await queryRunner.query(`
      CREATE TABLE "support_tickets" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid,
        "email" varchar(320) NOT NULL,
        "subject" varchar(200) NOT NULL,
        "message" text NOT NULL,
        "topic" varchar(160) NOT NULL,
        "order_number" varchar(32),
        "status" varchar(20) NOT NULL DEFAULT 'open',
        "priority" varchar(20) NOT NULL DEFAULT 'normal',
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_support_tickets" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`CREATE INDEX "idx_support_status_created" ON "support_tickets" ("status", "created_at")`);
    await queryRunner.query(`CREATE INDEX "idx_support_user_created" ON "support_tickets" ("user_id", "created_at")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const tables = [
      'support_tickets',
      'audit_logs',
      'webhook_events',
      'refunds',
      'payments',
      'order_items',
      'orders',
      'reviews',
      'wishlists',
      'cart_items',
      'carts',
      'coupons',
      'stock_reservations',
      'inventory',
      'variants',
      'product_images',
      'products',
      'categories',
      'addresses',
      'email_verification_tokens',
      'password_reset_tokens',
      'refresh_tokens',
      'user_roles',
      'users',
      'roles',
    ];
    for (const table of tables) {
      await queryRunner.query(`DROP TABLE IF EXISTS "${table}" CASCADE`);
    }
  }
}
