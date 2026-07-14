import {
  collection,
  deleteField,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';

import { collectionNames } from './collections';
import type { UserRole, Volunteer, VolunteerStatus } from '../types/domain';

export function subscribeVolunteers(
  database: Firestore,
  eventId: string,
  onData: (volunteers: Volunteer[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  const volunteersQuery = query(
    collection(database, collectionNames.volunteers),
    where('eventId', '==', eventId),
  );

  return onSnapshot(
    volunteersQuery,
    (snapshot) => {
      const volunteers = snapshot.docs
        .map((volunteerDoc) => volunteerDoc.data() as Volunteer)
        .sort((a, b) => a.displayName.localeCompare(b.displayName));
      onData(volunteers);
    },
    onError,
  );
}

export async function updateVolunteerStatus(
  database: Firestore,
  volunteerId: string,
  status: VolunteerStatus,
  helpingTeamId?: string,
) {
  await updateDoc(doc(database, collectionNames.volunteers, volunteerId), {
    status,
    helpingTeamId: status === 'helping' ? helpingTeamId : deleteField(),
    updatedAt: Date.now(),
  });
}

export async function createVolunteerInvite(
  database: Firestore,
  eventId: string,
  input: {
    displayName: string;
    email: string;
    role: UserRole;
    teamIds: string[];
    invitedBy: string;
    inviteCode: string;
  },
) {
  const now = Date.now();
  const volunteerRef = doc(collection(database, collectionNames.volunteers));
  const volunteer: Volunteer = {
    id: volunteerRef.id,
    eventId,
    displayName: input.displayName.trim(),
    email: input.email.trim().toLowerCase(),
    role: input.role,
    status: 'offline',
    teamIds: input.teamIds,
    inviteCode: input.inviteCode,
    inviteStatus: 'sent',
    invitedBy: input.invitedBy,
    invitedAt: now,
    checkedInAt: now,
    updatedAt: now,
  };

  await setDoc(volunteerRef, volunteer);

  return volunteer;
}

export async function claimVolunteerInvite(
  database: Firestore,
  email: string,
  inviteCode: string,
  authUid: string,
) {
  const inviteQuery = query(
    collection(database, collectionNames.volunteers),
    where('email', '==', email.trim().toLowerCase()),
    where('inviteCode', '==', inviteCode.trim().toUpperCase()),
  );
  const snapshot = await getDocs(inviteQuery);

  if (snapshot.empty) {
    return null;
  }

  const volunteerDoc = snapshot.docs[0];
  const volunteer = volunteerDoc.data() as Volunteer;
  const now = Date.now();
  const claimedVolunteer: Volunteer = {
    ...volunteer,
    id: authUid,
    authUid,
    inviteStatus: 'accepted',
    status: 'available',
    acceptedAt: now,
    checkedInAt: volunteer.checkedInAt || now,
    updatedAt: now,
  };

  await setDoc(doc(database, collectionNames.volunteers, authUid), claimedVolunteer);
  if (volunteerDoc.id !== authUid) {
    await deleteDoc(volunteerDoc.ref);
  }

  return claimedVolunteer;
}

export async function moveVolunteerToTeam(
  database: Firestore,
  volunteerId: string,
  teamIds: string[],
) {
  await updateDoc(doc(database, collectionNames.volunteers, volunteerId), {
    teamIds,
    updatedAt: Date.now(),
  });
}
