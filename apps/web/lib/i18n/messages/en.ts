import type { Messages } from './ar';
import { enCore } from './en.core';
import { enOperations } from './en.operations';
import { enOrganization } from './en.organization';
import { enSelf } from './en.self';

export const en: Messages = {
  ...enCore,
  ...enOrganization,
  ...enSelf,
  ...enOperations,
};
