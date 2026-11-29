/* The one rule for which copy of a record stands, wherever two copies of it meet once the rows decide: a row read in,
   a write's answer, a phone's crossing from its documents, the look at the switch and a phone's crossing back. Each
   caller says what it knows of the record's three copies: this side's, the other side's, and the one both last
   agreed. The rule decides from that alone, so every path decides a record the same way, and a caller that cannot know
   something (whether a copy only puts back an old one, where its base keeps no checksum of the copy) says no. */

/** Where a copy of a record is: in the log, in Recently deleted, or nowhere (deleted for good, or never there). */
export type Place = 'log' | 'trash' | 'good';

/** A copy's version, as the account orders them: its edit time, the device that made it, and the app's own writes since. */
export interface Ver {
  t: number;
  dev: string;
  a: number;
}

/** A deletion's mark, as the account orders two of one record (SUPABASE.md Part 8): the version it deleted, whether
    for good, then its moment and the device that made it. */
interface Mark {
  saw: number;
  sawDev: string;
  good: boolean;
  t: number;
  dev: string;
}

/** What a caller knows of one record where two copies of it meet. */
interface Meet {
  /** Where this side's copy is, and its version. */
  mine: Place;
  mineVer: Ver;
  /** Where the other side's copy is, and its version. */
  theirs: Place;
  theirsVer: Ver;
  /** The two copies say the same: the same place and copy (and, in Recently deleted, the same day). */
  same: boolean;
  /** This side's copy is the one agreed, or differs from it only by the app's own writes (a name it keeps). */
  mineAsAgreed: boolean;
  /** The other side's copy is the one agreed, or moved since only by the app's own writes. */
  theirsAsAgreed: boolean;
  /** This side's copy only puts back one the agreed copy deleted (a restore, an Undo of a delete, a backup). */
  mineBack: boolean;
  /** The other side's copy only puts back one the agreed copy deleted. */
  theirsBack: boolean;
  /** Two copies of the session one workout became, neither ever agreed: two sets of ticks, joined. */
  join: boolean;
  /** Of two copies both in Recently deleted, each one's mark, where the caller knows both: the account keeps the later
      copy and the later mark apart, so this side's stands only where it is later in one of them. */
  marks?: { mine: Mark; theirs: Mark } | undefined;
}

/** What the rule decides: the copies say the same; take the other side's; keep this side's; or join two copies of one
    workout's session. `clash`: changed on both sides and the later edit kept, which the app says. */
export type Verdict = { v: 'same' | 'take' | 'keep'; clash: boolean } | { v: 'join'; clash: false };

/** The order of two versions, as the account orders them. */
export const later = (a: Ver, b: Ver): boolean =>
  a.t > b.t || (a.t === b.t && (a.dev > b.dev || (a.dev === b.dev && a.a > b.a)));
/** The order of two deletion marks, as the account orders them. */
const markLater = (a: Mark, b: Mark): boolean =>
  a.saw !== b.saw
    ? a.saw > b.saw
    : a.sawDev !== b.sawDev
      ? a.sawDev > b.sawDev
      : a.good !== b.good
        ? a.good
        : a.t !== b.t
          ? a.t > b.t
          : a.dev > b.dev;

const SAME: Verdict = { v: 'same', clash: false };
const TAKE: Verdict = { v: 'take', clash: false };
const KEEP: Verdict = { v: 'keep', clash: false };

/** Decides one record from what its caller knows of it (Meet). */
export function decide(x: Meet): Verdict {
  if (x.same) return SAME;
  // Changed on one side only: that side's copy.
  if (x.mineAsAgreed) return TAKE;
  if (x.theirsAsAgreed) return KEEP;
  const mineLive = x.mine === 'log',
    theirsLive = x.theirs === 'log';
  if (x.join && mineLive && theirsLive) return { v: 'join', clash: false };
  // A copy only put back never beats an edit made elsewhere, whichever arrives first.
  if (x.mineBack && theirsLive && !x.theirsBack) return TAKE;
  if (x.theirsBack && mineLive && !x.mineBack) return KEEP;
  // Changed on one side and deleted on the other: the edit is kept, the mistake that can be undone.
  if (mineLive !== theirsLive) return mineLive ? KEEP : TAKE;
  // Deleted on both: a copy in Recently deleted over none, else the later; no edit met another, so nothing is said.
  if (!mineLive) {
    if ((x.mine === 'trash') !== (x.theirs === 'trash')) return x.mine === 'trash' ? KEEP : TAKE;
    /* Two in Recently deleted: the account holds the later copy and the later mark, each by its own order, so this
       side's is sent only where it is later in one of them; else sending it would change nothing, and the two phones
       would never agree on its day. */
    if (x.marks) return later(x.mineVer, x.theirsVer) || markLater(x.marks.mine, x.marks.theirs) ? KEEP : TAKE;
    return later(x.theirsVer, x.mineVer) ? TAKE : KEEP;
  }
  // Edited on both: the later edit, said.
  return later(x.theirsVer, x.mineVer) ? { v: 'take', clash: true } : { v: 'keep', clash: true };
}
