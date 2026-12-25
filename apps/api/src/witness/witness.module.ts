import { Module } from '@nestjs/common';
import { LedgerModule } from '../ledger/ledger.module';
import { WitnessTreesService } from './witness-trees.service';
import { WitnessController } from './witness.controller';
import { WitnessService } from './witness.service';

/** Lets every phone check that the attendance register only grows. */
@Module({
  imports: [LedgerModule],
  controllers: [WitnessController],
  providers: [WitnessService, WitnessTreesService],
})
export class WitnessModule {}
