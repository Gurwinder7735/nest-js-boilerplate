import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '@/common/decorators/auth.decorators';
import { successResponse } from '@/common/utils/response.util';
import { PermissionsService } from '../services/permissions.service';

@ApiTags('Permissions')
@ApiBearerAuth()
@Controller('permissions')
export class PermissionsController {
  constructor(private readonly permissionsService: PermissionsService) {}

  @Get()
  @RequirePermissions('permissions.read')
  @ApiOperation({ summary: 'List all registered system permissions' })
  @ApiQuery({ name: 'module', required: false })
  async findAll(@Query('module') moduleName?: string) {
    const permissions = await this.permissionsService.findAll(moduleName);
    return successResponse(permissions, 'Permissions retrieved successfully');
  }
}
