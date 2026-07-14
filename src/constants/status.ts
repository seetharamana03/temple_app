import type {
  HelpRequestUrgency,
  TeamStatus,
  UserRole,
  VolunteerStatus,
} from '../types/domain';

export const teamStatusMeta: Record<
  TeamStatus,
  { label: string; color: string; backgroundColor: string; description: string }
> = {
  calm: {
    label: 'Calm',
    color: '#137A3A',
    backgroundColor: '#E7F8ED',
    description: 'Plenty of capacity',
  },
  busy: {
    label: 'Busy',
    color: '#946200',
    backgroundColor: '#FFF4D6',
    description: 'Moderate workload',
  },
  veryBusy: {
    label: 'Very Busy',
    color: '#B45309',
    backgroundColor: '#FFEDD5',
    description: 'Team is getting overwhelmed',
  },
  critical: {
    label: 'Critical',
    color: '#B91C1C',
    backgroundColor: '#FEE2E2',
    description: 'Immediate help required',
  },
  closed: {
    label: 'Closed',
    color: '#374151',
    backgroundColor: '#E5E7EB',
    description: 'Team is not operating',
  },
};

export const volunteerStatusMeta: Record<
  VolunteerStatus,
  { label: string; color: string; backgroundColor: string }
> = {
  available: {
    label: 'Available',
    color: '#137A3A',
    backgroundColor: '#E7F8ED',
  },
  busy: {
    label: 'Busy',
    color: '#946200',
    backgroundColor: '#FFF4D6',
  },
  helping: {
    label: 'Helping another team',
    color: '#1D4ED8',
    backgroundColor: '#DBEAFE',
  },
  onBreak: {
    label: 'On Break',
    color: '#4B5563',
    backgroundColor: '#F3F4F6',
  },
  offline: {
    label: 'Offline',
    color: '#111827',
    backgroundColor: '#E5E7EB',
  },
};

export const urgencyMeta: Record<
  HelpRequestUrgency,
  { label: string; color: string; backgroundColor: string }
> = {
  normal: {
    label: 'Normal',
    color: '#1D4ED8',
    backgroundColor: '#DBEAFE',
  },
  high: {
    label: 'High',
    color: '#B45309',
    backgroundColor: '#FFEDD5',
  },
  emergency: {
    label: 'Emergency',
    color: '#B91C1C',
    backgroundColor: '#FEE2E2',
  },
};

export const roleLabels: Record<UserRole, string> = {
  volunteer: 'Volunteer',
  lead: 'Team Lead',
  coordinator: 'Coordinator',
};

export const teamStatusOrder: TeamStatus[] = [
  'calm',
  'busy',
  'veryBusy',
  'critical',
  'closed',
];

export const volunteerQuickStatuses: VolunteerStatus[] = [
  'available',
  'busy',
  'onBreak',
  'helping',
];
