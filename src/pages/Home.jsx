import React, { useState, useEffect } from 'react';
import axios from 'axios';

const Home = () => {
  const [stats, setStats] = useState({
    totalRooms: 0,
    totalExams: 0,
    totalStudents: 0,
    upcomingExams: 0,
    ongoingExams: 0,
    completedExams: 0,
  });

  const [recentExams, setRecentExams] = useState([]);
  const [status, setStatus] = useState('loading'); // 'loading' | 'ready' | 'error'

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    setStatus('loading');
    try {
      const [roomsRes, examsRes, studentsRes] = await Promise.all([
        axios.get(`${import.meta.env.VITE_API_URL}/api/rooms`),
        axios.get(`${import.meta.env.VITE_API_URL}/api/exam-schedules`),
        axios.get(`${import.meta.env.VITE_API_URL}/api/students`),
      ]);

      const exams = examsRes.data;
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      const endOfToday = new Date(startOfToday);
      endOfToday.setHours(23, 59, 59, 999);

      const upcoming = exams.filter((exam) => new Date(exam.date) > endOfToday);
      const ongoing = exams.filter((exam) => {
        const examDate = new Date(exam.date);
        return examDate >= startOfToday && examDate <= endOfToday;
      });
      const completed = exams.filter((exam) => new Date(exam.date) < startOfToday);

      setStats({
        totalRooms: roomsRes.data.length,
        totalExams: exams.length,
        totalStudents: studentsRes.data.length,
        upcomingExams: upcoming.length,
        ongoingExams: ongoing.length,
        completedExams: completed.length,
      });

      setRecentExams(exams.slice(0, 6));
      setStatus('ready');
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
      setStatus('error');
    }
  };

  const StatCard = ({ title, value, meta }) => (
    <div className="bg-white rounded-xl p-5 border border-gray-900/8 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <p className="text-xs text-[#5b6476] mb-2">{title}</p>
      <p className="text-[28px] leading-none font-medium text-[#111827] tabular-nums">{status === 'ready' ? value : '–'}</p>
      <p className="text-xs text-[#4b5565] mt-2">{status === 'ready' ? meta : status === 'loading' ? 'Loading…' : 'Not loaded'}</p>
    </div>
  );

  const getExamStatus = (dateValue) => {
    const examDate = new Date(dateValue);
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date(startOfToday);
    endOfToday.setHours(23, 59, 59, 999);

    if (examDate >= startOfToday && examDate <= endOfToday) {
      return { label: 'Today', dot: 'bg-amber-500', text: 'text-amber-800 bg-amber-50 border-amber-200/80' };
    }
    if (examDate > endOfToday) {
      return { label: 'Upcoming', dot: 'bg-[#1e3a8a]', text: 'text-[#1e3a8a] bg-blue-50/70 border-blue-200/80' };
    }
    return { label: 'Completed', dot: 'bg-emerald-600', text: 'text-emerald-800 bg-emerald-50 border-emerald-200/80' };
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 min-h-screen max-w-[1440px]">
      <header className="mb-8">
        <h1 className="text-3xl font-medium tracking-[-0.015em] text-[#111827]">
          Examination overview
        </h1>
        <p className="text-sm text-[#4b5565] mt-1">
          Rooms, schedules, and student capacity across upcoming sessions
        </p>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard title="Examination rooms" value={stats.totalRooms} meta="Active halls and labs" />
        <StatCard title="Scheduled exams" value={stats.totalExams} meta={`${stats.ongoingExams} scheduled today`} />
        <StatCard title="Registered students" value={stats.totalStudents} meta="Eligible roster" />
        <StatCard title="Upcoming sessions" value={stats.upcomingExams} meta={`${stats.completedExams} completed`} />
      </div>

      <section className="bg-white rounded-xl border border-gray-900/8 shadow-[0_1px_2px_rgba(0,0,0,0.04)] overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-900/8 flex items-center justify-between">
          <div>
            <h2 className="text-base font-medium text-[#111827]">Recent exam schedules</h2>
            <p className="text-xs text-[#5b6476] mt-0.5">Latest entries from the examination timetable</p>
          </div>
          <span className="font-mono-tabular text-xs text-[#5b6476]">
            {recentExams.length} shown
          </span>
        </div>

        {status === 'loading' ? (
          <p role="status" className="text-sm text-[#5b6476] text-center py-10">Loading exams…</p>
        ) : status === 'error' ? (
          <div role="alert" className="text-center py-10">
            <p className="text-sm text-[#4b5565] mb-3">Could not load the exams.</p>
            <button
              type="button"
              onClick={fetchDashboardData}
              className="h-9 px-4 bg-[#1e3a8a] text-white text-sm font-medium rounded-lg hover:bg-[#172554] transition-colors"
            >
              Try again
            </button>
          </div>
        ) : recentExams.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-900/8 bg-[#f5f7fa]/60 text-left text-xs font-medium text-[#4b5565]">
                  <th className="py-3 px-6">Date</th>
                  <th className="py-3 px-4">Session</th>
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Semester</th>
                  <th className="py-3 px-6 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-900/6">
                {recentExams.map((exam, index) => {
                  const status = getExamStatus(exam.date);
                  return (
                    <tr key={exam._id || index} className="hover:bg-[#f5f7fa]/70 transition-colors duration-150">
                      <td className="py-3 px-6 font-mono-tabular text-[13px] text-[#4b5565]">
                        {new Date(exam.date).toLocaleDateString('en-GB')}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-mono-tabular text-xs px-2 py-0.5 rounded bg-[#eceff4] text-[#111827]">
                          {exam.time}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-medium text-[#111827]">
                        {exam.subject}
                        {exam.subjectCode && (
                          <span className="ml-2 font-mono-tabular text-xs font-normal text-[#5b6476]">
                            {exam.subjectCode}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-[#4b5565]">{exam.department}</td>
                      <td className="py-3 px-4 font-mono-tabular text-[#4b5565]">{exam.semester}</td>
                      <td className="py-3 px-6 text-right">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-xs ${status.text}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${status.dot}`} />
                          {status.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-[#5b6476] text-center py-10">No exam schedules found</p>
        )}
      </section>
    </div>
  );
};

export default Home;
