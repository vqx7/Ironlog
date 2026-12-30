/* The reference data about exercises and the body: muscles and their weekly
   bands, joints, equipment, cardio and tape kinds, the exercise library, and
   the rules read from an exercise alone (its movement pattern, whether it is a
   compound lift, its load meaning, its share of bodyweight). Nothing here reads the log or the settings. */

import type { Exercise, LibRow, LoadMode, MachineKind, Movement, MuscleKey, StepKind } from './types';
import { PERCENT } from './util';

/* ---------- muscles ---------- */

/* Serratus anterior and the rotator cuff (the external rotators) joined in v5.
   Neither is covered by any other entry: the serratus protracts and upwardly
   rotates the shoulder blade, the cuff externally rotates and steadies the
   humerus. Both get most of their work indirectly (presses and push-ups,
   face pulls and rear-delt work), so their bands are small, like the neck's
   and tibialis'. No study sets a hypertrophy dose for either. */
/** Every muscle the app counts, in display order: key and name. */
export const MUSCLES: readonly (readonly [MuscleKey, string])[] = [
  ['chest', 'Chest'],
  ['serratus', 'Serratus'],
  ['lats', 'Lats'],
  ['upperBack', 'Upper Back'],
  ['traps', 'Traps'],
  ['lowerBack', 'Lower Back'],
  ['frontDelts', 'Front Delts'],
  ['sideDelts', 'Side Delts'],
  ['rearDelts', 'Rear Delts'],
  ['rotatorCuff', 'Rotator Cuff'],
  ['biceps', 'Biceps'],
  ['triceps', 'Triceps'],
  ['forearms', 'Forearms'],
  ['abs', 'Abs'],
  ['obliques', 'Obliques'],
  ['neck', 'Neck'],
  ['quads', 'Quads'],
  ['hamstrings', 'Hamstrings'],
  ['glutes', 'Glutes'],
  ['adductors', 'Adductors'],
  ['abductors', 'Abductors'],
  ['calves', 'Calves'],
  ['tibialis', 'Tibialis']
];

/** The muscle keys, in display order. */
export const MK = MUSCLES.map(m => m[0]);

/** A muscle's name by key. */
export const ML = Object.fromEntries(MUSCLES);

/** The muscles added in state schema v5: the migration adds them to saved
    library exercises whose library entry now lists them. */
export const NEW_MUSCLES_V5: readonly MuscleKey[] = ['serratus', 'rotatorCuff'];

/* The four muscles no ready-made routine trains directly (V: as targets
   they made every routine read as short): never a focus, never fitted to a
   routine, and, as every muscle outside TARGETED below, with no target until the lifter gives one
   (hasTargetIn). Their bands have no dose-response data behind them. A
   convention, said so in the Guide. */
export const TRACK_ONLY: ReadonlySet<string> = new Set(['serratus', 'rotatorCuff', 'neck', 'tibialis']);

/* The muscles with a weekly target by default (V 2026-10-24):
   those lifters train directly for size, which the dose-response research
   measures (Pelland 2025; docs/EVIDENCE.md). Every other muscle, the four
   above and traps, forearms, front delts, lower back, obliques, adductors
   and abductors, is counted and shown with no target until the lifter gives
   it one (hasTargetIn, profile.ts): targets nobody set, unsourced, would
   read almost every routine as short. */
/** The muscles with a default weekly target. */
export const TARGETED: ReadonlySet<MuscleKey> = new Set<MuscleKey>([
  'chest',
  'lats',
  'upperBack',
  'sideDelts',
  'rearDelts',
  'biceps',
  'triceps',
  'quads',
  'hamstrings',
  'glutes',
  'calves',
  'abs'
]);

/** The weekly hard sets typical for a major muscle in the dose-response studies, lowest and highest (10 to 20; Pelland 2025, Currier 2026): typical, not a ceiling. */
export const USUAL_RANGE = [10, 20] as const;
/** A muscle whose default minimum is at least MAJOR_MIN is a major one, which USUAL_RANGE is about. */
export const MAJOR_MIN = 8;

/** The default weekly hard-set band for each muscle, [minimum, maximum]
    (CLAUDE.md, Evidence base: 10 to 20 for the major muscles is typical, not
    a ceiling). The type requires a band for every muscle. */
export const BANDS: Readonly<Record<MuscleKey, readonly [number, number]>> = {
  chest: [10, 20],
  serratus: [2, 8],
  lats: [10, 20],
  upperBack: [10, 20],
  traps: [6, 16],
  lowerBack: [3, 10],
  frontDelts: [4, 12],
  sideDelts: [10, 20],
  rearDelts: [8, 16],
  rotatorCuff: [2, 8],
  biceps: [10, 20],
  triceps: [10, 20],
  forearms: [4, 12],
  abs: [6, 16],
  obliques: [3, 10],
  neck: [2, 10],
  quads: [10, 20],
  hamstrings: [10, 20],
  glutes: [8, 16],
  adductors: [4, 12],
  abductors: [4, 12],
  calves: [8, 16],
  tibialis: [2, 8]
};

// Twenty-three spokes is unreadable on a phone, so the balance radar groups
// them into eight regions. Every muscle belongs to exactly one region; the
// serratus and rotator cuff sit with the shoulders because they move and
// steady the shoulder blade and joint.
export const REGIONS: readonly (readonly [string, readonly MuscleKey[]])[] = [
  ['Chest', ['chest']],
  ['Back', ['lats', 'upperBack', 'traps', 'lowerBack']],
  ['Shoulders', ['frontDelts', 'sideDelts', 'rearDelts', 'rotatorCuff', 'serratus']],
  ['Arms', ['biceps', 'triceps', 'forearms']],
  ['Core', ['abs', 'obliques', 'neck']],
  ['Quads', ['quads', 'adductors']],
  ['Posterior', ['hamstrings', 'glutes', 'abductors']],
  ['Calves', ['calves', 'tibialis']]
];
/** The regions that are the legs. */
const LEGS = ['Quads', 'Posterior', 'Calves'];
/** The parts of the body lifters train together, each with its muscles: the regions, the legs as one. */
export const PARTS: readonly (readonly [string, readonly MuscleKey[]])[] = [
  ...REGIONS.filter(r => !LEGS.includes(r[0]) && r[0] !== 'Core'),
  ['Legs', REGIONS.filter(r => LEGS.includes(r[0])).flatMap(r => r[1])],
  ...REGIONS.filter(r => r[0] === 'Core')
];

/* ---------- joints ---------- */

/* Joints, so a sore knee or elbow can be flagged as a muscle can. A joint flag marks the exercises that load it,
   by movement pattern and main muscle, the same way a muscle flag does:
   targets pause, loads cap at last time, 3 or more reps in reserve. Which
   exercises load which joint is a judgment, stated in the sheet. The muscle
   lists (weekly targets, Pick for me) are unchanged by a joint flag. */
export const JOINTS: readonly (readonly [string, string])[] = [
  ['j_knee', 'Knee'],
  ['j_hip', 'Hip'],
  ['j_shoulder', 'Shoulder'],
  ['j_elbow', 'Elbow'],
  ['j_wrist', 'Wrist']
];

/** The joint keys, and a joint's name by key. */
export const JK = JOINTS.map(j => j[0]);
export const JL = Object.fromEntries(JOINTS);

/** The name of an injury flag: a muscle's or a joint's, else the key itself. */
export const injLabel = (k: string): string => ML[k] || JL[k] || k;

/* Which joints a flag holds a lift back for: the ones most likely to be hurt by it, a judgment, not every joint that
   moves. A library lift states its own (LIB). A lifter's own exercise is read by its movement, its main muscle and the
   words of its name. */
