import { Controller, Get, Param, Query } from '@nestjs/common';
import { CurrentUser, Roles, type AuthUser } from '../common/decorators';
import { MyClassService } from './my-class.service';

// Class teachers (the owner may open it too; it lists only classes where they are class teacher).
@Roles('TEACHER')
@Controller('my-class')
export class MyClassController {
  constructor(private my: MyClassService) {}
  @Get() list(@CurrentUser() me: AuthUser) { return this.my.list(me); }
  @Get('students/:id') student(@CurrentUser() me: AuthUser, @Param('id') id: string, @Query('month') month?: string) { return this.my.student(me, id, month); }
}
