import {
  type Auth,
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential,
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
  await deleteUser(user);
}
