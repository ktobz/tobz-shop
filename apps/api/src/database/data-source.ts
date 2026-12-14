import 'reflect-metadata';
import { join } from 'path';
import { config as loadEnv } from 'dotenv';
import { DataSource, DataSourceOptions } from 'typeorm';
import { ENV_FILE_PATHS } from '../config/env-paths';
import { ALL_ENTITIES } from './entities';

for (const path of ENV_FILE_PATHS) {
  loadEnv({ path });
}

const bool = (value: string | undefined, fallback: boolean): boolean =>
  value === undefined ? fallback : ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());

const databaseUrl = process.env.DATABASE_URL || process.env.NETLIFY_DATABASE_URL;

const common: Partial<DataSourceOptions> = {
  entities: ALL_ENTITIES,
  migrations: [join(__dirname, 'migrations', '*{.ts,.js}')],
  synchronize: bool(process.env.DB_SYNCHRONIZE, false),
  logging: bool(process.env.DB_LOGGING, false) ? ['query', 'error', 'warn'] : ['error'],
  migrationsRun: bool(process.env.DB_MIGRATIONS_RUN, false),
  uuidExtension: 'uuid-ossp',
};

export const dataSourceOptions: DataSourceOptions = databaseUrl
  ? ({
      type: 'postgres',
      url: databaseUrl,
      ssl: { rejectUnauthorized: false },
      ...common,
    } as DataSourceOptions)
  : ({
      type: 'postgres',
      host: process.env.DB_HOST ?? 'localhost',
      port: Number.parseInt(process.env.DB_PORT ?? '5432', 10),
      username: process.env.DB_USER ?? 'tobzshop',
      password: process.env.DB_PASSWORD ?? 'tobzshop',
      database: process.env.DB_NAME ?? 'tobzshop',
      ssl: bool(process.env.DB_SSL, false) ? { rejectUnauthorized: false } : false,
      ...common,
    } as DataSourceOptions);

const dataSource = new DataSource(dataSourceOptions);
export default dataSource;
