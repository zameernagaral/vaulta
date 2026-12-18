import { initializeApp } from 'firebase/app';
import { createUserWithEmailAndPassword, deleteUser, EmailAuthProvider, getReactNativePersistence,
  initializeAuth, onAuthStateChanged, reauthenticateWithCredential, sendPasswordResetEmail,
  signInWithEmailAndPassword, signOut, type User } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import * as SecureStore from 'expo-secure-store';
import { config } from './env';
import { wipeCloud } from './remote';

// Firebase uses ':' and brackets in its keys. SecureStore accepts a smaller alphabet.
function secureKey(key:string) {
  return 'vaulta.' + Array.from(key,c=>c.codePointAt(0)!.toString(16)).join('.');
}
export const storage = {
  getItem:(key:string)=>SecureStore.getItemAsync(secureKey(key)),
  setItem:(key:string,value:string)=>SecureStore.setItemAsync(secureKey(key),value),
  removeItem:(key:string)=>SecureStore.deleteItemAsync(secureKey(key)),
};
function initialize(){
  if(!config.success) throw Error('Invalid public configuration');
  const env=config.data;
  const app=initializeApp({
    apiKey:env.EXPO_PUBLIC_FIREBASE_API_KEY,
    authDomain:env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId:env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
    appId:env.EXPO_PUBLIC_FIREBASE_APP_ID,
    messagingSenderId:env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    storageBucket:env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  });
  const auth=initializeAuth(app,{persistence:getReactNativePersistence(storage)});
  const db=getFirestore(app);
  return {
    db,
    observe:(fn:(user:User|null)=>void)=>onAuthStateChanged(auth,fn),
    signIn:(email:string,password:string)=>signInWithEmailAndPassword(auth,email.trim(),password),
    signUp:(email:string,password:string)=>createUserWithEmailAndPassword(auth,email.trim(),password),
    reset:(email:string)=>sendPasswordResetEmail(auth,email.trim()),
    signOut:()=>signOut(auth),
    async erase(uid:string,password:string,clearLocal:()=>void) {
      const user = auth.currentUser;
      if(!user?.email || user.uid!==uid) throw Error('Sign in again');
      await reauthenticateWithCredential(user,EmailAuthProvider.credential(user.email,password));
      await wipeCloud(db,uid);
      clearLocal();
      await deleteUser(user);
    },
  };
}
let instance:ReturnType<typeof initialize>|undefined;
export function firebase(){return instance ??= initialize();}
