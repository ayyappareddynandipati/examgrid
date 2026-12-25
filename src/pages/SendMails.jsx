import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { FiSend } from 'react-icons/fi';
import { AiOutlineLoading3Quarters } from 'react-icons/ai';
import { Calendar, Clock, BellRing, Users, AlertTriangle } from 'lucide-react';
import { useToast } from './ToastProvider';
import { pickFinishedExam } from '../utils/examDay';
import { demoSession } from '../utils/demoSession';

const SendNotifications = () => {
  const [examDate, setExamDate] = useState('');
  const [examTime, setExamTime] = useState('FN');
  const [loadingType, setLoadingType] = useState(null);
  const [counts, setCounts] = useState({ absentees: 0, malpractice: 0 });
  const [absenteeList, setAbsenteeList] = useState([]);
  const [malpracticeList, setMalpracticeList] = useState([]);
  // The date and session on screen: 'choosing' (demo only), 'loading', 'ready' or 'error'.
  const [status, setStatus] = useState(() => (demoSession() ? 'choosing' : 'ready'));
  const { showToast } = useToast();

  // The demo opens with a finished exam already chosen, so there is someone to notify.
  useEffect(() => {
    if (!demoSession()) return;
    axios
      .get(`${import.meta.env.VITE_API_URL}/api/exam-schedules`)
      .then(({ data }) => {
        const exam = pickFinishedExam(data);
        if (!exam) return setStatus('ready');
        setExamDate(exam.date.slice(0, 10));
        setExamTime(exam.time);
      })
      .catch(() => setStatus('ready')); // the date can still be chosen by hand
  }, []);

  useEffect(() => {
    if (!examDate || !examTime) return;
    let current = true; // false once another date or session is chosen
    setStatus('loading');
    const timer = setTimeout(async () => {
      try {
        const res = await axios.post(`${import.meta.env.VITE_API_URL}/api/send-mails/counts`, {
          examDate,
          examTime,
        });
        if (!current) return;
        setStatus('ready');
        setCounts({
          absentees: res.data.absentees,
          malpractice: res.data.malpractice,
        });
        setAbsenteeList(res.data.absenteeList || []);
        setMalpracticeList(res.data.malpracticeList || []);
      } catch (err) {
        if (!current) return;
        setStatus('error');
        showToast(err?.response?.data?.message || 'Error fetching student data', 'error');
      }
    }, 300);

    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [examDate, examTime, showToast]);

  const loading = status === 'choosing' || status === 'loading';
  const ready = status === 'ready';
  const emptyMessage = !examDate
    ? ['No student data', 'Select an exam date and time to view student records']
    : ready
    ? ['Nobody to notify', 'No absent students or malpractice cases in this session']
    : ['Could not load the students', 'Choose the date or session again to retry'];

  const handleSend = async (type) => {
    if (!examDate || !examTime) {
      showToast('Please select both exam date and time.', 'warning');
      return;
    }

    try {
      setLoadingType(type);
      const res = await axios.post(`${import.meta.env.VITE_API_URL}/api/send-mails/${type}`, {
        examDate,
        examTime,
      });
      showToast(res.data.message, 'success');
    } catch (err) {
      showToast(err?.response?.data?.message || 'Error sending emails', 'error');
    } finally {
      setLoadingType(null);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 min-h-screen bg-[#f5f7fa] text-sm">
      <div className="space-y-6">
        <header>
          <h1 className="page-title mb-1">Exam Notifications</h1>
          <p className="text-gray-600">
            Send notifications to students about absentees or malpractice cases
          </p>
        </header>

        <div className="ui-card p-6">
          <h2 className="section-title mb-4">Select Exam Details</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="examDate" className="block text-sm font-medium text-gray-700 mb-1">
                <span className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-gray-600" />
                  Exam Date
                </span>
              </label>
              <input
                id="examDate"
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="w-full px-4 py-2 rounded-lg border border-gray-300 bg-white focus:ring-2 focus:ring-[#1e3a8a] transition"
              />
            </div>

            <div>
              <label htmlFor="examTime" className="block text-sm font-medium text-gray-700 mb-1">
                <span className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-gray-600" />
                  Exam Time
                </span>
              </label>
              <select
                id="examTime"
                value={examTime}
                onChange={(e) => setExamTime(e.target.value)}
                className="w-full px-4 py-2 rounded-lg border border-gray-300 bg-white focus:ring-2 focus:ring-[#1e3a8a] transition"
              >
                <option value="FN">Forenoon (FN)</option>
                <option value="AN">Afternoon (AN)</option>
              </select>
            </div>
          </div>
        </div>

        {examDate && examTime && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="ui-card p-5 flex items-center">
              <div className="p-3 bg-[#eceff4] rounded-lg mr-4">
                <Users className="text-[#1e3a8a] w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-[#5b6476] mb-1">Absent Students</p>
                <p className="text-[28px] leading-none font-medium text-[#111827] tabular-nums">{ready ? counts.absentees : '–'}</p>
              </div>
            </div>
            <div className="ui-card p-5 flex items-center">
              <div className="p-3 bg-amber-50 rounded-lg mr-4">
                <AlertTriangle className="text-amber-700 w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-[#5b6476] mb-1">Malpractice Cases</p>
                <p className="text-[28px] leading-none font-medium text-[#111827] tabular-nums">{ready ? counts.malpractice : '–'}</p>
              </div>
            </div>
          </div>
        )}

        {loading ? (
          <div role="status" className="flex items-center justify-center gap-2 py-12 text-gray-600">
            <AiOutlineLoading3Quarters className="animate-spin" />
            Loading students…
          </div>
        ) : ready && (absenteeList.length > 0 || malpracticeList.length > 0) ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {absenteeList.length > 0 && (
              <div className="ui-card overflow-hidden">
                <div className="px-4 py-3 border-b border-gray-900/8">
                  <h2 className="text-base font-medium text-[#111827] flex items-center gap-2">
                    <Users className="w-5 h-5 text-[#1e3a8a]" />
                    Absent Students ({counts.absentees})
                  </h2>
                </div>
                <div className="max-h-64 overflow-y-auto">
                  <ul className="divide-y divide-gray-100">
                    {absenteeList.map((s, i) => (
                      <li key={i} className="px-4 py-3 hover:bg-blue-50 transition-colors">
                        <div className="flex justify-between items-center">
                          <div>
                            <p className="font-medium text-gray-800">{s.name}</p>
                            <p className="text-sm text-gray-600">{s.regNo?.toUpperCase()}</p>
                          </div>
                          <span className="text-xs text-gray-600 max-sm:break-all max-sm:text-right sm:truncate sm:max-w-[180px]">
                            {s.email}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {malpracticeList.length > 0 && (
              <div className="ui-card overflow-hidden">
                <div className="px-4 py-3 border-b border-gray-900/8">
                  <h2 className="text-base font-medium text-[#111827] flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-amber-700" />
                    Malpractice Cases ({counts.malpractice})
                  </h2>
                </div>
                <div className="max-h-64 overflow-y-auto">
                  <ul className="divide-y divide-gray-100">
                    {malpracticeList.map((s, i) => (
                      <li key={i} className="px-4 py-3 hover:bg-amber-50 transition-colors">
                        <div className="flex justify-between items-start mb-1">
                          <div>
                            <p className="font-medium text-gray-800">{s.name}</p>
                            <p className="text-sm text-gray-600">{s.regNo?.toUpperCase()}</p>
                          </div>
                          <span className="text-xs text-gray-600 max-sm:break-all max-sm:text-right sm:truncate sm:max-w-[180px]">
                            {s.email}
                          </span>
                        </div>
                        <p className="text-xs text-amber-900 bg-amber-50 px-2 py-1 rounded">
                          <span className="font-medium">Reason:</span> {s.reason}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="text-center py-8">
            <div className="mx-auto max-w-md">
              <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-gray-100 mb-4">
                <BellRing className="h-6 w-6 text-gray-500" />
              </div>
              <h3 className="text-lg font-medium text-gray-900 mb-1">{emptyMessage[0]}</h3>
              <p className="text-sm text-gray-600">{emptyMessage[1]}</p>
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            onClick={() => counts.absentees === 0 ? 
              showToast('No absent students to notify', 'warning') : 
              handleSend('absentees')}
            disabled={!ready || loadingType === 'absentees'}
            className="btn btn-primary"
          >
            {loadingType === 'absentees' ? (
              <>
                <AiOutlineLoading3Quarters className="animate-spin" />
                Sending...
              </>
            ) : (
              <>
                <FiSend />
                Notify Absentees
              </>
            )}
          </button>

          <button
            onClick={() => counts.malpractice === 0 ? 
              showToast('No malpractice cases to notify', 'warning') : 
              handleSend('malpractice')}
            disabled={!ready || loadingType === 'malpractice'}
            className="btn btn-plain"
          >
            {loadingType === 'malpractice' ? (
              <>
                <AiOutlineLoading3Quarters className="animate-spin" />
                Sending...
              </>
            ) : (
              <>
                <FiSend />
                Notify Malpractice
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default SendNotifications;