import { Module } from '@nestjs/common';
import { FeesController } from './fees.controller';
import { FeesService } from './fees.service';
import { PaymentsService } from './payments.service';

@Module({ controllers: [FeesController], providers: [FeesService, PaymentsService], exports: [FeesService, PaymentsService] })
export class FeesModule {}
