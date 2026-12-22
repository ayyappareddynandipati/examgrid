import React, { useState, useEffect, useCallback } from 'react';
import DemoBanner from '../components/DemoBanner';
import ChatBot from '../components/ChatBot';
import usePageTitle from '../hooks/usePageTitle';
import {
  Calendar,
  Clock,
  Building2,
  MapPin,
  User,
  BookOpen,
  CheckCircle2,
  AlertCircle,
  Shield,
  XCircle,
  RefreshCw,
  Info,
  MessageSquare,
  LogOut,
  X,
} from 'lucide-react';
import axios from 'axios';
import { useToast } from './ToastProvider';

// Shown when the exam cell moved the student's exam to another room on the day.
const RoomChangedNotice = ({ allocation, compact = false }) => {
  if (!allocation?.previousRoom) return null;
  const from = allocation.previousRoom.room_no;
  const to = allocation.room?.room_no;
  if (compact) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 font-medium">
        Room changed from {from}
      </span>
    );
  }
  return (
    <div role="alert" className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-3 text-sm text-amber-900">
      <p className="font-medium">Your room has changed: go to {to}, not {from}.</p>
      <p className="text-xs mt-0.5">
        Your seat number stays the same.{allocation.roomChangeReason ? ` Reason: ${allocation.roomChangeReason}.` : ''}
      </p>
    </div>
  );
};

