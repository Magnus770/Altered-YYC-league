// League settings. Edit this file to change the season, the time slots
// players can pick from, or to connect the site to your Google Sheet.
window.LEAGUE_CONFIG = {
  leagueName: 'Altered YYC League',
  seasonName: 'Fall 2026 Season',

  // Paste your Google Apps Script "Web app" URL here (see README.md).
  // Leave it empty to run in demo mode, where data is saved only in your own browser.
  apiUrl: '',

  // Candidate dates players can mark (inclusive, YYYY-MM-DD).
  seasonStart: '2026-10-13',
  seasonEnd: '2026-12-20',

  // Dates to leave out entirely (holidays, store closures, other events).
  blackoutDates: ['2026-11-11'],

  // Weekly time slots players can pick from. day: 0 = Sunday ... 6 = Saturday.
  // short is the heading shown on phones. start/end use 24-hour time and are used for the calendar (.ics) download.
  // ids must be lowercase letters, numbers, or dashes, and must not change once
  // players have started responding.
  slots: [
    { id: 'mon-eve', day: 1, label: 'Mon evening', short: 'Mon eve', start: '18:30', end: '22:00' },
    { id: 'tue-eve', day: 2, label: 'Tue evening', short: 'Tue eve', start: '18:30', end: '22:00' },
    { id: 'wed-eve', day: 3, label: 'Wed evening', short: 'Wed eve', start: '18:30', end: '22:00' },
    { id: 'fri-eve', day: 5, label: 'Fri evening', short: 'Fri eve', start: '18:30', end: '22:30' },
    { id: 'sat-aft', day: 6, label: 'Sat afternoon', short: 'Sat aft', start: '12:00', end: '16:00' },
    { id: 'sat-eve', day: 6, label: 'Sat evening', short: 'Sat eve', start: '17:00', end: '21:00' },
    { id: 'sun-aft', day: 0, label: 'Sun afternoon', short: 'Sun aft', start: '12:00', end: '16:00' }
  ],

  // Defaults for the organizer's "Suggest a schedule" tool.
  eventsToSchedule: 5,
  minDaysBetween: 10,
  maxDaysBetween: 18,

  // Default venue shown on the published schedule (can be changed when publishing).
  venue: ''
};
