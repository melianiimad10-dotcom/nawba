import { Get, HttpCode, Post } from '@nestjs/common';
import {
  witnessConsistencyQuerySchema,
  witnessInclusionQuerySchema,
  witnessReportSchema,
  witnessRootQuerySchema,
  type WitnessConsistencyQuery,
  type WitnessInclusionQuery,
  type WitnessReport,
  type WitnessRootQuery,
} from '@nawba/shared';
import {
  ALL_ROLES,
  CurrentUser,
  ProtectedController,
  Roles,
  type AuthUser,
} from '../common/auth';
import { ValidBody, ValidQuery } from '../common/pipes/request-params';
import { WitnessService } from './witness.service';

/** Open to every member: the answers hold hashes and a number of entries. */
@ProtectedController('witness')
@Roles(...ALL_ROLES)
export class WitnessController {
  constructor(private readonly witness: WitnessService) {}

  /** Signed current state. GET /api/witness/head */
  @Get('head')
  head(@CurrentUser() user: AuthUser) {
    return this.witness.head(user);
  }

  /** Signed state of the first entries. GET /api/witness/root?size= */
  @Get('root')
  root(
    @ValidQuery(witnessRootQuerySchema) query: WitnessRootQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.witness.root(user, query.size);
  }

  /** Proof between two sizes. GET /api/witness/consistency?from=&to= */
  @Get('consistency')
  consistency(
    @ValidQuery(witnessConsistencyQuerySchema) query: WitnessConsistencyQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.witness.consistency(user, query);
  }

  /** Proof for one own entry. GET /api/witness/inclusion?seq=&size= */
  @Get('inclusion')
  inclusion(
    @ValidQuery(witnessInclusionQuerySchema) query: WitnessInclusionQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.witness.inclusion(user, query);
  }

  /** Number of recent witnesses. GET /api/witness/status */
  @Get('status')
  status(@CurrentUser() user: AuthUser) {
    return this.witness.status(user);
  }

  /** Count this phone, or report a contradiction. POST /api/witness/report */
  @Post('report')
  @HttpCode(200)
  async report(
    @ValidBody(witnessReportSchema) report: WitnessReport,
    @CurrentUser() user: AuthUser,
  ) {
    await this.witness.report(user, report);
    return { received: true };
  }
}
