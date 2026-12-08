import { Module } from '@nestjs/common';
import { SiteAdminController, SitePublicController } from './site.controller';
import { SiteService } from './site.service';

@Module({ controllers: [SiteAdminController, SitePublicController], providers: [SiteService] })
export class SiteModule {}
