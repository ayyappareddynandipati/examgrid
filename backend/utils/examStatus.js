// Used by the pages (through src/utils/examDay.js), the attendance routes and the demo refresh.
// Session times in India time, as printed on the hall ticket.
const SESSION_HOURS = { FN: ['09:00', '12:00'], AN: ['14:00', '17:00'] };
const OPENS_BEFORE_MINUTES = 30;

const sessionTimes = ({ date, time }) =>
  (SESSION_HOURS[time] ?? SESSION_HOURS.FN).map((hour) => new Date(`${new Date(date).toISOString().slice(0, 10)}T${hour}:00+05:30`));
const clock = (value) =>
  value.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }).replace(/\s/g, ' ');

// 'Upcoming', 'Ongoing' or 'Completed'. The same on every page and in every time zone.
export const examStatus = (exam, now = new Date()) => {
  const [start, end] = sessionTimes(exam);
  if (now < start) return 'Upcoming';
  return now < end ? 'Ongoing' : 'Completed';
};

// Why an invigilator cannot mark attendance or report malpractice now, or null when they
// can: from 30 minutes before the session starts until it ends.
export const attendanceClosed = (exam, now = new Date()) => {
  const [start, end] = sessionTimes(exam);
  const opens = new Date(start.getTime() - OPENS_BEFORE_MINUTES * 60000);
  if (now < opens) return `Attendance opens at ${clock(opens)}, ${OPENS_BEFORE_MINUTES} minutes before the exam`;
  return now < end ? null : `Attendance closed at ${clock(end)}. Ask the exam cell to change it.`;
};
