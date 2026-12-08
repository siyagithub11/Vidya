import { Module } from '@nestjs/common';
import { NewYearController } from './new-year.controller';
import { NewYearService } from './new-year.service';

@Module({ controllers: [NewYearController], providers: [NewYearService] })
export class NewYearModule {}
