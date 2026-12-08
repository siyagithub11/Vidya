import { BadRequestException, Controller, Get, Param, Res } from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser, Roles, type AuthUser } from '../common/decorators';
import { BackupService, PARTS, type Part } from './backup.service';

const stamp = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

// Owner only: the whole school's data leaves Vidya here.
@Roles('OWNER')
@Controller('backup')
export class BackupController {
  constructor(private backup: BackupService) {}

  @Get('full.json')
  async full(@CurrentUser() me: AuthUser, @Res() res: Response) {
    const data = await this.backup.full(me);
    res.setHeader('Content-Disposition', `attachment; filename="vidya-backup-${stamp()}.json"`);
    res.json(data);
  }

  @Get(':part.csv')
  async part(@CurrentUser() me: AuthUser, @Param('part') part: string, @Res() res: Response) {
    if (!(PARTS as readonly string[]).includes(part)) throw new BadRequestException('Pick what to download');
    const text = await this.backup.part(me, part as Part);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="vidya-${part}-${stamp()}.csv"`);
    res.send(text);
  }
}
