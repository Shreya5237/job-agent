import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const supabase = await createClient();
  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      redirect('/dashboard');
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 px-6">
      <div className="max-w-2xl w-full rounded-2xl border border-slate-800 bg-slate-900/80 p-10 text-slate-100 shadow-2xl">
        <span className="inline-flex items-center rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-medium text-indigo-300 ring-1 ring-inset ring-indigo-500/30">
          Phase 1–2 Active · Personal Job Agent
        </span>
        <h1 className="mt-5 text-3xl font-bold tracking-tight text-white">
          Autonomous AI Job Application Agent
        </h1>
        <p className="mt-3 text-slate-300 leading-relaxed">
          Centralized personal platform for structured resume intelligence, verified skill
          profiling, 16-portal job discovery, weighted AI matching, and human-approved
          application workflows.
        </p>

        <div className="mt-8 flex flex-wrap gap-4">
          <Link
            href="/login"
            className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition"
          >
            Sign In
          </Link>
          <Link
            href="/signup"
            className="rounded-lg border border-slate-700 bg-slate-800 px-5 py-2.5 text-sm font-semibold text-slate-100 hover:bg-slate-700 transition"
          >
            Create Account
          </Link>
        </div>
      </div>
    </main>
  );
}
