import {
  type Auth,
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential,
  signOut,
} from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import { wipeCloud } from './remote';

export async function deleteAccountAndData(
  auth: Auth,
  db: Firestore,
  uid: string,
  password: string,
  clearLocal: () => void,
) {
  const user = auth.currentUser;
  if (!user?.email || user.uid !== uid) throw Error('Sign in again');
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
  await wipeCloud(db, uid);
  clearLocal();
  try {
    await deleteUser(user);
  } catch (err) {
    // Cloud data is already wiped; sign out so next sync cannot silently re-seed a ghost account.
    await signOut(auth).catch(() => {});
    throw err;
  }
}
