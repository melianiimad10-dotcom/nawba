import {
  canManageHR,
  recordSchema,
  deadline,
  workflows,
  kinds,
  type HRInput,
} from "@nawba/shared";
const item: HRInput = {
  kind: "contract",
  employeeId: "e529c8ad-c911-434b-8a42-c351142ad43c",
  title: "CDD",
  detail: "Reference",
  stage: "signed",
  start: "2026-01-01",
  due: "2026-02-01",
  archived: false,
  notes: "",
  steps: [],
};
describe("HR workflows", () => {
  it.each(kinds)("accepts the stages for %s", (kind) => {
    for (const stage of workflows[kind])
      expect(
        recordSchema.safeParse({
          ...item,
          kind,
          stage,
          employeeId: kind === "hiring" ? null : item.employeeId,
        }).success,
      ).toBe(true);
  });
  it.each([
    { employeeId: null },
    { stage: "hired" },
    { due: "2026-02-30" },
    { due: "2025-12-31" },
    { revision: 3 },
    { organizationId: "other" },
    { archived: true },
    {
      kind: "onboarding",
      stage: "done",
      steps: [{ text: "Badge", done: false }],
    },
  ])("blocks invalid changes %j", (patch) => {
    expect(recordSchema.safeParse({ ...item, ...patch }).success).toBe(false);
  });
  it("limits HR files to authorized roles", () => {
    expect(
      canManageHR({ roles: ["employee", "accountant", "branch_manager"] }),
    ).toBe(false);
    expect(canManageHR({ roles: ["hr_manager"] })).toBe(true);
  });
  it("groups open deadlines by local calendar day", () => {
    expect(
      ["2026-01-01", "2026-01-02", "2026-02-01", "2026-02-02"].map((d) =>
        deadline(item, d),
      ),
    ).toEqual(["later", "soon", "soon", "late"]);
    expect(deadline({ ...item, stage: "ended" }, "2026-02-02")).toBe("none");
  });
});