/** The joints an exercise loads (above), as JOINTS' keys. */
export function exJoints(e: Moved & Pick<Exercise, 'primary' | 'equip'>): string[] {
  const row = statedRow(e);
  if (row) {
    const [, , , , , , , , joints] = row;
    return joints ? joints.split(' ').map(j => 'j_' + j) : [];
  }
  const p = patternOf(e),
    n = String(e.name || '').toLowerCase(),
    m = e.primary,
    upper = !['quads', 'hamstrings', 'glutes', 'adductors', 'abductors', 'calves', 'tibialis', 'neck'].includes(m),
    out: string[] = [];
  if (p === 'squat' || m === 'quads' || /leg curl|nordic|glute.ham|lunge|step-up|split squat/.test(n))
    out.push('j_knee');
  if (
    m !== 'neck' &&
    (p === 'hinge' || p === 'squat' || ['glutes', 'adductors', 'abductors'].includes(m) || /thrust|bridge/.test(n))
  )
    out.push('j_hip');
  if (
    (['press', 'fly', 'raise', 'vpull', 'pullover', 'rearfly'].some(x => x === p) &&
      upper &&
      !['abs', 'obliques'].includes(m)) ||
    ['chest', 'frontDelts', 'sideDelts', 'rearDelts', 'rotatorCuff'].includes(m) ||
    /\bdips?\b|face pull|upright/.test(n)
  )
    out.push('j_shoulder');
  if (
    (upper && (p === 'vpull' || p === 'row')) ||
    ['biceps', 'triceps', 'forearms'].includes(m) ||
    /\bdips?\b|close.grip|skull/.test(n)
  )
    out.push('j_elbow');
  if (
    m === 'forearms' ||
    (p === 'curl' && m === 'biceps') ||
    /push-up|front squat|\bdips?\b|wrist/.test(n) ||
    (p === 'press' && ['barbell', 'dumbbell'].includes(e.equip))
  )
    out.push('j_wrist');
  return out;
}

/* ---------- equipment, cardio and the tape ---------- */

/** The equipment kinds an exercise can have, key and name, and a name by key. */
export const EQUIP: readonly (readonly [string, string])[] = [
  ['barbell', 'Barbell'],
  ['dumbbell', 'Dumbbell'],
  ['cable', 'Cable'],
  ['machine', 'Machine'],
  ['smith', 'Smith Machine'],
  ['landmine', 'Landmine'],
  ['bodyweight', 'Bodyweight'],
  ['other', 'Other']
];
export const EQL = Object.fromEntries(EQUIP);

/* Machines, cables and the Smith machine differ from one to the next (a pin, a pulley, a counterweight), so a lift on
   one has its readings per machine and picks its machine in its ⋯ menu (390 C); plates and dumbbells weigh the same
   at every gym, so a free weight keeps New machine or gym. */
/** Whether a lift is done on a machine, a cable or a Smith machine, so its menu offers Machine (above). */
export const onMachines = (ex: { equip: string }): boolean =>
  ex.equip === 'machine' || ex.equip === 'cable' || ex.equip === 'smith';
/* What a lift is done on, by the word lifters use (item 171; V 2026-12-21: "whatever makes most sense from real
   world pov"): a machine, cable or Smith lift's is its Machine, any other lift's its Equipment (a bench, a station, a
   set of dumbbells, a gym). One sheet and one behavior for both. */
/** The word for what lift `e` is done on (above). */
export const gearWord = (e: { equip: string }): 'Machine' | 'Equipment' => (onMachines(e) ? 'Machine' : 'Equipment');

// Plate-loaded machines in the built-in library. Selectorized versions exist,
// so this is only the default; the exercise editor can change it.
export const PLATE_SIDE_IDS: readonly string[] = [
  'hackSquat',
  'pendulum',
  'legPress',
  'legPressCalf',
  'beltSquat',
  'machHipThrust'
];

/** Cardio and mobility kinds, and when they were done against the lifting. */
export const CARDIO: readonly (readonly [string, string])[] = [
  ['walk', 'Treadmill Walk'],
  ['incline', 'Incline Walk'],
  ['elliptical', 'Elliptical'],
  ['bike', 'Bike'],
  ['stairs', 'Stair Climber'],
  ['rower', 'Rower'],
  ['run', 'Run'],
  ['hiit', 'HIIT'],
  ['mobility', 'Mobility / Stretching'],
  ['other', 'Other']
];
export const CARDIOL = Object.fromEntries(CARDIO);
export const CWHEN: readonly (readonly [string, string])[] = [
  ['pre', 'Before Lifting'],
  ['post', 'After Lifting'],
  ['solo', 'On Its Own']
];
export const CWHENL = Object.fromEntries(CWHEN);

/** The tape measurements, key and name. */
export const MEAS: readonly (readonly [string, string])[] = [
  ['arm', 'Arm'],
  ['forearm', 'Forearm'],
  ['chest', 'Chest'],
  ['waist', 'Waist'],
  ['thigh', 'Thigh'],
  ['calf', 'Calf'],
  ['neck', 'Neck']
];

/* ---------- the exercise library ---------- */

/* Share of bodyweight an exercise actually moves. Only push-ups are measured
   (force plates, Ebben 2011: 64% on the floor, about 70% feet on a 30 cm
   box). A deficit adds depth, not load, so it stays at 64%. Pull-ups, chin-ups,
   dips and hangs count the whole body, as lifting studies count them (the
   pull-up's 1RM is body mass plus the load added, Sanchez-Moreno 2017): segment
   tables would give about 95%, the hands and forearms barely moving, a
   difference kept simple (V, 2026-12-15). The rest are estimates from segment
   masses (de Leva 1996) and are editable per exercise. Only a user edit is
   stored. */
export const BWF: Readonly<Record<string, number>> = {
  assistPullup: 1,
  assistDip: 1,
  pullup: 1,
  chinup: 1,
  dips: 1,
  triDips: 1,
  pushup: 0.64,
  deficitPushup: 0.64,
  declinePushup: 0.7,
  invertedRow: 0.6,
  hyperext: 0.6,
  hangingLegRaise: 0.35,
  abWheel: 0.5,
  dragonFlag: 0.7,
  neckBridge: 0.3,
  sissy: 0.85,
  revNordic: 0.85,
  nordic: 0.85,
  ghr: 0.85,
  plank: 0.65,
  sidePlank: 0.6,
  deadHang: 1,
  neckBridgeHold: 0.3,
  wallSit: 0.7,
  pushupPlus: 0.64,
  kneeRaise: 0.3,
  reverseCrunch: 0.3,
  crunch: 0.3,
  russianTwist: 0.4,
  copenhagen: 0.5
};
/** The machine that builds up to a lift many can't do once at first: offered under it until a first rep is logged. */
export const EASIER: Readonly<Record<string, string>> = {
  pullup: 'assistPullup',
  chinup: 'assistPullup',
  dips: 'assistDip',
  triDips: 'assistDip'
};

