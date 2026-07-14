import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
  type Firestore,
} from 'firebase/firestore';

import { collectionNames } from './collections';
import type { EventDoc, UserRole, Volunteer } from '../types/domain';

const normalizeEventCode = (code: string) => code.trim().toUpperCase();

export const makeEventCode = (name: string) => {
  const prefix = name
    .replace(/[^a-z0-9]/gi, '')
    .slice(0, 4)
    .toUpperCase()
    .padEnd(4, 'V');
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();

  return `${prefix}-${suffix}`;
};

export async function createEvent(
  database: Firestore,
  name: string,
  code = makeEventCode(name),
) {
  const now = Date.now();
  const eventRef = doc(collection(database, collectionNames.events));
  const event: EventDoc = {
    id: eventRef.id,
    name: name.trim() || 'Volunteer Flow Event',
    code: normalizeEventCode(code),
    createdAt: now,
    updatedAt: now,
  };

  await setDoc(eventRef, event);

  return event;
}

export async function joinEventByCode(database: Firestore, code: string) {
  const eventQuery = query(
    collection(database, collectionNames.events),
    where('code', '==', normalizeEventCode(code)),
    limit(1),
  );
  const snapshot = await getDocs(eventQuery);

  if (snapshot.empty) {
    return null;
  }

  return snapshot.docs[0].data() as EventDoc;
}

export async function getEventById(database: Firestore, eventId: string) {
  const eventSnapshot = await getDoc(
    doc(database, collectionNames.events, eventId),
  );

  if (!eventSnapshot.exists()) {
    return null;
  }

  return eventSnapshot.data() as EventDoc;
}

export async function upsertVolunteerProfile(
  database: Firestore,
  eventId: string,
  volunteerId: string,
  displayName: string,
  role: UserRole,
  teamIds: string[],
) {
  const now = Date.now();
  const volunteer: Volunteer = {
    id: volunteerId,
    eventId,
    displayName: displayName.trim() || 'Volunteer',
    email: '',
    role,
    status: 'available',
    teamIds,
    authUid: volunteerId,
    inviteCode: '',
    inviteStatus: 'accepted',
    acceptedAt: now,
    checkedInAt: now,
    updatedAt: now,
  };

  await setDoc(
    doc(database, collectionNames.volunteers, volunteerId),
    volunteer,
    { merge: true },
  );

  return volunteer;
}
