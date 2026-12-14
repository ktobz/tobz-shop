import 'reflect-metadata';
import * as bcrypt from 'bcryptjs';
import dataSource from './data-source';
import {
  Address,
  Category,
  Coupon,
  Inventory,
  Order,
  OrderItem,
  Payment,
  Product,
  ProductImage,
  Refund,
  Review,
  Role,
  SupportTicket,
  User,
  Variant,
} from './entities';
import { ROLE_PERMISSIONS, RoleKey } from '../common/enums';
import { addDays, generateOrderNumber, slugify } from '../common/utils';

const IMAGES = {
  headphones: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=72',
  earbuds: 'https://images.unsplash.com/photo-1606220945770-b5b6c2c55bf1?auto=format&fit=crop&w=900&q=72',
  speaker: 'https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?auto=format&fit=crop&w=900&q=72',
  watch: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=72',
  smartwatch: 'https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=900&q=72',
  keyboard: 'https://images.unsplash.com/photo-1595225476474-87563907a212?auto=format&fit=crop&w=900&q=72',
  chair: 'https://images.unsplash.com/photo-1567538096630-e0c55bd6374c?auto=format&fit=crop&w=900&q=72',
  lamp: 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=900&q=72',
  mug: 'https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?auto=format&fit=crop&w=900&q=72',
  candle: 'https://images.unsplash.com/photo-1603006905003-be475563bc59?auto=format&fit=crop&w=900&q=72',
  backpack: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=900&q=72',
  sunglasses: 'https://images.unsplash.com/photo-1572635196237-14b3f281503f?auto=format&fit=crop&w=900&q=72',
  sneakers: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=900&q=72',
  tee: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=72',
};

interface ProductSeed {
  title: string;
  brand: string;
  category: string;
  priceCents: number;
  compareAtPriceCents?: number;
  description: string;
  images: string[];
  tags: string[];
  colors: Array<{ name: string; hex: string }>;
  sizes?: string[];
  quantity: number;
  featured?: boolean;
}

