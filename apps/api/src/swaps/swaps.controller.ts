import { Get, HttpCode, Post } from '@nestjs/common';
import {
  answerSwapSchema,
  createSwapSchema,
  decideSwapSchema,
  previewSwapSchema,
  swapPeriodSchema,
  type AnswerSwapInput,
  type CreateSwapInput,
  type DecideSwapInput,
  type PreviewSwapInput,
  type SwapPeriodQuery,
} from '@nawba/shared';
import {
  ALL_ROLES,
  CurrentUser,
  MANAGER_ROLES,
  ProtectedController,
  Roles,
  type AuthUser,
} from '../common/auth';
import { UuidParam, ValidBody, ValidQuery } from '../common/pipes/request-params';
import { SwapDecisionsService } from './swap-decisions.service';
import { SwapsService } from './swaps.service';

/** Asking and answering need a linked, active employee: the service checks it. */
@ProtectedController('swaps')
export class SwapsController {
  constructor(
    private readonly swaps: SwapsService,
    private readonly decisions: SwapDecisionsService,
  ) {}

  /** The caller's swaps, plus those a manager has to decide. GET /api/swaps */
  @Get()
  @Roles(...ALL_ROLES)
  list(@CurrentUser() user: AuthUser) {
    return this.swaps.list(user);
  }

  /** Names and shift names in the caller's branch. GET /api/swaps/colleagues */
  @Get('colleagues')
  @Roles(...ALL_ROLES)
  colleagues(
    @ValidQuery(swapPeriodSchema) period: SwapPeriodQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.swaps.colleagues(period, user);
  }

  /** Before, after and problems, without writing. POST /api/swaps/preview */
  @Post('preview')
  @HttpCode(200)
  @Roles(...ALL_ROLES)
  preview(
    @ValidBody(previewSwapSchema) input: PreviewSwapInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.swaps.preview(input, user);
  }

  /** Ask a colleague. POST /api/swaps */
  @Post()
  @Roles(...ALL_ROLES)
  create(
    @ValidBody(createSwapSchema) input: CreateSwapInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.swaps.create(input, user);
  }

  /** The colleague accepts or declines. POST /api/swaps/:id/answer */
  @Post(':id/answer')
  @HttpCode(200)
  @Roles(...ALL_ROLES)
  answer(
    @UuidParam() id: string,
    @ValidBody(answerSwapSchema) input: AnswerSwapInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.swaps.answer(id, input, user);
  }

  /** The requester withdraws before the decision. POST /api/swaps/:id/cancel */
  @Post(':id/cancel')
  @HttpCode(200)
  @Roles(...ALL_ROLES)
  cancel(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.swaps.cancel(id, user);
  }

  /** A manager who takes no part decides. POST /api/swaps/:id/decision */
  @Post(':id/decision')
  @HttpCode(200)
  @Roles(...MANAGER_ROLES)
  decide(
    @UuidParam() id: string,
    @ValidBody(decideSwapSchema) input: DecideSwapInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.decisions.decide(id, input, user);
  }
}
