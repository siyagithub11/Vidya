import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { PrismaModule } from './prisma/prisma.module';
import { AuthGuard } from './common/auth.guard';
import { RolesGuard } from './common/roles.guard';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { SchoolModule } from './school/school.module';
import { StaffModule } from './staff/staff.module';
import { SetupModule } from './setup/setup.module';
import { StudentsModule } from './students/students.module';
import { FeesModule } from './fees/fees.module';
import { AdmissionsModule } from './admissions/admissions.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { AttendanceModule } from './attendance/attendance.module';
import { ReportsModule } from './reports/reports.module';
import { ParentModule } from './parent/parent.module';
import { NewYearModule } from './new-year/new-year.module';
import { MyClassModule } from './my-class/my-class.module';
import { BackupModule } from './backup/backup.module';
import { SiteModule } from './site/site.module';
import { HealthController } from './health/health.controller';

@Module({
  imports: [
    JwtModule.register({
      global: true,
      secret: process.env.JWT_SECRET,
      signOptions: { expiresIn: '12h' },
    }),
    PrismaModule,
    AuditModule,
    AuthModule,
    SchoolModule,
    StaffModule,
    SetupModule,
    StudentsModule,
    FeesModule,
    AdmissionsModule,
    DashboardModule,
    AttendanceModule,
    ReportsModule,
    ParentModule,
    NewYearModule,
    MyClassModule,
    BackupModule,
    SiteModule,
  ],
  controllers: [HealthController],
  providers: [
    // Every route needs a logged-in user unless marked @Public().
    { provide: APP_GUARD, useClass: AuthGuard },
    // @Roles(...) on a route limits it to those roles.
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
