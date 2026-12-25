import { Module } from '@nestjs/common';
import { SwapDecisionsService } from './swap-decisions.service';
import { SwapsController } from './swaps.controller';
import { SwapNotices } from './swaps.notices';
import { SwapsService } from './swaps.service';

@Module({
  controllers: [SwapsController],
  providers: [SwapsService, SwapDecisionsService, SwapNotices],
})
export class SwapsModule {}
