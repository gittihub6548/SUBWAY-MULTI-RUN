import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  signOut,
  Auth
} from 'firebase/auth';
import { 
  getFirestore, 
  doc, 
  getDocFromServer, 
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  collection,
  query,
  orderBy,
  limit,
  deleteDoc,
  serverTimestamp,
  Firestore
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth();

// Test the connection as strictly requested by the Firebase skill
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    console.log("Firebase Firestore connection verified successfully.");
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your Firebase configuration: Client is offline.");
    }
  }
}
testConnection();

// Mandatory Error Handling logic from Skill requirements
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error Detailed Object: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// User Profile interface corresponding to database mapping
export interface UserProfile {
  userId: string;
  username: string;
  skin: string;
  highScore: number;
  coins: number;
  updatedAt: any;
}

// Friend Relation subcollection interface
export interface FriendRelation {
  userId: string;
  friendId: string;
  username: string;
  addedAt: any;
}

/**
 * Creates profile doc upon successful email signup
 */
export async function createUserProfile(userId: string, username: string, skin: string): Promise<UserProfile> {
  const path = `users/${userId}`;
  try {
    const profile: UserProfile = {
      userId,
      username: username.slice(0, 16),
      skin,
      highScore: 0,
      coins: 0,
      updatedAt: new Date() // We'll write standard date object which resolves to Firestore Timestamp
    };
    await setDoc(doc(db, 'users', userId), profile);
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

/**
 * Logs out user profile update on score high milestones
 */
export async function updateHighScoreIfHigher(userId: string, newScore: number, extraCoins: number): Promise<void> {
  const path = `users/${userId}`;
  try {
    const docRef = doc(db, 'users', userId);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data() as UserProfile;
      const currentHighScore = data.highScore || 0;
      const currentCoins = data.coins || 0;
      
      const updates: Partial<UserProfile> = {
        coins: currentCoins + extraCoins,
        updatedAt: new Date()
      };

      if (newScore > currentHighScore) {
        updates.highScore = newScore;
      }

      await updateDoc(docRef, updates);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Gets global leaderboard sorted desc by highScore
 */
export async function getGlobalLeaderboard(maxLimit = 50): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const usersCol = collection(db, 'users');
    const q = query(usersCol, orderBy('highScore', 'desc'), limit(maxLimit));
    const snap = await getDocs(q);
    const list: UserProfile[] = [];
    snap.forEach((d) => {
      list.push(d.data() as UserProfile);
    });
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    throw error;
  }
}

/**
 * Friend subcollection endpoints
 */
export async function addFriend(userId: string, friendId: string, friendUsername: string): Promise<void> {
  const path = `users/${userId}/friends/${friendId}`;
  try {
    const record: FriendRelation = {
      userId,
      friendId,
      username: friendUsername,
      addedAt: new Date()
    };
    await setDoc(doc(db, 'users', userId, 'friends', friendId), record);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeFriend(userId: string, friendId: string): Promise<void> {
  const path = `users/${userId}/friends/${friendId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'friends', friendId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function getFriendsList(userId: string): Promise<FriendRelation[]> {
  const path = `users/${userId}/friends`;
  try {
    const snap = await getDocs(collection(db, 'users', userId, 'friends'));
    const friends: FriendRelation[] = [];
    snap.forEach((d) => {
      friends.push(d.data() as FriendRelation);
    });
    return friends;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    throw error;
  }
}

/**
 * Friends Leaderboard: combines user profile + profile data of each friend
 */
export async function getFriendsLeaderboard(userId: string): Promise<UserProfile[]> {
  try {
    // 1. Get user profile
    const myRef = doc(db, 'users', userId);
    const mySnap = await getDoc(myRef);
    const myData = mySnap.exists() ? (mySnap.data() as UserProfile) : null;
    
    // 2. Fetch friends relations
    const friendsRelations = await getFriendsList(userId);
    
    const profiles: UserProfile[] = [];
    if (myData) {
      profiles.push(myData);
    }
    
    // 3. For each friend, fetch their latest live profile stats from /users/{friendId}
    const promises = friendsRelations.map(async (f) => {
      try {
        const snap = await getDoc(doc(db, 'users', f.friendId));
        if (snap.exists()) {
          return snap.data() as UserProfile;
        }
      } catch (e) {
        console.error("Skipping friend status fetch due to error:", e);
      }
      return null;
    });

    const results = await Promise.all(promises);
    results.forEach((p) => {
      if (p) profiles.push(p);
    });

    // Sort descending by highest score
    return profiles.sort((a, b) => b.highScore - a.highScore);
  } catch (error) {
    console.error("Error creating friends leaderboard:", error);
    return [];
  }
}