// id, name, primary, secondary, equipment, flags (b = bodyweight plus added load, r = less common), note
// (also s = one side at a time, t = timed, a = assisted; the type checks that each row's main muscle
// is a muscle key, not the helper muscles, which are one string), its movement, and the joints a flag on which holds it
// back (Movement, exJoints)
// A table, one exercise a line, so a row can be read and checked whole; the formatter would spread each over eight lines.
// prettier-ignore
export const LIB: readonly LibRow[] = [
['bench','Barbell Bench Press','chest','frontDelts triceps','barbell','','','press','shoulder wrist'],
['pauseBench','Paused Bench Press','chest','frontDelts triceps','barbell','r','A full stop on the chest, as in a meet, then press.','press','shoulder wrist'],
['floorPress','Floor Press','chest','triceps frontDelts','barbell','r','Lying on the floor: the upper arms stop on it, so the range is shorter.','press','shoulder wrist'],
['incBench','Incline Barbell Bench Press','chest','frontDelts triceps','barbell','','Low incline (about 30°) keeps the chest as the prime mover.','press','shoulder wrist'],
['dbBench','DB Bench Press','chest','frontDelts triceps','dumbbell','','','press','shoulder wrist'],
['incDb','Incline DB Press','chest','frontDelts triceps','dumbbell','','','press','shoulder wrist'],
['smithInc','Smith Incline Press','chest','frontDelts triceps','smith','','','press','shoulder'],
['machPress','Machine Chest Press','chest','frontDelts triceps','machine','','','press','shoulder'],
['dips','Dips (Chest Lean)','chest','triceps frontDelts','bodyweight','b','Log added load only. Bodyweight is added automatically for trends.','press','shoulder elbow wrist'],
['pecDeck','Pec Deck Fly','chest','frontDelts','machine','','','fly','shoulder'],
['cableFly','Cable Fly','chest','frontDelts','cable','','','fly','shoulder'],
['lowHighFly','Low-to-High Cable Fly','chest','frontDelts','cable','r','Arcs upward from hip height. Biases the upper (clavicular) chest.','fly','shoulder'],
['highLowFly','High-to-Low Cable Fly','chest','','cable','r','Arcs downward. Biases the lower (sternal) chest.','fly','shoulder'],
['dbFly','DB Fly','chest','frontDelts','dumbbell','','','fly','shoulder'],
['pushup','Push-Up','chest','triceps frontDelts serratus','bodyweight','b','','press','shoulder wrist'],
['deficitPushup','Deficit Push-Up','chest','triceps frontDelts serratus','bodyweight','br','Hands on handles or plates so the chest drops below hand level.','press','shoulder wrist'],
['declinePushup','Decline Push-Up (Feet Raised)','chest','frontDelts triceps serratus','bodyweight','b',`Feet on a bench: about ${BWF.declinePushup * PERCENT}% of bodyweight, against ${BWF.pushup * PERCENT}% for a floor push-up.`,'press','shoulder wrist'],
['pullup','Pull-Up','lats','biceps upperBack','bodyweight','b','Log added load only. Bodyweight is added automatically for trends.','vpull','shoulder elbow'],
['chinup','Chin-Up','lats','biceps upperBack','bodyweight','b','','vpull','shoulder elbow'],
['assistPullup','Assisted Pull-Up (Machine)','lats','biceps upperBack','machine','ba','Type the help the machine gives. Less help is progress.','vpull','shoulder elbow'],
['assistDip','Assisted Dip (Machine)','chest','triceps frontDelts','machine','ba','Type the help the machine gives. Less help is progress.','press','shoulder elbow wrist'],
['latPulldown','Lat Pulldown','lats','biceps upperBack','cable','','','vpull','shoulder elbow'],
['singlePulldown','Single-Arm Cable Pulldown','lats','biceps','cable','rs','Kneeling. Drive the elbow toward the hip with a long stretch at the top.','vpull','shoulder elbow'],
['straightArm','Straight-Arm Cable Pulldown','lats','','cable','','','pullover','shoulder'],
['dbPullover','DB Pullover','lats','chest serratus','dumbbell','','','pullover','shoulder'],
['landmineRow','Landmine T-Bar Row','upperBack','lats biceps rearDelts','landmine','','','row','elbow'],
['meadowsRow','Meadows Row','lats','upperBack biceps rearDelts','landmine','rs','Single-arm landmine row from a staggered stance. Big stretch.','row','elbow'],
['cableRow','Seated Cable Row','upperBack','lats biceps rearDelts','cable','','','row','elbow'],
['bbRow','Barbell Row','upperBack','lats biceps rearDelts lowerBack','barbell','','','row','elbow'],
['dbRow','One-Arm DB Row','lats','upperBack biceps','dumbbell','s','','row','elbow'],
['krocRow','Kroc Row','lats','upperBack biceps forearms','dumbbell','rs','Heavy, high-rep one-arm DB row with controlled body english. Trains grip hard.','row','elbow'],
['sealRow','Seal Row','upperBack','lats rearDelts biceps','barbell','r','Face down on a raised bench. Takes the lower back out of rowing.','row','elbow'],
['machRow','Chest-Supported Machine Row','upperBack','lats biceps rearDelts','machine','','','row','elbow'],
['invertedRow','Inverted Row','upperBack','lats biceps','bodyweight','b','','row','elbow'],
['rackPull','Rack Pull','upperBack','traps lowerBack glutes forearms','barbell','','','hinge','hip'],
['kelsoShrug','Kelso Shrug','upperBack','traps','other','r','Chest-supported. Pinch the shoulder blades together without bending the arms. Mid traps and rhomboids.','shrug',''],
['bbShrug','Barbell Shrug','traps','forearms','barbell','','','shrug',''],
['dbShrug','DB Shrug','traps','forearms','dumbbell','','','shrug',''],
['hyperext','45° Hyperextension','lowerBack','glutes hamstrings','bodyweight','b','Rounding the upper back slightly shifts work toward the glutes.','hinge','hip'],
['reverseHyper','Reverse Hyperextension','glutes','lowerBack hamstrings','machine','r','Torso fixed, legs swing up. Hip extension with low spinal compression.','hinge','hip'],
['goodMorning','Good Morning','hamstrings','lowerBack glutes','barbell','','','hinge','hip'],
['seatedDbPress','Seated DB Shoulder Press','frontDelts','sideDelts triceps serratus','dumbbell','','','press','shoulder wrist'],
['ohp','Standing Overhead Press','frontDelts','sideDelts triceps serratus','barbell','','','press','shoulder wrist'],
['machShoulder','Machine Shoulder Press','frontDelts','sideDelts triceps serratus','machine','','','press','shoulder'],
['landminePress','Half-Kneeling Landmine Press','frontDelts','chest triceps serratus','landmine','rs','Arced pressing path that many cranky shoulders tolerate well.','press','shoulder'],
['zPress','Z Press','frontDelts','sideDelts triceps abs serratus','barbell','r','Seated on the floor, legs straight, no back support. Exposes core and upper-back weak links.','press','shoulder wrist'],
['dbLateral','DB Lateral Raise','sideDelts','','dumbbell','','','raise','shoulder'],
['cableLateral','Cable Lateral Raise','sideDelts','','cable','','','raise','shoulder'],
['leanAwayLat','Lean-Away Lateral Raise','sideDelts','','dumbbell','rs','Hold a post and lean away. Loads the bottom range that standard raises miss.','raise','shoulder'],
['machLateral','Machine Lateral Raise','sideDelts','','machine','','','raise','shoulder'],
['cableY','Cable Y-Raise','sideDelts','traps','cable','r','Arms travel up and out in a Y. Side delts plus lower traps.','raise','shoulder'],
['luRaise','Lu Raise','sideDelts','frontDelts traps serratus','dumbbell','r','Light plates or DBs raised to overhead with straight arms.','raise','shoulder'],
['uprightRow','Wide-Grip Cable Upright Row','sideDelts','traps','cable','','','row','shoulder elbow'],
['reversePecDeck','Reverse Pec Deck (Rear Delt Fly)','rearDelts','upperBack rotatorCuff','machine','','','rearfly','shoulder'],
['facePull','Face Pull','rearDelts','upperBack traps rotatorCuff','cable','','','rearfly','shoulder'],
['cableRearFly','Cross-Body Cable Rear Delt Fly','rearDelts','upperBack rotatorCuff','cable','s','','rearfly','shoulder'],
['ohCableExt','Overhead Cable Triceps Extension','triceps','','cable','','Long head at long length. In a trial it grew the triceps more than pushdowns.','ext','elbow'],
['pressdown','Triceps Pressdown','triceps','','cable','','','ext','elbow'],
['skull','EZ-Bar Skull Crusher','triceps','','barbell','','','ext','elbow'],
['jmPress','JM Press','triceps','chest','barbell','r','Hybrid of close-grip bench and skull crusher. The Smith version is easier to learn.','ext','elbow'],
['cgBench','Close-Grip Bench Press','triceps','chest frontDelts','barbell','','','press','shoulder elbow wrist'],
['katana','Katana Triceps Extension','triceps','','cable','rs','Single arm from a low cable, extending overhead across the body.','ext','elbow'],
['tatePress','Tate Press','triceps','','dumbbell','r','Elbows flare out as the DBs lower toward the chest.','ext','elbow'],
['triDips','Dips (Upright, Triceps Focus)','triceps','chest frontDelts','bodyweight','b','','press','shoulder elbow wrist'],
['inclineCurl','Incline DB Curl','biceps','','dumbbell','','Shoulder extended, so the long head works at long length.','curl','elbow wrist'],
['bayesianCurl','Bayesian Cable Curl','biceps','','cable','r','Face away from a low cable with the arm behind the torso. Tension at long length.','curl','elbow wrist'],
['preacher','Preacher Curl','biceps','','barbell','','','curl','elbow wrist'],
['spiderCurl','Spider Curl','biceps','','dumbbell','r','Chest on an incline bench, arms hanging. Tension at short length.','curl','elbow wrist'],
['bbCurl','Barbell Curl','biceps','forearms','barbell','','','curl','elbow wrist'],
['cableCurl','Cable Curl','biceps','','cable','','','curl','elbow wrist'],
['hammer','Hammer Curl','biceps','forearms','dumbbell','','','curl','elbow wrist'],
['dragCurl','Drag Curl','biceps','','barbell','r','The bar stays against the torso while the elbows travel back.','curl','elbow wrist'],
['zottman','Zottman Curl','biceps','forearms','dumbbell','r','Palms up on the way up, palms down on the way down.','curl','elbow wrist'],
['reverseCurl','Reverse EZ Curl','forearms','biceps','barbell','','','curl','elbow wrist'],
['wristCurl','Wrist Curl','forearms','','barbell','','','grip','elbow wrist'],
['revWristCurl','Reverse Wrist Curl','forearms','','barbell','','','grip','elbow wrist'],
['wristRoller','Wrist Roller','forearms','','other','r','Log one full roll up and down as one rep.','grip','elbow wrist'],
['cableCrunch','Cable Crunch','abs','','cable','','','core',''],
['hangingLegRaise','Hanging Leg Raise','abs','','bodyweight','b','Curl the pelvis up. Swinging the legs only trains the hip flexors.','core','shoulder hip'],
['abWheel','Ab Wheel Rollout','abs','lats','bodyweight','b','','core','shoulder'],
['dragonFlag','Dragon Flag','abs','','bodyweight','br','Lower slowly as one rigid unit. Use negatives until full reps are possible.','core',''],
['declineCrunch','Weighted Decline Crunch','abs','','other','','','core',''],
['woodchop','Cable Woodchop','obliques','abs','cable','s','Log reps per side.','core',''],
['pallof','Pallof Press','obliques','abs','cable','rs','Anti-rotation press. Log reps per side.','core',''],
['sideBend','DB Side Bend','obliques','','dumbbell','s','','core',''],
['neckCurl','Neck Flexion (Plate or Harness)','neck','','other','r','Start light and progress slowly.','neck',''],
['neckExt','Neck Extension (Harness)','neck','traps','other','r','Start light and progress slowly.','neck',''],
['neckBridge','Neck Bridge','neck','','bodyweight','br','Controlled range. Build tolerance gradually.','neck',''],
['hackSquat','Hack Squat','quads','glutes adductors','machine','','','squat','knee hip'],
['pendulum','Pendulum Squat','quads','glutes adductors','machine','','','squat','knee hip'],
['legPress','Leg Press','quads','glutes adductors','machine','','','squat','knee hip'],
['beltSquat','Belt Squat','quads','glutes adductors','machine','r','Loads the legs with no spinal compression.','squat','knee hip'],
['backSquat','Barbell Back Squat','quads','glutes adductors lowerBack','barbell','','','squat','knee hip'],
['pauseSquat','Pause Squat','quads','glutes adductors lowerBack','barbell','r','A full stop of about 2 seconds at the bottom, then up.','squat','knee hip'],
['frontSquat','Front Squat','quads','glutes adductors','barbell','','','squat','knee hip wrist'],
['smithSquat','Smith Squat','quads','glutes adductors','smith','','','squat','knee hip'],
['bss','Bulgarian Split Squat','quads','glutes adductors','dumbbell','s','','squat','knee hip'],
['walkingLunge','Walking Lunge','quads','glutes adductors','dumbbell','','','squat','knee hip'],
['legExt','Leg Extension','quads','','machine','','','ext','knee'],
['sissy','Sissy Squat','quads','','bodyweight','br','Knees travel forward while the hips stay extended. Rectus femoris at long length.','squat','knee'],
['revNordic','Reverse Nordic','quads','','bodyweight','br','Kneeling lean-back. Start with a short range.','ext','knee'],
['cossack','Cossack Squat','adductors','quads glutes','other','rs','Deep side-to-side squat. Adductors at long length.','squat','knee hip'],
['adductor','Hip Adductor Machine','adductors','','machine','','','hip','hip'],
['abductor','Hip Abductor Machine','abductors','glutes','machine','','','hip','hip'],
['sldl','Stiff-Leg Deadlift','hamstrings','glutes lowerBack','barbell','','','hinge','hip'],
['rdl','Romanian Deadlift','hamstrings','glutes lowerBack','barbell','','','hinge','hip'],
['dbRdl','DB Romanian Deadlift','hamstrings','glutes lowerBack','dumbbell','','','hinge','hip'],
['deadlift','Conventional Deadlift','glutes','hamstrings lowerBack quads traps forearms','barbell','','','hinge','hip'],
['sumoDl','Sumo Deadlift','glutes','quads adductors hamstrings lowerBack traps forearms','barbell','','Wide stance, hands inside the knees.','hinge','hip'],
['powerClean','Power Clean','glutes','hamstrings quads traps upperBack','barbell','r','The bar from the floor to the shoulders in one fast pull. Add load only while the bar stays fast.','hinge','knee hip wrist'],
['kbSwing','Kettlebell Swing','glutes','hamstrings lowerBack','other','','A hip snap, not a squat: the arms only guide the bell. Enter the bell\'s weight.','hinge','hip'],
['seatedCurl','Seated Leg Curl','hamstrings','','machine','','In a trial it grew the hamstrings more than lying curls.','curl','knee'],
['lyingCurl','Lying Leg Curl','hamstrings','','machine','','','curl','knee'],
['nordic','Nordic Hamstring Curl','hamstrings','','bodyweight','br','Very demanding eccentric. Use a band or partial range until full reps are possible.','curl','knee'],
['ghr','Glute-Ham Raise','hamstrings','glutes','bodyweight','br','','curl','knee'],
['hipThrust','Barbell Hip Thrust','glutes','hamstrings','barbell','','','hinge','hip'],
['pullThrough','Cable Pull-Through','glutes','hamstrings','cable','r','Hip hinge facing away from a low cable.','hinge','hip'],
['kickback','Cable Glute Kickback','glutes','','cable','s','','hip','hip'],
['standCalf','Standing Calf Raise','calves','','machine','','Full stretch at the bottom with a pause.','calf',''],
['seatedCalf','Seated Calf Raise','calves','','machine','','Bent knee shifts the work to the soleus.','calf',''],
['legPressCalf','Leg Press Calf Raise','calves','','machine','','','calf',''],
['tibRaise','Tibialis Raise','tibialis','','other','r','Back against a wall, heels down, raise the toes. The shin muscle is rarely trained.','calf',''],
// v5 additions. The first library leaned on less common, evidence-flagged
// variations and left out staples, the plain dumbbell curl among them. These
// fill every muscle's everyday options, plus direct work for the two new
// muscles.
['dbCurl','DB Curl','biceps','forearms','dumbbell','','Standing or seated, both arms or alternating.','curl','elbow wrist'],
['ezCurl','EZ-Bar Curl','biceps','forearms','barbell','','The angled grip is easier on the wrists than a straight bar.','curl','elbow wrist'],
['concCurl','Concentration Curl','biceps','','dumbbell','s','','curl','elbow wrist'],
['machCurl','Machine Biceps Curl','biceps','','machine','','','curl','elbow wrist'],
['declineBench','Decline Barbell Bench Press','chest','triceps frontDelts','barbell','','Biases the lower (sternal) chest.','press','shoulder wrist'],
['smithBench','Smith Machine Bench Press','chest','frontDelts triceps','smith','','','press','shoulder'],
['incMachPress','Incline Machine Press','chest','frontDelts triceps','machine','','','press','shoulder'],
['incDbFly','Incline DB Fly','chest','frontDelts','dumbbell','','Upper chest at a long length.','fly','shoulder'],
['ngPulldown','Close-Grip Neutral Pulldown','lats','biceps upperBack','cable','','','vpull','shoulder elbow'],
['machHighRow','Machine High Row','lats','upperBack biceps','machine','','','vpull','shoulder elbow'],
['machPullover','Machine Pullover','lats','','machine','r','Lats through a full arc with no biceps limit.','pullover','shoulder'],
['csDbRow','Chest-Supported DB Row','upperBack','lats rearDelts biceps','dumbbell','','Face down on an incline bench, so the lower back stays out of it.','row','elbow'],
['pendlayRow','Pendlay Row','upperBack','lats biceps rearDelts lowerBack','barbell','r','Each rep starts dead on the floor.','row','elbow'],
['trapBarDl','Trap Bar Deadlift','glutes','quads hamstrings lowerBack traps forearms','barbell','','More upright and easier on the lower back than a straight bar.','hinge','hip'],
['arnold','Arnold Press','frontDelts','sideDelts triceps serratus','dumbbell','','','press','shoulder wrist'],
['smithOhp','Smith Machine Shoulder Press','frontDelts','sideDelts triceps serratus','smith','','','press','shoulder'],
['dbFrontRaise','DB Front Raise','frontDelts','','dumbbell','','','raise','shoulder'],
['cableFrontRaise','Cable Front Raise','frontDelts','','cable','','','raise','shoulder'],
['dbRearFly','Bent-Over DB Rear Delt Fly','rearDelts','upperBack rotatorCuff','dumbbell','','','rearfly','shoulder'],
['ohDbExt','Overhead DB Triceps Extension','triceps','','dumbbell','','One dumbbell, both hands. Long head at a long length.','ext','elbow'],
['ropePressdown','Rope Triceps Pressdown','triceps','','cable','','','ext','elbow'],
['triKickback','Triceps Kickback','triceps','','cable','s','Cable keeps tension at lockout; a dumbbell works too.','ext','elbow'],
['machDip','Seated Dip Machine','triceps','chest frontDelts','machine','','','press','shoulder elbow wrist'],
['machCrunch','Machine Crunch','abs','','machine','','','core',''],
['kneeRaise',"Captain's Chair Knee Raise",'abs','','bodyweight','b','Curl the pelvis up at the top, not just the knees.','core','hip'],
['reverseCrunch','Reverse Crunch','abs','','bodyweight','b','','core',''],
['crunch','Crunch','abs','','bodyweight','b','','core',''],
['russianTwist','Russian Twist','obliques','abs','bodyweight','b','Log reps per side or total, the same way each time.','core',''],
['neckLat','Neck Lateral Flexion (Plate or Band)','neck','','other','rs','Start light and progress slowly.','neck',''],
['neckMachine','4-Way Neck Machine','neck','traps','machine','r','Start light. Note which direction in the exercise note.','neck',''],
['goblet','Goblet Squat','quads','glutes adductors','dumbbell','','','squat','knee hip'],
['revLunge','Reverse Lunge','quads','glutes adductors','dumbbell','s','Stepping back is easier on the knees than a forward lunge.','squat','knee hip'],
['stepUp','Step-Up','quads','glutes','dumbbell','s','','squat','knee hip'],
['standCurl','Standing Single-Leg Curl','hamstrings','','machine','s','','curl','knee'],
['slRdl','Single-Leg RDL','hamstrings','glutes','dumbbell','rs','','hinge','hip'],
['gluteBridge','Barbell Glute Bridge','glutes','hamstrings','barbell','','','hinge','hip'],
['machHipThrust','Machine Hip Thrust','glutes','hamstrings','machine','','','hinge','hip'],
['cableAbduction','Cable Hip Abduction','abductors','glutes','cable','s','','hip','hip'],
['slCalf','Single-Leg DB Calf Raise','calves','','dumbbell','s','Full stretch at the bottom with a pause.','calf',''],
['donkeyCalf','Donkey Calf Raise','calves','','machine','r','Hips bent, so the calves work at a longer length.','calf',''],
['pushupPlus','Push-Up Plus','serratus','chest triceps','bodyweight','b','At the top, keep pushing the floor away so the shoulder blades wrap forward.','press','shoulder wrist'],
['serratusPunch','Cable Serratus Punch','serratus','','cable','rs','Arm straight. Reach forward past lockout by moving only the shoulder blade.','press','shoulder'],
['cableER','Cable External Rotation','rotatorCuff','','cable','s','Elbow at your side, forearm rotates out. Light and slow.','rotation','shoulder'],
['sideLyingER','Side-Lying DB External Rotation','rotatorCuff','rearDelts','dumbbell','s','Light and slow; stop well short of any pinch.','rotation','shoulder'],
['platePinch','Plate Pinch Hold','forearms','','other','rt','Timed: pinch plates smooth side out. Log seconds and the total plate weight.','grip','elbow wrist'],
['copenhagen','Copenhagen Plank','adductors','obliques','bodyweight','brts','Timed side plank with the top leg on a bench, per side. Start with the knee on the bench.','hip','hip'],
// Timed holds (flag t): the reps column holds seconds. No e1RM is estimated from them.
['plank','Plank','abs','obliques','bodyweight','bt','Timed hold: log seconds. Add a plate on your back once the top of the range is easy.','core',''],
['sidePlank','Side Plank','obliques','abs','bodyweight','bts','Timed hold, per side: log seconds.','core',''],
['deadHang','Dead Hang','forearms','lats','bodyweight','bt','Timed hang from a bar: log seconds. Builds grip endurance.','grip','shoulder elbow wrist'],
['neckBridgeHold','Neck Bridge Hold','neck','','bodyweight','brt','Timed isometric: log seconds. Build tolerance gradually.','neck',''],
['wallSit','Wall Sit','quads','','bodyweight','brt','Timed hold with thighs parallel: log seconds.','squat','knee'],
['farmerHold','Farmer Carry or Hold','forearms','traps upperBack','dumbbell','rt','Timed: log seconds and the load in each hand.','grip','elbow wrist'],
];