const PRODUCTS: ProductSeed[] = [
  {
    title: 'Aurora Wireless Headphones',
    brand: 'tobz audio',
    category: 'audio',
    priceCents: 18900,
    compareAtPriceCents: 24900,
    description:
      'Spatial audio, adaptive noise cancellation and 40-hour battery life in a featherweight frame. Tuned by our in-house acoustics lab.',
    images: [IMAGES.headphones, IMAGES.earbuds],
    tags: ['headphones', 'wireless', 'noise cancelling'],
    colors: [
      { name: 'Cobalt', hex: '#1D4ED8' },
      { name: 'Teal', hex: '#0D9488' },
      { name: 'Graphite', hex: '#374151' },
    ],
    quantity: 26,
    featured: true,
  },
  {
    title: 'Halo Buds Pro',
    brand: 'tobz audio',
    category: 'audio',
    priceCents: 12900,
    description:
      'Compact earbuds with hybrid ANC, wireless charging and instant multipoint pairing across your devices.',
    images: [IMAGES.earbuds, IMAGES.headphones],
    tags: ['earbuds', 'bluetooth'],
    colors: [
      { name: 'White', hex: '#F8FAFC' },
      { name: 'Midnight', hex: '#111827' },
    ],
    quantity: 8,
    featured: true,
  },
  {
    title: 'Pulse Portable Speaker',
    brand: 'tobz audio',
    category: 'audio',
    priceCents: 7900,
    compareAtPriceCents: 9900,
    description: 'Pocketable 360° sound with IP67 waterproofing and 18 hours of playback.',
    images: [IMAGES.speaker],
    tags: ['speaker', 'outdoor'],
    colors: [
      { name: 'Teal', hex: '#0D9488' },
      { name: 'Coral', hex: '#FB7185' },
    ],
    quantity: 42,
  },
  {
    title: 'Meridian Chronograph',
    brand: 'meridian',
    category: 'wearables',
    priceCents: 27900,
    description: 'Sapphire crystal, Japanese movement and a brushed steel case on a quick-release strap.',
    images: [IMAGES.watch],
    tags: ['watch', 'luxury'],
    colors: [
      { name: 'Steel', hex: '#C0C5CE' },
      { name: 'Black', hex: '#111827' },
    ],
    quantity: 12,
    featured: true,
  },
  {
    title: 'Vitals Smartwatch 2',
    brand: 'vitals',
    category: 'wearables',
    priceCents: 21900,
    compareAtPriceCents: 26900,
    description: 'ECG, SpO2 and sleep staging with a 10-day battery — the health companion that keeps up.',
    images: [IMAGES.smartwatch, IMAGES.watch],
    tags: ['smartwatch', 'fitness'],
    colors: [
      { name: 'Teal', hex: '#0D9488' },
      { name: 'Cobalt', hex: '#1D4ED8' },
    ],
    sizes: ['40mm', '44mm'],
    quantity: 3,
    featured: true,
  },
  {
    title: 'Keyline Mechanical Keyboard',
    brand: 'keyline',
    category: 'workspace',
    priceCents: 14900,
    description: 'Hot-swappable low-profile switches, aluminium chassis and a programmable rotary dial.',
    images: [IMAGES.keyboard],
    tags: ['keyboard', 'mechanical'],
    colors: [
      { name: 'Ivory', hex: '#F3F4F6' },
      { name: 'Graphite', hex: '#374151' },
    ],
    quantity: 19,
  },
  {
    title: 'Arc Ergonomic Chair',
    brand: 'tobz form',
    category: 'workspace',
    priceCents: 39900,
    compareAtPriceCents: 49900,
    description: 'Four-way lumbar support, breathable knit and a 12-year warranty. Built for long creative days.',
    images: [IMAGES.chair],
    tags: ['chair', 'office'],
    colors: [
      { name: 'Slate', hex: '#374151' },
      { name: 'Teal', hex: '#0D9488' },
    ],
    quantity: 6,
    featured: true,
  },
  {
    title: 'Glow Desk Lamp',
    brand: 'tobz form',
    category: 'workspace',
    priceCents: 6900,
    description: 'Full-spectrum LED with warm-to-cool tuning, memory dimming and a weighted brass base.',
    images: [IMAGES.lamp],
    tags: ['lamp', 'lighting'],
    colors: [
      { name: 'Brass', hex: '#D4AF37' },
      { name: 'White', hex: '#F8FAFC' },
    ],
    quantity: 34,
  },
  {
    title: 'Studio Ceramic Mug',
    brand: 'tobz home',
    category: 'home',
    priceCents: 2400,
    description: 'Hand-thrown stoneware with a speckled glaze. Holds 400ml of your favourite brew.',
    images: [IMAGES.mug],
    tags: ['mug', 'kitchen'],
    colors: [
      { name: 'Sand', hex: '#E7D7C1' },
      { name: 'Teal', hex: '#0D9488' },
    ],
    quantity: 60,
  },
  {
    title: 'Ember Scented Candle',
    brand: 'tobz home',
    category: 'home',
    priceCents: 3200,
    compareAtPriceCents: 4000,
    description: 'Cedar, amber and a whisper of smoke. 60-hour burn time in a reusable vessel.',
    images: [IMAGES.candle],
    tags: ['candle', 'home'],
    colors: [
      { name: 'Amber', hex: '#B45309' },
    ],
    quantity: 4,
  },
  {
    title: 'Transit Commuter Backpack',
    brand: 'transit',
    category: 'accessories',
    priceCents: 11900,
    description: 'Weatherproof recycled shell, padded 16" laptop sleeve and a hidden quick-access pocket.',
    images: [IMAGES.backpack],
    tags: ['backpack', 'travel'],
    colors: [
      { name: 'Graphite', hex: '#374151' },
      { name: 'Teal', hex: '#0D9488' },
    ],
    quantity: 22,
  },
  {
    title: 'Noon Polarized Sunglasses',
    brand: 'noon',
    category: 'accessories',
    priceCents: 8900,
    description: 'Bio-acetate frames with polarized mineral lenses and a hand-finished keyhole bridge.',
    images: [IMAGES.sunglasses],
    tags: ['sunglasses', 'summer'],
    colors: [
      { name: 'Tortoise', hex: '#8B5E3C' },
      { name: 'Black', hex: '#111827' },
    ],
    quantity: 15,
  },
  {
    title: 'Drift Runner Sneakers',
    brand: 'drift',
    category: 'accessories',
    priceCents: 13900,
    compareAtPriceCents: 16900,
    description: 'Responsive foam midsole, engineered knit upper and a carbon-neutral manufacturing footprint.',
    images: [IMAGES.sneakers],
    tags: ['sneakers', 'running'],
    colors: [
      { name: 'Teal', hex: '#0D9488' },
      { name: 'Cobalt', hex: '#1D4ED8' },
    ],
    sizes: ['7', '8', '9', '10', '11'],
    quantity: 18,
  },
  {
    title: 'Everyday Organic Tee',
    brand: 'tobz basics',
    category: 'accessories',
    priceCents: 3400,
    description: 'GOTS-certified organic cotton, boxy fit and a garment-dyed finish that softens with every wash.',
    images: [IMAGES.tee],
    tags: ['tee', 'organic'],
    colors: [
      { name: 'White', hex: '#F8FAFC' },
      { name: 'Teal', hex: '#0D9488' },
      { name: 'Graphite', hex: '#374151' },
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    quantity: 55,
  },
];

async function seed(): Promise<void> {
  await dataSource.initialize();
  await dataSource.runMigrations();
  if (process.env.NODE_ENV === 'production' && process.env.SEED_ALLOW_PRODUCTION !== 'true') {
    throw new Error('Refusing to seed in production without SEED_ALLOW_PRODUCTION=true');
  }
  if (process.env.SEED_SKIP_IF_DATA === 'true') {
    const rows = await dataSource.query('SELECT COUNT(*)::int AS count FROM users');
    if (Number(rows?.[0]?.count ?? 0) > 0) {
      // eslint-disable-next-line no-console
      console.log('Seed skipped: production data already exists.');
      await dataSource.destroy();
      return;
    }
  }

  const tables = [
    'audit_logs', 'webhook_events', 'refunds', 'payments', 'order_items', 'orders',
    'stock_reservations', 'inventory', 'variants', 'product_images', 'products',
    'categories', 'wishlists', 'reviews', 'cart_items', 'carts', 'coupons',
    'addresses', 'email_verification_tokens', 'password_reset_tokens',
    'refresh_tokens', 'user_roles', 'support_tickets', 'users', 'roles',
  ];
  await dataSource.query(`TRUNCATE TABLE ${tables.map((table) => `"${table}"`).join(', ')} CASCADE`);

  const roles = dataSource.getRepository(Role);
  const users = dataSource.getRepository(User);
  const categories = dataSource.getRepository(Category);
  const products = dataSource.getRepository(Product);
  const variants = dataSource.getRepository(Variant);
  const inventory = dataSource.getRepository(Inventory);
  const coupons = dataSource.getRepository(Coupon);
  const addresses = dataSource.getRepository(Address);
  const orders = dataSource.getRepository(Order);
  const orderItems = dataSource.getRepository(OrderItem);
  const payments = dataSource.getRepository(Payment);
  const refunds = dataSource.getRepository(Refund);
  const reviews = dataSource.getRepository(Review);
  const tickets = dataSource.getRepository(SupportTicket);

  const roleMap = new Map<RoleKey, Role>();
  for (const key of Object.keys(ROLE_PERMISSIONS) as RoleKey[]) {
    const role = await roles.save(
      roles.create({
        key,
        name: key.charAt(0).toUpperCase() + key.slice(1),
        permissions: ROLE_PERMISSIONS[key],
        isSystem: true,
        description: `tobzshop ${key} role`,
      }),
    );
    roleMap.set(key, role);
  }

  const passwordHash = await bcrypt.hash('Password123!', 12);
  const staff = [
    { email: 'owner@tobzshop.test', firstName: 'Tobi', lastName: 'Adeyemi', role: 'owner' as RoleKey },
    { email: 'manager@tobzshop.test', firstName: 'Maya', lastName: 'Okafor', role: 'manager' as RoleKey },
    { email: 'support@tobzshop.test', firstName: 'Sam', lastName: 'Lee', role: 'support' as RoleKey },
    { email: 'warehouse@tobzshop.test', firstName: 'Wale', lastName: 'Bello', role: 'warehouse' as RoleKey },
    { email: 'seller@tobzshop.test', firstName: 'Suki', lastName: 'Tan', role: 'seller' as RoleKey },
  ];
  const savedUsers: User[] = [];
  for (const member of staff) {
    savedUsers.push(
      await users.save(
        users.create({
          email: member.email,
          passwordHash,
          firstName: member.firstName,
          lastName: member.lastName,
          emailVerifiedAt: new Date(),
          roles: [roleMap.get(member.role)!],
        }),
      ),
    );
  }
  const customer = await users.save(
    users.create({
      email: 'customer@tobzshop.test',
      passwordHash,
      firstName: 'Ada',
      lastName: 'Nwosu',
      emailVerifiedAt: new Date(),
      roles: [roleMap.get('customer')!],
    }),
  );
  const customer2 = await users.save(
    users.create({
      email: 'customer2@tobzshop.test',
      passwordHash,
      firstName: 'Jules',
      lastName: 'Martin',
      emailVerifiedAt: new Date(),
      roles: [roleMap.get('customer')!],
    }),
  );

  await addresses.save(
    addresses.create({
      userId: customer.id,
      label: 'home',
      fullName: 'Ada Nwosu',
      phone: '+1 555 0100',
      line1: '24 Linden Avenue',
      city: 'Austin',
      state: 'TX',
      postalCode: '78701',
      country: 'US',
      isDefaultShipping: true,
      isDefaultBilling: true,
    }),
  );

  const categorySeed = [
    { name: 'Audio', slug: 'audio', description: 'Headphones, earbuds and speakers tuned for detail.', accentColor: '#0D9488', icon: 'headphones', isFeatured: true },
    { name: 'Wearables', slug: 'wearables', description: 'Watches and smart wearables for every day.', accentColor: '#1D4ED8', icon: 'watch', isFeatured: true },
    { name: 'Workspace', slug: 'workspace', description: 'Furniture and tools for focused work.', accentColor: '#0F766E', icon: 'monitor', isFeatured: true },
    { name: 'Home', slug: 'home', description: 'Objects that make a house feel considered.', accentColor: '#B45309', icon: 'home', isFeatured: true },
    { name: 'Accessories', slug: 'accessories', description: 'Bags, eyewear, footwear and essentials.', accentColor: '#1D4ED8', icon: 'bag', isFeatured: true },
  ];
  const categoryMap = new Map<string, Category>();
  for (const entry of categorySeed) {
    const category = await categories.save(categories.create(entry));
    categoryMap.set(entry.slug, category);
  }

  const seller = savedUsers.find((user) => user.email === 'seller@tobzshop.test')!;
  const savedProducts: Product[] = [];
  const savedVariants: Variant[] = [];
  for (const seedProduct of PRODUCTS) {
    const product = await products.save(
      products.create({
        slug: slugify(seedProduct.title),
        title: seedProduct.title,
        description: seedProduct.description,
        brand: seedProduct.brand,
        categoryId: categoryMap.get(seedProduct.category)?.id ?? null,
        sellerId: seller.id,
        status: 'active',
        priceCents: seedProduct.priceCents,
        compareAtPriceCents: seedProduct.compareAtPriceCents ?? null,
        currency: 'USD',
        isFeatured: seedProduct.featured ?? false,
        tags: seedProduct.tags,
        soldCount: Math.floor(Math.random() * 40),
        images: seedProduct.images.map((url, index) =>
          Object.assign(new ProductImage(), {
            url,
            alt: seedProduct.title,
            sortOrder: index,
            isPrimary: index === 0,
          }),
        ),
      }),
    );

    const sizeList = seedProduct.sizes ?? [null];
    for (const color of seedProduct.colors) {
      for (const size of sizeList) {
        const sku = `TBZ-${product.slug.slice(0, 12).toUpperCase()}-${color.name.slice(0, 3).toUpperCase()}-${(size ?? 'OS').toString().replace(/\s/g, '')}`;
        const variant = await variants.save(
          variants.create({
            productId: product.id,
            sku,
            title: [color.name, size].filter(Boolean).join(' / '),
            color: color.name,
            colorHex: color.hex,
            size,
            weightGrams: 300,
            position: savedVariants.length,
            isActive: true,
          }),
        );
        savedVariants.push(variant);
        await inventory.save(
          inventory.create({
            variantId: variant.id,
            quantity: seedProduct.quantity <= 4 ? Math.max(0, Math.floor(seedProduct.quantity / seedProduct.colors.length / sizeList.length)) : Math.max(6, Math.floor(seedProduct.quantity / seedProduct.colors.length / sizeList.length)),
            lowStockThreshold: 5,
          }),
        );
      }
    }
    savedProducts.push(await products.findOne({ where: { id: product.id }, relations: { variants: true, images: true, category: true } }) as Product);
  }

  await coupons.save([
    coupons.create({
      code: 'WELCOME10',
      description: '10% off your first order',
      type: 'percentage',
      value: 10,
      minSubtotalCents: 0,
      maxDiscountCents: 2500,
      maxRedemptions: 5000,
      perUserLimit: 1,
      isActive: true,
    }),
    coupons.create({
      code: 'SAVE20',
      description: '$20 off orders over $100',
      type: 'fixed',
      value: 2000,
      minSubtotalCents: 10000,
      maxRedemptions: 500,
      isActive: true,
    }),
  ]);

  const reviewers = [customer, customer2, ...savedUsers.slice(0, 3)];
  const reviewBodies = [
    'Arrived quickly and the packaging felt premium. The finish is even better in person and it has become part of my daily routine.',
    'Exactly what I hoped for. Thoughtful details, honest materials and it has held up beautifully after a few weeks of use.',
    'Lovely product and genuinely useful. Support answered a question within an hour and the delivery was carbon-neutral.',
  ];
  for (const [index, product] of savedProducts.entries()) {
    const ratings = index % 3 === 0 ? [5, 4, 5] : [5, 4];
    for (const [position, rating] of ratings.entries()) {
      const reviewer = reviewers[(index + position) % reviewers.length];
      await reviews.save(
        reviews.create({
          productId: product.id,
          userId: reviewer.id,
          rating,
          title: rating === 5 ? 'Exceptional quality' : 'Great value',
          body: reviewBodies[(index + position) % reviewBodies.length],
          isVerified: true,
          status: 'approved',
        }),
      );
    }
  }
  for (const product of savedProducts) {
    const productReviews = await reviews.find({ where: { productId: product.id, status: 'approved' } });
    if (productReviews.length) {
      product.ratingCount = productReviews.length;
      product.ratingAvg =
        productReviews.reduce((sum, review) => sum + review.rating, 0) / productReviews.length;
      await products.save(product);
    }
  }

  const demoStatuses = ['delivered', 'delivered', 'shipped', 'paid', 'processing', 'pending', 'cancelled'] as const;
  for (let i = 0; i < 8; i += 1) {
    const product = savedProducts[i % savedProducts.length];
    const variant = (await variants.find({ where: { productId: product.id } }))[0];
    if (!variant) continue;
    const quantity = (i % 2) + 1;
    const unitPriceCents = product.priceCents;
    const subtotalCents = unitPriceCents * quantity;
    const shippingCents = subtotalCents >= 7500 ? 0 : 799;
    const taxCents = Math.round(subtotalCents * 0.075);
    const status = demoStatuses[i % demoStatuses.length];
    const placedAt = addDays(new Date(), -(i * 3 + 1));
    const order = await orders.save(
      orders.create({
        orderNumber: generateOrderNumber(),
        userId: i % 3 === 0 ? customer2.id : customer.id,
        email: i % 3 === 0 ? customer2.email : customer.email,
        status,
        subtotalCents,
        discountCents: i === 0 ? 500 : 0,
        shippingCents,
        taxCents,
        totalCents: subtotalCents + shippingCents + taxCents - (i === 0 ? 500 : 0),
        currency: 'USD',
        shippingAddress: {
          fullName: i % 3 === 0 ? 'Jules Martin' : 'Ada Nwosu',
          line1: '24 Linden Avenue',
          city: 'Austin',
          state: 'TX',
          postalCode: '78701',
          country: 'US',
        },
        billingAddress: {
          fullName: i % 3 === 0 ? 'Jules Martin' : 'Ada Nwosu',
          line1: '24 Linden Avenue',
          city: 'Austin',
          state: 'TX',
          postalCode: '78701',
          country: 'US',
        },
        placedAt,
        paidAt: ['paid', 'processing', 'shipped', 'delivered'].includes(status) ? placedAt : null,
        shippedAt: ['shipped', 'delivered'].includes(status) ? addDays(placedAt, 1) : null,
        deliveredAt: status === 'delivered' ? addDays(placedAt, 3) : null,
        cancelledAt: status === 'cancelled' ? addDays(placedAt, 1) : null,
      }),
    );
    await orderItems.save(
      orderItems.create({
        orderId: order.id,
        productId: product.id,
        variantId: variant.id,
        productTitle: product.title,
        variantLabel: variant.title,
        sku: variant.sku,
        imageUrl: product.images?.[0]?.url ?? null,
        quantity,
        unitPriceCents,
        totalCents: unitPriceCents * quantity,
      }),
    );
    if (['paid', 'processing', 'shipped', 'delivered'].includes(status)) {
      await payments.save(
        payments.create({
          orderId: order.id,
          provider: 'stripe',
          providerRef: `pi_seed_${order.orderNumber}`,
          status: 'succeeded',
          amountCents: order.totalCents,
          currency: 'USD',
          capturedAt: placedAt,
          raw: { seeded: true },
        }),
      );
    }
    if (status === 'delivered' && i === 0) {
      await refunds.save(
        refunds.create({
          orderId: order.id,
          amountCents: 1500,
          reason: 'Damaged on arrival — partial goodwill refund',
          status: 'processed',
          processedAt: addDays(placedAt, 4),
          providerRef: `re_seed_${order.orderNumber}`,
        }),
      );
    }
  }

  await tickets.save([
    tickets.create({
      userId: customer.id,
      email: customer.email,
      subject: 'Where is my order?',
      topic: 'shipping',
      message: 'My order shows shipped three days ago but tracking has not updated. Can you check?',
      orderNumber: (await orders.find({ take: 1 }))[0]?.orderNumber ?? null,
      status: 'open',
      priority: 'normal',
    }),
    tickets.create({
      email: 'guest@example.com',
      subject: 'Return request for Aurora headphones',
      topic: 'returns',
      message: 'The headphones are lovely but the fit is not right for me. I would like to return them.',
      status: 'pending',
      priority: 'high',
    }),
  ]);

  // eslint-disable-next-line no-console
  console.log(
    `Seeded ${savedUsers.length + 2} users, ${savedProducts.length} products, ${savedVariants.length} variants, 8 demo orders.`,
  );
  // eslint-disable-next-line no-console
  console.log('Login: owner@tobzshop.test / Password123!  ·  customer@tobzshop.test / Password123!');
  await dataSource.destroy();
}

seed().catch((error) => {
  // eslint-disable-next-line no-console
  console.error(error);
  process.exit(1);
});



