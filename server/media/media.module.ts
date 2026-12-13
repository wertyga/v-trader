import { Controller, Get, Module, NotFoundException, Param, ParseUUIDPipe, Res } from '@nestjs/common';
import type { Response } from 'express';
import { MEDIA_SUBDIRS, resolveMediaDir } from '../config/media.js';

const FILE_PATTERN = /^(?:\d{3,4}\.mp4|poster\.jpg)$/;

@Controller('media')
class MediaController {
  private readonly root = resolveMediaDir();

  /**
   * Serves renditions and posters from local disk. `res.sendFile` (the `send`
   * module) answers Range requests with 206 Partial Content, so seeking works.
   */
  @Get(`${MEDIA_SUBDIRS.videos}/:videoId/:file`)
  serve(@Param('videoId', ParseUUIDPipe) videoId: string, @Param('file') file: string, @Res() res: Response) {
    if (!FILE_PATTERN.test(file)) throw new NotFoundException();
    res.sendFile(
      `${MEDIA_SUBDIRS.videos}/${videoId}/${file}`,
      { root: this.root, acceptRanges: true, maxAge: '1h', dotfiles: 'deny' },
      (err?: Error & { status?: number }) => {
        if (!err || res.headersSent) return;
        res.status(err.status === 404 || (err as NodeJS.ErrnoException).code === 'ENOENT' ? 404 : 500).json({
          statusCode: 404,
          message: 'Not found',
        });
      },
    );
  }
}

@Module({ controllers: [MediaController] })
export class MediaModule {}
