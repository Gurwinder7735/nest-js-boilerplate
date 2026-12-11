import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '@/common/decorators/auth.decorators';
import { ParseObjectIdPipe } from '@/common/pipes/validation.pipe';
import { successResponse } from '@/common/utils/response.util';
import { CreateRoleDto } from '../dto/create-role.dto';
import { UpdateRoleDto } from '../dto/update-role.dto';
import { RolesService } from '../services/roles.service';

@ApiTags('Roles')
@ApiBearerAuth()
@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @RequirePermissions('roles.read')
  @ApiOperation({ summary: 'List all roles with permissions' })
  async findAll() {
    return successResponse(await this.rolesService.findAll(), 'Roles retrieved successfully');
  }

  @Get(':id')
  @RequirePermissions('roles.read')
  @ApiOperation({ summary: 'Get role by ObjectId' })
  async findOne(@Param('id', ParseObjectIdPipe) id: string) {
    return successResponse(await this.rolesService.findById(id), 'Role retrieved successfully');
  }

  @Post()
  @RequirePermissions('roles.manage')
  @ApiOperation({ summary: 'Create a custom role' })
  async create(@Body() dto: CreateRoleDto) {
    return successResponse(await this.rolesService.create(dto), 'Role created successfully');
  }

  @Patch(':id')
  @RequirePermissions('roles.manage')
  @ApiOperation({ summary: 'Update a role or its permissions' })
  async update(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdateRoleDto) {
    return successResponse(await this.rolesService.update(id, dto), 'Role updated successfully');
  }

  @Delete(':id')
  @RequirePermissions('roles.manage')
  @ApiOperation({ summary: 'Delete a non-system role' })
  async remove(@Param('id', ParseObjectIdPipe) id: string) {
    return successResponse(await this.rolesService.remove(id), 'Role deleted successfully');
  }
}
