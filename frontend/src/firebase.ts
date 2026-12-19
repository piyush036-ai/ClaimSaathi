import { initializeApp, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  onAuthStateChanged,
  signInAnonymously,
  type Auth,
  type User,
} from "firebase/auth";

let firebaseAppPromise: Promise<{ app: FirebaseApp; auth: Auth }> | null = null;

async function resolveFirebaseAuth(): Promise<Auth> {
  if (!firebaseAppPromise) {
    firebaseAppPromise = (async () => {
      let config = {
        apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "",
        authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "",
        projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "",
        storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "",
        messagingSenderId:
          import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "",
        appId: import.meta.env.VITE_FIREBASE_APP_ID || "",
      };

      if (!config.apiKey) {
        const res = await fetch("/api/client-config");
        if (!res.ok) {
          throw new Error("Failed to load Firebase client configuration.");
        }
        config = await res.json();
      }

      const app = initializeApp(config);
      const auth = getAuth(app);
      return { app, auth };
    })();
  }
  const { auth } = await firebaseAppPromise;
  return auth;
}

export function ensureAnonymousUser(
  onReady: (user: User) => void,
  onError: (err: string) => void
): () => void {
  let unsubscribe: (() => void) | null = null;
  let cancelled = false;

  void resolveFirebaseAuth()
    .then((authInstance) => {
      if (cancelled) return;
      unsubscribe = onAuthStateChanged(authInstance, async (existing) => {
        if (existing) {
          onReady(existing);
          return;
        }
        try {
          const cred = await signInAnonymously(authInstance);
          onReady(cred.user);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          onError(`Firebase Anonymous Sign-In failed: ${msg}`);
        }
      });
    })
    .catch((err) => {
      if (cancelled) return;
      const msg = err instanceof Error ? err.message : String(err);
      onError(msg);
    });

  return () => {
    cancelled = true;
    if (unsubscribe) unsubscribe();
  };
}

export async function getFreshIdToken(): Promise<string> {
  const authInstance = await resolveFirebaseAuth();
  const user = authInstance.currentUser;
  if (!user) {
    throw new Error("Not signed in yet. Please retry.");
  }
  return user.getIdToken();
}
