import React, { useState, useEffect, useCallback, useRef } from 'react';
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
  Activity,
  QrCode
} from 'lucide-react';
import axios from 'axios';
import InvigilatorHelp from '../components/InvigilatorHelp';
import TicketScanner from '../components/TicketScanner';
import { Form, Field } from '../components/Form';
import { seatChart } from '../utils/seatChart';
import { attendanceClosed, examStatus, pickExam, todayISO } from '../utils/examDay';
import { demoSession } from '../utils/demoSession';
import { saveExcel } from '../utils/excel';
import { useToast } from './ToastProvider'; 

const STATUS_LABEL = { present: 'Present', absent: 'Absent', not_marked: 'Not marked' };
const summarise = (students) => {
  const count = (status) => students.filter((s) => s.attendance.status === status).length;
  return {
    totalStudents: students.length,
    presentCount: count('present'),
    absentCount: count('absent'),
    notMarkedCount: count('not_marked'),
    malpracticeCount: students.filter((s) => s.attendance.malpractice?.reported).length,
  };
};
const withStudent = (data, studentId, attendance) => {
  const students = data.students.map((s) =>
    s.student._id === studentId ? { ...s, attendance: { ...s.attendance, ...attendance } } : s);
  return { ...data, students, summary: summarise(students) };
};

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const InvigilatorDashboard = ({ logout: propLogout, onLogin }) => {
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
  const [showScanner, setShowScanner] = useState(false);
  const [upcomingExams, setUpcomingExams] = useState([]);
  const [facultyStats, setFacultyStats] = useState({});
  const [recentActivity, setRecentActivity] = useState([]);
  const firstLoad = useRef(true);
  // The clock moves on while the page is open, so attendance opens and closes by itself.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(timer);
  }, []);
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
    const opening = firstLoad.current;
    firstLoad.current = false;
    let moving = false;
    try {
      setLoading(true);
      setError(null);
      
      
      const response = await axios.get(`${import.meta.env.VITE_API_URL}/api/attendance/invigilator/${facultyId}`, {
        params: {
          date: selectedDate,
          time: selectedTime
        }
      });

      if (response.data.noDuty) {
        // A demo visitor whose clock has no duty now is moved to the nearest one.
        if (opening && demoSession()) {
          const duties = await axios
            .get(`${import.meta.env.VITE_API_URL}/api/faculty-allocations`, { params: { facultyId } })
            .then((res) => res.data, () => []);
          const exam = pickExam(duties.map((duty) => duty.exam));
          if (exam && (exam.date.slice(0, 10) !== selectedDate || exam.time !== selectedTime)) {
            moving = true;
            setSelectedDate(exam.date.slice(0, 10));
            setSelectedTime(exam.time);
            return;
          }
        }
        setError(response.data.message);
        setInvigilatorData(null);
        return;
      }

      const examData = response.data?.examInfo;
      if (examData) {
        const examDate = formatDateForComparison(examData.date);
        const selectedDateFormatted = formatDateForComparison(selectedDate);
        
        if (!isSameDate(examDate, selectedDateFormatted) || examData.time !== selectedTime) {
          throw new Error('Exam data does not match selected date/time');
        }
      }
      
      setInvigilatorData(response.data);
      setAttendanceChanges({});
    } catch (error) {
      console.error('Error fetching invigilator data:', error);
      setError(error.response?.data?.message || error.message || 'Error fetching data');
      setInvigilatorData(null);
    } finally {
      if (!moving) setLoading(false);
    }
  }, [facultyId, selectedDate, selectedTime, formatDateForComparison, isSameDate]);

  // The upcoming list and the figures come from the same duty list, so it is loaded once.
  const fetchDutySummary = useCallback(async () => {
    try {
      const [allocationsRes, attendanceRes] = await Promise.all([
        axios.get(`${import.meta.env.VITE_API_URL}/api/faculty-allocations`, { params: { facultyId } }),
        axios.get(`${import.meta.env.VITE_API_URL}/api/attendance/report/${facultyId}`)
      ]);
      const facultyAllocations = allocationsRes.data;

      // Earliest first; "FN" comes before "AN" on the same day.
      const upcoming = facultyAllocations
        .filter(allocation => examStatus(allocation.exam) !== 'Completed')
        .sort((a, b) => a.exam.date.localeCompare(b.exam.date) || b.exam.time.localeCompare(a.exam.time))
        .slice(0, 5);
      
      setUpcomingExams(upcoming);

      const today = new Date();
      const thisMonth = new Date(today.getFullYear(), today.getMonth(), 1);
      
      const stats = {
        totalExamsAssigned: facultyAllocations.length,
        examsThisMonth: facultyAllocations.filter(allocation => 
          new Date(allocation.exam.date) >= thisMonth
        ).length,
        completedExams: facultyAllocations.filter(allocation => examStatus(allocation.exam) === 'Completed').length,
        totalStudentsSupervised: attendanceRes.data.length,
        averageAttendance: attendanceRes.data.length > 0 
          ? Math.round((attendanceRes.data.filter(record => record.status === 'present').length / attendanceRes.data.length) * 100)
          : null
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
      console.error('Error fetching duty summary:', error);
    }
  }, [facultyId]);

  useEffect(() => {
    if (facultyId) {
      fetchInvigilatorData();
      fetchDutySummary();
    } else {
      setError('Faculty ID not found in session. Please login again.');
      setLoading(false);
    }
  }, [facultyId, fetchInvigilatorData, fetchDutySummary]);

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
  // Demo visitors may try the buttons at any time: the server saves nothing for them.
  const closed = invigilatorData && !demoSession() ? attendanceClosed(invigilatorData.examInfo, now) : null;

  // Resolves to true when saved. A scanned ticket names its own exam and room.
  const saveAttendance = async (studentId, status, { examId, roomId } = {}) => {
    if (!invigilatorData) return false;
    
    try {
      setSaving(true);

      await axios.post(`${import.meta.env.VITE_API_URL}/api/attendance/mark-attendance`, {
        studentId: studentId,
        examId: examId ?? examIdFor(studentId),
        roomId: roomId ?? invigilatorData.roomInfo._id,
        status: status,
        facultyId: facultyId,
        facultyName: facultyName
      });

      setInvigilatorData(prev => withStudent(prev, studentId, { status }));

      setAttendanceChanges(prev => {
        const newChanges = { ...prev };
        delete newChanges[studentId];
        return newChanges;
      });
      return true;
    } catch (error) {
      console.error('Error saving attendance:', error);
      // Not saved: show the seat's saved status again instead of the unsaved one.
      setAttendanceChanges(prev => {
        const newChanges = { ...prev };
        delete newChanges[studentId];
        return newChanges;
      });
      showToast('Error saving attendance: ' + (error.response?.data?.message || error.message),'error');
      return false;
    } finally {
      setSaving(false);
    }
  };

  // For the usual routine: mark who is absent, then everyone left in one go.
  const markRestPresent = async () => {
    const rest = invigilatorData.students.filter((s) => s.attendance.status === 'not_marked');
    if (!window.confirm(`Mark the remaining ${plural(rest.length, 'student', 'students')} as present?`)) return;
    for (const { student } of rest) {
      if (!(await saveAttendance(student._id, 'present'))) return; // the error is already shown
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

      const reported = invigilatorData.students.find((s) => s.student._id === malpracticeModal.student._id);
      setInvigilatorData(prev => withStudent(prev, malpracticeModal.student._id, {
        // The server records an unmarked student as present: they were in the hall.
        status: reported.attendance.status === 'not_marked' ? 'present' : reported.attendance.status,
        malpractice: { reported: true, description: malpracticeDescription }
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
      'Register Number': student.student.regNo.toUpperCase(),
      'Student Name': student.student.name,
      'Department': student.student.department,
      'Semester': student.student.semester,
      'Attendance': STATUS_LABEL[student.attendance.status].toUpperCase(),
      'Malpractice': student.attendance.malpractice?.reported ? 'YES' : 'NO',
      'Malpractice Description': student.attendance.malpractice?.description || '',
      'Subject': student.exam?.subject ?? invigilatorData.examInfo.subject,
      'Subject Code': student.exam?.subjectCode ?? invigilatorData.examInfo.subjectCode,
      'Room': invigilatorData.roomInfo.room_no,
      'Block': invigilatorData.roomInfo.block,
      'Date': new Date(invigilatorData.examInfo.date).toLocaleDateString('en-GB'),
      'Time': invigilatorData.examInfo.time,
      'Invigilator': facultyName,
      'Faculty ID': facultyId
    }));
    
    const fileName = `attendance_${invigilatorData.roomInfo.room_no}_${selectedDate}_${selectedTime}.xlsx`;
    saveExcel({ 'Attendance Report': reportData }, fileName).catch((error) => {
      console.error('Download failed:', error);
      showToast('Could not create the Excel file. Please try again.', 'error');
    });
  };

  const renderSeatingArrangement = () => {
    if (!invigilatorData || !invigilatorData.students.length) return null;
    
    const { rows, columns } = seatChart(invigilatorData.students);

    return (
      <div className="space-y-6">
        <div className="text-center mb-8">
          <div className="inline-block bg-gradient-to-r from-gray-800 to-gray-900 text-white px-8 py-3 rounded-xl shadow-lg">
            <BookOpen className="h-6 w-6 inline mr-3" />
            <span className="text-lg font-semibold">BLACKBOARD</span>
          </div>
        </div>
        
        {columns > 1 && (
          <p className="xl:hidden text-xs text-[#4b5565] text-center">
            Each line is one row of the room. Swipe the chart sideways to see every seat.
          </p>
        )}

        {/* Each line is one real row of the room. Wide screens make the cards narrow
            enough for ten seats; on smaller ones only this box scrolls sideways. */}
        <div role="region" aria-label="Seat chart" className="overflow-x-auto pt-2 pb-3">
          <div
            className="mx-auto grid w-max gap-3 pr-2 [--seat:10.5rem] xl:w-full xl:gap-x-2 xl:justify-center-safe xl:[--seat:minmax(6.25rem,11rem)]"
            style={{ gridTemplateColumns: `1.75rem repeat(${columns}, var(--seat))` }}
          >
        {rows.map((row, rowIndex) => (
          <React.Fragment key={row.label}>
            <div
              aria-hidden="true"
              className="sticky left-0 z-10 w-7 flex items-center justify-center rounded-md bg-[#eceff4] text-sm font-semibold text-[#111827] pointer-events-none"
              style={{ gridRow: rowIndex + 1, gridColumn: '1 / -1' }}
            >
              {row.label}
            </div>
            {row.seats.map((studentData) => {
              const student = studentData.student;
              const attendance = studentData.attendance;
              const hasMalpractice = attendance.malpractice?.reported;
              const hasChanges = attendanceChanges[student._id] !== undefined;
              const currentStatus = hasChanges ? attendanceChanges[student._id] : attendance.status;
              
              return (
                <div
                  key={student._id}
                  data-seat={studentData.seatNumber}
                  style={{ gridRow: rowIndex + 1, gridColumn: studentData.column + 1 }}
                  className={`relative flex flex-col p-3 xl:p-2 rounded-xl border min-w-0 transition-colors duration-150 ${
                    hasMalpractice 
                      ? 'border-red-400 bg-red-50/70' 
                      : currentStatus === 'absent'
                      ? 'border-red-300 bg-red-50/40'
                      : currentStatus === 'present'
                      ? 'border-emerald-300 bg-emerald-50/40'
                      : 'border-gray-300 bg-white'
                  } ${hasChanges ? 'ring-2 ring-[#1e3a8a]/30' : ''}`}
                >
                  <div className="font-mono-tabular text-xs max-xl:text-sm font-medium text-[#111827] mb-2 text-center bg-white border border-gray-900/8 rounded-md py-1">
                    {studentData.seatNumber}
                  </div>
                  
                  <div className="font-mono-tabular text-xs max-xl:text-sm font-medium text-[#111827] mb-0.5 text-center">
                    {student.regNo.toUpperCase()}
                  </div>
                  <div className="text-xs max-xl:text-sm text-[#4b5565] mb-3 line-clamp-4 wrap-anywhere text-center">
                    {student.name}
                  </div>
                  {/* Always shown, so the buttons do not move under the finger after a tap. */}
                  <div className="text-xs font-medium text-[#4b5565] text-center -mt-2 mb-3">{STATUS_LABEL[currentStatus]}</div>
                  {isMixedRoom && studentData.exam && (
                    <div className="font-mono-tabular text-xs text-center -mt-2 mb-3 text-[#1e3a8a]">
                      {studentData.exam.subjectCode}
                    </div>
                  )}
                  
                  <div className="mt-auto grid grid-cols-[repeat(auto-fit,minmax(3.5rem,1fr))] gap-1.5" role="group" aria-label={`Attendance for ${student.name}, seat ${studentData.seatNumber}`}>
                    {['present', 'absent'].map((status) => (
                      <button
                        key={status}
                        type="button"
                        aria-pressed={currentStatus === status}
                        disabled={!!closed}
                        onClick={() => {
                          handleAttendanceChange(student._id, status);
                          saveAttendance(student._id, status);
                        }}
                        className={`h-9 max-xl:h-11 rounded-md border text-xs max-xl:text-[13px] font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                          currentStatus !== status
                            ? 'bg-white border-gray-900/15 text-[#111827] hover:bg-[#eceff4]'
                            : status === 'present'
                            ? 'bg-emerald-700 border-emerald-700 text-white'
                            : 'bg-red-600 border-red-600 text-white'
                        }`}
                      >
                        {STATUS_LABEL[status]}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setMalpracticeModal({ show: true, student })}
                    disabled={!!closed}
                    aria-label={`${hasMalpractice ? 'Malpractice reported' : 'Report malpractice'}: ${student.name}`}
                    className={`mt-1.5 w-full h-8 max-xl:h-11 inline-flex items-center justify-center gap-1.5 rounded-md text-xs max-xl:text-[13px] font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                      hasMalpractice ? 'bg-red-100 text-red-800' : 'text-[#4b5565] hover:bg-orange-100'
                    }`}
                  >
                    <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.5} />
                    {hasMalpractice ? 'Reported' : 'Report'}
                  </button>
                  
                  {hasMalpractice && (
                    <div className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1.5 shadow-lg">
                      <Shield className="h-3 w-3" />
                    </div>
                  )}
                </div>
              );
            })}
          </React.Fragment>
        ))}
          </div>
        </div>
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
      <div className="min-h-screen bg-[#f5f7fa] flex flex-col p-4 sm:p-6 lg:p-8">
        <DemoBanner onLogin={onLogin} />
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center bg-white p-8 rounded-xl border border-gray-900/8 max-w-sm w-full">
            <RefreshCw className="h-6 w-6 animate-spin text-[#1e3a8a] mx-auto mb-3" strokeWidth={1.5} />
            <p className="text-sm font-medium text-[#111827]">Loading invigilator duty</p>
            <p className="text-xs text-[#5b6476] mt-1">Fetching room roster and attendance records</p>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#f5f7fa] flex flex-col p-4 sm:p-6 lg:p-8">
        <DemoBanner onLogin={onLogin} />
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center bg-white p-8 rounded-xl border border-gray-900/8 max-w-2xl w-full shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            <XCircle className="h-8 w-8 text-red-600 mx-auto mb-3" strokeWidth={1.5} />
            <h2 className="text-lg font-medium text-[#111827] mb-1">No assignment found</h2>
            <p className="text-sm text-[#4b5565] mb-6">{error}</p>
          
            <div className="bg-[#f5f7fa] rounded-lg p-4 mb-6 border border-gray-900/8 text-left">
              <h3 className="text-xs font-medium text-[#4b5565] mb-3 flex items-center gap-1.5">
                <Info className="h-4 w-4 text-[#5b6476]" strokeWidth={1.5} />
                <span>Lookup criteria</span>
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                <div className="bg-white p-3 rounded-lg border border-gray-900/8">
                  <p className="text-xs text-[#5b6476]">Faculty ID</p>
                  <p className="font-mono-tabular font-medium text-[#111827] mt-0.5">{facultyId}</p>
                </div>
                {/* Editable, so an invigilator can look up another date or session. */}
                <label className="bg-white p-3 rounded-lg border border-gray-900/8 block">
                  <span className="text-xs text-[#5b6476]">Date</span>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                    className="block w-full mt-0.5 font-mono-tabular font-medium text-[#111827] bg-transparent focus:outline-none"
                  />
                </label>
                <label className="bg-white p-3 rounded-lg border border-gray-900/8 block">
                  <span className="text-xs text-[#5b6476]">Session</span>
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
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f5f7fa] p-4 sm:p-6 lg:p-8">
      <DemoBanner onLogin={onLogin} />
      <div className="max-w-[1440px] mx-auto space-y-6">
      <header className="bg-white rounded-xl border border-gray-900/8 p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 mb-5">
          <div>
            <h1 className="text-2xl font-medium tracking-[-0.015em] text-[#111827]">
              {facultyName || 'Invigilator portal'}
            </h1>
            <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-[#5b6476]">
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
            <label htmlFor="duty-date" className="block text-xs font-medium text-[#4b5565] mb-1.5">Exam date</label>
            <input
              id="duty-date"
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full h-10 px-3 border border-gray-900/15 rounded-lg text-sm text-[#111827] bg-white focus:outline-none focus:border-[#1e3a8a]"
            />
          </div>
          <div>
            <label htmlFor="duty-session" className="block text-xs font-medium text-[#4b5565] mb-1.5">Session</label>
            <select
              id="duty-session"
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
          <p className="text-xs text-[#5b6476] mb-2">Assigned exams</p>
          <p className="text-[28px] leading-none font-medium text-[#111827] tabular-nums">{facultyStats.totalExamsAssigned || 0}</p>
          <p className="text-xs text-[#4b5565] mt-2">This semester</p>
        </div>
        
        <div className="bg-white rounded-xl p-5 border border-gray-900/8 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <p className="text-xs text-[#5b6476] mb-2">Completed duties</p>
          <p className="text-[28px] leading-none font-medium text-[#111827] tabular-nums">{facultyStats.completedExams || 0}</p>
          <p className="text-xs text-[#4b5565] mt-2">Sessions supervised</p>
        </div>
        
        <div className="bg-white rounded-xl p-5 border border-gray-900/8 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <p className="text-xs text-[#5b6476] mb-2">Attendance rate</p>
          <p className="text-[28px] leading-none font-medium text-[#111827] tabular-nums">{facultyStats.averageAttendance == null ? '—' : `${facultyStats.averageAttendance}%`}</p>
          <p className="text-xs text-[#4b5565] mt-2">Across supervised rooms</p>
        </div>
        
        <div className="bg-white rounded-xl p-5 border border-gray-900/8 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <p className="text-xs text-[#5b6476] mb-2">Students supervised</p>
          <p className="text-[28px] leading-none font-medium text-[#111827] tabular-nums">{facultyStats.totalStudentsSupervised || 0}</p>
          <p className="text-xs text-[#4b5565] mt-2">Recorded entries</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-900/8 p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-medium text-[#111827]">Upcoming duties</h2>
            <span className="font-mono-tabular text-xs text-[#5b6476]">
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
                    <div className="flex flex-wrap items-center gap-4 mt-1.5 text-xs text-[#5b6476]">
                      <span className="font-mono-tabular">{new Date(exam.exam.date).toLocaleDateString('en-GB')}</span>
                      <span className="font-mono-tabular">{exam.exam.time}</span>
                      <span className="font-mono-tabular">Room {exam.room.room_no}</span>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[#5b6476] shrink-0" strokeWidth={1.5} />
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8">
              <Calendar className="h-7 w-7 text-[#5b6476] mx-auto mb-2" strokeWidth={1.5} />
              <p className="text-sm text-[#4b5565]">No upcoming duties scheduled</p>
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-gray-900/8 p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-medium text-[#111827]">Activity summary</h2>
            <Bell className="h-4 w-4 text-[#5b6476]" strokeWidth={1.5} />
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
              <p className="text-xs text-[#5b6476] mb-2">Assigned room</p>
              <p className="font-mono-tabular text-[28px] leading-none font-medium text-[#111827]">{invigilatorData.roomInfo.room_no}</p>
              <p className="text-xs text-[#4b5565] mt-2">{invigilatorData.roomInfo.block} · Floor {invigilatorData.roomInfo.floor_no}</p>
            </div>
            
            <div className="bg-white rounded-xl p-5 border border-gray-900/8 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
              <p className="text-xs text-[#5b6476] mb-2">Total students</p>
              <p className="text-[28px] leading-none font-medium text-[#111827] tabular-nums">{invigilatorData.summary.totalStudents}</p>
              <p className="text-xs text-[#4b5565] mt-2">Allocated to this hall</p>
            </div>
            
            <div className="bg-white rounded-xl p-5 border border-gray-900/8 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
              <p className="text-xs text-[#5b6476] mb-2">Present</p>
              <p className="text-[28px] leading-none font-medium text-emerald-700 tabular-nums">{invigilatorData.summary.presentCount}</p>
              <p className="text-xs text-[#4b5565] mt-2 font-mono-tabular">{invigilatorData.summary.absentCount} absent · {invigilatorData.summary.notMarkedCount} not marked</p>
            </div>
            
            <div className="bg-white rounded-xl p-5 border border-gray-900/8 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
              <p className="text-xs text-[#5b6476] mb-2">Malpractice</p>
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
                <p className="text-xs text-[#5b6476]">{isMixedRoom ? 'Subjects (mixed room)' : 'Subject'}</p>
                <p className="text-sm font-medium text-[#111827] mt-1">
                  {isMixedRoom ? papers.map((p) => `${p.subject} (${p.count})`).join(', ') : invigilatorData.examInfo.subject}
                </p>
              </div>
              <div className="bg-[#f5f7fa] p-4 rounded-lg border border-gray-900/8">
                <p className="text-xs text-[#5b6476]">{isMixedRoom ? 'Subject codes' : 'Subject code'}</p>
                <p className="font-mono-tabular text-sm font-medium text-[#111827] mt-1">
                  {isMixedRoom ? papers.map((p) => p.subjectCode).join(', ') : invigilatorData.examInfo.subjectCode}
                </p>
              </div>
              <div className="bg-[#f5f7fa] p-4 rounded-lg border border-gray-900/8">
                <p className="text-xs text-[#5b6476]">Date</p>
                <p className="font-mono-tabular text-sm font-medium text-[#111827] mt-1">{new Date(invigilatorData.examInfo.date).toLocaleDateString('en-GB')}</p>
              </div>
              <div className="bg-[#f5f7fa] p-4 rounded-lg border border-gray-900/8">
                <p className="text-xs text-[#5b6476]">Session</p>
                <p className="font-mono-tabular text-sm font-medium text-[#111827] mt-1">{invigilatorData.examInfo.time}</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-900/8 p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 mb-6">
              <div>
                <h2 className="text-base font-medium text-[#111827]">Hall seating arrangement</h2>
                <p className="text-xs text-[#5b6476] mt-0.5">
                  {closed
                    ? <strong className="font-medium text-amber-800">{closed.replace(/\.?$/, '.')}</strong>
                    : 'Scan tickets, or press Present or Absent on a seat.'}{' '}
                  {invigilatorData.summary.notMarkedCount > 0
                    ? `${plural(invigilatorData.summary.notMarkedCount, 'student', 'students')} not marked yet.`
                    : 'Everyone is marked.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-[#4b5565]">
                <button
                  type="button"
                  onClick={() => setShowScanner(true)}
                  disabled={!!closed}
                  className="inline-flex items-center gap-2 h-9 px-3.5 bg-[#1e3a8a] text-white text-sm font-medium rounded-lg hover:bg-[#172554] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <QrCode className="h-4 w-4" strokeWidth={1.5} />
                  <span>Scan hall ticket</span>
                </button>
                {invigilatorData.summary.notMarkedCount > 0 && (
                  <button
                    type="button"
                    onClick={markRestPresent}
                    disabled={saving || !!closed}
                    className="inline-flex items-center gap-2 h-9 px-3.5 bg-white text-[#111827] text-sm font-medium rounded-lg border border-gray-900/12 hover:bg-[#eceff4] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" strokeWidth={1.5} />
                    <span>Mark the rest present</span>
                  </button>
                )}
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200/80">
                  <span className="w-2 h-2 bg-emerald-600 rounded-full" />
                  Present
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white text-[#4b5565] border border-gray-300">
                  <span className="w-2 h-2 bg-gray-400 rounded-full" />
                  Not marked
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

      {showScanner && invigilatorData && (
        <TicketScanner
          date={selectedDate}
          time={selectedTime}
          onMark={({ studentId, examId, roomId }) => saveAttendance(studentId, 'present', { examId, roomId })}
          onClose={() => setShowScanner(false)}
        />
      )}

      {malpracticeModal.show && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl border border-gray-900/12 p-6 w-full max-w-md shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
            <h2 className="text-lg font-medium text-[#111827]">Report malpractice</h2>
            <p className="text-xs text-[#5b6476] mt-1 mb-4">Record details of the incident for examination review</p>
            
            {malpracticeModal.student && (
              <div className="mb-4 p-3 bg-[#f5f7fa] rounded-lg border border-gray-900/8">
                <p className="text-sm font-medium text-[#111827]">{malpracticeModal.student.name}</p>
                <p className="font-mono-tabular text-xs text-[#4b5565]">{malpracticeModal.student.regNo.toUpperCase()}</p>
              </div>
            )}
            
            <Form onSubmit={handleMalpracticeReport}>
            <Field name="incident" label="Incident description" required labelClass="block text-xs font-medium text-[#4b5565] mb-1.5">
              <textarea
                value={malpracticeDescription}
                onChange={(e) => setMalpracticeDescription(e.target.value)}
                className="w-full p-3 border border-gray-900/15 rounded-lg text-sm text-[#111827] focus:outline-none focus:border-red-600"
                rows="4"
                placeholder="Describe what was observed"
              />
            </Field>

            <div className="flex gap-3 mt-5">
              <button
                type="submit"
                disabled={saving}
                className="flex-1 h-9 px-4 bg-red-600 text-white text-sm font-medium rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors"
              >
                {saving ? 'Submitting...' : 'Submit report'}
              </button>
              <button
                type="button"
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
            </Form>
          </div>
        </div>
      )}
      </div>
    </div>
  );
};

export default InvigilatorDashboard;