// What's new: shown once on each phone or computer when the app opens after an update (components/WhatsNew.tsx).
// Every pull request that changes something you will notice adds an entry at the TOP of NEWS, with the next id,
// today's date and a few plain sentences in English, and in Dangme when you have them (without, the English shows).
// Entries never change id once released.
export type NewsText = { title: string; items: string[] };
export type News = { id: number; date: string; en: NewsText; ada?: NewsText };

export const NEWS: News[] = [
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
