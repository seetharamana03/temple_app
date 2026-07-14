import {
  collection,
  doc,
  onSnapshot,
  query,
  setDoc,
  where,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';

import { collectionNames } from './collections';
import type { Announcement, AnnouncementScope } from '../types/domain';

interface CreateAnnouncementInput {
  eventId: string;
  teamId?: string;
  scope: AnnouncementScope;
  message: string;
  createdBy: string;
}

export function subscribeAnnouncements(
  database: Firestore,
  eventId: string,
  onData: (announcements: Announcement[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  const announcementsQuery = query(
    collection(database, collectionNames.announcements),
    where('eventId', '==', eventId),
  );

  return onSnapshot(
    announcementsQuery,
    (snapshot) => {
      const announcements = snapshot.docs
        .map((announcementDoc) => announcementDoc.data() as Announcement)
        .sort((a, b) => b.createdAt - a.createdAt);
      onData(announcements);
    },
    onError,
  );
}

export async function createAnnouncement(
  database: Firestore,
  input: CreateAnnouncementInput,
) {
  const announcementRef = doc(
    collection(database, collectionNames.announcements),
  );
  const announcement: Announcement = {
    id: announcementRef.id,
    eventId: input.eventId,
    scope: input.scope,
    message: input.message.trim(),
    createdBy: input.createdBy,
    createdAt: Date.now(),
    ...(input.teamId ? { teamId: input.teamId } : {}),
  };

  await setDoc(announcementRef, announcement);

  return announcement;
}
