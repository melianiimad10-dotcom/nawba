import type { Messages } from './ar';
import { frCore } from './fr.core';
import { frOperations } from './fr.operations';
import { frOrganization } from './fr.organization';
import { frSelf } from './fr.self';

export const fr: Messages = {
  ...frCore,
  ...frOrganization,
  ...frSelf,
  ...frOperations,
};
