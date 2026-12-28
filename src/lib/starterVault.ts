import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { commitWrite } from './vaultService';

/**
 * Seeds a curated starter constellation (<= 10 documents total) once per user
 * via explicit user action so Notes, Strings, 3D Diary, and Memory Palace
 * feel immediately connected.
 */
export async function seedStarterVault(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    const batch = writeBatch(db);

    const n1 = 'note_starter_atlas';
    const n2 = 'note_starter_method_of_loci';
    const n3 = 'note_starter_commonplace';
    const n4 = 'note_starter_nocturne';

    batch.set(doc(db, 'users', uid, 'notes', n1), {
      ownerId: uid,
      title: 'Personal Atlas',
      content:
        'A living map of recurring thoughts.\n\nInstead of burying notes inside deep folders, Plurality weaves every idea through [[Method of Loci]] and [[Commonplace Books]].\n\nOpen the Strings web to trace how diary entries anchor back to long-form reflections, or walk the Grand Foyer to find this note resting as a Brass Orrery.',
      folder: 'Foundations',
      tags: ['index', 'systems'],
      linkedNoteIds: [n2, n3],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', uid, 'notes', n2), {
      ownerId: uid,
      title: 'Method of Loci',
      content:
        'Classical memory architecture links abstract concepts to distinct rooms and physical objects.\n\nWhen reviewing [[Personal Atlas]], notice how spatial placement strengthens recall:\n- Grand Foyer holds core index thoughts.\n- Scholar\'s Library keeps literary references and [[Commonplace Books]].\n- Observatory Salon gathers astronomical models and [[Nocturne Observations]].',
      folder: 'Memory',
      tags: ['memory', 'architecture'],
      linkedNoteIds: [n1, n3, n4],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', uid, 'notes', n3), {
      ownerId: uid,
      title: 'Commonplace Books',
      content:
        'Renaissance thinkers kept bound notebooks filled with quotes, diagrams, and marginalia drawn in distinct inks.\n\nIn Diary Mode, switch between Fountain, Fineliner, Brush, and Dip Pen to distinguish reflections from [[Nocturne Observations]] and link each spread directly into [[Personal Atlas]].',
      folder: 'Writing',
      tags: ['journaling', 'craft'],
      linkedNoteIds: [n1, n4],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', uid, 'notes', n4), {
      ownerId: uid,
      title: 'Nocturne Observations',
      content:
        'Late evening notes made beneath desk light.\n\nIdeas tend to soften and connect across disciplines after midnight—often linking back to [[Method of Loci]] and [[Commonplace Books]].\n\nVisit the Observatory Salon to inspect the Brass Compass linked to this entry.',
      folder: 'Field Notes',
      tags: ['night', 'astronomy'],
      linkedNoteIds: [n2, n3],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 2 Starter Diary Spreads
    const p1 = 'page_starter_01';
    const p2 = 'page_starter_02';

    batch.set(doc(db, 'users', uid, 'diaryPages', p1), {
      ownerId: uid,
      pageNumber: 1,
      dateLabel: 'October 14',
      title: 'On Keeping a Living Room of Notes',
      leftText:
        'Opened the brass-bound diary beside the lamp tonight.\n\nThe idea of tying written reflections directly to [[Personal Atlas]] changes how a journal feels—nothing stays stranded on a forgotten page.\n\nSketch a diagram or underline key lines with Verdigris ink.',
      rightText:
        'Notes to revisit in the mansion:\n\n1. Place [[Method of Loci]] inside the Scholar\'s Library as a bound Leather Codex.\n\n2. Draw the room floorplan right below using the Dip Pen.\n\nEvery string pulled here will glow inside Strings.',
      leftInkColor: '#1B1D22',
      rightInkColor: '#5C3D28',
      leftPenType: 'fountain',
      rightPenType: 'dip',
      linkedNoteIds: [n1, n2],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', uid, 'diaryPages', p2), {
      ownerId: uid,
      pageNumber: 2,
      dateLabel: 'October 18',
      title: 'Midnight Ink & Observatory Notes',
      leftText:
        'Switch to Midnight Indigo for nocturnal entries.\n\nReading old notes from [[Commonplace Books]] alongside [[Nocturne Observations]] surfaced a clear thread: quiet rooms invite sharper questions.',
      rightText:
        'Next morning plan:\n\nWalk through the Observatory Salon and review the compass alignment.\n\nTurn back one spread to compare how today\'s ink contrasts with sepia.',
      leftInkColor: '#233B63',
      rightInkColor: '#6E2429',
      leftPenType: 'brush',
      rightPenType: 'fineliner',
      linkedNoteIds: [n3, n4],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 4 Starter Palace Objects across rooms (total docs = 4 notes + 2 pages + 4 objects = 10!)
    batch.set(doc(db, 'users', uid, 'palaceObjects', 'obj_starter_foyer'), {
      ownerId: uid,
      roomId: 'foyer',
      anchorId: 'foyer_center',
      objectType: 'orrery',
      label: 'Personal Atlas',
      noteId: n1,
      accentColor: '#C9A45C',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', uid, 'palaceObjects', 'obj_starter_library'), {
      ownerId: uid,
      roomId: 'library',
      anchorId: 'lib_desk_l',
      objectType: 'codex',
      label: 'Commonplace Books',
      noteId: n3,
      accentColor: '#D49A6A',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', uid, 'palaceObjects', 'obj_starter_observatory'), {
      ownerId: uid,
      roomId: 'observatory',
      anchorId: 'obs_center',
      objectType: 'compass',
      label: 'Nocturne Observations',
      noteId: n4,
      accentColor: '#8FA8D1',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', uid, 'palaceObjects', 'obj_starter_conservatory'), {
      ownerId: uid,
      roomId: 'conservatory',
      anchorId: 'con_center',
      objectType: 'scroll',
      label: 'Method of Loci',
      noteId: n2,
      accentColor: '#7CA89C',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await commitWrite(batch.commit(), path);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
