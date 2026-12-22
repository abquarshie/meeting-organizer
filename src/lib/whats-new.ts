// What's new: shown once on each phone or computer when the app opens after an update (components/WhatsNew.tsx).
// Every pull request that changes something you will notice adds an entry at the TOP of NEWS, with the next id,
// today's date and a few plain sentences in English, and in Dangme when you have them (without, the English shows).
// Entries never change id once released.
export type NewsText = { title: string; items: string[] };
export type News = { id: number; date: string; en: NewsText; ada?: NewsText };

export const NEWS: News[] = [
  {
    id: 7, date: "2026-12-22",
    en: {
      title: "The circuit overseer's visit",
      items: [
        "Under Settings → Assemblies, conventions, the Memorial & the circuit overseer, pick Circuit overseer, then type his name and the title of his talk.",
        "That week's meeting goes on, with no auxiliary classroom, and his talk replaces the Congregation Bible Study and its reader.",
        "His name and talk print on the schedule sheet, the S-140 and the weekly card. You can change them in Edit a week.",
      ],
    },
  },
  {
    id: 6, date: "2026-12-17",
    en: {
      title: "Parts a month, and a search box when assigning",
      items: [
        "Every part counts the same, and assisting counts as a part. Prayers don't count.",
        "Elders and ministerial servants get up to 4 parts a month, and everyone else 1. Suggest only goes past that when nobody else is free. You can change both numbers in Settings → Parts a month.",
        "Nobody gets the same part twice in a month, unless nobody else is free.",
        "In Edit a week, each name shows its count for the month, for example \"3 of 4 in June\", and \"full\" once the limit is reached. A warning appears if someone goes over.",
        "Each person list has a search box: open it and type part of a name.",
      ],
    },
  },
  {
    id: 5, date: "2026-12-17",
    en: {
      title: "Prayers, Mɛni O Ma De?, Local Needs, the Memorial and a calmer colour",
      items: [
        "Prayers no longer count toward the one-part-a-week rule. A brother with a prayer can still get another part, and the other way round. Suggest gives prayers to brothers who are free in that meeting first, and the opening and closing prayers go to different brothers.",
        "Mɛni O Ma De? (What Would You Say) is for elders and ministerial servants who have that privilege on People. It has no assistant and is held in both halls.",
        "Asafo ɔ Mi Hiami Níhi (Local Needs) goes only to elders. Any active elder can take it, with no privilege to tick.",
        "A student's calendar entry shows who they are paired with, for example \"Making Disciples, with Esi Mensah\".",
        "In Edit a week, the date list shows only your meeting day, from this month on. Pick \"Another day…\" for a meeting that moved.",
        "Settings can now mark the Memorial. On a weekday, that week has no midweek meeting. On a weekend, nothing changes here.",
        "Data older than a year, and change-log entries older than six months, are cleared each day so the database stays small.",
        "Tabs and switches you can press are in the accent colour, and the accent is a softer violet like the JW Library app.",
      ],
    },
  },
  {
    id: 4, date: "2026-12-14",
    en: {
      title: "Fairer parts, Print and Send, and parts by elders, servants, brothers and sisters",
      items: [
        "Suggest weighs parts: a talk or leading counts 3, a reading or student part 2, a prayer or assisting 1. Whoever has done the least in two months goes first.",
        "Students take turns through Initial Presentation, Making Disciples, Explaining Beliefs and Talk. Children are left out of this. New students get the easier parts first.",
        "On People, a brother can be marked as an elder or a ministerial servant, and \"Don't pair with\" keeps two people from being put together.",
        "Print and Send are separate pages. Send has the WhatsApp reminders, calendar links and the weekly card for the week or month you pick.",
        "Summary opens on one month and groups everyone into elders, ministerial servants, brothers and sisters, with how many parts each has.",
        "Month shows a card for each week with every part and who has it. Settings opens on your congregation's details, with rarely needed options folded away.",
      ],
    },
  },
  {
    id: 3, date: "2026-12-08",
    en: {
      title: "A simpler, Mac-style app with fairer suggestions",
      items: [
        "The menu is down to four: Schedule, People, Send & print and Settings. Tap the app name to go Home. Pages that belong together are one tap apart along the top.",
        "The app looks like a Mac app. A sun and moon button at the top switches between light and dark. On a Mac, open it in Safari and choose File, then Add to Dock.",
        "Home shows the next meeting in a smaller card, then one short list: what needs doing and the next few meetings.",
        "Edit a week has no more Create new or Edit saved. Pick the week with the arrows: a saved week opens for editing, and a new one starts empty. Suggest is in the bottom bar next to Save.",
        "Suggest gives parts to whoever has had the fewest in the last two months, avoids parts two weeks running, rotates assistants, and says why it chose each person.",
        "On People you can set the most parts a month for someone. Suggest keeps to it, and the schedule warns if it's passed.",
      ],
    },
  },
  {
    id: 2, date: "2026-12-08",
    en: {
      title: "Living as Christians: extra parts and times",
      items: [
        "On Create or edit, \"Add a part\" puts a Living part on one week's schedule, even if it isn't in the workbook.",
        "Each Living part, the Congregation Bible Study included, has a minutes box, so its time can change for that week.",
        "The schedule sheet and the S-140 print the added parts and the times you set.",
      ],
    },
  },
  {
    id: 1, date: "2026-11-11",
    en: {
      title: "Welcome to Meeting Organizer",
      items: [
        "Everything from the Meeting Scheduler for the midweek meeting, for one person.",
        "Switch the screens between English and Dangme in the side menu. Slips and sheets have their own language switch.",
        "Dangme workbooks, the Dangme S-140 and the four-slip Dangme S-89 all work.",
      ],
    },
  },
];
