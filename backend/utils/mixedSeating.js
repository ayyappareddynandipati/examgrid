// Mixed seating: several exams in the same session share rooms, and students
// writing the same paper are kept apart.
//
// Rooms are laid out in rows of ten (A1–A10, B1–B10, …), as everywhere else in
// the app. "Neighbours" are the seat to the left and the seat in front.
// Seats are filled one by one with the paper that has the most students left and
// differs from both neighbours. If no such paper is left and there are spare
// seats, the seat is left empty instead. Only when neither is possible do two
// students of the same paper sit next to each other; such pairs are counted
// (sameNeighbours).

export const ROW_WIDTH = 10;

export const seatLabel = (index) =>
  `${String.fromCharCode(65 + Math.floor(index / ROW_WIDTH))}${(index % ROW_WIDTH) + 1}`;

/**
 * Seats the given groups in the given rooms, using the rooms in order.
 * @param {{ key: string, students: any[] }[]} groups  one per exam
 * @param {{ _id: any, capacity: number }[]} rooms
 * @returns {{ seats: { student: any, group: string, room: any, seatNumber: string }[],
 *             sameNeighbours: number, emptySeats: number, roomsUsed: any[] }}
 */
export function planRooms(groups, rooms) {
  const remaining = groups.map((g) => ({ key: g.key, queue: [...g.students] }));
  let studentsLeft = remaining.reduce((n, g) => n + g.queue.length, 0);
  let seatsLeft = rooms.reduce((n, r) => n + r.capacity, 0);
  if (studentsLeft > seatsLeft) throw new Error('Not enough seats');

  const seats = [];
  const roomsUsed = [];
  let sameNeighbours = 0;
  let emptySeats = 0;

  for (const room of rooms) {
    if (studentsLeft === 0) break;
    const layout = new Array(room.capacity).fill(null); // group key per seat, null = empty
    let usedThisRoom = false;

    for (let i = 0; i < room.capacity && studentsLeft > 0; i++) {
      const left = i % ROW_WIDTH > 0 ? layout[i - 1] : null;
      const front = i >= ROW_WIDTH ? layout[i - ROW_WIDTH] : null;
      seatsLeft -= 1;

      const available = remaining.filter((g) => g.queue.length > 0);
      const safe = available.filter((g) => g.key !== left && g.key !== front);
      const byMostLeft = (a, b) => b.queue.length - a.queue.length;

      let pick = safe.sort(byMostLeft)[0];
      if (!pick) {
        // Leave the seat empty if everyone still fits in the seats after it.
        if (seatsLeft >= studentsLeft) {
          emptySeats += 1;
          continue;
        }
        pick = available.sort(byMostLeft)[0];
        // Count pairs: a seat can clash with both its left and front neighbour.
        sameNeighbours += Number(pick.key === left) + Number(pick.key === front);
      }

      layout[i] = pick.key;
      seats.push({ student: pick.queue.shift(), group: pick.key, room: room._id, seatNumber: seatLabel(i) });
      studentsLeft -= 1;
      usedThisRoom = true;
    }
    if (usedThisRoom) roomsUsed.push(room._id);
  }

  return { seats, sameNeighbours, emptySeats, roomsUsed };
}

/**
 * Tries the smallest set of rooms that fits everyone, then one more room at a
 * time, and keeps the plan with the fewest same-paper neighbours (fewest rooms
 * on a tie). Rooms are used in the order given.
 */
export function planMixedSeating(groups, rooms) {
  const total = groups.reduce((n, g) => n + g.students.length, 0);
  let capacity = 0;
  let minRooms = 0;
  while (minRooms < rooms.length && capacity < total) capacity += rooms[minRooms++].capacity;
  if (capacity < total) throw new Error('Not enough seats');

  let best = null;
  for (let k = minRooms; k <= rooms.length; k++) {
    const plan = planRooms(groups, rooms.slice(0, k));
    if (!best || plan.sameNeighbours < best.sameNeighbours) best = plan;
    if (plan.sameNeighbours === 0) break;
  }
  return best;
}
