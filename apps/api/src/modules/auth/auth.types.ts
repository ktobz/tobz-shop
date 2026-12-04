import { Permission, RoleKey } from '../../common/enums';

export interface PublicUser {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  avatarUrl: string | null;
  emailVerified: boolean;
  status: string;
  roles: RoleKey[];
  permissions: Permission[];
  createdAt: Date;
}

export interface AuthResult {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
  accessExpiresIn: number;
  refreshExpiresAt: Date;
}

export interface RequestContext {
  ip?: string;
  userAgent?: string;
  requestId?: string;
}
