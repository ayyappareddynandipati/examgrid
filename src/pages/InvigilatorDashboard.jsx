import React, { useState, useEffect, useCallback } from 'react';
import DemoBanner from '../components/DemoBanner';
import usePageTitle from '../hooks/usePageTitle';
import { parse, format } from 'date-fns';
import { 
  Users, 
  Building2, 
  Calendar, 
  Clock, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle,
  Download,
  RefreshCw,
  UserCheck,
  Shield,
  MapPin,
  BookOpen,
  Eye,
  FileText,
  AlertCircle,
  Info,
  TrendingUp,
  Award,
  Target,
  BarChart3,
  Timer,
  Star,
  ChevronRight,
  Bell,
  Activity
} from 'lucide-react';
import axios from 'axios';
import InvigilatorHelp from '../components/InvigilatorHelp';
import { todayISO } from '../utils/examDay';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import { useToast } from './ToastProvider'; 

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const InvigilatorDashboard = ({ logout: propLogout }) => {
  usePageTitle('Invigilator Dashboard');
  const [invigilatorData, setInvigilatorData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedDate, setSelectedDate] = useState(todayISO);
  const [selectedTime, setSelectedTime] = useState(new Date().getHours() < 14 ? 'FN' : 'AN');
  const [attendanceChanges, setAttendanceChanges] = useState({});
  const [malpracticeModal, setMalpracticeModal] = useState({ show: false, student: null });
  const [malpracticeDescription, setMalpracticeDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [upcomingExams, setUpcomingExams] = useState([]);
  const [facultyStats, setFacultyStats] = useState({});
  const [recentActivity, setRecentActivity] = useState([]);
const {showToast} = useToast();
  const authSession = JSON.parse(sessionStorage.getItem('authSession') || '{}');
  const { userId: facultyId, name: facultyName } = authSession;

  const parseDate = useCallback((dateString) => {
    if (!dateString) return null;

    if (dateString instanceof Date) {
      return !isNaN(dateString.getTime()) ? dateString : null;
    }

    if (typeof dateString === 'string' && dateString.includes('T')) {
      const date = new Date(dateString);
      return !isNaN(date.getTime()) ? date : null;
    }

    const formats = [
      'yyyy-MM-dd',
      'dd-MM-yyyy',
      'MM/dd/yyyy',
      'yyyy/MM/dd',
      'dd MMM yyyy',
      'MMM dd, yyyy',
    ];

    for (const format of formats) {
      try {
        const parsed = parse(dateString.toString(), format, new Date());
        if (!isNaN(parsed.getTime())) return parsed;
      } catch {
        continue;
      }
    }

    const date = new Date(dateString);
    return !isNaN(date.getTime()) ? date : null;
  }, []);

  // Returns "yyyy-MM-dd". A plain "yyyy-MM-dd" string is returned as-is:
  // parsing it as local time and converting back to UTC shifted it a day
  // earlier in timezones ahead of UTC (e.g. India), so this check never matched.
  const formatDateForComparison = useCallback((date) => {
    if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
    const d = parseDate(date);
    if (!d) return null;
    // Server dates (ISO strings / Date objects) are UTC; other formats were parsed as local dates.
    const fromServer = date instanceof Date || (typeof date === 'string' && date.includes('T'));
    return fromServer ? d.toISOString().split('T')[0] : format(d, 'yyyy-MM-dd');
  }, [parseDate]);

  const isSameDate = useCallback((date1, date2) => {
    const d1 = formatDateForComparison(date1);
    const d2 = formatDateForComparison(date2);
    return d1 && d2 && d1 === d2;
  }, [formatDateForComparison]);

  const fetchInvigilatorData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      
      console.log('Fetching data for:', { facultyId, selectedDate, selectedTime });
      
      const response = await axios.get(`${import.meta.env.VITE_API_URL}/api/attendance/invigilator/${facultyId}`, {
        params: {
          date: selectedDate,
          time: selectedTime
        }
      });

      const examData = response.data?.examInfo;
      if (examData) {
        const examDate = formatDateForComparison(examData.date);
        const selectedDateFormatted = formatDateForComparison(selectedDate);
        
        if (!isSameDate(examDate, selectedDateFormatted) || examData.time !== selectedTime) {
          throw new Error('Exam data does not match selected date/time');
        }
      }
      
      console.log('API Response:', response.data);
      setInvigilatorData(response.data);
      setAttendanceChanges({});
    } catch (error) {
      // 404 just means no duty in this session; the page shows that message.
      if (error.response?.status !== 404) console.error('Error fetching invigilator data:', error);
      setError(error.response?.data?.message || error.message || 'Error fetching data');
      setInvigilatorData(null);
    } finally {
      setLoading(false);
    }
  }, [facultyId, selectedDate, selectedTime, formatDateForComparison, isSameDate]);

  const fetchUpcomingExams = useCallback(async () => {
    try {
      const [allocationsRes] = await Promise.all([
        axios.get(`${import.meta.env.VITE_API_URL}/api/faculty-allocations`),
        axios.get(`${import.meta.env.VITE_API_URL}/api/exam-schedules`)
      ]);

      const facultyAllocations = allocationsRes.data.filter(allocation => 
        allocation.facultyId === facultyId
      );

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const upcoming = facultyAllocations
        .filter(allocation => {
          const examDate = parseDate(allocation.exam.date);
          return examDate && examDate >= today;
        })
        .sort((a, b) => {
          const dateA = parseDate(a.exam.date);
          const dateB = parseDate(b.exam.date);
          return dateA - dateB;
        })
        .slice(0, 5);
      
      setUpcomingExams(upcoming);
    } catch (error) {
      console.error('Error fetching upcoming exams:', error);
    }
  }, [facultyId, parseDate]);

  const fetchFacultyStats = useCallback(async () => {
    try {
      const [allocationsRes, attendanceRes] = await Promise.all([
        axios.get(`${import.meta.env.VITE_API_URL}/api/faculty-allocations`),
        axios.get(`${import.meta.env.VITE_API_URL}/api/attendance/report/${facultyId}`)
      ]);
      
      const facultyAllocations = allocationsRes.data.filter(allocation => 
        allocation.facultyId === facultyId
      );
      
      const today = new Date();
      const thisMonth = new Date(today.getFullYear(), today.getMonth(), 1);
      
      const stats = {
        totalExamsAssigned: facultyAllocations.length,
        examsThisMonth: facultyAllocations.filter(allocation => 
          new Date(allocation.exam.date) >= thisMonth
        ).length,
        completedExams: facultyAllocations.filter(allocation => 
          new Date(allocation.exam.date) < today
        ).length,
        upcomingExams: facultyAllocations.filter(allocation => 
          new Date(allocation.exam.date) > today
        ).length,
        totalStudentsSupervised: attendanceRes.data.length,
        averageAttendance: attendanceRes.data.length > 0 
          ? Math.round((attendanceRes.data.filter(record => record.status === 'present').length / attendanceRes.data.length) * 100)
          : 0
      };
      
      setFacultyStats(stats);
      const activities = [
        { type: 'assignment', message: `${plural(stats.totalExamsAssigned, 'exam duty', 'exam duties')} assigned`, icon: Target },
        { type: 'exam', message: `${plural(stats.completedExams, 'session', 'sessions')} supervised so far`, icon: Award },
        { type: 'attendance', message: stats.totalStudentsSupervised > 0
            ? `${stats.averageAttendance}% attendance across ${plural(stats.totalStudentsSupervised, 'recorded entry', 'recorded entries')}`
            : 'No attendance recorded yet', icon: TrendingUp }
      ];
      
      setRecentActivity(activities);
    } catch (error) {
      console.error('Error fetching faculty stats:', error);
    }
  }, [facultyId]);

  useEffect(() => {
    if (facultyId) {
      fetchInvigilatorData();
      fetchUpcomingExams();
      fetchFacultyStats();
    } else {
      setError('Faculty ID not found in session. Please login again.');
      setLoading(false);
    }
  }, [facultyId, fetchInvigilatorData, fetchUpcomingExams, fetchFacultyStats]);

  const handleAttendanceChange = (studentId, status) => {
    setAttendanceChanges(prev => ({
      ...prev,
      [studentId]: status
    }));
  };

  // With mixed seating a room holds several papers: attendance is saved
  // against each student's own exam.
  const examIdFor = (studentId) =>
    invigilatorData?.students.find((s) => s.student._id === studentId)?.exam?._id ?? invigilatorData?.examInfo._id;
  const papers = invigilatorData?.papers ?? [];
  const isMixedRoom = papers.length > 1;

  const saveAttendance = async (studentId, status) => {
    if (!invigilatorData) return;
    
    try {
      setSaving(true);

      await axios.post(`${import.meta.env.VITE_API_URL}/api/attendance/mark-attendance`, {
        studentId: studentId,
        examId: examIdFor(studentId),
        roomId: invigilatorData.roomInfo._id,
        status: status,
        facultyId: facultyId,
        facultyName: facultyName
      });

      setInvigilatorData(prev => ({
        ...prev,
        students: prev.students.map(student => 
          student.student._id === studentId 
            ? { ...student, attendance: { ...student.attendance, status } }
            : student
        ),
        summary: {
          ...prev.summary,
          presentCount: prev.students.filter(s => 
            s.student._id === studentId ? status === 'present' : s.attendance.status === 'present'
          ).length,
          absentCount: prev.students.filter(s => 
            s.student._id === studentId ? status === 'absent' : s.attendance.status === 'absent'
          ).length
        }
      }));

      setAttendanceChanges(prev => {
        const newChanges = { ...prev };
        delete newChanges[studentId];
        return newChanges;
      });
      
    } catch (error) {
      console.error('Error saving attendance:', error);
      // Not saved: show the seat's saved status again instead of the unsaved one.
      setAttendanceChanges(prev => {
        const newChanges = { ...prev };
        delete newChanges[studentId];
        return newChanges;
      });
      showToast('Error saving attendance: ' + (error.response?.data?.message || error.message),'error');
    } finally {
      setSaving(false);
    }
  };

  const handleMalpracticeReport = async () => {
    if (!malpracticeModal.student || !malpracticeDescription.trim()) {
      showToast('Please provide a description for the malpractice report','warning');
      return;
    }
    
    try {
      setSaving(true);

      await axios.post(`${import.meta.env.VITE_API_URL}/api/attendance/report-malpractice`, {
        studentId: malpracticeModal.student._id,
        examId: examIdFor(malpracticeModal.student._id),
        roomId: invigilatorData.roomInfo._id,
        description: malpracticeDescription,
        facultyId: facultyId,
        facultyName: facultyName
      });

      setInvigilatorData(prev => ({
        ...prev,
        students: prev.students.map(student => 
          student.student._id === malpracticeModal.student._id 
            ? { 
                ...student, 
                attendance: { 
                  ...student.attendance, 
                  malpractice: { 
                    reported: true, 
                    description: malpracticeDescription 
                  } 
                } 
              }
            : student
        ),
        summary: {
          ...prev.summary,
          malpracticeCount: prev.summary.malpracticeCount + 1
        }
      }));
      
      setMalpracticeModal({ show: false, student: null });
      setMalpracticeDescription('');
      showToast('Malpractice reported successfully','success');
      
    } catch (error) {
      console.error('Error reporting malpractice:', error);
      showToast('Error reporting malpractice: ' + (error.response?.data?.message || error.message),'error');
    } finally {
      setSaving(false);
    }
  };

  const downloadAttendanceReport = () => {
    if (!invigilatorData || !invigilatorData.students.length) {
     showToast('No data to download','warning');
      return;
    }
    
    const reportData = invigilatorData.students.map((student, index) => ({
      'S.No': index + 1,
      'Seat Number': student.seatNumber,
      'Register Number': student.student.regNo,
      'Student Name': student.student.name,
      'Department': student.student.department,
      'Semester': student.student.semester,
      'Attendance': student.attendance.status.toUpperCase(),
      'Malpractice': student.attendance.malpractice?.reported ? 'YES' : 'NO',
      'Malpractice Description': student.attendance.malpractice?.description || '',
      'Subject': student.exam?.subject ?? invigilatorData.examInfo.subject,
      'Subject Code': student.exam?.subjectCode ?? invigilatorData.examInfo.subjectCode,
      'Room': invigilatorData.roomInfo.room_no,
      'Block': invigilatorData.roomInfo.block,
      'Date': new Date(invigilatorData.examInfo.date).toLocaleDateString(),
      'Time': invigilatorData.examInfo.time,
      'Invigilator': facultyName,
      'Faculty ID': facultyId
    }));
    
    const ws = XLSX.utils.json_to_sheet(reportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Attendance Report');
    
    const fileName = `attendance_${invigilatorData.roomInfo.room_no}_${selectedDate}_${selectedTime}.xlsx`;
    const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    saveAs(new Blob([wbout], { type: 'application/octet-stream' }), fileName);
  };

  const renderSeatingArrangement = () => {
    if (!invigilatorData || !invigilatorData.students.length) return null;
    
    const sortedStudents = [...invigilatorData.students].sort((a, b) => {
        const letterA = a.seatNumber.match(/[A-Za-z]+/)[0];
        const numA = parseInt(a.seatNumber.match(/\d+/)[0]);
        const letterB = b.seatNumber.match(/[A-Za-z]+/)[0];
        const numB = parseInt(b.seatNumber.match(/\d+/)[0]);
        
        if (letterA !== letterB) {
            return letterA.localeCompare(letterB);
        }
        return numA - numB;
    });
    
    const maxSeatsPerRow = 6;
    const rows = [];
    
    for (let i = 0; i < sortedStudents.length; i += maxSeatsPerRow) {
        rows.push(sortedStudents.slice(i, i + maxSeatsPerRow));
    }
    
    return (
      <div className="space-y-6">
        <div className="text-center mb-8">
          <div className="inline-block bg-gradient-to-r from-gray-800 to-gray-900 text-white px-8 py-3 rounded-xl shadow-lg">
            <BookOpen className="h-6 w-6 inline mr-3" />
            <span className="text-lg font-semibold">BLACKBOARD</span>
          </div>
        </div>
        
        {rows.map((row, rowIndex) => (
          <div key={rowIndex} className="flex justify-center space-x-4 flex-wrap">
            {row.map((studentData) => {
              const student = studentData.student;
              const attendance = studentData.attendance;
              const hasMalpractice = attendance.malpractice?.reported;
              const hasChanges = attendanceChanges[student._id] !== undefined;
              const currentStatus = hasChanges ? attendanceChanges[student._id] : attendance.status;
              
              return (
                <div
                  key={student._id}
                  className={`relative p-4 rounded-xl border min-w-[164px] transition-colors duration-150 mb-3 ${
                    hasMalpractice 
                      ? 'border-red-400 bg-red-50/70' 
                      : currentStatus === 'absent'
                      ? 'border-red-300 bg-red-50/40'
                      : 'border-emerald-300 bg-emerald-50/40'
                  } ${hasChanges ? 'ring-2 ring-[#1e3a8a]/30' : ''}`}
                >
                  <div className="font-mono-tabular text-xs font-medium text-[#111827] mb-2 text-center bg-white border border-gray-900/8 rounded-md py-1">
                    {studentData.seatNumber}
                  </div>
                  
                  <div className="font-mono-tabular text-xs font-medium text-[#111827] mb-0.5 text-center">
                    {student.regNo}
                  </div>
                  <div className="text-xs text-[#4b5565] mb-3 line-clamp-2 text-center">
                    {student.name}
                  </div>
                  {isMixedRoom && studentData.exam && (
                    <div className="font-mono-tabular text-[11px] text-center -mt-2 mb-3 text-[#1e3a8a]">
                      {studentData.exam.subjectCode}
                    </div>
                  )}
                  
                  <div className="flex items-center justify-center space-x-2">
                    <label className="flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={currentStatus === 'absent'}
                        onChange={(e) => {
                          const newStatus = e.target.checked ? 'absent' : 'present';
                          handleAttendanceChange(student._id, newStatus);
                          saveAttendance(student._id, newStatus);
                        }}
                        className="sr-only"
                      />
                      <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all duration-200 ${
                        currentStatus === 'absent' 
                          ? 'bg-red-500 border-red-500 shadow-lg' 
                          : 'bg-green-500 border-green-500 shadow-lg'
                      }`}>
                        {currentStatus === 'absent' ? (
                          <XCircle className="h-3 w-3 text-white" />
                        ) : (
                          <CheckCircle2 className="h-3 w-3 text-white" />
                        )}
                      </div>
                    </label>
                    
                    <button
                      onClick={() => setMalpracticeModal({ show: true, student })}
                      className={`p-1.5 rounded-full transition-all duration-200 ${
                        hasMalpractice 
                          ? 'bg-red-500 text-white shadow-lg' 
                          : 'bg-gray-200 text-gray-600 hover:bg-orange-200 hover:shadow-md'
                      }`}
                      title={hasMalpractice ? 'Malpractice Reported' : 'Report Malpractice'}
                    >
                      <AlertTriangle className="h-3 w-3" />
                    </button>
                  </div>
                  
                  {hasMalpractice && (
                    <div className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1.5 shadow-lg">
                      <Shield className="h-3 w-3" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    );
  };

  const logout = () => {
    if (propLogout) {
      propLogout();
      return;
    }
    sessionStorage.removeItem('authSession');
    window.location.href = '/login';
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f5f7fa] flex items-center justify-center p-6">
        <div className="text-center bg-white p-8 rounded-xl border border-gray-900/8 max-w-sm w-full">
          <RefreshCw className="h-6 w-6 animate-spin text-[#1e3a8a] mx-auto mb-3" strokeWidth={1.5} />
          <p className="text-sm font-medium text-[#111827]">Loading invigilator duty</p>
          <p className="text-xs text-[#6b7487] mt-1">Fetching room roster and attendance records</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#f5f7fa] flex items-center justify-center p-6">
        <div className="text-center bg-white p-8 rounded-xl border border-gray-900/8 max-w-2xl w-full shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <XCircle className="h-8 w-8 text-red-600 mx-auto mb-3" strokeWidth={1.5} />
          <h2 className="text-lg font-medium text-[#111827] mb-1">No assignment found</h2>
          <p className="text-sm text-[#4b5565] mb-6">{error}</p>
          
          <div className="bg-[#f5f7fa] rounded-lg p-4 mb-6 border border-gray-900/8 text-left">
            <h3 className="text-xs font-medium text-[#4b5565] mb-3 flex items-center gap-1.5">
              <Info className="h-4 w-4 text-[#6b7487]" strokeWidth={1.5} />
              <span>Lookup criteria</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
              <div className="bg-white p-3 rounded-lg border border-gray-900/8">
                <p className="text-xs text-[#6b7487]">Faculty ID</p>
                <p className="font-mono-tabular font-medium text-[#111827] mt-0.5">{facultyId}</p>
              </div>
              {/* Editable, so an invigilator can look up another date or session. */}
              <label className="bg-white p-3 rounded-lg border border-gray-900/8 block">
                <span className="text-xs text-[#6b7487]">Date</span>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                  className="block w-full mt-0.5 font-mono-tabular font-medium text-[#111827] bg-transparent focus:outline-none"
                />
              </label>
              <label className="bg-white p-3 rounded-lg border border-gray-900/8 block">
                <span className="text-xs text-[#6b7487]">Session</span>
                <select
                  value={selectedTime}
                  onChange={(e) => setSelectedTime(e.target.value)}
                  className="block w-full mt-0.5 font-mono-tabular font-medium text-[#111827] bg-transparent focus:outline-none"
                >
                  <option value="FN">Forenoon (FN)</option>
                  <option value="AN">Afternoon (AN)</option>
                </select>
              </label>
            </div>
          </div>
          
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              onClick={fetchInvigilatorData}
              className="inline-flex items-center justify-center gap-2 h-9 px-4 bg-[#1e3a8a] text-white text-sm font-medium rounded-lg hover:bg-[#172554] transition-colors"
            >
              <RefreshCw className="h-4 w-4" strokeWidth={1.5} />
              <span>Retry</span>
            </button>
            <button
              onClick={logout}
              className="inline-flex items-center justify-center gap-2 h-9 px-4 bg-[#eceff4] text-[#111827] text-sm font-medium rounded-lg border border-gray-900/8 hover:bg-gray-200/70 transition-colors"
            >
              <XCircle className="h-4 w-4" strokeWidth={1.5} />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f5f7fa] p-6 lg:p-8">
      <DemoBanner />
      <div className="max-w-[1440px] mx-auto space-y-6">
      <header className="bg-white rounded-xl border border-gray-900/8 p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 mb-5">
          <div>
            <h1 className="text-2xl font-medium tracking-[-0.015em] text-[#111827]">
              {facultyName || 'Invigilator portal'}
            </h1>
            <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-[#6b7487]">
              <span className="font-mono-tabular px-2 py-0.5 rounded bg-[#eceff4] text-[#111827] border border-gray-900/8">
                {facultyId}
              </span>
              <span>Invigilation & attendance</span>
              <span>{new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={fetchInvigilatorData}
              disabled={loading}
              className="inline-flex items-center gap-2 h-9 px-3.5 bg-white text-[#111827] text-sm font-medium rounded-lg border border-gray-900/12 hover:bg-[#eceff4] disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`h-4 w-4 text-[#4b5565] ${loading ? 'animate-spin' : ''}`} strokeWidth={1.5} />
              <span>Refresh</span>
            </button>
            <button
              onClick={downloadAttendanceReport}
              disabled={!invigilatorData}
              className="inline-flex items-center gap-2 h-9 px-3.5 bg-white text-[#111827] text-sm font-medium rounded-lg border border-gray-900/12 hover:bg-[#eceff4] disabled:opacity-50 transition-colors"
            >
              <Download className="h-4 w-4 text-[#4b5565]" strokeWidth={1.5} />
              <span>Export report</span>
            </button>
            <button
              onClick={logout}
              className="inline-flex items-center gap-2 h-9 px-3.5 bg-[#1e3a8a] text-white text-sm font-medium rounded-lg hover:bg-[#172554] transition-colors"
            >
              <XCircle className="h-4 w-4" strokeWidth={1.5} />
              <span>Sign out</span>
            </button>
          </div>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-gray-900/8">
          <div>
            <label className="block text-xs font-medium text-[#4b5565] mb-1.5">Exam date</label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full h-10 px-3 border border-gray-900/15 rounded-lg text-sm text-[#111827] bg-white focus:outline-none focus:border-[#1e3a8a]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#4b5565] mb-1.5">Session</label>
            <select
              value={selectedTime}
              onChange={(e) => setSelectedTime(e.target.value)}
              className="w-full h-10 px-3 border border-gray-900/15 rounded-lg text-sm text-[#111827] bg-white focus:outline-none focus:border-[#1e3a8a]"
            >
              <option value="FN">Forenoon (FN)</option>
              <option value="AN">Afternoon (AN)</option>
            </select>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl p-5 border border-gray-900/8 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <p className="text-xs text-[#6b7487] mb-2">Assigned exams</p>
          <p className="text-[28px] leading-none font-medium text-[#111827] tabular-nums">{facultyStats.totalExamsAssigned || 0}</p>
          <p className="text-xs text-[#4b5565] mt-2">This semester</p>
        </div>
        
        <div className="bg-white rounded-xl p-5 border border-gray-900/8 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <p className="text-xs text-[#6b7487] mb-2">Completed duties</p>
          <p className="text-[28px] leading-none font-medium text-[#111827] tabular-nums">{facultyStats.completedExams || 0}</p>
          <p className="text-xs text-[#4b5565] mt-2">Sessions supervised</p>
        </div>
        
        <div className="bg-white rounded-xl p-5 border border-gray-900/8 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <p className="text-xs text-[#6b7487] mb-2">Attendance rate</p>
          <p className="text-[28px] leading-none font-medium text-[#111827] tabular-nums">{facultyStats.averageAttendance || 0}%</p>
          <p className="text-xs text-[#4b5565] mt-2">Across supervised rooms</p>
        </div>
        
        <div className="bg-white rounded-xl p-5 border border-gray-900/8 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <p className="text-xs text-[#6b7487] mb-2">Students supervised</p>
          <p className="text-[28px] leading-none font-medium text-[#111827] tabular-nums">{facultyStats.totalStudentsSupervised || 0}</p>
          <p className="text-xs text-[#4b5565] mt-2">Recorded entries</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-900/8 p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-medium text-[#111827]">Upcoming duties</h2>
            <span className="font-mono-tabular text-xs text-[#6b7487]">
              {upcomingExams.length} scheduled
            </span>
          </div>
          
          {upcomingExams.length > 0 ? (
            <div className="divide-y divide-gray-900/8">
              {upcomingExams.map((exam, index) => (
                <div key={index} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="text-sm font-medium text-[#111827] truncate">{exam.exam.subject}</h3>
                    <p className="text-xs text-[#4b5565] mt-0.5">
                      <span className="font-mono-tabular">{exam.exam.subjectCode}</span> · {exam.exam.department}
                    </p>
                    <div className="flex flex-wrap items-center gap-4 mt-1.5 text-xs text-[#6b7487]">
                      <span className="font-mono-tabular">{new Date(exam.exam.date).toLocaleDateString('en-GB')}</span>
                      <span className="font-mono-tabular">{exam.exam.time}</span>
                      <span className="font-mono-tabular">Room {exam.room.room_no}</span>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[#6b7487] shrink-0" strokeWidth={1.5} />
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8">
              <Calendar className="h-7 w-7 text-[#6b7487] mx-auto mb-2" strokeWidth={1.5} />
              <p className="text-sm text-[#4b5565]">No upcoming duties scheduled</p>
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-gray-900/8 p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-medium text-[#111827]">Activity summary</h2>
            <Bell className="h-4 w-4 text-[#6b7487]" strokeWidth={1.5} />
          </div>
          
          <div className="divide-y divide-gray-900/8">
            {recentActivity.map((activity, index) => (
              <div key={index} className="flex items-start gap-3 py-3">
                <div className="p-2 rounded-lg bg-[#f5f7fa] border border-gray-900/8 shrink-0">
                  <activity.icon className="h-4 w-4 text-[#4b5565]" strokeWidth={1.5} />
                </div>
                <div className="flex-1">
                  <p className="text-sm text-[#111827]">{activity.message}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {invigilatorData && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl p-5 border border-gray-900/8 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
              <p className="text-xs text-[#6b7487] mb-2">Assigned room</p>
              <p className="font-mono-tabular text-[28px] leading-none font-medium text-[#111827]">{invigilatorData.roomInfo.room_no}</p>
              <p className="text-xs text-[#4b5565] mt-2">{invigilatorData.roomInfo.block} · Floor {invigilatorData.roomInfo.floor_no}</p>
            </div>
            
            <div className="bg-white rounded-xl p-5 border border-gray-900/8 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
              <p className="text-xs text-[#6b7487] mb-2">Total students</p>
              <p className="text-[28px] leading-none font-medium text-[#111827] tabular-nums">{invigilatorData.summary.totalStudents}</p>
              <p className="text-xs text-[#4b5565] mt-2">Allocated to this hall</p>
            </div>
            
            <div className="bg-white rounded-xl p-5 border border-gray-900/8 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
              <p className="text-xs text-[#6b7487] mb-2">Present</p>
              <p className="text-[28px] leading-none font-medium text-emerald-700 tabular-nums">{invigilatorData.summary.presentCount}</p>
              <p className="text-xs text-[#4b5565] mt-2 font-mono-tabular">{invigilatorData.summary.absentCount} absent</p>
            </div>
            
            <div className="bg-white rounded-xl p-5 border border-gray-900/8 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
              <p className="text-xs text-[#6b7487] mb-2">Malpractice</p>
              <p className="text-[28px] leading-none font-medium text-red-700 tabular-nums">{invigilatorData.summary.malpracticeCount}</p>
              <p className="text-xs text-[#4b5565] mt-2">Incidents reported</p>
            </div>
          </div>

          <InvigilatorHelp
            date={selectedDate}
            time={selectedTime}
            currentRoomId={invigilatorData.roomInfo._id}
            currentRoomNo={invigilatorData.roomInfo.room_no}
            roomChange={invigilatorData.roomChange}
            onRoomChanged={fetchInvigilatorData}
          />

          <div className="bg-white rounded-xl border border-gray-900/8 p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            <h2 className="text-base font-medium text-[#111827] mb-4">Current exam session</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-[#f5f7fa] p-4 rounded-lg border border-gray-900/8">
                <p className="text-xs text-[#6b7487]">{isMixedRoom ? 'Subjects (mixed room)' : 'Subject'}</p>
                <p className="text-sm font-medium text-[#111827] mt-1">
                  {isMixedRoom ? papers.map((p) => `${p.subject} (${p.count})`).join(', ') : invigilatorData.examInfo.subject}
                </p>
              </div>
              <div className="bg-[#f5f7fa] p-4 rounded-lg border border-gray-900/8">
                <p className="text-xs text-[#6b7487]">{isMixedRoom ? 'Subject codes' : 'Subject code'}</p>
                <p className="font-mono-tabular text-sm font-medium text-[#111827] mt-1">
                  {isMixedRoom ? papers.map((p) => p.subjectCode).join(', ') : invigilatorData.examInfo.subjectCode}
                </p>
              </div>
              <div className="bg-[#f5f7fa] p-4 rounded-lg border border-gray-900/8">
                <p className="text-xs text-[#6b7487]">Date</p>
                <p className="font-mono-tabular text-sm font-medium text-[#111827] mt-1">{new Date(invigilatorData.examInfo.date).toLocaleDateString('en-GB')}</p>
              </div>
              <div className="bg-[#f5f7fa] p-4 rounded-lg border border-gray-900/8">
                <p className="text-xs text-[#6b7487]">Session</p>
                <p className="font-mono-tabular text-sm font-medium text-[#111827] mt-1">{invigilatorData.examInfo.time}</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-900/8 p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 mb-6">
              <div>
                <h2 className="text-base font-medium text-[#111827]">Hall seating arrangement</h2>
                <p className="text-xs text-[#6b7487] mt-0.5">Toggle attendance status or report an incident per seat</p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-[#4b5565]">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200/80">
                  <span className="w-2 h-2 bg-emerald-600 rounded-full" />
                  Present
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-red-50 text-red-800 border border-red-200/80">
                  <span className="w-2 h-2 bg-red-600 rounded-full" />
                  Absent
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 text-amber-800 border border-amber-200/80">
                  <Shield className="h-3.5 w-3.5 text-amber-700" strokeWidth={1.5} />
                  Malpractice
                </span>
              </div>
            </div>
            
            {renderSeatingArrangement()}
          </div>
        </>
      )}

      {malpracticeModal.show && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl border border-gray-900/12 p-6 w-full max-w-md shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
            <h2 className="text-lg font-medium text-[#111827]">Report malpractice</h2>
            <p className="text-xs text-[#6b7487] mt-1 mb-4">Record details of the incident for examination review</p>
            
            {malpracticeModal.student && (
              <div className="mb-4 p-3 bg-[#f5f7fa] rounded-lg border border-gray-900/8">
                <p className="text-sm font-medium text-[#111827]">{malpracticeModal.student.name}</p>
                <p className="font-mono-tabular text-xs text-[#4b5565]">{malpracticeModal.student.regNo}</p>
              </div>
            )}
            
            <div className="mb-5">
              <label className="block text-xs font-medium text-[#4b5565] mb-1.5">
                Incident description
              </label>
              <textarea
                value={malpracticeDescription}
                onChange={(e) => setMalpracticeDescription(e.target.value)}
                className="w-full p-3 border border-gray-900/15 rounded-lg text-sm text-[#111827] focus:outline-none focus:border-red-600"
                rows="4"
                placeholder="Describe what was observed"
                required
              />
            </div>
            
            <div className="flex gap-3">
              <button
                onClick={handleMalpracticeReport}
                disabled={saving || !malpracticeDescription.trim()}
                className="flex-1 h-9 px-4 bg-red-600 text-white text-sm font-medium rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors"
              >
                {saving ? 'Submitting...' : 'Submit report'}
              </button>
              <button
                onClick={() => {
                  setMalpracticeModal({ show: false, student: null });
                  setMalpracticeDescription('');
                }}
                disabled={saving}
                className="flex-1 h-9 px-4 bg-[#eceff4] text-[#111827] text-sm font-medium rounded-lg border border-gray-900/8 hover:bg-gray-200/70 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
};

export default InvigilatorDashboard;