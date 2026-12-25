import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { FileViewsModule } from '../file-views/file-views.module';
import { EmployeesController } from './employees.controller';
import { EmployeesService } from './employees.service';

@Module({
  imports: [AuditModule, FileViewsModule],
  controllers: [EmployeesController],
  providers: [EmployeesService],
})
export class EmployeesModule {}
