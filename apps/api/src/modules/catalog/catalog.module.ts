import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Category,
  Inventory,
  Product,
  ProductImage,
  Review,
  Variant,
} from '../../database/entities';
import { QueuesModule } from '../../queues/queues.module';
import { RealtimeModule } from '../../realtime/realtime.module';
import { CatalogService } from './catalog.service';
import {
  AdminCatalogController,
  AdminCategoriesController,
  CatalogController,
} from './catalog.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([Product, Category, Variant, Inventory, ProductImage, Review]),
    QueuesModule,
    RealtimeModule,
  ],
  controllers: [CatalogController, AdminCatalogController, AdminCategoriesController],
  providers: [CatalogService],
  exports: [CatalogService],
})
export class CatalogModule {}