/* Most common (V: 53 marked Common was too many to help). The lifts
   in the top 25 of logged sets, overall or for men or women, in a 2025 count
   of over 700,000 lifters' logs: measured, not picked (its source is named in
   docs/EVIDENCE.md, never on screen). Shown as a Most Common tag, first in the
   exercise picker, and a filter in the library.
   Nothing stored: it follows the library id, and an exercise someone marks
   as less common is not called most common. */
export const COMMON: ReadonlySet<string> = new Set([
  'bench',
  'backSquat',
  'deadlift',
  'latPulldown',
  'ohp',
  'bbRow',
  'dbLateral',
  'legExt',
  'legPress',
  'bbCurl',
  'pressdown',
  'incDb',
  'dbCurl',
  'pullup',
  'cableRow',
  'ropePressdown',
  'lyingCurl',
  'dbRow',
  'seatedDbPress',
  'rdl',
  'seatedCurl',
  'hammer',
  'cableFly',
  'dbBench',
  'facePull',
  'cgBench',
  'hipThrust',
  'bss',
  'sldl',
  'abductor'
]);

/** Shown as Most common: a library lift in COMMON that the lifter has not
    marked less common (a custom exercise never is). */
export const isCommon = (
  e: (Pick<Exercise, 'id'> & Partial<Pick<Exercise, 'custom' | 'rare'>>) | null | undefined
): boolean => !!e && !e.custom && !e.rare && COMMON.has(e.id);

