import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Auth, CurrentUser } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { ProductsService } from './products.service.js';

const productSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5000).default(''),
  priceCents: z.number().int().min(0).max(100_000_000),
  stock: z.number().int().min(0).max(1_000_000),
});
const updateSchema = productSchema.partial();

@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  list(@Query('sellerId', new ParseUUIDPipe({ optional: true })) sellerId?: string) {
    return this.products.list(sellerId);
  }

  @Get('mine')
  @Auth('seller')
  mine(@CurrentUser() user: AuthUser) {
    return this.products.list(user.id);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.products.get(id);
  }

  @Post()
  @Auth('seller')
  create(@CurrentUser() user: AuthUser, @Body(new ZodPipe(productSchema)) body: z.infer<typeof productSchema>) {
    return this.products.create(user.id, body);
  }

  @Patch(':id')
  @Auth('seller')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(updateSchema)) body: z.infer<typeof updateSchema>,
  ) {
    return this.products.update(user.id, id, body);
  }

  @Delete(':id')
  @Auth('seller')
  @HttpCode(204)
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.products.remove(user.id, id);
  }
}
