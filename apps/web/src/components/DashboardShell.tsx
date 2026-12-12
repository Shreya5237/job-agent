'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Briefcase,
  CheckSquare,
  FileText,
  Globe,
  LayoutDashboard,
  LogOut,
  Send,
  Sliders,
  UserCheck,
  BarChart3,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/dashboard/profile', label: 'Candidate Profile', icon: UserCheck },
  { href: '/dashboard/resumes', label: 'Resumes & AI Parser', icon: FileText },
  { href: '/dashboard/preferences', label: 'Job Preferences', icon: Sliders },
  { href: '/dashboard/jobs', label: 'Discovered Jobs', icon: Briefcase },
  { href: '/dashboard/matches', label: 'Job Matches', icon: Briefcase },
  { href: '/dashboard/approvals', label: 'Approval Center', icon: CheckSquare },
  { href: '/dashboard/copilot', label: 'Extension & Email Apply', icon: Send },
  { href: '/dashboard/portals', label: 'Portal Connections (16)', icon: Globe },
  { href: '/dashboard/reports', label: 'Analytics & Reports', icon: BarChart3 },
];

const UPCOMING_ITEMS: Array<{
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  phase: string;
}> = [];

export function DashboardShell({
  userEmail,
  children,
}: {
  userEmail: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50">
      <aside className="w-full lg:w-64 bg-slate-950 text-slate-100 flex flex-col border-b lg:border-b-0 lg:border-r border-slate-800">
        <div className="p-5 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-indigo-600 flex items-center justify-center font-bold text-white text-sm">
              JA
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Job Agent</p>
              <p className="text-[11px] text-slate-400">Personal AI Platform</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Active Modules
          </p>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  active
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}

          <div className="pt-4">
            <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Roadmap Modules
            </p>
            {UPCOMING_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="flex items-center justify-between rounded-lg px-3 py-2 text-sm text-slate-500 cursor-not-allowed"
                  title={`Scheduled for ${item.phase}`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-medium text-slate-400 border border-slate-800">
                    {item.phase}
                  </span>
                </div>
              );
            })}
          </div>
        </nav>

        <div className="p-4 border-t border-slate-800">
          <p className="truncate text-xs text-slate-400 mb-2" title={userEmail}>
            {userEmail}
          </p>
          <button
            onClick={handleSignOut}
            className="w-full flex items-center justify-center gap-2 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      <main className="flex-1 min-w-0">
        <div className="max-w-7xl mx-auto p-6 lg:p-8">{children}</div>
      </main>
    </div>
  );
}
