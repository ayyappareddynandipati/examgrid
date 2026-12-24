// Turns a room's students into its real seat rows: "A3" is row A, column 3.
// Empty seats leave a gap, so every seat is shown where it is in the room.
const seatParts = (seatNumber = '') => {
  const [, label = '', number] = /^([A-Za-z]*)(\d*)/.exec(seatNumber);
  return { label: label.toUpperCase(), column: Number(number) || 0 };
};

export const seatChart = (students) => {
  const byRow = new Map();
  for (const student of students) {
    const { label, column } = seatParts(student.seatNumber);
    if (!byRow.has(label)) byRow.set(label, []);
    byRow.get(label).push({ ...student, column });
  }

  const rows = [...byRow.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, seats]) => {
      seats.sort((a, b) => a.column - b.column);
      // Unnumbered or repeated seats take the next free place.
      let last = 0;
      for (const seat of seats) {
        seat.column = Math.max(seat.column, last + 1);
        last = seat.column;
      }
      return { label, seats };
    });

  return { rows, columns: Math.max(0, ...rows.flatMap((row) => row.seats.map((seat) => seat.column))) };
};
