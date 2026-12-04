import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../../common/decorators';
import { WishlistItemDto } from '../reviews/reviews.dto';
import { WishlistService } from './wishlist.service';

@ApiTags('wishlist')
@ApiBearerAuth()
@Controller('wishlist')
export class WishlistController {
  constructor(private readonly wishlist: WishlistService) {}

  @Get()
  list(@CurrentUser() user: AuthUser): Promise<unknown> {
    return this.wishlist.list(user.id);
  }

  @Get('ids')
  ids(@CurrentUser() user: AuthUser): Promise<string[]> {
    return this.wishlist.ids(user.id);
  }

  @Post()
  add(@CurrentUser() user: AuthUser, @Body() dto: WishlistItemDto): Promise<{ ok: true; added: boolean }> {
    return this.wishlist.add(user.id, dto.productId);
  }

  @Delete(':productId')
  remove(
    @CurrentUser() user: AuthUser,
    @Param('productId', new ParseUUIDPipe()) productId: string,
  ): Promise<{ ok: true }> {
    return this.wishlist.remove(user.id, productId);
  }

  @Delete()
  clear(@CurrentUser() user: AuthUser): Promise<{ ok: true }> {
    return this.wishlist.clear(user.id);
  }
}
