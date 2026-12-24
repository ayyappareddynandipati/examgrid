import React, { useState, useEffect, useCallback } from 'react';
import { 
  Users, 
  Building2, 
  Calendar, 
  Download, 
  Upload, 
  Settings,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Trash2,
  Clock,
  AlertCircle,
  Info
} from 'lucide-react';
import axios from 'axios';
import MixedSeatingPanel from '../components/MixedSeatingPanel';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import { useToast } from './ToastProvider';
import { excelDateToISO } from '../utils/excelDate';
import { formatDay, pickExam } from '../utils/examDay';
import { demoSession } from '../utils/demoSession';
import { blockName } from '../utils/blockName';

const AllocateSeats = () => {
  const [notifyLoading, setNotifyLoading] = useState(false);
  const [students, setStudents] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [exams, setExams] = useState([]);
  const [selectedExam, setSelectedExam] = useState('');
  const [selectedRoomType, setSelectedRoomType] = useState('classroom');
  const [allocations, setAllocations] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [uploadProblems, setUploadProblems] = useState([]);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [allocating, setAllocating] = useState(false);
  const [loading, setLoading] = useState(false);
  const [roomAvailability, setRoomAvailability] = useState(null);
  const [checkingAvailability, setCheckingAvailability] = useState(false);
  const { showToast } = useToast();

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      
      const [studentsRes, roomsRes, examsRes] = await Promise.all([
        axios.get(`${import.meta.env.VITE_API_URL}/api/students`),
        axios.get(`${import.meta.env.VITE_API_URL}/api/rooms`),
        axios.get(`${import.meta.env.VITE_API_URL}/api/exam-schedules`)
      ]);
      
      
      setStudents(studentsRes.data);
      setRooms(roomsRes.data);
      setExams(examsRes.data);
      if (demoSession()) setSelectedExam((current) => current || pickExam(examsRes.data)?._id || '');
    } catch (error) {
      console.error('Error fetching data:', error);
      showToast('Error fetching data. Please refresh the page.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  const fetchAllocationsForExam = useCallback(async () => {
    if (!selectedExam) return;
    
    try {
      const response = await axios.get(`${import.meta.env.VITE_API_URL}/api/allocations?examId=${selectedExam}`);
      setAllocations(response.data);
    } catch (error) {
      console.error('Error fetching allocations:', error);
      setAllocations([]);
    }
  }, [selectedExam]);

  const fetchRegistrationsForExam = useCallback(async () => {
    if (!selectedExam) return;

    try {
      const response = await axios.get(`${import.meta.env.VITE_API_URL}/api/registrations?examId=${selectedExam}`);
      setRegistrations(response.data);
    } catch (error) {
      console.error('Error fetching registrations:', error);
      setRegistrations([]);
    }
  }, [selectedExam]);

  const removeRegistration = async (registration) => {
    const { name, regNo } = registration.student;
    if (!window.confirm(`Remove ${name} (${regNo}) from this exam? Their seat in it is removed too.`)) return;

    try {
      await axios.delete(`${import.meta.env.VITE_API_URL}/api/registrations/${registration._id}`);
      showToast(`${name} was removed from this exam`, 'success');
      await Promise.all([fetchRegistrationsForExam(), fetchAllocationsForExam(), checkRoomAvailabilityForExam()]);
    } catch (error) {
      showToast(error.response?.data?.message || 'Could not remove the student', 'error');
    }
  };

  const checkRoomAvailabilityForExam = useCallback(async () => {
    if (!selectedExam) return;
    
    const selectedExamData = exams.find(exam => exam._id === selectedExam);
    if (!selectedExamData) return;
    
    try {
      setCheckingAvailability(true);

      const response = await axios.get(`${import.meta.env.VITE_API_URL}/api/room-availability`, {
        params: {
          date: selectedExamData.date.split('T')[0],
          time: selectedExamData.time,
          // so the selected exam isn't counted as its own conflict
          examId: selectedExamData._id
        }
      });
      
      setRoomAvailability(response.data);
    } catch (error) {
      console.error('Error checking room availability:', error);
      setRoomAvailability(null);
    } finally {
      setCheckingAvailability(false);
    }
  }, [selectedExam, exams]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (selectedExam) {
      fetchRegistrationsForExam();
      fetchAllocationsForExam();
      checkRoomAvailabilityForExam();
    } else {
      setRegistrations([]);
      setAllocations([]);
      setRoomAvailability(null);
    }
  }, [selectedExam, fetchRegistrationsForExam, fetchAllocationsForExam, checkRoomAvailabilityForExam]);

  const notifyStudents = async () => {
    if (!selectedExam) {
      showToast('Please select an exam first', 'warning');
      return;
    }

    setNotifyLoading(true);

    try {
      const { data } = await axios.post(`${import.meta.env.VITE_API_URL}/api/notify-students`, {
        examId: selectedExam
      });

      const successCount = data?.successCount || 0;

      if (successCount > 0) {
        showToast(`Notifications sent to ${successCount} student${successCount > 1 ? 's' : ''}!`, 'success');
      } else {
        showToast('No students were found to notify', 'warning');
      }
    } catch (error) {
      const errMsg = error?.response?.data?.message || error.message || 'An unexpected error occurred.';
      console.error('Notification error:', error);
      showToast(`Failed to send notifications: ${errMsg}`, 'error');
    } finally {
      setNotifyLoading(false);
    }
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
      
      const processedData = data.map((row, index) => {
        // Same date reader as the exam upload, stored as UTC midnight of that day.
        const isoDay = excelDateToISO(row.examDate ?? row['Exam Date'] ?? row.exam_date);
        const examDate = isoDay ? `${isoDay}T00:00:00.000Z` : '';
        if (!isoDay) console.warn(`Row ${index + 2}: missing or unreadable examDate`);

        const processedRow = {
          name: row.name || row.Name || row.student_name || row['Student Name'] || '',
          regNo: (row.regNo || row.RegNo || row.reg_no || row['Register Number'] || row.registerNumber || '').toString().trim(),
          department: (row.department || row.Department || row.dept || row.Dept || '').toString().trim().toUpperCase(),
          semester: (row.semester || row.Semester || row.sem || row.Sem || '').toString().trim(),
          email: row.email || row.Email || row.emailId || row['Email ID'] || '',
          examDate: examDate,
          time: (row.time || row.Time || row.session || row.Session || '').toString().trim().toUpperCase(),
          subject: row.subject || row.Subject || row.subjectName || row['Subject Name'] || '',
          subjectCode: row.subjectCode || row.SubjectCode || row.subject_code || row['Subject Code'] || '',
          type: (row.type || row.Type || row.examType || row['Exam Type'] || 'regular').toString().toLowerCase(),
          isActive: true
        };
        
        if (!processedRow.name || !processedRow.regNo || !processedRow.department || !processedRow.semester) {
          console.warn(`Row ${index + 1} missing required fields:`, processedRow);
        }
        
        return processedRow;
      }).filter(row => row.name && row.regNo && row.department && row.semester);


      const response = await axios.post(`${import.meta.env.VITE_API_URL}/api/students/bulk`, processedData);

      await Promise.all([fetchData(), fetchRegistrationsForExam()]);
      setShowUploadModal(false);
      
      const { summary, registrations: result, errors } = response.data;
      const problems = [...errors.processing, ...errors.registration].map(({ index, error }) => ({
        regNo: processedData[index].regNo,
        error,
      }));
      setUploadProblems(problems);
      showToast(
        `${summary.uniqueRecords} students saved, ${result.added} exam registrations added, ${result.alreadyRegistered} already there` +
          (problems.length ? `, ${problems.length} rows need attention` : ''),
        problems.length ? 'warning' : 'success',
        8000
      );
      
    } catch (error) {
      console.error('Error uploading students:', error);
      showToast(`Error uploading student data: ${error.response?.data?.message || error.message}`, 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };
  
  reader.readAsBinaryString(file);
};

  const allocateSeats = async () => {
    if (!selectedExam) {
      showToast('Please select an exam first', 'warning');
      return;
    }

    const selectedExamData = exams.find(exam => exam._id === selectedExam);
    if (!selectedExamData) {
      showToast('Selected exam not found', 'error');
      return;
    }

    const filteredRooms = rooms.filter(room => 
      room.room_type === selectedRoomType && 
      (room.isActive !== false)
    );

    if (filteredRooms.length === 0) {
      showToast(`No ${selectedRoomType} rooms available for allocation`, 'error');
      return;
    }

    if (roomAvailability) {
      const availableRoomsOfType = roomAvailability.availableRooms.rooms.filter(
        room => room.room_type === selectedRoomType
      );
      
      if (availableRoomsOfType.length === 0) {
        showToast(`No ${selectedRoomType} rooms available for ${roomAvailability.date} at ${roomAvailability.time}.`, 'error');
        return;
      }
    }

    const availableCapacity = roomAvailability 
      ? roomAvailability.availableRooms.rooms
          .filter(room => room.room_type === selectedRoomType)
          .reduce((sum, room) => sum + room.capacity, 0)
      : filteredRooms.reduce((sum, room) => sum + room.capacity, 0);

    if (registrations.length > availableCapacity) {
      showToast(`Not enough available ${selectedRoomType} room capacity. Students: ${registrations.length}, Available Capacity: ${availableCapacity}`, 'error');
      return;
    }

    try {
      setAllocating(true);
      const response = await axios.post(`${import.meta.env.VITE_API_URL}/api/allocate-seats`, {
        examId: selectedExam,
        roomType: selectedRoomType
      });
      
      setAllocations(response.data.allocations || []);
      await Promise.all([
      fetchData(),
      fetchAllocationsForExam(),
      checkRoomAvailabilityForExam()
    ]);


    showToast(`Successfully allocated ${response.data.allocations.length} students to ${selectedRoomType} rooms!`, 'success');
    } catch (error) {
      console.error('Error allocating seats:', error);
      const errorMessage = error.response?.data?.message || error.message || 'Unknown error occurred';
      showToast(`Error allocating seats: ${errorMessage}`, 'error');
    } finally {
      setAllocating(false);
    }
  };

  const clearAllocations = async () => {
    if (!selectedExam) {
      showToast('Please select an exam first', 'warning');
      return;
    }

    if (allocations.length === 0) {
      showToast('No allocations to clear', 'error');
      return;
    }

    if (!window.confirm('Are you sure you want to clear all seat allocations for this exam?')) {
      return;
    }

    try {
      setLoading(true);
      await axios.delete(`${import.meta.env.VITE_API_URL}/api/allocations/exam/${selectedExam}`);
      setAllocations([]);
      await checkRoomAvailabilityForExam();
      showToast('All allocations cleared successfully!', 'success');
    } catch (error) {
      console.error('Error clearing allocations:', error);
      showToast('Error clearing allocations', 'error');
    } finally {
      setLoading(false);
    }
  };

  const downloadStudentTemplate = () => {
    const template = [
      {
        name: 'Student 1',
        regNo: 'CS24001',
        department: 'CS',
        semester: '5',
        email: 'student1@example.com',
        examDate: '2025-06-19',
        subject: 'Operating Systems',
        subjectCode: 'CS301',
        type: 'regular'
      },
      {
        // The same student again: one row for each exam.
        name: 'Student 1',
        regNo: 'CS24001',
        department: 'CS',
        semester: '5',
        email: 'student1@example.com',
        examDate: '2025-06-21',
        subject: 'Database Management',
        subjectCode: 'CS302',
        type: 'regular'
      }
    ];
    
    const ws = XLSX.utils.json_to_sheet(template);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Students');
    const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    saveAs(new Blob([wbout], { type: 'application/octet-stream' }), 'students_template.xlsx');
  };

  const downloadAllocations = () => {
    if (allocations.length === 0) {
      showToast('No allocations to download', 'warning');
      return;
    }

    const selectedExamData = exams.find(exam => exam._id === selectedExam);
    
    const roomGroups = {};
    allocations.forEach(allocation => {
      const roomNo = allocation.room.room_no;
      if (!roomGroups[roomNo]) {
        roomGroups[roomNo] = [];
      }
      roomGroups[roomNo].push(allocation);
    });

    const wb = XLSX.utils.book_new();
    
    Object.keys(roomGroups).forEach(roomNo => {
      const sortedAllocations = [...roomGroups[roomNo]].sort((a, b) => {
        const getParts = (seat) => {
          const match = (seat.seatNumber || '').match(/^([A-Za-z]+)(\d+)$/);
          return match ? [match[1], parseInt(match[2], 10)] : ['', 0];
        };
        
        const [aLetter, aNum] = getParts(a);
        const [bLetter, bNum] = getParts(b);
        
        return aLetter.localeCompare(bLetter) || aNum - bNum;
      });

      const roomData = sortedAllocations.map((allocation) => ({
        'Seat No': allocation.seatNumber,
        'Student Name': allocation.student.name,
        'Register Number': allocation.student.regNo,
        'Department': allocation.student.department,
        'Semester': allocation.student.semester,
        'Subject': allocation.exam.subject,
        'Subject Code': allocation.exam.subjectCode,
        'Room': allocation.room.room_no,
        'Block': allocation.room.block,
        'Floor': allocation.room.floor_no,
        'Room Type': allocation.room.room_type
      }));
      
      const ws = XLSX.utils.json_to_sheet(roomData);
      XLSX.utils.book_append_sheet(wb, ws, `Room_${roomNo}`);
    });
    
    const fileName = selectedExamData 
      ? `seat_allocations_${selectedExamData.subject}_${selectedExamData.department}_${new Date(selectedExamData.date).toISOString().split('T')[0]}.xlsx`
      : 'seat_allocations.xlsx';
    
    const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    saveAs(new Blob([wbout], { type: 'application/octet-stream' }), fileName);
  };


  const selectedExamData = exams.find(exam => exam._id === selectedExam);

  return (
    <div className="p-4 sm:p-6 lg:p-8 min-h-screen bg-[#f5f7fa] text-sm">
      <div className="flex flex-wrap justify-between items-center gap-4 mb-8">
        <div>
          <h1 className="page-title mb-1">Allocate Seats</h1>
          <p className="text-gray-600">Manage student seating arrangements for examinations</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={downloadStudentTemplate}
            className="btn btn-plain"
          >
            <Download className="w-5 h-5" />
            <span>Student Template</span>
          </button>

          <button
            onClick={() => setShowUploadModal(true)}
            className="btn btn-plain"
          >
            <Upload className="w-5 h-5" />
            <span>Upload Students</span>
          </button>

          <button
            onClick={downloadAllocations}
            disabled={allocations.length === 0}
            className="btn btn-plain"
          >
            <Download className="w-5 h-5" />
            <span>Download Allocations</span>
          </button>

          <button
            onClick={notifyStudents}
            disabled={!selectedExam || allocations.length === 0 || notifyLoading}
            className="btn btn-plain"
          >
            {notifyLoading ? (
              <>
                <RefreshCw className="w-5 h-5 animate-spin" />
                <span>Notifying...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-5 h-5" />
                <span>Notify Students</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="ui-card p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs text-[#5b6476] mb-2">Total Students</h3>
              <p className="text-[28px] leading-none font-medium text-[#111827] tabular-nums">{students.length}</p>
            </div>
            <Users className="h-5 w-5 shrink-0 text-[#5b6476]" />
          </div>
        </div>
        
        <div className="ui-card p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs text-[#5b6476] mb-2">Registered Students</h3>
              <p className="text-[28px] leading-none font-medium text-[#111827] tabular-nums">{registrations.length}</p>
            </div>
            <CheckCircle2 className="h-5 w-5 shrink-0 text-[#5b6476]" />
          </div>
        </div>
        
        <div className="ui-card p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs text-[#5b6476] mb-2">{selectedRoomType.charAt(0).toUpperCase() + selectedRoomType.slice(1)}s Available</h3>
              <p className="text-[28px] leading-none font-medium text-[#111827] tabular-nums">
                {roomAvailability 
                  ? roomAvailability.availableRooms.rooms.filter(r => r.room_type === selectedRoomType).length
                  : rooms.filter(r => r.room_type === selectedRoomType).length}
              </p>
            </div>
            <Building2 className="h-5 w-5 shrink-0 text-[#5b6476]" />
          </div>
        </div>
        
        <div className="ui-card p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs text-[#5b6476] mb-2">Allocations</h3>
              <p className="text-[28px] leading-none font-medium text-[#111827] tabular-nums">{allocations.length}</p>
            </div>
            <Settings className="h-5 w-5 shrink-0 text-[#5b6476]" />
          </div>
        </div>
      </div>

      {uploadProblems.length > 0 && (
        <div role="alert" className="mb-8 p-4 bg-yellow-50 rounded-lg border-l-4 border-yellow-500">
          <div className="flex items-start justify-between gap-4">
            <h2 className="font-semibold text-yellow-800">{uploadProblems.length} rows were not registered for an exam</h2>
            <button type="button" onClick={() => setUploadProblems([])} className="text-sm text-yellow-800 hover:underline">
              Dismiss
            </button>
          </div>
          <ul className="mt-2 max-h-48 overflow-y-auto text-sm text-yellow-800 space-y-1">
            {uploadProblems.map((problem, index) => (
              <li key={index}>
                <span className="font-mono-tabular text-[13px]">{problem.regNo}</span>: {problem.error}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="ui-card p-4 sm:p-6 mb-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="section-title">Select Exam for Seat Allocation</h2>
          <button
            onClick={fetchData}
            disabled={loading}
            className="btn btn-plain"
          >
            <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
        
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3 lg:gap-4 mb-4">
          <select
            value={selectedExam}
            onChange={(e) => setSelectedExam(e.target.value)}
            className="w-full lg:flex-1 min-w-0 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1e3a8a] focus:border-transparent"
          >
            <option value="">Select an exam</option>
            {[...exams]
              .sort((a, b) => new Date(b.date) - new Date(a.date))
              .map((exam) => (
                <option key={exam._id} value={exam._id}>
                  {exam.subject} ({exam.subjectCode}) - {exam.department} Sem {exam.semester} - {formatDay(exam.date)} {exam.time}
                </option>
              ))}
          </select>
          
          <select
            value={selectedRoomType}
            onChange={(e) => setSelectedRoomType(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1e3a8a] focus:border-transparent"
          >
            <option value="classroom">Classroom</option>
            <option value="lab">Lab</option>
            <option value="drawinghall">Drawing Hall</option>
          </select>
          
          <button
            onClick={allocateSeats}
            disabled={!selectedExam || allocating || registrations.length === 0 || (roomAvailability && roomAvailability.availableRooms.rooms.filter(r => r.room_type === selectedRoomType).length === 0)}
            className="btn btn-primary"
          >
            {allocating ? 'Allocating...' : 'Allocate Seats'}
          </button>
          
          {allocations.length > 0 && (
            <button
              onClick={clearAllocations}
              disabled={loading}
              className="btn btn-danger"
            >
              <Trash2 className="h-4 w-4" />
              Clear All
            </button>
          )}
        </div>
        
        {selectedExamData && (
          <div className="mt-4 space-y-4">
            <div className="p-4 bg-blue-50 rounded-lg">
              <p className="text-blue-800">
                <strong>Selected Exam:</strong> {selectedExamData.subject} ({selectedExamData.subjectCode}) for {selectedExamData.department} Department, 
                Semester {selectedExamData.semester} on {formatDay(selectedExamData.date)} ({selectedExamData.time})
              </p>
              <p className="text-blue-700 mt-2">
                <strong>Registered Students:</strong> {registrations.length} | 
                <strong> Current Allocations:</strong> {allocations.length}
              </p>
            </div>

            {registrations.length > 0 && (
              <details className="p-4 bg-gray-50 rounded-lg">
                <summary className="cursor-pointer font-medium text-gray-800">
                  Show registered students ({registrations.length})
                </summary>
                <ul className="mt-3 max-h-72 overflow-y-auto divide-y divide-gray-200">
                  {registrations.map((registration) => (
                    <li key={registration._id} className="flex items-center justify-between gap-4 py-2 text-sm">
                      <span className="text-gray-700">
                        <span className="font-mono-tabular text-[13px]">{registration.student.regNo}</span> · {registration.student.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeRegistration(registration)}
                        aria-label={`Remove ${registration.student.name} from this exam`}
                        className="px-2 py-1 text-red-700 hover:underline"
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            )}

            {checkingAvailability ? (
              <div className="p-4 bg-gray-50 rounded-lg">
                <p className="text-gray-600">Checking room availability...</p>
              </div>
            ) : roomAvailability && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-green-50 rounded-lg border-l-4 border-green-500">
                  <div className="flex items-center space-x-2 mb-2">
                    <CheckCircle2 className="h-5 w-5 text-green-600" />
                    <h4 className="font-semibold text-green-800">Available {selectedRoomType}s</h4>
                  </div>
                  <p className="text-green-700">
                    <strong>
                      {roomAvailability.availableRooms.rooms.filter(r => r.room_type === selectedRoomType).length}
                    </strong> {selectedRoomType}s available
                  </p>
                  <p className="text-green-800 text-sm">
                    Total Capacity: {
                      roomAvailability.availableRooms.rooms
                        .filter(r => r.room_type === selectedRoomType)
                        .reduce((sum, room) => sum + room.capacity, 0)
                    }
                  </p>
                </div>

                <div className="p-4 bg-red-50 rounded-lg border-l-4 border-red-500">
                  <div className="flex items-center space-x-2 mb-2">
                    <AlertCircle className="h-5 w-5 text-red-600" />
                    <h4 className="font-semibold text-red-800">Occupied {selectedRoomType}s</h4>
                  </div>
                  <p className="text-red-700">
                    <strong>
                      {roomAvailability.occupiedRooms.rooms.filter(r => r.room_type === selectedRoomType).length}
                    </strong> {selectedRoomType}s occupied
                  </p>
                  <p className="text-red-800 text-sm">
                    Capacity Used: {
                      roomAvailability.occupiedRooms.rooms
                        .filter(r => r.room_type === selectedRoomType)
                        .reduce((sum, room) => sum + room.capacity, 0)
                    }
                  </p>
                </div>
              </div>
            )}

            {roomAvailability && roomAvailability.conflictingExams.length > 0 && (
              <div className="p-4 bg-yellow-50 rounded-lg border-l-4 border-yellow-500">
                <div className="flex items-center space-x-2 mb-2">
                  <AlertTriangle className="h-5 w-5 text-yellow-600" />
                  <h4 className="font-semibold text-yellow-800">Conflicting Exams</h4>
                </div>
                <p className="text-yellow-800 mb-2">
                  The following exams are scheduled at the same time:
                </p>
                <ul className="text-yellow-800 text-sm space-y-1">
                  {roomAvailability.conflictingExams.map((exam, index) => (
                    <li key={index}>
                      • {exam.subject} - {exam.department} Sem {exam.semester}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {roomAvailability && roomAvailability.conflictingExams.length > 0 && (
              <MixedSeatingPanel
                exam={selectedExamData}
                otherExams={roomAvailability.conflictingExams}
                roomType={selectedRoomType}
                onDone={() => Promise.all([fetchData(), fetchRegistrationsForExam(), fetchAllocationsForExam(), checkRoomAvailabilityForExam()])}
              />
            )}

            {registrations.length === 0 && (
              <div className="p-4 bg-red-50 rounded-lg border-l-4 border-red-500">
                <div className="flex items-center space-x-2">
                  <AlertTriangle className="h-5 w-5 shrink-0 text-red-600" />
                  <p className="text-red-800 font-medium">
                    No students are registered for this exam. Upload students with subject code {selectedExamData.subjectCode} and this exam's date.
                  </p>
                </div>
              </div>
            )}

            {roomAvailability && roomAvailability.availableRooms.rooms.filter(r => r.room_type === selectedRoomType).length === 0 && (
              <div className="p-4 bg-red-50 rounded-lg border-l-4 border-red-500">
                <div className="flex items-center space-x-2">
                  <AlertCircle className="h-5 w-5 text-red-600" />
                  <p className="text-red-800 font-medium">
                    No {selectedRoomType} rooms available for this date and time. All {selectedRoomType} rooms are occupied by other exams.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {allocations.length > 0 && (
        <div className="ui-card p-4 sm:p-6">
          <h2 className="section-title mb-6">Seat Allocations</h2>
          
          {Object.entries(
            allocations.reduce((acc, allocation) => {
              const roomNo = allocation.room.room_no;
              if (!acc[roomNo]) acc[roomNo] = [];
              acc[roomNo].push(allocation);
              return acc;
            }, {})
          ).map(([roomNo, roomAllocations]) => {
            const sortedAllocations = [...roomAllocations].sort((a, b) => {
              const getParts = (seat) => {
                const match = (seat.seatNumber || '').match(/^([A-Za-z]+)(\d+)$/);
                return match ? [match[1], parseInt(match[2], 10)] : ['', 0];
              };
              
              const [aLetter, aNum] = getParts(a);
              const [bLetter, bNum] = getParts(b);
              
              return aLetter.localeCompare(bLetter) || aNum - bNum;
            });

            return (
              <div key={roomNo} className="mb-8">
                <div className="flex flex-wrap items-center gap-2 mb-4">
                  <Building2 className="h-5 w-5 text-[#1e3a8a]" />
                  <h3 className="text-base font-medium text-[#111827]">Room {roomNo}</h3>
                  <span className="px-2 py-0.5 bg-blue-50 text-[#1e3a8a] border border-blue-200/80 rounded-md text-xs">
                    {sortedAllocations.length} students
                  </span>
                  <span className="px-2 py-0.5 bg-[#eceff4] text-[#111827] border border-gray-900/8 rounded-md text-xs">
                    {blockName(sortedAllocations[0].room.block)}
                  </span>
                  <span className="px-2 py-0.5 bg-[#eceff4] text-[#111827] border border-gray-900/8 rounded-md text-xs">
                    Floor {sortedAllocations[0].room.floor_no}
                  </span>
                  <span className="px-2 py-0.5 bg-[#eceff4] text-[#111827] border border-gray-900/8 rounded-md text-xs">
                    {sortedAllocations[0].room.room_type}
                  </span>
                </div>
                
                <div className="overflow-x-auto">
                  {/* Small screens: names stay on one line and the seat stays in view while the table scrolls. */}
                  <table className="w-full max-md:whitespace-nowrap">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700 max-md:sticky max-md:left-0 max-md:bg-gray-50">Seat No</th>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">Student Name</th>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">Register Number</th>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">Department</th>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">Subject</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {sortedAllocations.map((allocation) => (
                        <tr key={allocation._id} className="hover:bg-gray-50">
                          <td className="px-4 py-3 font-medium max-md:sticky max-md:left-0 max-md:bg-white">
                            {allocation.seatNumber}
                          </td>
                          <td className="px-4 py-3">{allocation.student.name}</td>
                          <td className="px-4 py-3 font-mono-tabular text-[13px]">{allocation.student.regNo}</td>
                          <td className="px-4 py-3">{allocation.student.department}</td>
                          <td className="px-4 py-3">
                            {allocation.exam.subject} ({allocation.exam.subjectCode})
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showUploadModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl p-6 w-full max-w-md">
            <h2 className="section-title mb-6">Upload Student Data</h2>
            
            <div className="space-y-4">
              <div className="p-4 bg-yellow-50 rounded-lg">
                <div className="flex items-center space-x-2">
                  <AlertTriangle className="h-5 w-5 text-yellow-600" />
                  <p className="text-yellow-800 font-medium">Important</p>
                </div>
                <p className="text-yellow-800 text-sm mt-2">
                  Please ensure your Excel file has the correct format with columns: name, regNo, department, semester, <strong>subject, subjectCode</strong>, examDate, type. Use one row per exam, so a student with five exams has five rows. Add the exam schedules first.
                </p>
              </div>
              
              <input
                type="file"
                accept=".xlsx,.xls"
                onChange={handleFileUpload}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1e3a8a] focus:border-transparent"
                key={Date.now()}
              />
              
              <div className="flex space-x-4 pt-4">
                <button
                  onClick={() => setShowUploadModal(false)}
                  className="flex-1 btn btn-plain"
                  disabled={uploading}
                >
                  Cancel
                </button>
              </div>
              
              {uploading && (
                <div className="text-center">
                  <p className="text-blue-600">Uploading...</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AllocateSeats;