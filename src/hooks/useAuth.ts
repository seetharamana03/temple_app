import { useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInAnonymously,
  type User,
} from 'firebase/auth';

import { auth, isFirebaseConfigured } from '../lib/firebase';

interface AuthState {
  user: Pick<User, 'uid' | 'isAnonymous'>;
  loading: boolean;
  error: string | null;
  isDemoMode: boolean;
}

const demoUser: Pick<User, 'uid' | 'isAnonymous'> = {
  uid: 'demo-volunteer',
  isAnonymous: true,
};

export function useAuth(): AuthState {
  const [user, setUser] = useState<Pick<User, 'uid' | 'isAnonymous'> | null>(
    isFirebaseConfigured ? null : demoUser,
  );
  const [loading, setLoading] = useState(isFirebaseConfigured);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const firebaseAuth = auth;
    if (!firebaseAuth) {
      return;
    }

    const unsubscribe = onAuthStateChanged(firebaseAuth, async (nextUser) => {
      try {
        if (nextUser) {
          setUser(nextUser);
          setLoading(false);
          return;
        }

        const credential = await signInAnonymously(firebaseAuth);
        setUser(credential.user);
      } catch (signInError) {
        setError(
          signInError instanceof Error
            ? signInError.message
            : 'Could not sign in anonymously.',
        );
      } finally {
        setLoading(false);
      }
    });

    return unsubscribe;
  }, []);

  return useMemo(
    () => ({
      user: user ?? demoUser,
      loading,
      error,
      isDemoMode: !isFirebaseConfigured,
    }),
    [error, loading, user],
  );
}
