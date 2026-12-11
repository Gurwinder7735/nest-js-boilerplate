import { Injectable } from '@nestjs/common';
import { DatabaseService } from '@/database/database.service';

@Injectable()
export class PermissionsService {
  constructor(private readonly db: DatabaseService) {}

  async findAll(moduleName?: string) {
    return this.db.permission.findMany({
      where: moduleName ? { module: moduleName } : undefined,
      orderBy: [{ module: 'asc' }, { key: 'asc' }],
    });
  }
}
