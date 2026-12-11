import {
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser, RequirePermissions } from '@/common/decorators/auth.decorators';
import { ParseObjectIdPipe } from '@/common/pipes/validation.pipe';
import { successResponse } from '@/common/utils/response.util';
import { StorageService, type UploadedFilePayload } from '@/infrastructure/storage/storage.service';

@ApiTags('Files')
@ApiBearerAuth()
@Controller('files')
export class FilesController {
  constructor(private readonly storageService: StorageService) {}

  @Post('upload')
  @RequirePermissions('files.upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOperation({ summary: 'Upload a validated file to configured storage adapter' })
  async upload(@UploadedFile() file: UploadedFilePayload, @CurrentUser('id') userId: string) {
    const saved = await this.storageService.uploadFile(file, userId);
    return successResponse(saved, 'File uploaded successfully');
  }

  @Get(':id')
  @ApiOperation({ summary: 'Download a stored file by ObjectId' })
  async download(@Param('id', ParseObjectIdPipe) id: string, @Res() res: Response) {
    const { record, buffer } = await this.storageService.getFileContent(id);
    res.setHeader('Content-Type', record.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(record.originalName)}"`,
    );
    res.send(buffer);
  }

  @Delete(':id')
  @RequirePermissions('files.upload')
  @ApiOperation({ summary: 'Delete a stored file by ObjectId' })
  async remove(@Param('id', ParseObjectIdPipe) id: string) {
    await this.storageService.deleteFile(id);
    return successResponse({ deleted: true }, 'File deleted successfully');
  }
}
