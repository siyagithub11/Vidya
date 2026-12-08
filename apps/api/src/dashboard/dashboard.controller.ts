import { Controller, Get } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../common/decorators';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
export class DashboardController {
  constructor(private svc: DashboardService) {}

  // Every role; the service leaves out what a role may not see.
  @Get()
  get(@CurrentUser() me: AuthUser) {
    return this.svc.get(me);
  }
}
