import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { ZodValidationPipe } from './zod-validation.pipe';

describe('ZodValidationPipe', () => {
  const pipe = new ZodValidationPipe(
    z.object({ name: z.string().min(2) }),
  );

  it('returns parsed data for valid input', () => {
    expect(pipe.transform({ name: 'Acme' })).toEqual({ name: 'Acme' });
  });

  it('throws a BadRequestException for invalid input', () => {
    expect(() => pipe.transform({ name: 'A' })).toThrow(BadRequestException);
  });
});
