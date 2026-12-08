import { Module } from '@nestjs/common';
import { FeesModule } from '../fees/fees.module';
import { AttendanceModule } from '../attendance/attendance.module';
import { ParentController } from './parent.controller';
import { ParentLoginsController } from './parent-logins.controller';
import { ParentGuard } from './parent.guard';
import { ParentLoginsService } from './parent-logins.service';
import { ParentService } from './parent.service';

@Module({ imports: [FeesModule, AttendanceModule], controllers: [ParentController, ParentLoginsController], providers: [ParentService, ParentLoginsService, ParentGuard] })
export class ParentModule {}
