import { Module } from '@nestjs/common';
import { AttendanceModule } from '../attendance/attendance.module';
import { StudentsController } from './students.controller';
import { StudentsService } from './students.service';
import { RecordsController } from './records.controller';
import { RecordsService } from './records.service';

@Module({ imports: [AttendanceModule], controllers: [StudentsController, RecordsController], providers: [StudentsService, RecordsService], exports: [StudentsService] })
export class StudentsModule {}
