import {HRController} from './hr/hr.controller';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AlertsModule } from './alerts/alerts.module';
import { AttendanceModule } from './attendance/attendance.module';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { BranchesModule } from './branches/branches.module';
import { CamerasModule } from './cameras/cameras.module';
import { CorrectionsModule } from './corrections/corrections.module';
import { DepartmentsModule } from './departments/departments.module';
import { EmployeesModule } from './employees/employees.module';
import { FileViewsModule } from './file-views/file-views.module';
import { HealthModule } from './health/health.module';
import { HolidaysModule } from './holidays/holidays.module';
import { LeaveModule } from './leave/leave.module';
import { LedgerModule } from './ledger/ledger.module';
import { MyDataModule } from './my-data/my-data.module';
import { NotificationsModule } from './notifications/notifications.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { OvertimeModule } from './overtime/overtime.module';
import { PayrollModule } from './payroll/payroll.controller';
import { PrismaModule } from './prisma/prisma.module';
import { QrModule } from './qr/qr.module';
import { ReportsModule } from './reports/reports.module';
import { RollCallModule } from './roll-call/roll-call.module';
import { SelfServiceModule } from './self-service/self-service.module';
import { ShiftsModule } from './shifts/shifts.module';
import { StaffingModule } from './staffing/staffing.module';
import { SwapsModule } from './swaps/swaps.module';
import { SystemModule } from './system/system.module';
import { UsersModule } from './users/users.module';
import { WitnessModule } from './witness/witness.module';

@Module({
  controllers: [HRController],
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuditModule,
    NotificationsModule,
    HealthModule,
    AuthModule,
    AlertsModule,
    AttendanceModule,
    CamerasModule,
    CorrectionsModule,
    HolidaysModule,
    LeaveModule,
    LedgerModule,
    MyDataModule,
    OvertimeModule,
    PayrollModule,
    SelfServiceModule,
    ShiftsModule,
    ReportsModule,
    RollCallModule,
    QrModule,
    OrganizationsModule,
    BranchesModule,
    DepartmentsModule,
    EmployeesModule,
    FileViewsModule,
    UsersModule,
    StaffingModule,
    SwapsModule,
    SystemModule,
    WitnessModule,
  ],
})
export class AppModule {}
