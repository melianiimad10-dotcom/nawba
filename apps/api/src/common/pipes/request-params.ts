import { Body, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import type { ZodSchema } from 'zod';
import { ZodValidationPipe } from './zod-validation.pipe';

// Use Nest parameter decorators so guards still run before parsing.
// The schema output (including coercions and defaults) reaches the service.
export const ValidBody = (schema: ZodSchema) =>
  Body(new ZodValidationPipe(schema));
export const ValidQuery = (schema: ZodSchema) =>
  Query(new ZodValidationPipe(schema));

// Scope checks belong to the service even when the route ID is well formed.
export const UuidParam = (name = 'id') => Param(name, new ParseUUIDPipe());