/* A log holds every built-in lift by name (normalize puts the library's own
   records in beside the lifter's, and the save keeps them), so a lift the
   library renames keeps its old name on every phone that saved before,
   unless the log reads it again on load. So the names the library
   gave a lift before are kept here by id: a log holding one of them
   reads the lift by its name now (normalize), a name the lifter typed stays,
   and an import naming the lift as before still finds it (impMatch). */
/* Every name took Apple's title style later (V, 2026-12-03). Those lifts read by the name in the title style where a log
   holds the one before (normalize), and are saved, sent and compared by the one before (merge.ts savedAs), as a
   refiled lift's equipment is: so the rename rewrites no log, and the copy an older build holds is the same record. */
/** The name a built-in lift is saved by, by id, where the name it reads by took the title style: the one every log holds. */
const LIB_NAMES_SAVED: Readonly<Record<string, string>> = {
  dips: 'Dips (chest lean)',
  pushup: 'Push-up',
  deficitPushup: 'Deficit Push-up',
  declinePushup: 'Decline Push-up (feet raised)',
  pullup: 'Pull-up',
  chinup: 'Chin-up',
  assistPullup: 'Assisted Pull-up (machine)',
  assistDip: 'Assisted Dip (machine)',
  triDips: 'Dips (upright, triceps focus)',
  neckCurl: 'Neck Flexion (plate or harness)',
  neckExt: 'Neck Extension (harness)',
  neckLat: 'Neck Lateral Flexion (plate or band)',
  pushupPlus: 'Push-up Plus'
};
/** The names the library gave a built-in lift before it renamed it, by id: Reverse Pec Deck until r66, and each name saved
    as before the title style (LIB_NAMES_SAVED). */
