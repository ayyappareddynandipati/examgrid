import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Edit, Trash2, Building2, Users, MapPin, Download, Upload } from 'lucide-react';
import axios from 'axios';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import { useToast } from './ToastProvider';
import { Form, Field } from '../components/Form';
import { blockName } from '../utils/blockName';

const ManageRooms = () => {
  const { showToast } = useToast();
  const [rooms, setRooms] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editingRoom, setEditingRoom] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [formData, setFormData] = useState({
    room_no: '',
    floor_no: '',
    block: '',
    capacity: '',
    room_type: ''
  });

  const fetchRooms = useCallback(async () => {
    try {
      const response = await axios.get(`${import.meta.env.VITE_API_URL}/api/rooms`);
      const sortedRooms = response.data.sort((a, b) => {
        if (a.floor_no !== b.floor_no) return a.floor_no - b.floor_no;
        return a.room_no.localeCompare(b.room_no);
      });
      setRooms(sortedRooms);
    } catch (error) {
      console.error('Error fetching rooms:', error);
      showToast('Failed to fetch rooms. Please try again.', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    fetchRooms();
  }, [fetchRooms]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const numericData = {
      ...formData,
      capacity: Number(formData.capacity),
      floor_no: Number(formData.floor_no),
    };
    try {
      if (editingRoom) {
        await axios.put(`${import.meta.env.VITE_API_URL}/api/rooms/${editingRoom._id}`, numericData);
        showToast('Room updated successfully!', 'success');
      } else {
        await axios.post(`${import.meta.env.VITE_API_URL}/api/rooms`, numericData);
        showToast('Room added successfully!', 'success');
      }
      fetchRooms();
      resetForm();
    } catch (error) {
      console.error('Error saving room:', error);
      showToast(error.response?.data?.message || 'Failed to save room. Please try again.', 'error');
    }
  };

  const handleEdit = (room) => {
    setEditingRoom(room);
    setFormData({
      room_no: room.room_no,
      floor_no: room.floor_no,
      block: room.block,
      capacity: room.capacity,
      room_type: room.room_type
    });
    setShowModal(true);
  };

  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this room?')) {
      try {
        await axios.delete(`${import.meta.env.VITE_API_URL}/api/rooms/${id}`);
        showToast('Room deleted successfully!', 'success');
        fetchRooms();
      } catch (error) {
        console.error('Error deleting room:', error);
        showToast('Failed to delete room. Please try again.', 'error');
      }
    }
  };

  const resetForm = () => {
    setFormData({
      room_no: '',
      floor_no: '',
      block: '',
      capacity: '',
      room_type: '',
    });
    setEditingRoom(null);
    setShowModal(false);
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploading(true);
    const reader = new FileReader();

    reader.onload = async (event) => {
      try {
        const workbook = XLSX.read(event.target.result, { type: 'binary' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const data = XLSX.utils.sheet_to_json(worksheet);

        if (!data.length) {
          showToast('Uploaded file is empty.', 'error');
          setUploading(false);
          e.target.value = '';
          return;
        }

        // Check for empty cells explicitly: floor_no 0 (ground floor) is valid.
        const isBlank = (v) => v === undefined || v === null || String(v).trim() === '';
        const required = ['room_no', 'floor_no', 'block', 'capacity', 'room_type'];
        for (let i = 0; i < data.length; i++) {
          const missing = required.filter((f) => isBlank(data[i][f]));
          if (missing.length) {
            showToast(`Row ${i + 2}: missing ${missing.join(', ')}`, 'error');
            setUploading(false);
            e.target.value = '';
            return;
          }
        }

        // "Drawing Hall" / "Classroom" → "drawinghall" / "classroom" (the stored values).
        const rows = data.map((row) => ({
          ...row,
          room_type: String(row.room_type).toLowerCase().replace(/\s+/g, ''),
        }));

        await axios.post(`${import.meta.env.VITE_API_URL}/api/rooms/bulk`, rows);
        showToast('Rooms uploaded successfully!', 'success');
        fetchRooms();
      } catch (error) {
        console.error('Error uploading rooms:', error);
        showToast(error.response?.data?.message || 'Error uploading rooms. Please try again.', 'error');
      } finally {
        setUploading(false);
        e.target.value = '';
      }
    };

    reader.readAsBinaryString(file);
  };

  const downloadTemplate = () => {
    const template = [
      {
        room_no: 'A101',
        floor_no: 1,
        block: 'Alpha',
        capacity: 30,
        room_type: 'Classroom',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(template);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rooms');
    const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    saveAs(new Blob([wbout], { type: 'application/octet-stream' }), 'rooms_template.xlsx');
  };

  const downloadRooms = () => {
    if (rooms.length === 0) {
      showToast('No rooms available to download.', 'warning');
      return;
    }
    const ws = XLSX.utils.json_to_sheet(rooms);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rooms');
    const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    saveAs(new Blob([wbout], { type: 'application/octet-stream' }), 'rooms_data.xlsx');
    showToast('Rooms data downloaded successfully!', 'success');
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 min-h-screen bg-[#f5f7fa] text-sm">
      <div className="flex flex-wrap justify-between items-center gap-4 mb-8">
        <div>
          <h1 className="page-title mb-1">Manage Rooms</h1>
          <p className="text-gray-600">Add, edit, and manage examination rooms</p>
        </div>
        <div className="flex flex-wrap gap-2 sm:gap-4">
          <button
            onClick={downloadTemplate}
            className="btn btn-plain"
          >
            <Download className="h-5 w-5" />
            <span>Template</span>
          </button>
          <button
            onClick={downloadRooms}
            className="btn btn-plain"
          >
            <Download className="h-5 w-5" />
            <span>Export</span>
          </button>
          <button
            onClick={() => setShowModal(true)}
            className="btn btn-primary"
          >
            <Plus className="h-5 w-5" />
            <span>Add Room</span>
          </button>
        </div>
      </div>

      <div className="ui-card p-6 mb-8">
        <h2 className="section-title mb-4">Upload Rooms from Excel</h2>
        <div className="flex items-center space-x-4">
          <input
            type="file"
            accept=".xlsx,.xls"
            onChange={handleFileUpload}
            className="hidden"
            id="room-upload"
            key={Date.now()}
          />
          <label
            htmlFor="room-upload"
            className={`btn btn-plain ${uploading ? 'opacity-50 cursor-not-allowed' : ''}`}
          >
            <Upload className="h-5 w-5" />
            <span>{uploading ? 'Uploading...' : 'Upload Excel'}</span>
          </label>
          <p className="text-gray-600">Upload Excel file with room data</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {rooms.map((room) => (
          <div key={room._id} className="ui-card p-6">
            <div className="flex justify-between items-start mb-4">
              <div className="flex items-center space-x-3">
                <div className="p-2 bg-[#eceff4] rounded-lg">
                  <Building2 className="h-5 w-5 text-[#1e3a8a]" />
                </div>
                <div>
                  <h3 className="section-title">{room.room_no}</h3>
                  <p className="text-gray-600">{blockName(room.block)}</p>
                </div>
              </div>
              <div className="flex space-x-2">
                <button
                  onClick={() => handleEdit(room)}
                  aria-label={`Edit room ${room.room_no}`}
                  className="p-2 text-[#1e3a8a] hover:bg-[#eceff4] rounded-lg transition-colors"
                >
                  <Edit className="h-4 w-4" />
                </button>
                <button
                  onClick={() => handleDelete(room._id)}
                  aria-label={`Delete room ${room.room_no}`}
                  className="p-2 text-red-600 hover:bg-red-100 rounded-lg transition-colors"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="space-y-2 text-gray-700">
              <div className="flex items-center space-x-2">
                <MapPin className="h-4 w-4 text-gray-600" />
                <span>Floor {room.floor_no}</span>
              </div>
              <div className="flex items-center space-x-2">
                <Users className="h-4 w-4 text-gray-600" />
                <span>Capacity: {room.capacity}</span>
              </div>
              <div className="flex items-center gap-2 text-gray-700">
                <Building2 className="h-4 w-4 text-gray-600" /> {/* Changed from Users to Building2 icon */}
                <span>Room Type: {room.room_type.charAt(0).toUpperCase() + room.room_type.slice(1)}</span>
              </div>
            </div>
          </div>
        ))}
        {rooms.length === 0 && (
          <div className="text-center text-gray-600 italic col-span-full mt-8">
            No rooms found. Add or upload rooms to get started.
          </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
            <h2 className="section-title mb-6">
              {editingRoom ? 'Edit Room' : 'Add New Room'}
            </h2>
            <Form onSubmit={handleSubmit} className="space-y-4">
              <Field name="room_no" label="Room Number" required>
                <input
                  type="text"
                  value={formData.room_no}
                  onChange={(e) => setFormData({ ...formData, room_no: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1e3a8a]"
                />
              </Field>

              <Field name="room_type" label="Room Type" required>
                <select
                  value={formData.room_type}
                  onChange={(e) => setFormData({ ...formData, room_type: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1e3a8a]"
                >
                  <option value="" disabled>Select room type</option>
                  <option value="classroom">Classroom</option>
                  <option value="lab">Lab</option>
                  <option value="drawinghall">Drawing Hall</option>
                </select>
              </Field>

              <Field name="floor_no" label="Floor Number" required>
                <input
                  type="number"
                  value={formData.floor_no}
                  onChange={(e) => setFormData({ ...formData, floor_no: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1e3a8a]"
                />
              </Field>

              <Field name="block" label="Block" required>
                <input
                  type="text"
                  value={formData.block}
                  onChange={(e) => setFormData({ ...formData, block: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1e3a8a]"
                />
              </Field>

              <Field name="capacity" label="Capacity" required>
                <input
                  type="number"
                  min="1"
                  value={formData.capacity}
                  onChange={(e) => setFormData({ ...formData, capacity: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1e3a8a]"
                />
              </Field>

              <div className="flex space-x-4 pt-4">
                <button
                  type="submit"
                  className="flex-1 btn btn-primary"
                >
                  {editingRoom ? 'Update' : 'Add'} Room
                </button>
                <button
                  type="button"
                  onClick={resetForm}
                  className="flex-1 btn btn-plain"
                >
                  Cancel
                </button>
              </div>
            </Form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ManageRooms;
