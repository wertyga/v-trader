import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { z } from 'zod';
import { Auth, CurrentUser } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { VideosService } from './videos.service.js';

const productIds = z.array(z.uuid()).max(20);

/** Multipart text fields arrive as strings: productIds may be JSON or comma-separated. */
const uploadFieldsSchema = z.object({
  title: z.string().trim().max(200).default(''),
  productIds: z
    .string()
    .optional()
    .transform((s) =>
      !s
        ? []
        : s.trim().startsWith('[')
          ? JSON.parse(s)
          : s
              .split(',')
              .map((x) => x.trim())
              .filter(Boolean),
    )
    .pipe(productIds),
});

const setProductsSchema = z.object({ productIds });

@Controller('videos')
@Auth('seller')
export class VideosController {
  constructor(private readonly videos: VideosService) {}

  /** multipart/form-data: file (required), title, productIds */
  @Post()
  @UseInterceptors(FileInterceptor('file'))
  async upload(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() rawBody: unknown,
  ) {
    if (!file) throw new BadRequestException('Missing "file" field with a video');
    try {
      const fields = new ZodPipe(uploadFieldsSchema).transform(rawBody ?? {});
      return await this.videos.createFromUpload(user.id, file, fields);
    } catch (err) {
      await this.videos.discardUpload(file.filename);
      throw err;
    }
  }

  @Get('mine')
  mine(@CurrentUser() user: AuthUser) {
    return this.videos.listMine(user.id);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.videos.getOwned(user.id, id);
  }

  @Put(':id/products')
  setProducts(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(setProductsSchema)) body: z.infer<typeof setProductsSchema>,
  ) {
    return this.videos.setProducts(user.id, id, body.productIds);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.videos.remove(user.id, id);
  }
}
