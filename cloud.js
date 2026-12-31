import { firebaseConfig as cfg, allowedEmail } from './config.js';
export const enabled = !!cfg.apiKey;
export const allowed = String(allowedEmail).trim().toLowerCase();
const V = 'https://www.gstatic.com/firebasejs/11.0.2/firebase-';
let ready;
const init = () => ready ||= (async () => {
  const [a, f] = await Promise.all(['app', 'firestore'].map(n => import(V + n + '.js')));
  const app = a.initializeApp(cfg);
  return { app, f, db: f.getFirestore(app) };
})().catch(e => { ready = null; throw e; });
// Sign-in and upload libraries are only downloaded when the admin needs them.
let authReady;
const initAuth = () => authReady ||= (async () => {
  const [{ app }, au] = await Promise.all([init(), import(V + 'auth.js')]);
  return { au, auth: au.getAuth(app) };
})().catch(e => { authReady = null; throw e; });

export async function load() {
  const { f, db } = await init();
  const p = await f.getDoc(f.doc(db, 'site', 'profile'));
  if (!p.exists()) return null;               // nothing published yet
  const list = async n => (await f.getDocs(f.collection(db, n))).docs.map(d => d.data()).sort((a, b) => a.order - b.order);
  return { profile: p.data(), apps: await list('apps'), projects: await list('projects') };
}
// UI check only. The real protection is in firestore.rules and storage.rules.
async function check(au, auth, user) {
  if ((user.email || '').toLowerCase() !== allowed) { await au.signOut(auth); throw new Error('This account is not allowed'); }
  if (!user.emailVerified) {
    await au.sendEmailVerification(user); await au.signOut(auth);
    throw new Error('Check your inbox, verify the email, then sign in again');
  }
}
export async function signIn(email, password) {
  const { au, auth } = await initAuth();
  await check(au, auth, (await au.signInWithEmailAndPassword(auth, email, password)).user);
}
export async function google() {
  const { au, auth } = await initAuth();
  await check(au, auth, (await au.signInWithPopup(auth, new au.GoogleAuthProvider())).user);
}
// Load the SDK early so the Google popup opens directly from the tap.
export const warm = () => initAuth().catch(() => {});
export async function signOut() { const { au, auth } = await initAuth(); await au.signOut(auth); }

export async function publish(data) {
  const { auth } = await initAuth();
  await auth.authStateReady(); // the saved sign-in is restored a moment after page load
  if ((auth.currentUser?.email || '').toLowerCase() !== allowed) throw new Error('Signed out. Press Lock, then sign in again.');
  const { app, f, db } = await init();
  const s = cfg.storageBucket ? await import(V + 'storage.js') : null, st = s && s.getStorage(app);
  const out = structuredClone(data);
  let n = 0;
  const up = async v => {
    if (!st || !v?.startsWith('data:image/')) return v;
    try {
      const r = s.ref(st, `media/${Date.now()}-${n++}`);
      await s.uploadString(r, v, 'data_url');
      return await s.getDownloadURL(r);
    } catch (e) { console.warn('Storage upload failed, keeping image inline', e); return v; }
  };
  out.profile.photo = await up(out.profile.photo);
  for (const a of out.apps) {
    a.icon = await up(a.icon);
    a.screenshots = await Promise.all(a.screenshots.map(up));
  }
  for (const p of out.projects) p.thumb = await up(p.thumb);

  const batch = f.writeBatch(db);
  const put = (ref, v, label) => {
    if (new Blob([JSON.stringify(v)]).size > 900000) throw new Error(`"${label}" is over Firestore's 1 MB limit. Use fewer or smaller images, or enable Storage.`);
    batch.set(ref, v);
  };
  put(f.doc(db, 'site', 'profile'), out.profile, 'Profile');
  for (const name of ['apps', 'projects']) {
    const keep = new Set(out[name].map(x => x.id));
    (await f.getDocs(f.collection(db, name))).forEach(d => { if (!keep.has(d.id)) batch.delete(d.ref); });
    out[name].forEach((x, order) => put(f.doc(db, name, x.id), { ...x, order }, x.name || x.title));
  }
  await batch.commit();
  return out;
}
