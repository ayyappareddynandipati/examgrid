// Smart Allocate: who takes duty in which room.

/** How many staff a room needs for its number of students. */
export const staffNeeded = (students) => {
  if (students <= 24) return { faculty: 1, labTechs: 0 };
  if (students <= 36) return { faculty: 1, labTechs: 1 };
  return { faculty: 1, labTechs: 2 };
};

export const isFaculty = ({ designation }) => /faculty/i.test(designation ?? '');
export const isLabTech = ({ designation }) => /lab|technician/i.test(designation ?? '');

const shuffle = (list) => {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

/**
 * Picks staff at random for each room, one room per person.
 * `rooms` is [{ room, exam, students }]. Returns the duties, with the room and exam
 * they are for, and how many places are still empty because there are too few staff.
 */
export function planDuties(rooms, staff) {
  const used = new Set();
  const duties = [];
  let missing = 0;

  const assign = (pool, count, designation, { room, exam }) => {
    for (let i = 0; i < count; i += 1) {
      const person = pool.find((p) => p.facultyId && p.facultyName && !used.has(p.facultyId));
      if (!person) {
        missing += count - i;
        return;
      }
      used.add(person.facultyId);
      duties.push({
        facultyName: person.facultyName,
        facultyId: person.facultyId,
        email: person.email || '',
        designation,
        role: 'invigilator',
        exam,
        room,
      });
    }
  };

  const faculty = shuffle(staff.filter(isFaculty));
  const labTechs = shuffle(staff.filter(isLabTech));
  for (const place of rooms) {
    const need = staffNeeded(place.students);
    assign(faculty, need.faculty, 'faculty', place);
    assign(labTechs, need.labTechs, 'lab technician', place);
  }
  return { duties, missing };
}
