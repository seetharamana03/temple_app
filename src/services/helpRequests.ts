import {
  collection,
  doc,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';

import { collectionNames } from './collections';
import type { HelpRequest, HelpRequestUrgency } from '../types/domain';

interface CreateHelpRequestInput {
  eventId: string;
  teamId: string;
  teamName: string;
  neededCount: number;
  urgency: HelpRequestUrgency;
  message: string;
  createdBy: string;
}

export function subscribeHelpRequests(
  database: Firestore,
  eventId: string,
  onData: (requests: HelpRequest[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  const requestsQuery = query(
    collection(database, collectionNames.helpRequests),
    where('eventId', '==', eventId),
  );

  return onSnapshot(
    requestsQuery,
    (snapshot) => {
      const requests = snapshot.docs
        .map((requestDoc) => requestDoc.data() as HelpRequest)
        .sort((a, b) => b.createdAt - a.createdAt);
      onData(requests);
    },
    onError,
  );
}

export async function createHelpRequest(
  database: Firestore,
  input: CreateHelpRequestInput,
) {
  const requestRef = doc(collection(database, collectionNames.helpRequests));
  const now = Date.now();
  const request: HelpRequest = {
    id: requestRef.id,
    eventId: input.eventId,
    teamId: input.teamId,
    teamName: input.teamName,
    neededCount: Math.max(1, input.neededCount),
    urgency: input.urgency,
    message: input.message.trim(),
    status: 'open',
    acceptedVolunteerIds: [],
    createdBy: input.createdBy,
    createdAt: now,
  };

  await setDoc(requestRef, request);

  return request;
}

export async function acceptHelpRequest(
  database: Firestore,
  requestId: string,
  volunteerId: string,
) {
  const requestRef = doc(database, collectionNames.helpRequests, requestId);

  await runTransaction(database, async (transaction) => {
    const requestSnapshot = await transaction.get(requestRef);
    if (!requestSnapshot.exists()) {
      return;
    }

    const request = requestSnapshot.data() as HelpRequest;
    if (request.status !== 'open') {
      return;
    }

    const acceptedVolunteerIds = Array.from(
      new Set([...request.acceptedVolunteerIds, volunteerId]),
    );
    const isFulfilled = acceptedVolunteerIds.length >= request.neededCount;

    transaction.update(requestRef, {
      acceptedVolunteerIds,
      status: isFulfilled ? 'fulfilled' : 'open',
      ...(isFulfilled ? { closedAt: Date.now() } : {}),
    });
  });
}

export async function cancelHelpRequest(database: Firestore, requestId: string) {
  await updateDoc(doc(database, collectionNames.helpRequests, requestId), {
    status: 'cancelled',
    closedAt: Date.now(),
  });
}
