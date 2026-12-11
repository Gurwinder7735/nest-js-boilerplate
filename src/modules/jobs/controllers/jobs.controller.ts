import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '@/common/decorators/auth.decorators';
import { EntityNotFoundException } from '@/common/exceptions/app.exception';
import { successResponse } from '@/common/utils/response.util';
import { QueueService } from '@/infrastructure/queue/queue.service';
import { DispatchJobDto } from '../dto/dispatch-job.dto';

@ApiTags('Jobs')
@ApiBearerAuth()
@Controller('jobs')
export class JobsController {
  constructor(private readonly queueService: QueueService) {}

  @Post('dispatch')
  @RequirePermissions('jobs.manage')
  @ApiOperation({ summary: 'Enqueue a background job via BullMQ' })
  async dispatch(@Body() dto: DispatchJobDto) {
    const job = await this.queueService.enqueueBackgroundJob(dto.taskType, {
      taskType: dto.taskType,
      recipientEmail: dto.recipientEmail,
      metadata: dto.metadata,
    });
    return successResponse(job, 'Background job dispatched');
  }

  @Get(':id')
  @RequirePermissions('jobs.manage')
  @ApiOperation({ summary: 'Get background job status by job ID' })
  async getStatus(@Param('id') id: string) {
    const status = await this.queueService.getJobStatus(id);
    if (!status) {
      throw new EntityNotFoundException('Job', id);
    }
    return successResponse(status, 'Job status retrieved');
  }
}
