import { join } from 'path';

/**
 * Supports running the API from `apps/api` (workspace scripts) or from the
 * repository root (docker/production), without duplicating secrets.
 */
export const ENV_FILE_PATHS = [
  join(process.cwd(), '.env'),
  join(process.cwd(), '..', '..', '.env'),
  join(process.cwd(), '..', '..', '..', '.env'),
];
