import { Module } from '@nestjs/common';
import { AttendanceModule } from '../attendance/attendance.module';
import { MyClassController } from './my-class.controller';
import { MyClassService } from './my-class.service';

@Module({ imports: [AttendanceModule], controllers: [MyClassController], providers: [MyClassService] })
export class MyClassModule {}