export const LIB_NAMES_BEFORE: Readonly<Record<string, readonly string[]>> = {
  reversePecDeck: ['Reverse Pec Deck'],
  ...Object.fromEntries(Object.entries(LIB_NAMES_SAVED).map(([id, name]) => [id, [name]]))
};
/** The name the library gives lift `id` now, or undefined for a lift it does not hold. */
const LIB_NAME = new Map(LIB.map(([id, name]) => [id, name]));
/** The name lift `e` is saved as: the one before the title style where it holds the library's name now (above), else its own. */
export function nameAsSaved(e: { readonly id: string; readonly name: string; readonly custom?: boolean }): string {
  if (e.custom) return e.name;
  const was = LIB_NAMES_SAVED[e.id];
  return was !== undefined && e.name === LIB_NAME.get(e.id) ? was : e.name;
}

/* The same for a lift's equipment: a log holds the equipment the library gave a lift when it was saved, so a lift the
   library refiles keeps the old one on every phone that saved before. One the library gave before reads as the
   library's now; one the lifter picked in the exercise editor stays (V, 2026-11-17: the Preacher Curl is done on an EZ
   bar more often than on a machine, so the library files it with the barbells, as the EZ-Bar Curl is). */
/** The equipment the library gave a built-in lift before it refiled it, by id: the Preacher Curl's machine, before it was filed with the barbells. */
export const LIB_EQUIP_BEFORE: Readonly<Record<string, readonly string[]>> = {
  preacher: ['machine']
};
/** The equipment the library files a built-in lift with now, by id. */
const LIB_EQUIP = new Map(LIB.map(([id, , , , equip]) => [id, equip]));
/** The equipment the library files lift `id` with now, or undefined for a lift it does not hold. */
const libEquipOf = (id: string): string | undefined => LIB_EQUIP.get(id);
/* A refiled lift is read on its new equipment and saved, sent and compared with the old one, unless the lifter picked
   the old one since (equipOwn): so the refile rewrites no log (merge.ts savedAs), and the app's own sets spreadsheet,
   read back, reads it as the log it came from did (importflow.ts: a lift saved as a machine lift keeps its machines). */
/** The equipment lift `e` is saved as: the library's old one where it holds the library's present one unpicked
    (above), else its own. */
export function equipAsSaved(e: {
  readonly id: string;
  readonly equip: string;
  readonly custom?: boolean;
  readonly equipOwn?: true | undefined;
}): string {
  if (e.custom || e.equipOwn) return e.equip;
  const old = LIB_EQUIP_BEFORE[e.id];
  return old && old[0] !== undefined && e.equip === libEquipOf(e.id) ? old[0] : e.equip;
}

/* The same for a lift's note: a log holds the note the library gave when it was saved, and shows it as
   the lift's tip. The Guide's Sources name the studies and tips do not (V, 2026-11-08), so a note that is
   word for word one the library gave before reads as the library's note now; a note the lifter edited stays. */
/** The notes the library gave a built-in lift before it reworded them, by id, word for word: the three that named a study until 2.37. */
export const LIB_NOTES_BEFORE: Readonly<Record<string, readonly string[]>> = {
  declinePushup: ['Feet on a bench: about 70% of bodyweight, against 64% for a floor push-up (Ebben 2011).'],
  ohCableExt: ['Long head at long length. Grew the triceps more than pushdowns in a 2023 study (Maeo et al.).'],
  seatedCurl: ['Grew the hamstrings more than lying curls in a 2021 study (Maeo et al.).']
};

/** The library as exercise records, fresh objects on every call. */
export function libExercises(): Exercise[] {
  return LIB.map(([id, name, primary, sec, equip, flags, note]) => {
    const o: Exercise = {
      id,
      name,
      primary,
      secondary: sec ? sec.split(' ') : [],
      equip,
      bw: flags.includes('b'),
      rare: flags.includes('r'),
      perSide: flags.includes('s'),
      note,
      custom: false,
      archived: false
    };
    if (flags.includes('t')) o.timed = true;
    if (flags.includes('a')) o.assist = true;
    return o;
  });
}

/* ---------- what an exercise is ---------- */

/* A lift's movement, so a fly is replaced by a fly rather than a press that happens to share helper muscles. A library
   lift states its own (LIB), whatever the lifter calls it. A lifter's own exercise is read from its name, checked in
   order. */
const PATTERNS: readonly (readonly [Movement, RegExp])[] = [
  ['calf', /calf raise/],
  ['hinge', /hyperextension/],
  ['squat', /leg press|hack squat|pendulum/],
  ['rearfly', /rear delt|reverse pec|face pull/],
  ['pullover', /pullover|straight.arm/],
  ['fly', /\bfly|flye|pec deck/],
  ['ext', /pressdown|extension|kickback|skull|tate press|jm press/],
  ['vpull', /pulldown|pull-up|chin-up|high row/],
  ['row', /\brow\b/],
  ['curl', /curl|glute.ham/],
  ['press', /press|push-up|\bdips?\b|bench/],
  ['squat', /squat|lunge|step-up/],
  ['hinge', /deadlift|rdl|rack pull|good morning|pull-through|hip thrust|bridge|hyperextension|power clean|swing/],
  ['core', /leg raise|knee raise|crunch|rollout|dragon|plank|twist/],
  ['raise', /raise/],
  ['shrug', /shrug/]
];

/** What an exercise's movement and joints are read from: its id, else, for a lifter's own, its name. */
type Moved = { id?: string | undefined; name?: string | undefined; primary?: string | undefined } & Pick<
  Partial<Exercise>,
  'of' | 'from'
>;
const LIB_ROW = new Map(LIB.map(r => [r[0], r]));
/** The library's row for an exercise, or for the library lift a variation was made from and still trains the same muscle as; none for a lifter's own. */
function statedRow(e: Moved): LibRow | undefined {
  const own = LIB_ROW.get(e.id ?? '');
  if (own) return own;
  const base = LIB_ROW.get(e.of ?? e.from ?? '');
  return base && base[2] === e.primary ? base : undefined;
}

/** An exercise's movement: the library's own word for a lift of its, else the first of PATTERNS its name matches, or null. */
export function patternOf(e: Moved | null | undefined): Movement | null {
  if (!e) return null;
  const row = statedRow(e);
  if (row) {
    const [, , , , , , , movement] = row;
    return movement;
  }
  const n = String(e.name || '').toLowerCase();
  for (const [k, re] of PATTERNS) if (re.test(n)) return k;
  return null;
}

/* Compound: a press, row, pull, squat or hinge for a main muscle. Used to
   split RIR calibration, size load steps, spot warm-ups and budget time. */
const NON_COMPOUND_PRIMARY: ReadonlySet<string> = new Set([
  'abs',
  'obliques',
  'neck',
  'forearms',
  'serratus',
  'rotatorCuff',
  'calves',
  'tibialis'
]);

