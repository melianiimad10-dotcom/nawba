import {HRController} from './hr/hr.controller';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AttendanceModule } from './attendance/attendance.module';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { BranchesModule } from './branches/branches.module';
import { CorrectionsModule } from './corrections/corrections.module';
import { DepartmentsModule } from './departments/departments.module';
import { EmployeesModule } from './employees/employees.module';
import { HealthModule } from './health/health.module';
import { LeaveModule } from './leave/leave.module';
import { NotificationsModule } from './notifications/notifications.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { OvertimeModule } from './overtime/overtime.module';
import { PayrollModule } from './payroll/payroll.controller';
import { PrismaModule } from './prisma/prisma.module';
import { QrModule } from './qr/qr.module';
import { ReportsModule } from './reports/reports.module';
import { SelfServiceModule } from './self-service/self-service.module';
import { ShiftsModule } from './shifts/shifts.module';
import { UsersModule } from './users/users.module';

@Module({
  controllers: [HRController],
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuditModule,
    NotificationsModule,
    HealthModule,
    AuthModule,
    AttendanceModule,
    CorrectionsModule,
    LeaveModule,
    OvertimeModule,
    PayrollModule,
    SelfServiceModule,
    ShiftsModule,
    ReportsModule,
    QrModule,
    OrganizationsModule,
    BranchesModule,
    DepartmentsModule,
    EmployeesModule,
    UsersModule,
  ],
})
export class AppModule {}
