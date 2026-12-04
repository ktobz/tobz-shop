import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Length, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { Public } from '../../common/decorators';
import { ShippingService } from './shipping.service';

class ShippingQuoteDto {
  @Type(() => Number) @IsInt() @Min(0) merchandiseCents: number;
  @IsOptional() @IsString() @Length(2, 2) country?: string;
  @IsOptional() @IsString() postalCode?: string;
}

@ApiTags('shipping')
@Controller('shipping')
export class ShippingController {
  constructor(private readonly shipping: ShippingService) {}

  @Public()
  @Post('quote')
  quote(@Body() dto: ShippingQuoteDto): Promise<unknown> {
    return Promise.resolve(
      this.shipping.quote(dto.merchandiseCents, dto.country ?? 'US', dto.postalCode),
    );
  }

  @Public()
  @Get('estimate')
  estimate(
    @Query('postalCode') postalCode: string,
    @Query('country') country = 'US',
  ): Promise<unknown> {
    return Promise.resolve(this.shipping.estimate(postalCode ?? '', country));
  }
}
