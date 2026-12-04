import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Min } from 'class-validator';
import { AuthUser, CurrentUser, Public, RequirePermissions } from '../../common/decorators';
import {
  SUPPORT_PRIORITIES,
  SUPPORT_STATUSES,
  SupportPriority,
  SupportStatus,
} from '../../common/enums';
import { SubmitTicketDto } from '../users/users.dto';
import { SupportService } from './support.service';

class SupportQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) limit?: number = 25;
  @IsOptional() @IsIn(SUPPORT_STATUSES) status?: SupportStatus;
}

class UpdateTicketDto {
  @IsOptional() @IsIn(SUPPORT_STATUSES) status?: SupportStatus;
  @IsOptional() @IsIn(SUPPORT_PRIORITIES) priority?: SupportPriority;
}

@ApiTags('support')
@Controller()
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Public()
  @HttpCode(201)
  @Post('support/tickets')
  create(@Body() dto: SubmitTicketDto, @CurrentUser() user?: AuthUser): Promise<unknown> {
    return this.support.create(dto, user?.id);
  }

  @ApiBearerAuth()
  @Get('support/tickets')
  mine(@CurrentUser() user: AuthUser): Promise<unknown> {
    return this.support.listForUser(user.id);
  }

  @ApiBearerAuth()
  @Get('admin/support')
  @RequirePermissions('support:read')
  adminList(@Query() query: SupportQueryDto): Promise<unknown> {
    return this.support.adminList(query);
  }

  @ApiBearerAuth()
  @Patch('admin/support/:id')
  @RequirePermissions('support:write')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateTicketDto,
    @CurrentUser() user: AuthUser,
  ): Promise<unknown> {
    return this.support.update(id, dto, user.id);
  }
}
