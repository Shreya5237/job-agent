export type ApplicationStatus =
  | 'discovered'
  | 'matched'
  | 'prepared'
  | 'awaiting_approval'
  | 'approved'
  | 'submitted'
  | 'under_review'
  | 'interview'
  | 'rejected'
  | 'offered'
  | 'failed'
  | 'manual_handoff'
  | 'withdrawn';

const ALLOWED_TRANSITIONS: Record<ApplicationStatus, readonly ApplicationStatus[]> = {
  discovered: ['matched', 'withdrawn'],
  matched: ['prepared', 'withdrawn'],
  prepared: ['awaiting_approval', 'approved', 'manual_handoff', 'withdrawn'],
  awaiting_approval: ['approved', 'manual_handoff', 'submitted', 'rejected', 'withdrawn'],
  approved: ['submitted', 'failed', 'manual_handoff', 'withdrawn'],
  submitted: ['under_review', 'interview', 'rejected', 'offered', 'withdrawn'],
  under_review: ['interview', 'rejected', 'offered', 'withdrawn'],
  interview: ['rejected', 'offered', 'withdrawn'],
  rejected: [],
  offered: ['withdrawn'],
  failed: ['awaiting_approval', 'manual_handoff', 'withdrawn'],
  manual_handoff: ['submitted', 'withdrawn'],
  withdrawn: [],
};

export function canTransitionApplicationStatus(
  from: ApplicationStatus,
  to: ApplicationStatus
): boolean {
  if (from === to) return true;
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}
