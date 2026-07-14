import {
  collection,
  doc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';

import { collectionNames } from './collections';
import { createEvent } from './events';
import type { Announcement, EventDoc, Team, Volunteer } from '../types/domain';

export const sampleTeamNames = [
  'Kitchen',
  'Dining Hall',
  'Cleaning',
  'Parking',
  'Registration',
  'Logistics',
  'Guest Services',
  'Stage',
  'Audio/Visual',
  'Security',
  'Kids Area',
];

export function buildSampleEvent(): {
  event: EventDoc;
  teams: Team[];
  volunteers: Volunteer[];
  announcements: Announcement[];
} {
  const now = Date.now();
  const event: EventDoc = {
    id: 'demo-event',
    name: 'Volunteer Flow Demo',
    code: 'DEMO-2026',
    createdAt: now,
    updatedAt: now,
  };
  const teams: Team[] = sampleTeamNames.map((name, index) => ({
    id: `demo-team-${index}`,
    eventId: event.id,
    name,
    status:
      name === 'Kitchen'
        ? 'critical'
        : name === 'Dining Hall'
          ? 'veryBusy'
          : name === 'Cleaning'
            ? 'busy'
            : 'calm',
    neededVolunteers: name === 'Kitchen' ? 3 : name === 'Dining Hall' ? 2 : 0,
    capacity: name === 'Kitchen' || name === 'Dining Hall' ? 12 : 6,
    leadIds: [],
    active: true,
    updatedAt: now,
  }));
  const volunteers: Volunteer[] = [
    {
      id: 'demo-volunteer',
      eventId: event.id,
      displayName: 'You',
      email: 'coordinator@example.com',
      role: 'coordinator',
      status: 'available',
      teamIds: [teams[0].id],
      authUid: 'demo-volunteer',
      inviteCode: 'COORD1',
      inviteStatus: 'accepted',
      acceptedAt: now,
      checkedInAt: now,
      updatedAt: now,
    },
    {
      id: 'demo-volunteer-john',
      eventId: event.id,
      displayName: 'John',
      email: 'john@example.com',
      role: 'volunteer',
      status: 'offline',
      teamIds: [teams[3].id],
      inviteCode: 'JOHN24',
      inviteStatus: 'sent',
      invitedBy: 'demo-volunteer',
      invitedAt: now,
      checkedInAt: now,
      updatedAt: now,
    },
    {
      id: 'demo-volunteer-sarah',
      eventId: event.id,
      displayName: 'Sarah',
      email: 'sarah@example.com',
      role: 'lead',
      status: 'offline',
      teamIds: [teams[0].id],
      inviteCode: 'SARAH1',
      inviteStatus: 'sent',
      invitedBy: 'demo-volunteer',
      invitedAt: now,
      checkedInAt: now,
      updatedAt: now,
    },
    {
      id: 'demo-volunteer-lee',
      eventId: event.id,
      displayName: 'Lee',
      email: 'lee@example.com',
      role: 'volunteer',
      status: 'offline',
      teamIds: [teams[2].id],
      inviteCode: 'LEE777',
      inviteStatus: 'sent',
      invitedBy: 'demo-volunteer',
      invitedAt: now,
      checkedInAt: now,
      updatedAt: now,
    },
  ];
  const announcements: Announcement[] = [
    {
      id: 'demo-announcement',
      eventId: event.id,
      scope: 'event',
      message: 'Welcome. Keep your status updated so leads can find help fast.',
      createdBy: 'demo-volunteer',
      createdAt: now,
    },
  ];

  return { event, teams, volunteers, announcements };
}

export async function seedDemoEvent(database: Firestore, ownerId: string) {
  const event = await createEvent(database, 'Volunteer Flow Demo');
  const now = Date.now();
  const batch = writeBatch(database);
  const teams = sampleTeamNames.map((name, index) => {
    const teamRef = doc(collection(database, collectionNames.teams));
    const team: Team = {
      id: teamRef.id,
      eventId: event.id,
      name,
      status: index === 0 ? 'critical' : index === 1 ? 'veryBusy' : 'calm',
      neededVolunteers: index === 0 ? 3 : index === 1 ? 2 : 0,
      capacity: index < 2 ? 12 : 6,
      leadIds: index === 0 ? [ownerId] : [],
      active: true,
      updatedAt: now,
    };

    batch.set(teamRef, team);
    return team;
  });
  const owner: Volunteer = {
    id: ownerId,
    eventId: event.id,
    displayName: 'Coordinator',
    email: 'coordinator@example.com',
    role: 'coordinator',
    status: 'available',
    teamIds: [teams[0].id],
    authUid: ownerId,
    inviteCode: 'COORD1',
    inviteStatus: 'accepted',
    acceptedAt: now,
    checkedInAt: now,
    updatedAt: now,
  };
  const announcementRef = doc(
    collection(database, collectionNames.announcements),
  );
  const announcement: Announcement = {
    id: announcementRef.id,
    eventId: event.id,
    scope: 'event',
    message: 'Demo event created. Update team statuses and request help live.',
    createdBy: ownerId,
    createdAt: now,
  };

  batch.set(doc(database, collectionNames.volunteers, ownerId), owner);
  batch.set(announcementRef, announcement);
  await batch.commit();

  return event;
}
