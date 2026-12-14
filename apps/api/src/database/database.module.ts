import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { join } from 'path';
import type { LogLevel } from 'typeorm';
import { ALL_ENTITIES } from './entities';

@Global()
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const url = process.env.DATABASE_URL || process.env.NETLIFY_DATABASE_URL;
        const logging: LogLevel[] = config.get<boolean>('database.logging')
          ? ['query', 'error', 'warn']
          : ['error'];
        const common = {
          entities: ALL_ENTITIES,
          migrations: [join(__dirname, 'migrations', '*{.ts,.js}')],
          synchronize: config.get<boolean>('database.synchronize'),
          migrationsRun: process.env.DB_MIGRATIONS_RUN === 'true',
          logging,
          uuidExtension: 'uuid-ossp' as const,
          extra: { max: 20 },
        };

        if (url) {
          return {
            type: 'postgres' as const,
            url,
            ssl: { rejectUnauthorized: false },
            ...common,
          };
        }

        return {
          type: 'postgres' as const,
          host: config.get<string>('database.host'),
          port: config.get<number>('database.port'),
          username: config.get<string>('database.username'),
          password: config.get<string>('database.password'),
          database: config.get<string>('database.name'),
          ssl: config.get<boolean>('database.ssl') ? { rejectUnauthorized: false } : false,
          ...common,
        };
      },
    }),
    TypeOrmModule.forFeature(ALL_ENTITIES),
  ],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}
