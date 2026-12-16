import { applyDecorators, Controller, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from './jwt-auth.guard';
import { RolesGuard } from './roles.guard';

/**
 * Declares a controller whose routes all require a valid JWT and a role check.
 *
 * Equivalent to `@Controller(path)` + `@UseGuards(JwtAuthGuard, RolesGuard)`.
 * RolesGuard denies any route without a `@Roles(...)` policy, so every handler
 * (or the class) must still declare which roles it accepts.
 */
export function ProtectedController(path?: string) {
  return applyDecorators(
    path === undefined ? Controller() : Controller(path),
    UseGuards(JwtAuthGuard, RolesGuard),
  );
}
