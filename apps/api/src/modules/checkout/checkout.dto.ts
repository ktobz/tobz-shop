import { Type } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { PAYMENT_PROVIDERS, PaymentProvider } from '../../common/enums';
import { AddressDto } from '../users/users.dto';

export class CheckoutAddressDto {
  @IsString() fullName: string;
  @IsOptional() @IsString() phone?: string;
  @IsString() line1: string;
  @IsOptional() @IsString() line2?: string;
  @IsString() city: string;
  @IsOptional() @IsString() state?: string;
  @IsString() postalCode: string;
  @IsString() country: string;
}

export class CheckoutQuoteDto {
  @ValidateNested() @Type(() => CheckoutAddressDto) shippingAddress: CheckoutAddressDto;
  @IsOptional() @IsString() @MaxLength(40) shippingMethod?: string;
  @IsOptional() @IsString() @MaxLength(40) couponCode?: string;
}

export class PlaceOrderDto extends CheckoutQuoteDto {
  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => AddressDto)
  billingAddress?: AddressDto;

  @IsIn(PAYMENT_PROVIDERS)
  paymentProvider: PaymentProvider;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  idempotencyKey?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
