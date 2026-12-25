import {
  ConflictException,
  Get,
  Post,
  NotFoundException,
  Header,
} from "@nestjs/common";
import { hrRoles, recordSchema, type HRInput } from "@nawba/shared";
import {
  CurrentUser,
  ProtectedController,
  Roles,
  type AuthUser,
} from "../common/auth";
import { UuidParam, ValidBody } from "../common/pipes/request-params";
import { FileViewRecorder } from "../file-views/file-view-recorder.service";
import { PrismaService } from "../prisma/prisma.service";
import { auditActor } from "../audit/audit.service";

@ProtectedController("hr")
@Roles(...hrRoles)
export class HRController {
  constructor(
    private readonly db: PrismaService,
    private readonly fileViews: FileViewRecorder,
  ) {}
  @Get()
  @Header("Cache-Control", "private, no-store")
  async list(@CurrentUser() { organizationId }: AuthUser) {
    const [people, rows] = await this.db.$transaction([
      this.db.employee.findMany({
        where: { organizationId },
        orderBy: { fullName: "asc" },
        select: {
          id: true,
          fullName: true,
          employeeNumber: true,
          branch: { select: { name: true } },
          department: { select: { name: true } },
          startDate: true,
          jobTitle: true,
        },
      }),
      this.db.hrRecord.findMany({
        where: { organizationId },
        orderBy: [{ due: "asc" }, { updatedAt: "desc" }],
      }),
    ]);
    return {
      people,
      records: rows.map(
        ({ organizationId: _, updatedAt: __, start, due, ...r }) => ({
          ...r,
          start: start.toISOString().slice(0, 10),
          due: due?.toISOString().slice(0, 10) ?? null,
        }),
      ),
    };
  }
  @Get(":id/history")
  @Header("Cache-Control", "private, no-store")
  async history(
    @CurrentUser() user: AuthUser,
    @UuidParam() entityId: string,
  ) {
    const { organizationId } = user;
    const record = await this.db.hrRecord.findFirst({
      where: { id: entityId, organizationId },
      select: { employeeId: true },
    });
    if (!record) return [];
    // A hiring record concerns a candidate, who has no employee file yet.
    const { employeeId } = record;
    if (employeeId)
      await this.fileViews.record(
        { organizationId, employeeId, section: "hr" },
        user,
      );
    return this.db.auditLog.findMany({
      where: {
        organizationId,
        entityType: "hr_record",
        entityId,
      },
      orderBy: { createdAt: "desc" },
      select: {
        actor: { select: { fullName: true } },
        createdAt: true,
        after: true,
      },
    });
  }
  @Post()
  save(@CurrentUser() user: AuthUser, @ValidBody(recordSchema) input: HRInput) {
    const { organizationId } = user;
    const { id, revision, start, due, ...rest } = input;
    return this.db.$transaction(async (tx) => {
      if (
        rest.employeeId &&
        !(await tx.employee.findFirst({
          where: { organizationId, id: rest.employeeId },
          select: { id: true },
        }))
      )
        throw new NotFoundException();
      const data = {
        ...rest,
        start: new Date(start),
        due: due ? new Date(due) : null,
      };
      if (id) {
        const result = await tx.hrRecord.updateMany({
          where: {
            id,
            organizationId,
            revision,
            kind: rest.kind,
            employeeId: rest.employeeId,
          },
          data: { ...data, revision: { increment: 1 } },
        });
        if (!result.count) throw new ConflictException();
      }
      const entityId =
        id ??
        (await tx.hrRecord.create({ data: { ...data, organizationId } })).id;
      const after = {
        stage: rest.stage,
        archived: rest.archived,
        revision: (revision ?? 0) + 1,
      };
      await tx.auditLog.create({
        data: {
          organizationId,
          ...auditActor(user),
          entityType: "hr_record",
          entityId,
          action: id ? "hr.update" : "hr.create",
          after,
        },
      });
      return { id: entityId, ...after };
    });
  }
}