type Kinded = Moved & Pick<Exercise, 'name' | 'primary' | 'timed' | 'kind'>;

/* A custom exercise's name may not say what it is ("Hammer Strength Chest"),
   so the editor can set it (ex.kind): compound or isolation; absent
   reads it from the name as before. */
export function autoCompound(ex: Kinded | null | undefined): boolean {
  // A null pattern is in no list.
  return (
    !!ex &&
    !ex.timed &&
    !NON_COMPOUND_PRIMARY.has(ex.primary) &&
    ['press', 'row', 'vpull', 'squat', 'hinge'].some(x => x === patternOf(ex))
  );
}

/** Whether an exercise counts as a compound lift. A timed hold never does;
    otherwise the editor's Movement decides when set, else autoCompound. */
export function isCompound(ex: Kinded | null | undefined): boolean {
  if (ex && ex.kind === 'compound') return !ex.timed;
  if (ex && ex.kind === 'iso') return false;
  return autoCompound(ex);
}

/* Bodyweight lifts that turn about a joint (leg raises, crunches, Nordics,
   sissy squats): the share of bodyweight is kept for display, but torque, not
   mass moved, sets how hard they are, so they get no 1RM estimate and no
   tonnage. Progress on them reads from reps and added load. */
const NO_E1: ReadonlySet<string> = new Set(['nordic', 'ghr', 'revNordic', 'sissy']);

/* Bodyweight core and neck work is done for reps, with a share of bodyweight no rep formula reads well, so it gets no
   estimate. Read from the exercise's own fields (V, 2026-11-05: a lifter's own exercise counts as the
   library's does), so one made in the editor reads the same as its library twin, never by id (a lifter's own knee
   raise would get a best estimate the library's never does). */
const NO_E1_MUSCLES: ReadonlySet<string> = new Set(['abs', 'obliques', 'neck']);

/** No 1RM estimate for this exercise: a timed hold, bodyweight core or neck work, or a lift in NO_E1 (eccentric
    bodyweight lifts the muscle cannot tell from a pull-up or a dip). */
export const noE1 = (ex: Pick<Exercise, 'id' | 'timed' | 'bw' | 'primary'> | null | undefined): boolean =>
  !!ex && (!!ex.timed || NO_E1.has(ex.id) || (!!ex.bw && NO_E1_MUSCLES.has(ex.primary)));

/* Lifts that add recovery time: heavy lengthened hamstring and hinge work,
   walking lunges (eccentric-heavy damage; a rule of thumb, docs/EVIDENCE.md). */
export const SLOW_RECOVERY: ReadonlySet<string> = new Set([
  'deadlift',
  'sumoDl',
  'trapBarDl',
  'rdl',
  'sldl',
  'dbRdl',
  'slRdl',
  'goodMorning',
  'nordic',
  'ghr',
  'walkingLunge'
]);

/** The share of bodyweight an exercise moves: the lifter's own figure, else
    the table's, else all of it. */
export function bwShare(ex: Pick<Exercise, 'id' | 'bwf'> | null | undefined): number {
  return ex && ex.bwf != null ? ex.bwf : ex && BWF[ex.id] != null ? BWF[ex.id] : 1;
}

/** Dumbbell lifts done with one dumbbell, so the number typed is the total. */
export const ONE_DB: ReadonlySet<string> = new Set([
  'dbRow',
  'krocRow',
  'dbPullover',
  'ohDbExt',
  'concCurl',
  'sideBend',
  'goblet',
  'slCalf',
  'leanAwayLat',
  'sideLyingER',
  'slRdl'
]);

/** What the load number on an exercise means: per dumbbell, the total on the
    implement, plates on one side, a stack setting, or bodyweight plus added
    load. A bodyweight lift is always the last; otherwise the lifter's choice
    (ex.load) wins, and without one it follows the equipment. The list is cast
    so that includes takes a missing load, and a load the list holds is no
    longer missing, as the ! after it says. */
export function loadMode(ex: Pick<Exercise, 'id' | 'bw' | 'load' | 'equip'> | null | undefined): LoadMode {
  if (!ex) return 'total';
  if (ex.bw) return 'bw';
  if ((['each', 'total', 'side', 'stack'] as (string | undefined)[]).includes(ex.load)) return ex.load!;
  if (ex.equip === 'dumbbell') return ONE_DB.has(ex.id) ? 'total' : 'each';
  if (ex.equip === 'cable' || (ex.equip === 'machine' && !PLATE_SIDE_IDS.includes(ex.id))) return 'stack';
  return 'total';
}

/** How plates load on an exercise: its own choice, else by its equipment. */
export function platesMode(ex: Pick<Exercise, 'id' | 'bw' | 'equip' | 'plates'>): string {
  if (ex.plates) return ex.plates;
  if (ex.bw) return 'none';
  if (ex.equip === 'barbell') return 'bar';
  if (ex.equip === 'landmine') return 'sleeve';
  if (PLATE_SIDE_IDS.includes(ex.id)) return 'side';
  return 'none';
}

/* A machine or cable lift is loaded with a stack set by a pin or with plates put on it. Either way the number typed is
   what is on the machine, the stack's setting or the plates' total, so no number logged changes meaning when a lift is
   said to be the other kind; what follows the kind is how the lift steps. Stack reads as the library's pin machines do,
   plates as its Leg Press does. */
/** Whether a lift is said to be loaded with a stack or plates: a machine or cable lift whose number is a stack's setting or the total on it, not bodyweight, assisted or timed. */
export function kindable(ex: Pick<Exercise, 'id' | 'bw' | 'load' | 'equip' | 'assist' | 'timed'>): boolean {
  if ((ex.equip !== 'machine' && ex.equip !== 'cable') || ex.bw || ex.assist || ex.timed) return false;
  const m = loadMode(ex);
  return m === 'stack' || m === 'total';
}

/** How a lift is loaded as it reads now: a stack where its number is a stack's setting, else plates. */
export function kindOf(ex: Pick<Exercise, 'id' | 'bw' | 'load' | 'equip'>): MachineKind {
  return loadMode(ex) === 'stack' ? 'stack' : 'plates';
}

/** The lift's load and plate settings that read it as `kind`, each left unset where the lift's equipment gives it already, so a lift set back to its own kind holds what it held before it was set. */
export function kindFields(
  ex: Pick<Exercise, 'id' | 'bw' | 'equip'>,
  kind: MachineKind
): { load: 'stack' | 'total' | undefined; plates: 'side' | 'none' | null } {
  const load = kind === 'stack' ? 'stack' : 'total';
  const plates = kind === 'stack' ? 'none' : 'side';
  return {
    load: loadMode({ ...ex, load: undefined }) === load ? undefined : load,
    plates: platesMode({ ...ex, plates: null }) === plates ? null : plates
  };
}

type Loaded = Pick<Exercise, 'id' | 'name' | 'primary' | 'equip' | 'bw'> & Partial<Exercise>;
/** The muscles a leg machine is for, as the lifter's own machine is read (isLegMachine). */
const LEG_MUSCLES: readonly string[] = ['quads', 'glutes', 'hamstrings'];
/** Whether a lift is a leg machine loaded with plates, which goes up by more than a bar: the library's (PLATE_SIDE_IDS), one made from them, or the lifter's own compound machine for the legs. */
function isLegMachine(ex: Loaded): boolean {
  if ([ex.id, ex.from, ex.of].some(id => id != null && PLATE_SIDE_IDS.includes(id))) return true;
  return !!ex.custom && ex.equip === 'machine' && LEG_MUSCLES.includes(ex.primary) && isCompound(ex);
}
/** How a lift is loaded, as its usual step up is read (units.ts STEPS). A hold on anything but a dumbbell or a bell goes up as a small load does. */
export function stepKind(ex: Loaded): StepKind {
  const rack = rackKind(ex),
    m = loadMode(ex);
  if (ex.assist) return 'stack';
  if (ex.bw) return 'added';
  if (m === 'stack' && !ex.timed) return 'stack';
  if (rack) return rack === 'dumbbell' ? 'each' : 'bell';
  if (m === 'each') return 'each';
  if (ex.timed) return 'added';
  if (ex.equip === 'machine' || ex.equip === 'cable') return isLegMachine(ex) ? 'legs' : 'plates';
  return ex.equip === 'barbell' || ex.equip === 'smith' || ex.equip === 'landmine' ? 'plates' : 'added';
}

