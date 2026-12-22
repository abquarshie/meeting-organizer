// The fixed lists from api/pyapp/constants.py. Keep in step with that file: the Python side uses the same names. These are
// the values stored in the database, always in English; lib/labels.ts gives the words shown for them on screen.
export const MIDWEEK = "Midweek Meeting";

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const CATEGORIES = ["Brother", "Sister"] as const;
export const GROUPS = ["Child", "Youth", "New student"] as const;
// Appointed brothers, kept in the same groups column (the Python side ignores them), so no new column is needed.
export const APPOINTMENTS = ["Elder", "Ministerial servant"] as const;

export const PRIVILEGES = [
  "Chairman", "Prayer", "Treasures Talk", "Spiritual Gems", "Bible Reading", "Initial Presentation",
  "Making Disciples", "Explaining Beliefs", "Student Talk", "Living Part", "Bible Study Conductor", "Reader",
  "Aux Classroom Counselor", "What Would You Say",
] as const;
// Privileges only an elder or ministerial servant can hold (Python: APPOINTED_ROLES).
// "What Would You Say" is the field-ministry discussion (Dangme: "Mɛni O Ma De?"), with no assistant.
export const APPOINTED_ROLES: readonly string[] = ["What Would You Say"];
// For elders only, with no privilege to tick (Python: ELDER_ROLES). "Local Needs" is Dangme "Asafo ɔ Mi Hiami Níhi".
export const ELDER_ROLES = ["Local Needs"] as const;
export const ROLES = [...PRIVILEGES, ...ELDER_ROLES];

/** The slip language: what slips, sheets, the S-140 and the messages are printed in. */
export const LANGUAGES = ["English", "Dangme"] as const;
export type Language = (typeof LANGUAGES)[number];

export const MAIN_HALL = "main_hall";
export const HALLS = ["main_hall", "aux_1", "aux_2"] as const;

export const SECTIONS = ["Opening", "Treasures", "Ministry", "Living", "Closing"] as const;
// Colour carries meaning only: these three mark the workbook sections, as the printed workbook does.
export const SECTION_COLORS: Record<string, string> = {
  Treasures: "#5B6770", Ministry: "#B7821F", Living: "#8E2A2A", Opening: "#8A94A0", Closing: "#8A94A0",
};

// The Memorial is one day: on a weekday it takes the place of that week's midweek meeting; on a weekend the midweek
// meeting goes on as usual (db.event_for).
export const EVENT_KINDS = ["assembly", "convention", "memorial"] as const;
// The circuit overseer's visit: kept in settings as "co_visit:<Monday>" (db.co_visit), not with the weeks that have no meeting
export const CO_VISIT = "co_visit";
export const CO_ROLES = ["Circuit Overseer Talk"];
export type EventKind = (typeof EVENT_KINDS)[number];

export const SAME_ROLE_GAP_DAYS = 10;
// The most parts a month, prayers left out, unless nobody else is free (Python: MONTH_LIMIT_*; Settings can change
// them, and a limit on someone's People page wins).
export const MONTH_LIMIT_APPOINTED = 4;
export const MONTH_LIMIT_OTHERS = 1;
export const BACKUP_REMINDER_DAYS = 14;
