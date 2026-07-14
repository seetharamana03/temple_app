import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  createAnnouncement as createFirestoreAnnouncement,
  subscribeAnnouncements,
} from '../services/announcements';
import {
  createEvent,
  getEventById,
  joinEventByCode,
  upsertVolunteerProfile,
} from '../services/events';
import {
  acceptHelpRequest as acceptFirestoreHelpRequest,
  cancelHelpRequest as cancelFirestoreHelpRequest,
  createHelpRequest as createFirestoreHelpRequest,
  subscribeHelpRequests,
} from '../services/helpRequests';
import { buildSampleEvent, seedDemoEvent } from '../services/seed';
import {
  createTeamByName as createFirestoreTeamByName,
  subscribeTeams,
  updateTeamStatus as updateFirestoreTeamStatus,
} from '../services/teams';
import {
  claimVolunteerInvite as claimFirestoreVolunteerInvite,
  createVolunteerInvite as createFirestoreVolunteerInvite,
  moveVolunteerToTeam as moveFirestoreVolunteerToTeam,
  subscribeVolunteers,
  updateVolunteerStatus as updateFirestoreVolunteerStatus,
} from '../services/volunteers';
import { db, isFirebaseConfigured } from '../lib/firebase';
import type {
  Announcement,
  EventAnalytics,
  EventDoc,
  HelpRequest,
  HelpRequestUrgency,
  Team,
  TeamStatus,
  UserRole,
  Volunteer,
  VolunteerFlowData,
  VolunteerStatus,
} from '../types/domain';

const sample = buildSampleEvent();

const initialHelpRequests: HelpRequest[] = [
  {
    id: 'demo-request-kitchen',
    eventId: sample.event.id,
    teamId: sample.teams[0].id,
    teamName: sample.teams[0].name,
    neededCount: 3,
    urgency: 'emergency',
    message: 'Need help serving lunch.',
    status: 'open',
    acceptedVolunteerIds: [],
    createdBy: sample.volunteers[2].id,
    createdAt: Date.now(),
  },
];

interface InviteInput {
  displayName: string;
  email: string;
  role: UserRole;
  teamIds: string[];
}

interface RequestInput {
  team: Team;
  neededCount: number;
  urgency: HelpRequestUrgency;
  message: string;
}

interface AnnouncementInput {
  message: string;
  teamId?: string;
}

interface VolunteerFlowActions {
  createBlankEvent: (name: string) => Promise<void>;
  createDemoEvent: () => Promise<void>;
  joinEvent: (code: string) => Promise<boolean>;
  claimInvite: (email: string, inviteCode: string) => Promise<boolean>;
  createTeam: (name: string) => Promise<void>;
  inviteVolunteer: (input: InviteInput) => Promise<Volunteer | null>;
  updateStatus: (
    status: VolunteerStatus,
    helpingTeamId?: string,
  ) => Promise<void>;
  updateTeamStatus: (
    teamId: string,
    status: TeamStatus,
    neededVolunteers: number,
  ) => Promise<void>;
  createHelpRequest: (input: RequestInput) => Promise<void>;
  acceptHelpRequest: (request: HelpRequest) => Promise<void>;
  cancelHelpRequest: (requestId: string) => Promise<void>;
  moveVolunteerToTeam: (volunteerId: string, teamIds: string[]) => Promise<void>;
  createAnnouncement: (input: AnnouncementInput) => Promise<void>;
}

interface UseVolunteerFlowResult extends VolunteerFlowData {
  currentVolunteer: Volunteer | null;
  loading: boolean;
  error: string | null;
  isDemoMode: boolean;
  actions: VolunteerFlowActions;
}

const calculateAnalytics = (
  teams: Team[],
  volunteers: Volunteer[],
  helpRequests: HelpRequest[],
): EventAnalytics => {
  const activeHelpRequests = helpRequests.filter(
    (request) => request.status === 'open',
  ).length;
  const fulfilledHelpRequests = helpRequests.filter(
    (request) => request.status === 'fulfilled',
  ).length;
  const availableVolunteers = volunteers.filter(
    (volunteer) => volunteer.status === 'available',
  ).length;
  const overloadedTeams = teams.filter(
    (team) => team.status === 'critical' || team.status === 'veryBusy',
  ).length;

  return {
    activeHelpRequests,
    fulfilledHelpRequests,
    averageVolunteersPerTeam:
      teams.length === 0 ? 0 : volunteers.length / Math.max(teams.length, 1),
    availableVolunteers,
    overloadedTeams,
  };
};

