// Names for the stored room types: "drawinghall" → "Drawing hall" / "drawing halls".
const ROOM_TYPES = {
  classroom: ['Classroom', 'classrooms'],
  lab: ['Lab', 'labs'],
  drawinghall: ['Drawing hall', 'drawing halls'],
};

export const roomTypeName = (type) => ROOM_TYPES[type]?.[0] ?? type;
export const roomTypePlural = (type) => ROOM_TYPES[type]?.[1] ?? type;
/** The word after a number: 1 "classroom", 3 "classrooms". */
export const roomTypeFor = (count, type) => (count === 1 ? roomTypeName(type).toLowerCase() : roomTypePlural(type));
