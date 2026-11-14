import type { LucideIcon } from '@/components/icons';
import {
  BarChart3,
  Building2,
  CalendarCheck2,
  CalendarDays,
  ClipboardList,
  LayoutDashboard,
  QrCode,
  ScanLine,
  UserCog,
  UserRound,
  Users,
} from '@/components/icons';
import type { NavIconKey } from '@/lib/navigation';

const ICONS: Record<NavIconKey, LucideIcon> = {
  dashboard: LayoutDashboard,
  me: UserRound,
  requests: ClipboardList,
  reports: BarChart3,
  attendance: CalendarCheck2,
  shifts: CalendarDays,
  qr: QrCode,
  scan: ScanLine,
  employees: Users,
  branches: Building2,
  users: UserCog,
};

export function NavIcon({
  name,
  size = 18,
}: {
  name: NavIconKey;
  size?: number;
}) {
  const Icon = ICONS[name];

  return <Icon size={size} strokeWidth={1.9} aria-hidden="true" />;
}
