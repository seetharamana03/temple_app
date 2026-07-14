export type UserRole = 'volunteer' | 'lead' | 'coordinator';

export type TeamStatus = 'calm' | 'busy' | 'veryBusy' | 'critical' | 'closed';

export type VolunteerStatus =
  | 'available'
  | 'busy'
  | 'helping'
  | 'onBreak'
  | 'offline';

export type HelpRequestUrgency = 'normal' | 'high' | 'emergency';

export type HelpRequestStatus = 'open' | 'fulfilled' | 'cancelled';

export type AnnouncementScope = 'event' | 'team';

export type InviteStatus = 'pending' | 'sent' | 'accepted';

export interface EventDoc {
  id: string;
  name: string;
  code: string;
  createdAt: number;
  updatedAt: number;
}

export interface Team {
  id: string;
  eventId: string;
  name: string;
  status: TeamStatus;
  neededVolunteers: number;
  capacity: number;
  location?: string;
  leadIds: string[];
  active: boolean;
  updatedAt: number;
}

export interface Volunteer {
  id: string;
  eventId: string;
  displayName: string;
  email: string;
  role: UserRole;
  status: VolunteerStatus;
  teamIds: string[];
  authUid?: string;
  inviteCode: string;
  inviteStatus: InviteStatus;
  invitedBy?: string;
  invitedAt?: number;
  acceptedAt?: number;
  helpingTeamId?: string;
  checkedInAt: number;
  updatedAt: number;
}

export interface HelpRequest {
  id: string;
  eventId: string;
  teamId: string;
  teamName: string;
  neededCount: number;
  urgency: HelpRequestUrgency;
  message: string;
  status: HelpRequestStatus;
  acceptedVolunteerIds: string[];
  createdBy: string;
  createdAt: number;
  closedAt?: number;
}

export interface Announcement {
  id: string;
  eventId: string;
  teamId?: string;
  scope: AnnouncementScope;
  message: string;
  createdBy: string;
  createdAt: number;
}

export interface EventAnalytics {
  activeHelpRequests: number;
  fulfilledHelpRequests: number;
  averageVolunteersPerTeam: number;
  availableVolunteers: number;
  overloadedTeams: number;
}

export interface VolunteerFlowData {
  event: EventDoc | null;
  teams: Team[];
  volunteers: Volunteer[];
  helpRequests: HelpRequest[];
  announcements: Announcement[];
  analytics: EventAnalytics;
}
