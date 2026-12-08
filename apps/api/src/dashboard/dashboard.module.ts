import { Module } from '@nestjs/common';
import { FeesModule } from '../fees/fees.module';
import { AttendanceModule } from '../attendance/attendance.module';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({ imports: [FeesModule, AttendanceModule], controllers: [DashboardController], providers: [DashboardService] })
export class DashboardModule {}