const makeInviteCode = () =>
  Math.random().toString(36).slice(2, 8).toUpperCase();

const makeCoordinator = (eventId: string, userId: string): Volunteer => {
  const now = Date.now();

  return {
    id: userId,
    eventId,
    displayName: 'Coordinator',
    email: 'coordinator@example.com',
    role: 'coordinator',
    status: 'available',
    teamIds: [],
    authUid: userId,
    inviteCode: 'COORD1',
    inviteStatus: 'accepted',
    acceptedAt: now,
    checkedInAt: now,
    updatedAt: now,
  };
};

export function useVolunteerFlow(userId: string): UseVolunteerFlowResult {
  const [event, setEvent] = useState<EventDoc | null>(
    isFirebaseConfigured ? null : sample.event,
  );
  const [teams, setTeams] = useState<Team[]>(
    isFirebaseConfigured ? [] : sample.teams,
  );
  const [volunteers, setVolunteers] = useState<Volunteer[]>(
    isFirebaseConfigured ? [] : sample.volunteers,
  );
  const [helpRequests, setHelpRequests] = useState<HelpRequest[]>(
    isFirebaseConfigured ? [] : initialHelpRequests,
  );
  const [announcements, setAnnouncements] = useState<Announcement[]>(
    isFirebaseConfigured ? [] : sample.announcements,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runAction = useCallback(async <T>(action: () => Promise<T>) => {
    setError(null);
    try {
      return await action();
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : 'Something went wrong.',
      );
      return null;
    }
  }, []);

  useEffect(() => {
    if (!db || !event?.id) {
      return;
    }

    setLoading(true);
    const unsubscribes = [
      subscribeTeams(db, event.id, setTeams, (nextError) =>
        setError(nextError.message),
      ),
      subscribeVolunteers(db, event.id, setVolunteers, (nextError) =>
        setError(nextError.message),
      ),
      subscribeHelpRequests(db, event.id, setHelpRequests, (nextError) =>
        setError(nextError.message),
      ),
      subscribeAnnouncements(db, event.id, setAnnouncements, (nextError) =>
        setError(nextError.message),
      ),
    ];
    setLoading(false);

    return () => {
      unsubscribes.forEach((unsubscribe) => unsubscribe());
    };
  }, [event?.id]);

  const currentVolunteer = useMemo(
    () =>
      volunteers.find((volunteer) => volunteer.authUid === userId) ??
      volunteers.find((volunteer) => volunteer.id === userId) ??
      null,
    [userId, volunteers],
  );

  const actions = useMemo<VolunteerFlowActions>(
    () => ({
      createBlankEvent: async (name: string) => {
        await runAction(async () => {
          if (!db) {
            const now = Date.now();
            const nextEvent: EventDoc = {
              id: `local-${now}`,
              name: name.trim() || 'Volunteer Flow Event',
              code: 'LOCAL',
              createdAt: now,
              updatedAt: now,
            };
            setEvent(nextEvent);
            setTeams([]);
            setVolunteers([makeCoordinator(nextEvent.id, userId)]);
            setHelpRequests([]);
            setAnnouncements([]);
            return;
          }

          const nextEvent = await createEvent(db, name);
          await upsertVolunteerProfile(
            db,
            nextEvent.id,
            userId,
            'Coordinator',
            'coordinator',
            [],
          );
          setEvent(nextEvent);
        });
      },
      createDemoEvent: async () => {
        await runAction(async () => {
          if (!db) {
            const nextSample = buildSampleEvent();
            setEvent(nextSample.event);
            setTeams(nextSample.teams);
            setVolunteers(nextSample.volunteers);
            setHelpRequests(initialHelpRequests);
            setAnnouncements(nextSample.announcements);
            return;
          }

          const nextEvent = await seedDemoEvent(db, userId);
          setEvent(nextEvent);
        });
      },
      joinEvent: async (code: string) => {
        const didJoin = await runAction(async () => {
          if (!db) {
            const matched = code.trim().toUpperCase() === sample.event.code;
            if (matched) {
              setEvent(sample.event);
            }
            return matched;
          }

          const nextEvent = await joinEventByCode(db, code);
          if (!nextEvent) {
            return false;
          }

          setEvent(nextEvent);
          return true;
        });

        return Boolean(didJoin);
      },
      claimInvite: async (email: string, inviteCode: string) => {
        const didClaim = await runAction(async () => {
          const normalizedEmail = email.trim().toLowerCase();
          const normalizedCode = inviteCode.trim().toUpperCase();

          if (!db) {
            const invitedVolunteer = volunteers.find(
              (volunteer) =>
                volunteer.email === normalizedEmail &&
                volunteer.inviteCode === normalizedCode,
            );

            if (!invitedVolunteer) {
              return false;
            }

            const now = Date.now();
            setVolunteers((current) =>
              current.map((volunteer) =>
                volunteer.id === invitedVolunteer.id
                  ? {
                      ...volunteer,
                      authUid: userId,
                      inviteStatus: 'accepted',
                      status: 'available',
                      acceptedAt: now,
                      updatedAt: now,
                    }
                  : volunteer,
              ),
            );
            return true;
          }

          const claimedVolunteer = await claimFirestoreVolunteerInvite(
            db,
            normalizedEmail,
            normalizedCode,
            userId,
          );

          if (!claimedVolunteer) {
            return false;
          }

          const nextEvent = await getEventById(db, claimedVolunteer.eventId);
          if (nextEvent) {
            setEvent(nextEvent);
          }

          return true;
        });

        return Boolean(didClaim);
      },
      createTeam: async (name: string) => {
        await runAction(async () => {
          if (!event || !name.trim()) {
            return;
          }

          if (db) {
            await createFirestoreTeamByName(db, event.id, name);
            return;
          }

          const now = Date.now();
          const team: Team = {
            id: `team-${now}`,
            eventId: event.id,
            name: name.trim(),
            status: 'calm',
            neededVolunteers: 0,
            capacity: 6,
            leadIds: [],
            active: true,
            updatedAt: now,
          };
          setTeams((current) => [...current, team]);
        });
      },
      inviteVolunteer: async (input: InviteInput) => {
        const volunteer = await runAction(async () => {
          if (!event || !input.displayName.trim() || !input.email.trim()) {
            return null;
          }

          const inviteCode = makeInviteCode();

          if (db) {
            return createFirestoreVolunteerInvite(db, event.id, {
              ...input,
              inviteCode,
              invitedBy: currentVolunteer?.id ?? userId,
            });
          }

          const now = Date.now();
          const nextVolunteer: Volunteer = {
            id: `volunteer-${now}`,
            eventId: event.id,
            displayName: input.displayName.trim(),
            email: input.email.trim().toLowerCase(),
            role: input.role,
            status: 'offline',
            teamIds: input.teamIds,
            inviteCode,
            inviteStatus: 'sent',
            invitedBy: currentVolunteer?.id ?? userId,
            invitedAt: now,
            checkedInAt: now,
            updatedAt: now,
          };
          setVolunteers((current) => [...current, nextVolunteer]);
          return nextVolunteer;
        });

        return volunteer;
      },
      updateStatus: async (
        status: VolunteerStatus,
        helpingTeamId?: string,
      ) => {
        await runAction(async () => {
          if (!currentVolunteer) {
            return;
          }

          if (db) {
            await updateFirestoreVolunteerStatus(
              db,
              currentVolunteer.id,
              status,
              helpingTeamId,
            );
            return;
          }

          setVolunteers((current) =>
            current.map((volunteer) =>
              volunteer.id === currentVolunteer.id
                ? {
                    ...volunteer,
                    status,
                    helpingTeamId:
                      status === 'helping' ? helpingTeamId : undefined,
                    updatedAt: Date.now(),
                  }
                : volunteer,
            ),
          );
        });
      },
      updateTeamStatus: async (
        teamId: string,
        status: TeamStatus,
        neededVolunteers: number,
      ) => {
        await runAction(async () => {
          if (db) {
            await updateFirestoreTeamStatus(
              db,
              teamId,
              status,
              neededVolunteers,
            );
            return;
          }

          setTeams((current) =>
            current.map((team) =>
              team.id === teamId
                ? {
                    ...team,
                    status,
                    neededVolunteers: Math.max(0, neededVolunteers),
                    active: status !== 'closed',
                    updatedAt: Date.now(),
                  }
                : team,
            ),
          );
        });
      },
      createHelpRequest: async (input: RequestInput) => {
        await runAction(async () => {
          if (!event || !currentVolunteer) {
            return;
          }

          if (db) {
            await createFirestoreHelpRequest(db, {
              eventId: event.id,
              teamId: input.team.id,
              teamName: input.team.name,
              neededCount: input.neededCount,
              urgency: input.urgency,
              message: input.message,
              createdBy: currentVolunteer.id,
            });
            return;
          }

          const request: HelpRequest = {
            id: `request-${Date.now()}`,
            eventId: event.id,
            teamId: input.team.id,
            teamName: input.team.name,
            neededCount: Math.max(1, input.neededCount),
            urgency: input.urgency,
            message: input.message.trim(),
            status: 'open',
            acceptedVolunteerIds: [],
            createdBy: currentVolunteer.id,
            createdAt: Date.now(),
          };
          setHelpRequests((current) => [request, ...current]);
        });
      },
      acceptHelpRequest: async (request: HelpRequest) => {
        await runAction(async () => {
          if (!currentVolunteer) {
            return;
          }

          if (db) {
            await acceptFirestoreHelpRequest(db, request.id, currentVolunteer.id);
            await updateFirestoreVolunteerStatus(
              db,
              currentVolunteer.id,
              'helping',
              request.teamId,
            );
            return;
          }

          setHelpRequests((current) =>
            current.map((nextRequest) => {
              if (nextRequest.id !== request.id || nextRequest.status !== 'open') {
                return nextRequest;
              }

              const acceptedVolunteerIds = Array.from(
                new Set([
                  ...nextRequest.acceptedVolunteerIds,
                  currentVolunteer.id,
                ]),
              );
              const isFulfilled =
                acceptedVolunteerIds.length >= nextRequest.neededCount;

              return {
                ...nextRequest,
                acceptedVolunteerIds,
                status: isFulfilled ? 'fulfilled' : 'open',
                closedAt: isFulfilled ? Date.now() : undefined,
              };
            }),
          );
          setVolunteers((current) =>
            current.map((volunteer) =>
              volunteer.id === currentVolunteer.id
                ? {
                    ...volunteer,
                    status: 'helping',
                    helpingTeamId: request.teamId,
                    updatedAt: Date.now(),
                  }
                : volunteer,
            ),
          );
        });
      },
      cancelHelpRequest: async (requestId: string) => {
        await runAction(async () => {
          if (db) {
            await cancelFirestoreHelpRequest(db, requestId);
            return;
          }

          setHelpRequests((current) =>
            current.map((request) =>
              request.id === requestId
                ? { ...request, status: 'cancelled', closedAt: Date.now() }
                : request,
            ),
          );
        });
      },
      moveVolunteerToTeam: async (volunteerId: string, teamIds: string[]) => {
        await runAction(async () => {
          if (db) {
            await moveFirestoreVolunteerToTeam(db, volunteerId, teamIds);
            return;
          }

          setVolunteers((current) =>
            current.map((volunteer) =>
              volunteer.id === volunteerId
                ? { ...volunteer, teamIds, updatedAt: Date.now() }
                : volunteer,
            ),
          );
        });
      },
      createAnnouncement: async (input: AnnouncementInput) => {
        await runAction(async () => {
          if (!event || !currentVolunteer || !input.message.trim()) {
            return;
          }

          if (db) {
            await createFirestoreAnnouncement(db, {
              eventId: event.id,
              teamId: input.teamId,
              scope: input.teamId ? 'team' : 'event',
              message: input.message,
              createdBy: currentVolunteer.id,
            });
            return;
          }

          const announcement: Announcement = {
            id: `announcement-${Date.now()}`,
            eventId: event.id,
            teamId: input.teamId,
            scope: input.teamId ? 'team' : 'event',
            message: input.message.trim(),
            createdBy: currentVolunteer.id,
            createdAt: Date.now(),
          };
          setAnnouncements((current) => [announcement, ...current]);
        });
      },
    }),
    [currentVolunteer, event, runAction, userId, volunteers],
  );

  const analytics = useMemo(
    () => calculateAnalytics(teams, volunteers, helpRequests),
    [helpRequests, teams, volunteers],
  );

  return {
    event,
    teams,
    volunteers,
    helpRequests,
    announcements,
    analytics,
    currentVolunteer,
    loading,
    error,
    isDemoMode: !isFirebaseConfigured,
    actions,
  };
}
