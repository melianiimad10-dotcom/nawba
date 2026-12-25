import { Module } from '@nestjs/common';
import { LedgerSigner } from '../ledger/ledger.signer';
import { MyDataController } from './my-data.controller';
import { MyDataService } from './my-data.service';

/** The copy an employee downloads of their own data. */
@Module({
  controllers: [MyDataController],
  // The signer derives its key from the configuration: receipts are the same.
  providers: [MyDataService, LedgerSigner],
})
export class MyDataModule {}
