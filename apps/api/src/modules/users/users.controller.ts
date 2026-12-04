import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, RequirePermissions } from '../../common/decorators';
import { UsersService } from './users.service';
import {
  AddressDto,
  AdminUpdateUserDto,
  AdminUserQueryDto,
  UpdateProfileDto,
} from './users.dto';

function sanitize(user: {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  avatarUrl: string | null;
  status: string;
  emailVerifiedAt: Date | null;
  createdAt: Date;
  roles?: Array<{ key: string; permissions: string[] }>;
}): Record<string, unknown> {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone,
    avatarUrl: user.avatarUrl,
    status: user.status,
    emailVerified: Boolean(user.emailVerifiedAt),
    createdAt: user.createdAt,
    roles: (user.roles ?? []).map((role) => role.key),
  };
}

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('me')
  async me(@CurrentUser() auth: AuthUser): Promise<Record<string, unknown>> {
    return sanitize(await this.users.profile(auth.id));
  }

  @Patch('me')
  async update(
    @CurrentUser() auth: AuthUser,
    @Body() dto: UpdateProfileDto,
  ): Promise<Record<string, unknown>> {
    return sanitize(await this.users.updateProfile(auth.id, dto));
  }

  @Get('me/addresses')
  addresses(@CurrentUser() auth: AuthUser): Promise<unknown> {
    return this.users.listAddresses(auth.id);
  }

  @Post('me/addresses')
  createAddress(@CurrentUser() auth: AuthUser, @Body() dto: AddressDto): Promise<unknown> {
    return this.users.createAddress(auth.id, dto);
  }

  @Patch('me/addresses/:id')
  updateAddress(
    @CurrentUser() auth: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: Partial<AddressDto>,
  ): Promise<unknown> {
    return this.users.updateAddress(auth.id, id, dto);
  }

  @Delete('me/addresses/:id')
  deleteAddress(
    @CurrentUser() auth: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<{ ok: true }> {
    return this.users.deleteAddress(auth.id, id);
  }

  @Get('me/export')
  exportData(@CurrentUser() auth: AuthUser): Promise<Record<string, unknown>> {
    return this.users.exportData(auth.id);
  }

  @Delete('me')
  deleteAccount(@CurrentUser() auth: AuthUser): Promise<{ ok: true }> {
    return this.users.deleteAccount(auth.id);
  }
}

@ApiTags('admin/users')
@ApiBearerAuth()
@Controller('admin/users')
export class AdminUsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @RequirePermissions('user:read')
  list(@Query() query: AdminUserQueryDto): Promise<unknown> {
    return this.users.adminList(query);
  }

  @Patch(':id')
  @RequirePermissions('user:write')
  async update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: AdminUpdateUserDto,
    @CurrentUser() auth: AuthUser,
  ): Promise<Record<string, unknown>> {
    return sanitize(await this.users.adminUpdate(id, dto, auth.id));
  }
}