const StudentDashboard = ({ logout }) => {
  usePageTitle('Student Dashboard');
  const [studentData, setStudentData] = useState(null);
  const [upcomingExams, setUpcomingExams] = useState([]);
  const [todayExam, setTodayExam] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showChatBot, setShowChatBot] = useState(false);

  const { showToast } = useToast();

  const authSession = JSON.parse(sessionStorage.getItem('authSession') || '{}');
  const { userId: studentRegNo, name: studentName } = authSession;

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const formatDateForComparison = (dateString) => {
    const date = new Date(dateString);
    return date.toISOString().split('T')[0];
  };

  const fetchStudentData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const [studentsRes, allocationsRes, examsRes, facultyAllocationsRes] = await Promise.all([
        axios.get(`${import.meta.env.VITE_API_URL}/api/students`),
        axios.get(`${import.meta.env.VITE_API_URL}/api/allocations`),
        axios.get(`${import.meta.env.VITE_API_URL}/api/exam-schedules`),
        axios.get(`${import.meta.env.VITE_API_URL}/api/faculty-allocations`),
      ]);

      // The backend stores regNo in lowercase; compare case-insensitively.
      const sameRegNo = (regNo) =>
        String(regNo || '').trim().toLowerCase() === String(studentRegNo || '').trim().toLowerCase();

      const student = studentsRes.data.find((s) => sameRegNo(s.regNo));
      if (!student) {
        throw new Error('Student not found');
      }

      setStudentData(student);

      const studentAllocations = allocationsRes.data
        .filter((allocation) => allocation && allocation.student && sameRegNo(allocation.student.regNo))
        .map((allocation) => {
          const exam = examsRes.data.find((e) => e._id === allocation.exam._id);
          return {
            ...allocation,
            exam: exam || allocation.exam,
          };
        });

      const today = new Date();
      const todayStr = formatDateForComparison(today);

      const todayExamAllocation = studentAllocations.find((allocation) => {
        const examDate = formatDateForComparison(allocation.exam.date);
        return examDate === todayStr;
      });

      if (todayExamAllocation) {
        const invigilator = facultyAllocationsRes.data.find(
          (fa) =>
            fa.exam &&
            fa.room &&
            fa.exam._id === todayExamAllocation.exam._id &&
            fa.room._id === todayExamAllocation.room._id
        );

        setTodayExam({
          ...todayExamAllocation,
          invigilator: invigilator || null,
        });
      }

      const upcoming = studentAllocations
        .filter((allocation) => new Date(allocation.exam.date) > today)
        .sort((a, b) => new Date(a.exam.date) - new Date(b.exam.date))
        .slice(0, 5);

      const upcomingWithInvigilators = upcoming.map((allocation) => {
        const invigilator = facultyAllocationsRes.data.find(
          (fa) =>
            fa.exam &&
            fa.room &&
            fa.exam._id === allocation.exam._id &&
            fa.room._id === allocation.room._id
        );
        return {
          ...allocation,
          invigilator: invigilator || null,
        };
      });

      setUpcomingExams(upcomingWithInvigilators);
    } catch (err) {
      console.error('Error fetching student data:', err);
      setError(err.message || 'Error fetching student data');
      showToast('Failed to load student data. Please try again.', 'error');
    } finally {
      setLoading(false);
    }
  }, [studentRegNo, showToast]);

  useEffect(() => {
    if (studentRegNo) {
      fetchStudentData();
    } else {
      showToast('Student registration number not found in session. Please sign in again.', 'warning');
      setLoading(false);
    }
  }, [studentRegNo, fetchStudentData, showToast]);

  const getTimeUntilExam = (examDate, examTime) => {
    const now = new Date();
    const exam = new Date(examDate);

    if (examTime === 'FN') {
      exam.setHours(9, 0, 0, 0);
    } else {
      exam.setHours(14, 0, 0, 0);
    }

    const timeDiff = exam - now;
    if (timeDiff <= 0) return 'In progress or completed';

    const days = Math.floor(timeDiff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((timeDiff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((timeDiff % (1000 * 60 * 60)) / (1000 * 60));

    if (days > 0) return `${days}d ${hours}h`;
    if (hours > 0) return `${hours}h ${minutes}m`;
    return `${minutes}m`;
  };

  const getExamStatus = (examDate) => {
    const today = new Date();
    const exam = new Date(examDate);
    const todayStr = formatDateForComparison(today);
    const examStr = formatDateForComparison(examDate);

    if (examStr === todayStr) {
      return { label: 'Today', dot: 'bg-amber-500', pill: 'text-amber-800 bg-amber-50 border-amber-200/80' };
    }
    if (exam > today) {
      const daysDiff = Math.ceil((exam - today) / (1000 * 60 * 60 * 24));
      if (daysDiff <= 3) {
        return { label: 'Soon', dot: 'bg-amber-500', pill: 'text-amber-800 bg-amber-50 border-amber-200/80' };
      }
      return { label: 'Upcoming', dot: 'bg-[#1e3a8a]', pill: 'text-[#1e3a8a] bg-blue-50/70 border-blue-200/80' };
    }
    return { label: 'Completed', dot: 'bg-emerald-600', pill: 'text-emerald-800 bg-emerald-50 border-emerald-200/80' };
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f5f7fa] flex items-center justify-center p-6">
        <div className="bg-white p-8 rounded-xl border border-gray-900/8 text-center max-w-sm w-full">
          <RefreshCw className="h-6 w-6 animate-spin text-[#1e3a8a] mx-auto mb-3" strokeWidth={1.5} />
          <p className="text-sm font-medium text-[#111827]">Loading examination schedule</p>
          <p className="text-xs text-[#6b7487] mt-1">Fetching room and seat assignments</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#f5f7fa] flex items-center justify-center p-6">
        <div className="bg-white p-8 rounded-xl border border-gray-900/8 text-center max-w-md w-full">
          <XCircle className="h-8 w-8 text-red-600 mx-auto mb-3" strokeWidth={1.5} />
          <h2 className="text-lg font-medium text-[#111827] mb-1">Unable to load schedule</h2>
          <p className="text-sm text-[#4b5565] mb-6">{error}</p>
          <div className="flex gap-3 justify-center">
            <button
              onClick={fetchStudentData}
              className="inline-flex items-center gap-2 h-9 px-4 bg-[#1e3a8a] text-white text-sm font-medium rounded-lg hover:bg-[#172554] transition-colors"
            >
              <RefreshCw className="h-4 w-4" strokeWidth={1.5} />
              <span>Retry</span>
            </button>
            <button
              onClick={logout}
              className="inline-flex items-center gap-2 h-9 px-4 bg-[#eceff4] text-[#111827] text-sm font-medium rounded-lg border border-gray-900/8 hover:bg-gray-200/70 transition-colors"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.5} />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!studentData) {
    return (
      <div className="min-h-screen bg-[#f5f7fa] flex items-center justify-center p-6">
        <div className="bg-white rounded-xl border border-gray-900/8 p-8 max-w-lg w-full">
          <div className="flex items-start gap-3 mb-4">
            <AlertCircle className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" strokeWidth={1.5} />
            <div>
              <h2 className="text-lg font-medium text-[#111827]">No student record found</h2>
              <p className="text-sm text-[#4b5565] mt-1">
                Your exam schedule has not been published yet, or no seats have been allocated for your registration number.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 mt-6">
            <button
              onClick={fetchStudentData}
              className="inline-flex items-center gap-2 h-9 px-4 bg-[#1e3a8a] text-white text-sm font-medium rounded-lg hover:bg-[#172554] transition-colors"
            >
              <RefreshCw className="h-4 w-4" strokeWidth={1.5} />
              <span>Retry</span>
            </button>
            <button
              onClick={logout}
              className="inline-flex items-center gap-2 h-9 px-4 bg-[#eceff4] text-[#111827] text-sm font-medium rounded-lg border border-gray-900/8 hover:bg-gray-200/70 transition-colors"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.5} />
              <span>Sign out</span>
            </button>
          </div>
          <div className="mt-6 pt-5 border-t border-gray-900/8 flex items-center gap-2 text-xs text-[#6b7487]">
            <Shield className="h-4 w-4 shrink-0" strokeWidth={1.5} />
            <span>Contact your department office or the examination cell for assistance.</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f5f7fa] p-6 lg:p-8">
      <DemoBanner />
      <div className="max-w-[1200px] mx-auto space-y-6">
        <header className="bg-white rounded-xl border border-gray-900/8 p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <h1 className="text-2xl font-medium tracking-[-0.015em] text-[#111827]">
                {studentName || studentData.name}
              </h1>
              <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-[#4b5565]">
                <span className="font-mono-tabular px-2 py-0.5 rounded bg-[#eceff4] text-[#111827] border border-gray-900/8">
                  {studentData.regNo}
                </span>
                <span>
                  {studentData.department} · Semester {studentData.semester}
                </span>
                <span className="text-[#6b7487]">
                  {new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={fetchStudentData}
                disabled={loading}
                className="inline-flex items-center gap-2 h-9 px-3.5 bg-white text-[#111827] text-sm font-medium rounded-lg border border-gray-900/12 hover:bg-[#eceff4] transition-colors"
              >
                <RefreshCw className={`h-4 w-4 text-[#4b5565] ${loading ? 'animate-spin' : ''}`} strokeWidth={1.5} />
                <span>Refresh</span>
              </button>
              <button
                onClick={logout}
                className="inline-flex items-center gap-2 h-9 px-3.5 bg-[#1e3a8a] text-white text-sm font-medium rounded-lg hover:bg-[#172554] transition-colors"
              >
                <LogOut className="h-4 w-4" strokeWidth={1.5} />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        </header>

        {todayExam ? (
          <section className="bg-white rounded-xl border border-gray-900/8 shadow-[0_1px_2px_rgba(0,0,0,0.04)] overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-900/8 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-2 h-2 rounded-full bg-[#1e3a8a]" />
                <h2 className="text-base font-medium text-[#111827]">Today's hall ticket</h2>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#6b7487]">Assigned seat</span>
                <span className="font-mono-tabular text-sm font-medium px-2.5 py-1 rounded-md bg-[#1e3a8a] text-white">
                  {todayExam.seatNumber}
                </span>
              </div>
            </div>

            <div className="p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-[#f5f7fa] rounded-lg p-5 border border-gray-900/8">
                <div className="flex items-center gap-2 mb-4 text-sm font-medium text-[#111827]">
                  <BookOpen className="h-4 w-4 text-[#4b5565]" strokeWidth={1.5} />
                  <span>Examination</span>
                </div>
                <dl className="space-y-2.5 text-sm">
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#6b7487]">Subject</dt>
                    <dd className="font-medium text-[#111827] text-right">{todayExam.exam.subject}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#6b7487]">Code</dt>
                    <dd className="font-mono-tabular text-[#111827]">{todayExam.exam.subjectCode}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#6b7487]">Date</dt>
                    <dd className="text-[#111827]">{formatDate(todayExam.exam.date)}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#6b7487]">Session</dt>
                    <dd className="text-[#111827]">
                      {todayExam.exam.time === 'FN' ? 'Forenoon (9:00 AM – 12:00 PM)' : 'Afternoon (2:00 PM – 5:00 PM)'}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="bg-[#f5f7fa] rounded-lg p-5 border border-gray-900/8">
                <div className="flex items-center gap-2 mb-4 text-sm font-medium text-[#111827]">
                  <MapPin className="h-4 w-4 text-[#4b5565]" strokeWidth={1.5} />
                  <span>Seating location</span>
                </div>
                <RoomChangedNotice allocation={todayExam} />
                <dl className="space-y-2.5 text-sm">
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#6b7487]">Room</dt>
                    <dd className="font-mono-tabular font-medium text-[#111827]">{todayExam.room.room_no}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#6b7487]">Block</dt>
                    <dd className="text-[#111827] text-right">{todayExam.room.block}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#6b7487]">Floor</dt>
                    <dd className="font-mono-tabular text-[#111827]">{todayExam.room.floor_no}</dd>
                  </div>
                  {todayExam.invigilator && (
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#6b7487]">Invigilator</dt>
                      <dd className="text-[#111827] text-right">{todayExam.invigilator.facultyName}</dd>
                    </div>
                  )}
                </dl>
              </div>
            </div>

            <div className="px-6 py-4 bg-[#f5f7fa]/70 border-t border-gray-900/8 flex items-start gap-2.5 text-xs text-[#4b5565]">
              <Info className="h-4 w-4 text-[#6b7487] mt-0.5 shrink-0" strokeWidth={1.5} />
              <span>
                Report 30 minutes prior with your student ID and hall ticket. Mobile phones and smartwatches are not permitted in the hall.
              </span>
            </div>
          </section>
        ) : (
          <section className="bg-white rounded-xl border border-gray-900/8 p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] flex items-center gap-3">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" strokeWidth={1.5} />
            <div>
              <h2 className="text-sm font-medium text-[#111827]">No exam scheduled today</h2>
              <p className="text-xs text-[#6b7487]">Check upcoming sessions below for your next hall assignment</p>
            </div>
          </section>
        )}

        <section className="bg-white rounded-xl border border-gray-900/8 shadow-[0_1px_2px_rgba(0,0,0,0.04)] overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-900/8 flex items-center justify-between">
            <h2 className="text-base font-medium text-[#111827]">Upcoming exams</h2>
            {upcomingExams.length > 0 && (
              <span className="font-mono-tabular text-xs text-[#6b7487]">
                {upcomingExams.length} scheduled
              </span>
            )}
          </div>

          {upcomingExams.length > 0 ? (
            <div className="divide-y divide-gray-900/8">
              {upcomingExams.map((exam, index) => {
                const status = getExamStatus(exam.exam.date);
                return (
                  <div
                    key={exam._id || index}
                    className="p-6 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 hover:bg-[#f5f7fa]/60 transition-colors"
                  >
                    <div className="space-y-2 flex-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="text-base font-medium text-[#111827]">{exam.exam.subject}</h3>
                        <span className="font-mono-tabular text-xs text-[#6b7487]">{exam.exam.subjectCode}</span>
                        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-xs ${status.pill}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${status.dot}`} />
                          {status.label}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#4b5565]">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-[#6b7487]" strokeWidth={1.5} />
                          {formatDate(exam.exam.date)}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-[#6b7487]" strokeWidth={1.5} />
                          {exam.exam.time === 'FN' ? 'Forenoon (9:00 AM)' : 'Afternoon (2:00 PM)'}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Building2 className="h-3.5 w-3.5 text-[#6b7487]" strokeWidth={1.5} />
                          Room <span className="font-mono-tabular text-[#111827]">{exam.room.room_no}</span> ({exam.room.block})
                        </span>
                        <RoomChangedNotice allocation={exam} compact />
                        <span className="inline-flex items-center gap-1.5">
                          Seat <span className="font-mono-tabular font-medium text-[#111827]">{exam.seatNumber}</span>
                        </span>
                        {exam.invigilator && (
                          <span className="inline-flex items-center gap-1.5">
                            <User className="h-3.5 w-3.5 text-[#6b7487]" strokeWidth={1.5} />
                            {exam.invigilator.facultyName}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="lg:text-right shrink-0">
                      <p className="text-xs text-[#6b7487]">Starts in</p>
                      <p className="font-mono-tabular text-sm font-medium text-[#111827]">
                        {getTimeUntilExam(exam.exam.date, exam.exam.time)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-12 px-6">
              <Calendar className="h-8 w-8 text-[#6b7487] mx-auto mb-3" strokeWidth={1.5} />
              <h3 className="text-sm font-medium text-[#111827]">No upcoming exams</h3>
              <p className="text-xs text-[#6b7487] mt-1">Future room and seat assignments will appear here once published</p>
            </div>
          )}
        </section>
      </div>

      <div className="fixed bottom-6 right-6 z-50">
        {showChatBot ? (
          <div className="bg-white rounded-xl shadow-[0_8px_24px_rgba(0,0,0,0.08)] w-80 md:w-96 border border-gray-900/12 overflow-hidden">
            <div className="bg-[#0f172a] text-white px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <MapPin className="h-4 w-4 text-[#a3a9b8]" strokeWidth={1.5} />
                <div>
                  <h2 className="text-sm font-medium">Find your exam hall</h2>
                  <p className="text-xs text-[#a3a9b8]">Walking directions on campus</p>
                </div>
              </div>
              <button
                onClick={() => setShowChatBot(false)}
                className="p-1 text-[#a3a9b8] hover:text-white rounded-md transition-colors"
                aria-label="Close exam hall finder"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>
            <div className="h-[26rem] max-h-[70vh]">
              <ChatBot myExam={todayExam || upcomingExams[0] || null} isToday={!!todayExam} />
            </div>
          </div>
        ) : (
          <button
            onClick={() => setShowChatBot(true)}
            className="inline-flex items-center gap-2 h-10 px-4 bg-[#0f172a] text-white text-sm font-medium rounded-lg shadow-[0_8px_24px_rgba(0,0,0,0.12)] hover:bg-[#1e293b] transition-colors"
          >
            <MessageSquare className="h-4 w-4" strokeWidth={1.5} />
            <span>Find my hall</span>
          </button>
        )}
      </div>
    </div>
  );
};

export default StudentDashboard;
