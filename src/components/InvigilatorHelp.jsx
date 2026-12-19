import React, { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { LifeBuoy, ArrowRightLeft } from 'lucide-react';
import { useToast } from '../pages/ToastProvider';
import { ALERT_TYPES, ALERT_STATUS, alertLabel, timeAgo } from '../utils/examDay';

const API = import.meta.env.VITE_API_URL;
const POLL_MS = 15000;

// Help buttons for the invigilator during an exam. Also watches for the exam
// cell moving this exam to another room, and asks the page to reload if so.
const InvigilatorHelp = ({ date, time, currentRoomId, roomChange, currentRoomNo, onRoomChanged }) => {
  const { showToast } = useToast();
  const [alerts, setAlerts] = useState([]);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(null);
  const lastStatuses = useRef({});

  const load = useCallback(async () => {
    try {
      const { data } = await axios.get(`${API}/api/exam-day/alerts/mine`, { params: { date, time } });
      setAlerts(data.alerts);

      // Tell the invigilator when the exam cell picks up or closes a request.
      for (const a of data.alerts) {
        const before = lastStatuses.current[a._id];
        if (before && before !== a.status && a.status !== 'open') {
          showToast(`${alertLabel(a.type)}: ${ALERT_STATUS[a.status].label}`, a.status === 'resolved' ? 'success' : 'info');
        }
      }
      lastStatuses.current = Object.fromEntries(data.alerts.map((a) => [a._id, a.status]));

      if (data.room && currentRoomId && String(data.room._id) !== String(currentRoomId)) {
        showToast(`The exam cell moved your exam to room ${data.room.room_no}`, 'warning', 10000);
        onRoomChanged?.();
      }
    } catch {
      // Network blips are normal in exam halls; the next poll retries.
    }
  }, [date, time, currentRoomId, onRoomChanged, showToast]);

  useEffect(() => {
    load();
    const id = setInterval(load, POLL_MS);
    return () => clearInterval(id);
  }, [load]);

  const send = async (type) => {
    setSending(type);
    try {
      const { data } = await axios.post(`${API}/api/exam-day/alerts`, { date, time, type, note });
      showToast(data.duplicate ? 'Already sent; the exam cell has it' : `Sent: ${alertLabel(type)}`, data.duplicate ? 'info' : 'success');
      setNote('');
      load();
    } catch (error) {
      showToast(error.response?.data?.message || 'Could not send. Check your connection and try again.', 'error');
    } finally {
      setSending(null);
    }
  };

  return (
    <div className="space-y-4">
      {roomChange && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 px-5 py-4 text-amber-900">
          <ArrowRightLeft className="h-5 w-5 mt-0.5 shrink-0" strokeWidth={1.5} />
          <div className="text-sm">
            <p className="font-medium">
              Your exam was moved from room {roomChange.from?.room_no} to room {currentRoomNo}.
            </p>
            <p className="text-xs mt-0.5">
              Students keep their seat numbers.{roomChange.reason ? ` Reason: ${roomChange.reason}.` : ''}
            </p>
          </div>
        </div>
      )}

      <section className="bg-white rounded-xl border border-gray-900/8 p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <div className="flex items-center gap-2 mb-1">
          <LifeBuoy className="h-4 w-4 text-[#4b5565]" strokeWidth={1.5} />
          <h2 className="text-base font-medium text-[#111827]">Need help from the exam cell?</h2>
        </div>
        <p className="text-xs text-[#6b7487] mb-4">One tap sends your room number to the exam cell straight away.</p>

        <input
          type="text"
          value={note}
          maxLength={300}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Add a note (optional), e.g. 10 sheets, seat B4"
          className="w-full h-10 px-3 mb-3 border border-gray-900/15 rounded-lg text-sm text-[#111827] bg-white focus:outline-none focus:border-[#1e3a8a]"
        />
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {ALERT_TYPES.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => send(t.key)}
              disabled={sending !== null}
              className={`min-h-11 px-3 py-2 rounded-lg text-sm font-medium border transition-colors disabled:opacity-50 ${
                t.key === 'malpractice' || t.key === 'unwell'
                  ? 'bg-red-50 text-red-800 border-red-200 hover:bg-red-100'
                  : 'bg-white text-[#111827] border-gray-900/12 hover:bg-[#eceff4]'
              }`}
            >
              {sending === t.key ? 'Sending…' : t.label}
            </button>
          ))}
        </div>

        {alerts.length > 0 && (
          <ul className="mt-5 divide-y divide-gray-900/8 border-t border-gray-900/8">
            {alerts.map((a) => (
              <li key={a._id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="text-[#111827]">{alertLabel(a.type)}</p>
                  <p className="text-xs text-[#6b7487] truncate">
                    {timeAgo(a.createdAt)}{a.note ? ` · ${a.note}` : ''}
                  </p>
                </div>
                <span className={`shrink-0 text-xs px-2 py-0.5 rounded border ${ALERT_STATUS[a.status].className}`}>
                  {ALERT_STATUS[a.status].label}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default InvigilatorHelp;
