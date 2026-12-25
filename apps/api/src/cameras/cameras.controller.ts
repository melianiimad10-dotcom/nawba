import { Get, HttpCode, Patch, Post } from '@nestjs/common';
import {
  cameraAccessQuerySchema,
  createCameraSchema,
  updateCameraSchema,
  watchCameraSchema,
  type CameraAccessQuery,
  type CreateCameraInput,
  type UpdateCameraInput,
  type WatchCameraInput,
} from '@nawba/shared';
import {
  ADMIN_ROLES,
  ALL_ROLES,
  CurrentUser,
  ProtectedController,
  Roles,
  type AuthUser,
} from '../common/auth';
import {
  UuidParam,
  ValidBody,
  ValidQuery,
} from '../common/pipes/request-params';
import { CAMERA_VIEWER_ROLES } from './camera.access';
import { CameraViewsService } from './camera-views.service';
import { CamerasService } from './cameras.service';

@ProtectedController('cameras')
export class CamerasController {
  constructor(
    private readonly cameras: CamerasService,
    private readonly views: CameraViewsService,
  ) {}

  /** List the cameras in the caller's scope. GET /api/cameras */
  @Get()
  @Roles(...CAMERA_VIEWER_ROLES)
  list(@CurrentUser() user: AuthUser) {
    return this.cameras.list(user);
  }

  /** Add a camera to a branch. POST /api/cameras */
  @Post()
  @Roles(...ADMIN_ROLES)
  create(
    @ValidBody(createCameraSchema) input: CreateCameraInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.cameras.create(input, user);
  }

  /** Register of viewings, with names. GET /api/cameras/accesses */
  @Get('accesses')
  @Roles(...CAMERA_VIEWER_ROLES)
  register(
    @ValidQuery(cameraAccessQuerySchema) query: CameraAccessQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.views.register(user, query.page);
  }

  /**
   * Who watched the cameras of the caller's branch, by role. Open to every
   * employee: they can check how the cameras are used.
   * GET /api/cameras/accesses/my-branch
   */
  @Get('accesses/my-branch')
  @Roles(...ALL_ROLES)
  branchRegister(
    @ValidQuery(cameraAccessQuerySchema) query: CameraAccessQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.views.branchRegister(user, query.page);
  }

  /** Confirm a viewing goes on. POST /api/cameras/accesses/:id/keep-alive */
  @Post('accesses/:id/keep-alive')
  @HttpCode(204)
  @Roles(...CAMERA_VIEWER_ROLES)
  keepAlive(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.views.keepAlive(id, user);
  }

  /** End a viewing. POST /api/cameras/accesses/:id/end */
  @Post('accesses/:id/end')
  @HttpCode(204)
  @Roles(...CAMERA_VIEWER_ROLES)
  end(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.views.end(id, user);
  }

  /** Change a camera, or turn it on or off. PATCH /api/cameras/:id */
  @Patch(':id')
  @Roles(...ADMIN_ROLES)
  update(
    @UuidParam() id: string,
    @ValidBody(updateCameraSchema) input: UpdateCameraInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.cameras.update(id, input, user);
  }

  /** Remove a camera, keeping its register. POST /api/cameras/:id/archive */
  @Post(':id/archive')
  @HttpCode(204)
  @Roles(...ADMIN_ROLES)
  archive(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.cameras.archive(id, user);
  }

  /** Record a viewing, then allow it. POST /api/cameras/:id/watch */
  @Post(':id/watch')
  @HttpCode(200)
  @Roles(...CAMERA_VIEWER_ROLES)
  watch(
    @UuidParam() id: string,
    @ValidBody(watchCameraSchema) input: WatchCameraInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.views.watch(id, input, user);
  }

  /** Turn this device into the camera. POST /api/cameras/:id/publish */
  @Post(':id/publish')
  @HttpCode(200)
  @Roles(...ADMIN_ROLES)
  publish(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.cameras.publish(id, user);
  }
}