/** The spacings loads come in, per unit, largest first: plates in pairs
    (2.5 kg and 5 lb, and with the small plates 1 kg and 2.5 lb) and dumbbell
    racks (2.5, 2, 1 or 0.5 kg; 5 or 2.5 lb, never 1, V's call: 12 lb went
    up to 13). */
export const LOAD_STEPS: { readonly kg: readonly number[]; readonly lb: readonly number[] } = {
  kg: [2.5, 2, 1, 0.5],
  lb: [5, 2.5]
};

/** The spacings dumbbell and kettlebell racks come in, per unit, largest
    first, dumbbells' those of any load. The engine's rackStep picks the
    largest one every load logged on a lift fits, trying a dumbbell's default
    step by equipment first (2 kg, 367), and a lb dumbbell no spacing fits
    is read on the 5 lb rack (the engine's rackGrid). */
export const RACK: Readonly<
  Record<'dumbbell' | 'kettlebell', { readonly kg: readonly number[]; readonly lb: readonly number[] }>
> = { dumbbell: LOAD_STEPS, kettlebell: { kg: [4, 2, 1], lb: [5, 2.5] } };

// The library files kettlebell lifts under Other equipment, so they are found by name.
export function rackKind(ex: Pick<Exercise, 'equip'> & { name?: string }): 'dumbbell' | 'kettlebell' | null {
  return ex.equip === 'dumbbell'
    ? 'dumbbell'
    : ex.equip === 'kettlebell' || /kettlebell/i.test(ex.name || '')
      ? 'kettlebell'
      : null;
}

/* Two-joint muscles trained at a long length. Trials in untrained people:
   seated over lying leg curls (Maeo 2021), overhead over pushdown triceps work
   (Maeo 2023), standing over seated calf raises for the gastrocnemius
   (Kinoshita 2023). Incline and Bayesian curls rest on mechanics only. A small
   tie-breaking nudge, never more. */
/** The lifts with a trial behind the long-length bonus. */
export const LONG_TRIAL: ReadonlySet<string> = new Set(['seatedCurl', 'ohCableExt', 'ohDbExt', 'standCalf']);
/** Those, and the lifts that get it from mechanics alone. */
export const LONG_IDS: ReadonlySet<string> = new Set([
  ...LONG_TRIAL,
  'katana',
  'inclineCurl',
  'bayesianCurl',
  'rdl',
  'sldl',
  'dbRdl',
  'slRdl',
  'donkeyCalf',
  'sissy'
]);

/* Exercises most people cannot do for sets of 8 to 15 when they start (a seated leg curl must not become Nordic curls for 3 x 10-15, nor a lat
   pulldown pull-ups). A judgment, not a measurement. */
export const HARD_EX: ReadonlySet<string> = new Set([
  'nordic',
  'revNordic',
  'ghr',
  'sissy',
  'dragonFlag',
  'pullup',
  'chinup',
  'dips',
  'triDips',
  'hangingLegRaise'
]);

/* The heavy compounds a Strength or Both goal moves: barbell, Smith and
   machine compounds with a strength estimate, as the copy says (`estInLoad`
   would take goblet squats and single-dumbbell rows and leave out
   selectorized machine presses and rows). */
const PROF_EQUIP: ReadonlySet<string> = new Set(['barbell', 'smith', 'machine']);
// Hip and back accessories on a bar or a machine, not lifts trained heavy for strength (a judgment).
const PROF_NOT_HEAVY: ReadonlySet<string> = new Set(['reverseHyper', 'goodMorning', 'gluteBridge']);

/** A heavy compound for Your training (profRule): a compound with a 1RM
    estimate, not timed or bodyweight, on a barbell, a Smith machine, or a
    machine, and not in PROF_NOT_HEAVY. */
export function profHeavy(
  ex: Pick<Exercise, 'id' | 'name' | 'primary' | 'equip' | 'bw' | 'timed' | 'kind'> | null | undefined
): boolean {
  return (
    !!ex && !ex.timed && !ex.bw && isCompound(ex) && !noE1(ex) && PROF_EQUIP.has(ex.equip) && !PROF_NOT_HEAVY.has(ex.id)
  );
}

/* ---------- finding exercises ---------- */

/** The tip beside the library's Most common and Less common filter: where
    the list comes from, and what less common means. */
export const COMMON_TIP =
  "**Most Common**: the lifts in the top 25 by sets logged, overall, for men, or for women, in a 2025 count of over 700,000 lifters' logs. **Less Common**: useful lifts many gyms or programs skip, a judgment.";

/** Most common lifts first, the rest after, each in the order given. */
export const commonFirst = <E extends Pick<Exercise, 'id' | 'custom' | 'rare'>>(list: readonly E[]): E[] => [
  ...list.filter(isCommon),
  ...list.filter(e => !isCommon(e))
];

/* Search by words, ignoring hyphens, spaces and case, so "t bar row" and
   "tbar" find Landmine T-Bar Row. A word typed may also match the lift's main
   muscle (V: "How was rear delt peck deck flyes missing from library??"; "rear
   delt", "bicep", "hamstring curl"), a plural matches its singular ("flyes",
   "flies", "presses", "raises"), and a few names lifters use for a word the
   library writes another way match it (SEARCH_SAYS). */
/** Words lifters type for what the library names another way: each also matches the word it names. */
const SEARCH_SAYS: Readonly<Record<string, string>> = {
  rdl: 'romanian',
  sldl: 'stiff',
  ohp: 'overhead',
  military: 'overhead',
  bss: 'bulgarian',
  dumbbell: 'db',
  bb: 'barbell',
  pushdown: 'pressdown',
  peck: 'pec',
  flye: 'fly'
};
/** The shortest word read as a plural: "abs" and "lats" are names, not plurals to cut. */
const PLURAL_MIN = 4;
/** A word typed and the forms it may also match: its singular, and what SEARCH_SAYS names for either. */
function wordForms(w: string): string[] {
  const out = new Set<string>([w]);
  if (w.length >= PLURAL_MIN) {
    if (w.endsWith('ies')) out.add(w.slice(0, -'ies'.length) + 'y');
    if (w.endsWith('es')) out.add(w.slice(0, -'es'.length));
    if (w.endsWith('s')) out.add(w.slice(0, -'s'.length));
  }
  for (const f of [...out]) if (SEARCH_SAYS[f]) out.add(SEARCH_SAYS[f]);
  return [...out];
}
/** The words of a name or a search, in small letters. */
const wordsOf = (v: unknown): string[] =>
  String(v || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
/** Whether every word of a search matches the lift's name, or its main muscle's name, in one of its forms. */
export function nameMatch(name: unknown, q: unknown, muscle?: string): boolean {
  const n = wordsOf(name).join(''),
    m = wordsOf(muscle).join('');
  return wordsOf(q).every(w => wordForms(w).some(f => n.includes(f) || m.includes(f)));
}
/** How closely a lift found by a search answers it, the closest first: 0, each word typed starts a word of its name ("chin", Chin-Up), or each a word of its main muscle's ("chest", Barbell Bench Press); 1, its name holds their letters (Assisted Pull-Up Machine); 2, it takes the two together ("trap bar", Barbell Shrug). */
export function matchRank(name: unknown, q: unknown, muscle?: string): number {
  const of = wordsOf(name),
    ws = wordsOf(q).map(wordForms);
  const all = (has: (f: string) => boolean): boolean => ws.every(fs => fs.some(has)),
    starts = (xs: readonly string[]): boolean => all(f => xs.some(x => x.startsWith(f)));
  return starts(of) || starts(wordsOf(muscle)) ? 0 : all(f => of.join('').includes(f)) ? 1 : 2;
}
