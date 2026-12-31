import type { LucideIcon } from '@/components/icons';
import {
  BarChart3,
  Bell,
  Building2,
  CalendarCheck2,
  CalendarDays,
  Cctv,
  ClipboardList,
  ArrowLeftRight,
  BookOpen,
  CalendarHeart,
  Download,
  Eye,
  Box,
  ListChecks,
  UserCheck,
  UserMinus,
  FileSearch,
  ScrollText,
  KeyRound,
  LayoutDashboard,
  Monitor,
  QrCode,
  Scale,
  ScanLine,
  Server,
  ShieldAlert,
  Smartphone,
  ShieldCheck,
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
  ledger: ShieldCheck,
  cameras: Cctv,
  control: Monitor,
  cameraRegister: Eye,
  security: KeyRound,
  fairness: Scale,
  holidays: CalendarHeart,
  staffing: UserMinus,
  myData: Download,
  guide: BookOpen,
  rollCall: UserCheck,
  wall: Box,
  start: ListChecks,
  witness: Smartphone,
  alerts: ShieldAlert,
  swaps: ArrowLeftRight,
  fileViews: FileSearch,
  notifications: Bell,
  audit: ScrollText,
  system: Server,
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
