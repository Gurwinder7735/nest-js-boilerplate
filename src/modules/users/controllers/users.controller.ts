import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, RequirePermissions } from '@/common/decorators/auth.decorators';
import type { AuthenticatedUser } from '@/common/interfaces/authenticated-user.interface';
import { ParseObjectIdPipe } from '@/common/pipes/validation.pipe';
import { paginatedResponse, successResponse } from '@/common/utils/response.util';
import { CreateUserDto } from '../dto/create-user.dto';
import {
  AssignRolesDto,
  QueryUsersDto,
  UpdateProfileDto,
  UpdateUserDto,
} from '../dto/update-user.dto';
import { UsersService } from '../services/users.service';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get current authenticated user profile' })
  async getMe(@CurrentUser() user: AuthenticatedUser) {
    return successResponse(
      await this.usersService.findById(user.id),
      'Profile retrieved successfully',
    );
  }

  @Patch('me')
  @ApiOperation({ summary: 'Update current authenticated user profile' })
  async updateMe(@CurrentUser('id') userId: string, @Body() dto: UpdateProfileDto) {
    return successResponse(
      await this.usersService.updateProfile(userId, dto),
      'Profile updated successfully',
    );
  }

  @Get()
  @RequirePermissions('users.read')
  @ApiOperation({ summary: 'List users with pagination, search, filtering, and sorting' })
  async findAll(@Query() query: QueryUsersDto) {
    const { items, meta } = await this.usersService.findAll(query);
    return paginatedResponse(items, meta, 'Users retrieved successfully');
  }

  @Get(':id')
  @RequirePermissions('users.read')
  @ApiOperation({ summary: 'Get user by ObjectId' })
  async findOne(@Param('id', ParseObjectIdPipe) id: string) {
    return successResponse(await this.usersService.findById(id), 'User retrieved successfully');
  }

  @Post()
  @RequirePermissions('users.create')
  @ApiOperation({ summary: 'Create a new user' })
  async create(@Body() dto: CreateUserDto) {
    return successResponse(await this.usersService.create(dto), 'User created successfully');
  }

  @Patch(':id')
  @RequirePermissions('users.update')
  @ApiOperation({ summary: 'Update user fields' })
  async update(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdateUserDto) {
    return successResponse(
      await this.usersService.updateUser(id, dto),
      'User updated successfully',
    );
  }

  @Patch(':id/activate')
  @RequirePermissions('users.update')
  @ApiOperation({ summary: 'Activate user account' })
  async activate(@Param('id', ParseObjectIdPipe) id: string) {
    return successResponse(
      await this.usersService.setActiveStatus(id, true),
      'User activated successfully',
    );
  }

  @Patch(':id/deactivate')
  @RequirePermissions('users.update')
  @ApiOperation({ summary: 'Deactivate user account' })
  async deactivate(@Param('id', ParseObjectIdPipe) id: string) {
    return successResponse(
      await this.usersService.setActiveStatus(id, false),
      'User deactivated successfully',
    );
  }

  @Patch(':id/roles')
  @RequirePermissions('roles.manage')
  @ApiOperation({ summary: 'Assign roles to a user' })
  async assignRoles(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: AssignRolesDto) {
    return successResponse(
      await this.usersService.assignRoles(id, dto.roleIds),
      'Roles assigned successfully',
    );
  }

  @Delete(':id')
  @RequirePermissions('users.delete')
  @ApiOperation({ summary: 'Soft-delete a user' })
  async remove(@Param('id', ParseObjectIdPipe) id: string) {
    return successResponse(await this.usersService.softDelete(id), 'User deleted successfully');
  }
}
