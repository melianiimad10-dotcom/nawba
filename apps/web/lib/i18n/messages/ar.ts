import { arCore } from './ar.core';
import { arOperations } from './ar.operations';
import { arOrganization } from './ar.organization';
import { arSelf } from './ar.self';

/** Arabic strings — source of truth for the Messages type. */
export const ar = {
  ...arCore,
  ...arOrganization,
  ...arSelf,
  ...arOperations,
};

export type Messages = typeof ar;
