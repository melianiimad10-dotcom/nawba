import type { CameraDto } from '@nawba/shared';
import { ChevronLeft, ChevronRight, Maximize, Minimize } from '@/components/icons';
import { interpolate } from '@/lib/i18n/interpolate';
import { LAYOUTS, type Layout } from './arrangement';
import type { CameraCopy } from './copy';
import type { Wall } from './use-wall';

const LAYOUT_NAMES: Record<Exclude<Layout, 'auto'>, string> = {
  1: '1×1',
  4: '2×2',
  9: '3×3',
};

function BranchFilter({
  cameras,
  wall,
  t,
}: {
  cameras: CameraDto[];
  wall: Wall;
  t: CameraCopy;
}) {
  const branches = new Map(
    cameras.map(({ branchId, branchName }) => [branchId, branchName]),
  );
  if (branches.size < 2) return null;
  return (
    <label className="cam-filter">
      <span className="cam-muted">{t.wall.branch}</span>
      <select
        value={wall.branchId}
        onChange={(event) => wall.chooseBranch(event.target.value)}
      >
        <option value="">{t.wall.allBranches}</option>
        {[...branches].map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

function Pager({ wall, t }: { wall: Wall; t: CameraCopy }) {
  const { page, pages } = wall.arrangement;
  if (pages < 2) return null;
  return (
    <nav className="cam-pager" aria-label={interpolate(t.wall.page, { page, pages })}>
      <button
        type="button"
        className="ops-button cam-icon-button"
        disabled={page === 1}
        aria-label={t.wall.previous}
        onClick={() => wall.setPage(page - 1)}
      >
        <ChevronLeft size={18} aria-hidden="true" />
      </button>
      <span className="ops-number" dir="ltr">
        {page}/{pages}
      </span>
      <button
        type="button"
        className="ops-button cam-icon-button"
        disabled={page === pages}
        aria-label={t.wall.next}
        onClick={() => wall.setPage(page + 1)}
      >
        <ChevronRight size={18} aria-hidden="true" />
      </button>
    </nav>
  );
}

/** Branch filter, grid size, pages and full screen. */
export function WallToolbar({
  cameras,
  wall,
  t,
}: {
  cameras: CameraDto[];
  wall: Wall;
  t: CameraCopy;
}) {
  const { active, supported, toggle } = wall.fullScreen;
  const label = active ? t.wall.exitFullScreen : t.wall.fullScreen;
  const Icon = active ? Minimize : Maximize;
  return (
    <div className="cam-toolbar">
      <BranchFilter cameras={cameras} wall={wall} t={t} />
      <div className="cam-layouts" role="group" aria-label={t.wall.layout}>
        {LAYOUTS.map((layout) => (
          <button
            key={layout}
            type="button"
            aria-pressed={wall.layout === layout}
            onClick={() => wall.chooseLayout(layout)}
          >
            {layout === 'auto' ? (
              t.wall.auto
            ) : (
              <bdi className="ops-number">{LAYOUT_NAMES[layout]}</bdi>
            )}
          </button>
        ))}
      </div>
      <Pager wall={wall} t={t} />
      {supported ? (
        <button
          type="button"
          className="ops-button cam-icon-button"
          onClick={toggle}
          aria-label={label}
          title={label}
        >
          <Icon size={18} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
