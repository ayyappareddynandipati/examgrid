import Room from '../models/Room.js';
import { InputError, sendError } from '../utils/sendError.js';

const cleanRoomNo = (value) => String(value ?? '').trim().toUpperCase();


export const getAllRooms = async (req, res) => {
  try {
    const rooms = await Room.find({ isActive: true }).sort({ room_no: 1 });
    res.json(rooms);
  } catch (error) {
    console.error('Error fetching rooms:', error);
    sendError(res, error);
  }
};


export const getRoomById = async (req, res) => {
  try {
    const room = await Room.findById(req.params.id);
    if (!room) {
      return res.status(404).json({ message: 'Room not found' });
    }
    res.json(room);
  } catch (error) {
    console.error('Error fetching room by ID:', error);
    sendError(res, error);
  }
};


export const createRoom = async (req, res) => {
  try {
    const room = new Room({ ...req.body, room_no: cleanRoomNo(req.body.room_no) });
    const savedRoom = await room.save();
    res.status(201).json(savedRoom);
  } catch (error) {
    console.error('Error creating room:', error);
    if (error.code === 11000) {
      res.status(400).json({ message: 'Room number already exists' });
    } else {
      sendError(res, error);
    }
  }
};


export const updateRoom = async (req, res) => {
  try {
    const changes = { ...req.body };
    if ('room_no' in changes) changes.room_no = cleanRoomNo(changes.room_no);
    const room = await Room.findByIdAndUpdate(
      req.params.id,
      changes,
      { new: true, runValidators: true }
    );
    if (!room) {
      return res.status(404).json({ message: 'Room not found' });
    }
    res.json(room);
  } catch (error) {
    console.error('Error updating room:', error);
    if (error.code === 11000) {
      res.status(400).json({ message: 'Room number already exists' });
    } else {
      sendError(res, error);
    }
  }
};


export const deleteRoom = async (req, res) => {
  try {
    const room = await Room.findByIdAndUpdate(
      req.params.id,
      { isActive: false },
      { new: true }
    );
    if (!room) {
      return res.status(404).json({ message: 'Room not found' });
    }
    res.json({ message: 'Room deleted successfully' });
  } catch (error) {
    console.error('Error deleting room:', error);
    sendError(res, error);
  }
};


export const bulkCreateRooms = async (req, res) => {
  try {
    const rooms = req.body;

    const formattedRooms = rooms.map(r => {
      const room_no = cleanRoomNo(r.room_no);
      const block = String(r.block || '').trim();
      const floor_no = Number(r.floor_no);
      const capacity = Number(r.capacity);
      // "Drawing Hall" → "drawinghall"
      const room_type = String(r.room_type || '').toLowerCase().replace(/\s+/g, '');

      if (!room_no || r.floor_no === '' || r.floor_no == null || isNaN(floor_no) || !block || isNaN(capacity) || !room_type) {
        throw new InputError(`Invalid room data in uploaded file (room "${room_no || '?'}")`);
      }
      if (!['classroom', 'lab', 'drawinghall'].includes(room_type)) {
        throw new InputError(`Room ${room_no}: room_type must be classroom, lab or drawing hall`);
      }
      if (floor_no < 0) {
        throw new InputError(`Room ${room_no}: floor must be 0 (ground floor) or more`);
      }

      return {
        room_no,
        floor_no,
        block,
        capacity,
        room_type,
        isActive: true
      };
    });

   
    const existingRoomNos = await Room.find({
      room_no: { $in: formattedRooms.map(r => r.room_no) }
    }).select('room_no');

    // Skip rooms that already exist, and repeats inside this file.
    const seen = new Set(existingRoomNos.map(r => r.room_no));
    const duplicates = new Set();
    const newRooms = formattedRooms.filter(({ room_no }) => {
      if (seen.has(room_no)) {
        duplicates.add(room_no);
        return false;
      }
      seen.add(room_no);
      return true;
    });

    const savedRooms = await Room.insertMany(newRooms, { ordered: false });

    res.status(201).json({
      message: `${savedRooms.length} new rooms created successfully`,
      skipped: formattedRooms.length - savedRooms.length,
      duplicates: [...duplicates],
      rooms: savedRooms
    });

  } catch (error) {
    console.error('Bulk upload error:', error);
    sendError(res, error);
  }
};
