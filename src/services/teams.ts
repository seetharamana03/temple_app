import {
  collection,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';

import { collectionNames } from './collections';
import type { Team, TeamStatus } from '../types/domain';

export function subscribeTeams(
  database: Firestore,
  eventId: string,
  onData: (teams: Team[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  const teamsQuery = query(
    collection(database, collectionNames.teams),
    where('eventId', '==', eventId),
  );

  return onSnapshot(
    teamsQuery,
    (snapshot) => {
      const teams = snapshot.docs
        .map((teamDoc) => teamDoc.data() as Team)
        .sort((a, b) => a.name.localeCompare(b.name));
      onData(teams);
    },
    onError,
  );
}

export async function createTeam(database: Firestore, team: Team) {
  await setDoc(doc(database, collectionNames.teams, team.id), team);
}

export async function createTeamByName(
  database: Firestore,
  eventId: string,
  name: string,
) {
  const teamRef = doc(collection(database, collectionNames.teams));
  const now = Date.now();
  const team: Team = {
    id: teamRef.id,
    eventId,
    name: name.trim(),
    status: 'calm',
    neededVolunteers: 0,
    capacity: 6,
    leadIds: [],
    active: true,
    updatedAt: now,
  };

  await setDoc(teamRef, team);

  return team;
}

export async function updateTeamStatus(
  database: Firestore,
  teamId: string,
  status: TeamStatus,
  neededVolunteers: number,
) {
  await updateDoc(doc(database, collectionNames.teams, teamId), {
    status,
    neededVolunteers: Math.max(0, neededVolunteers),
    active: status !== 'closed',
    updatedAt: Date.now(),
  });
}
