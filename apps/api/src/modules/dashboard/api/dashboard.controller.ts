import { pageResult, pageWindow } from '../../../core/pagination';
import { Controller, Get, Param, Post, Query } from '@nestjs/common';
import { DomainError } from '../../../core/errors';
import { CheckPolicies } from '../../../core/policies';
import { DashboardService } from '../application/dashboard.service';

/** Clé d'alerte `CODE:référence` (ex. `STOCK_LOW:<uuid>`, `EGGS_EXPIRING:2026-12-12`). */
function alertKey(id: string): string {
  if (!/^[A-Z_]{2,40}:[A-Za-z0-9-]{1,64}$/.test(id)) throw new DomainError(422, 'VALIDATION_FAILED', 'Alerte inconnue');
  return id;
}

@Controller()
export class DashboardController {
  constructor(private readonly svc: DashboardService) {}

  @CheckPolicies('read', 'Report')
  @Get('today')
  today(@Query('from') from?: string) {
    return this.svc.today(from);
  }

  @CheckPolicies('read', 'Report')
  @Get('alerts')
  alerts() {
    return this.svc.alerts();
  }

  @CheckPolicies('update', 'Alert')
  @Post('alerts/:id/done')
  done(@Param('id') id: string) {
    return this.svc.setAlert(alertKey(id), 'DONE');
  }

  @CheckPolicies('update', 'Alert')
  @Post('alerts/:id/snooze')
  snooze(@Param('id') id: string) {
    return this.svc.setAlert(alertKey(id), 'SNOOZED');
  }

  @CheckPolicies('read', 'Report')
  @Get('activity')
  activity(@Query('memberId') memberId?: string, @Query('limit') limit?: string, @Query('kind') kind?: string, @Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    const window = pageWindow(page, pageSize);
    return pageResult(this.svc.activity(memberId, limit, kind === 'alerts', window), window);
  }

  @CheckPolicies('read', 'Report')
  @Get('history/:type/:id')
  history(@Param('type') type: string, @Param('id') id: string) {
    return this.svc.history(type, id);
  }

  @CheckPolicies('read', 'Report')
  @Get('reports/overview')
  overview(@Query('from') from?: string, @Query('to') to?: string) {
    return this.svc.overview(from, to);
  }
}
