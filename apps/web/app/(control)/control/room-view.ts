import type { Branch } from '@nawba/shared';
import { countPresence, coverageTone, type ControlSnapshot } from '@/lib/control';
import type { ReplayState, RoomFigures } from '@/lib/replay';

/** A branch with its figures; null while a recorded day is not read yet. */
export interface Site {
  branch: Branch & { latitude?: number | null; longitude?: number | null };
  count: RoomFigures | null;
  tone: ReturnType<typeof coverageTone>;
}

const NOBODY: RoomFigures = { onSite: 0, expected: 0, late: 0, absent: 0 };

function toSites(
  branches: Branch[],
  figures: (branchId: string) => RoomFigures | null,
): Site[] {
  return branches.map((branch) => {
    const count = figures(branch.id);
    return { branch, count, tone: count ? coverageTone(count) : 'idle' };
  });
}

/** Branches as they are now. */
export function liveSites({ branches, day }: ControlSnapshot): Site[] {
  return toSites(branches, (id) =>
    countPresence(day, day.rows.filter(({ branchId }) => branchId === id)),
  );
}

/** Branches as they were at the replayed instant. */
export function replaySites(branches: Branch[], state: ReplayState | null): Site[] {
  return toSites(branches, (id) => (state ? (state.branches.get(id) ?? NOBODY) : null));
}

/** Branches that have a position, in the form the map expects. */
export function toMapSites(sites: Site[]) {
  return sites.flatMap(({ branch, count, tone }) =>
    branch.latitude == null || branch.longitude == null
      ? []
      : [
          {
            id: branch.id,
            name: branch.name,
            latitude: branch.latitude,
            longitude: branch.longitude,
            onSite: count?.onSite ?? 0,
            ratio: count?.expected ? Math.min(1, count.onSite / count.expected) : 0,
            tone,
            state: count ? `${count.onSite}/${count.expected}` : '—',
          },
        ],
  );
}
