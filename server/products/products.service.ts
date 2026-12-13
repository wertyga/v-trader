import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { type Database, InjectDb } from '../db/drizzle.module.js';
import { products } from '../db/schema.js';
import { toFeedVideo } from '../feed/feed.mapper.js';

export interface ProductInput {
  title: string;
  description: string;
  priceCents: number;
  stock: number;
}

@Injectable()
export class ProductsService {
  constructor(@InjectDb() private readonly db: Database) {}

  list(sellerId?: string) {
    return this.db
      .select()
      .from(products)
      .where(sellerId ? eq(products.sellerId, sellerId) : undefined)
      .orderBy(desc(products.createdAt))
      .limit(200);
  }

  /** Product with its seller and the ready videos that feature it. */
  async get(id: string) {
    const product = await this.db.query.products.findFirst({
      where: eq(products.id, id),
      with: {
        seller: { columns: { id: true, name: true } },
        videoProducts: {
          with: {
            video: {
              with: {
                renditions: true,
                seller: { columns: { id: true, name: true } },
                videoProducts: { with: { product: true } },
              },
            },
          },
        },
      },
    });
    if (!product) throw new NotFoundException('Product not found');
    const { videoProducts, ...rest } = product;
    return {
      ...rest,
      videos: videoProducts
        .map((vp) => vp.video)
        .filter((v) => v.status === 'ready')
        .map(toFeedVideo),
    };
  }

  async create(sellerId: string, input: ProductInput) {
    const [product] = await this.db
      .insert(products)
      .values({ ...input, sellerId })
      .returning();
    return product;
  }

  async update(sellerId: string, id: string, input: Partial<ProductInput>) {
    await this.assertOwner(sellerId, id);
    const [product] = await this.db
      .update(products)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(products.id, id))
      .returning();
    return product;
  }

  async remove(sellerId: string, id: string) {
    await this.assertOwner(sellerId, id);
    await this.db.delete(products).where(and(eq(products.id, id), eq(products.sellerId, sellerId)));
  }

  private async assertOwner(sellerId: string, id: string) {
    const row = await this.db.query.products.findFirst({ where: eq(products.id, id), columns: { sellerId: true } });
    if (!row) throw new NotFoundException('Product not found');
    if (row.sellerId !== sellerId) throw new ForbiddenException('Not your product');
  }
}
