// Public surface of the auth helpers used by feature controllers.
// Files inside common/auth import each other directly, never this barrel,
// to avoid circular imports.
export type { AuthUser } from './auth-user';
export { CurrentUser } from './current-user.decorator';
export { ProtectedController } from './protected-controller.decorator';
export {
  ADMIN_ROLES,
  ALL_ROLES,
  MANAGER_ROLES,
  REQUESTER_ROLES,
  STAFF_ROLES,
} from './role-groups';
export { Roles } from './roles.decorator';
