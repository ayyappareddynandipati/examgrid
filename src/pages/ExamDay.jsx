import React, { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { ArrowRightLeft, BellRing, RefreshCw, X } from 'lucide-react';
import { useToast } from './ToastProvider';
import { ALERT_STATUS, EXAM_STATUS_CLASS, alertLabel, currentSession, examStatus, pickExam, timeAgo, todayISO } from '../utils/examDay';
import { demoSession } from '../utils/demoSession';
import usePolling from '../hooks/usePolling';

const API = import.meta.env.VITE_API_URL;
const POLL_MS = 10000;
const SWAP_REASONS = ['Power cut', 'Fan / AC not working', 'Water leak', 'Projector or board issue', 'Too noisy'];

const card = 'bg-white rounded-xl border border-gray-900/8 shadow-[0_1px_2px_rgba(0,0,0,0.04)]';
const btn = 'inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg text-sm font-medium border transition-colors disabled:opacity-50';
const btnPlain = `${btn} bg-white text-[#111827] border-gray-900/12 hover:bg-[#eceff4]`;
const btnPrimary = `${btn} bg-[#1e3a8a] text-white border-[#1e3a8a] hover:bg-[#172554]`;

// A short two-tone chime for new help requests. Browsers only allow sound
// after the user has clicked on the page, so this silently does nothing before that.
function chime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [880, 660].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      gain.gain.value = 0.08;
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.18);
      osc.stop(ctx.currentTime + i * 0.18 + 0.15);
    });
    setTimeout(() => ctx.close(), 800);
  } catch { /* no sound available */ }
}

const Stat = ({ label, value, tone = 'text-[#111827]', meta }) => (
  <div className={`${card} p-4`}>
    <p className="text-xs text-[#5b6476] mb-1.5">{label}</p>
    <p className={`text-2xl leading-none font-medium tabular-nums ${tone}`}>{value}</p>
    {meta && <p className="text-xs text-[#5b6476] mt-1.5">{meta}</p>}
  </div>
);

const ExamDay = () => {
  const { showToast } = useToast();
  const [date, setDate] = useState(todayISO);
  const [time, setTime] = useState(currentSession);
  const [board, setBoard] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [swapFor, setSwapFor] = useState(null);
  const [busyAlert, setBusyAlert] = useState(null);
  const seenAlerts = useRef(null); // ids of open alerts already shown, per session
  const firstLoad = useRef(true);

  const load = useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) setLoading(true);
    const opening = firstLoad.current;
    firstLoad.current = false;
    try {
      const { data } = await axios.get(`${API}/api/exam-day/board`, { params: { date, time } });
      // A demo visitor whose clock has no exam now is moved to the nearest one.
      if (opening && data.exams.length === 0 && demoSession()) {
        const exam = pickExam((await axios.get(`${API}/api/exam-schedules`)).data);
        if (exam && (exam.date.slice(0, 10) !== date || exam.time !== time)) {
          setDate(exam.date.slice(0, 10));
          setTime(exam.time);
          return;
        }
      }
      const open = data.alerts.filter((a) => a.status === 'open');
      if (seenAlerts.current) {
        const fresh = open.filter((a) => !seenAlerts.current.has(a._id));
        fresh.forEach((a) => showToast(`Help needed in room ${a.room?.room_no}: ${alertLabel(a.type)}`, 'warning', 10000));
        if (fresh.length) chime();
      }
      seenAlerts.current = new Set(open.map((a) => a._id));
      setBoard(data);
      setError(null);
      setUpdatedAt(new Date());
    } catch (e) {
      setError(e.response?.data?.message || 'Could not load the live board');
    } finally {
      setLoading(false);
    }
  }, [date, time, showToast]);

  // New session selected: start fresh, then refresh quietly every few seconds.
  useEffect(() => {
    seenAlerts.current = null;
    setBoard(null);
    load();
  }, [load]);
  const refresh = useCallback(() => load({ quiet: true }), [load]);
  // The real exam cell must hear the chime from another tab too, so only the demo pauses.
  usePolling(refresh, POLL_MS, { pause: !!demoSession() });

  // Rooms share one session, so they share one status.
  const sessionStatus = examStatus({ date, time });

  const setAlertStatus = async (alert, status) => {
    setBusyAlert(alert._id);
    try {
      await axios.patch(`${API}/api/exam-day/alerts/${alert._id}`, { status });
      await load({ quiet: true });
    } catch (e) {
      showToast(e.response?.data?.message || 'Could not update the alert', 'error');
    } finally {
      setBusyAlert(null);
    }
  };

  const openAlerts = board?.alerts.filter((a) => a.status !== 'resolved') ?? [];
  const resolvedAlerts = board?.alerts.filter((a) => a.status === 'resolved') ?? [];

  return (
    <div className="p-4 sm:p-6 lg:p-8 min-h-screen max-w-[1440px]">
      <header className="mb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-medium tracking-[-0.015em] text-[#111827]">Exam day</h1>
          <p className="text-sm text-[#4b5565] mt-1">
            Live view of every room in the session. Help requests from invigilators appear here within seconds.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs font-medium text-[#4b5565]">
            Date
            <input
              type="date"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              className="block mt-1 h-9 px-3 border border-gray-900/15 rounded-lg text-sm text-[#111827] bg-white focus:outline-none focus:border-[#1e3a8a]"
            />
          </label>
          <div className="flex h-9 rounded-lg border border-gray-900/15 overflow-hidden" role="group" aria-label="Session">
            {['FN', 'AN'].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTime(t)}
                aria-pressed={time === t}
                className={`px-3.5 text-sm font-medium ${time === t ? 'bg-[#1e3a8a] text-white' : 'bg-white text-[#111827] hover:bg-[#eceff4]'}`}
              >
                {t === 'FN' ? 'Forenoon' : 'Afternoon'}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => load()} className={btnPlain} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.5} />
            Refresh
          </button>
        </div>
      </header>

      {updatedAt && (
        <p className="text-xs text-[#5b6476] mb-4" aria-live="polite">
          <span className="inline-block h-2 w-2 rounded-full bg-emerald-500 mr-1.5 align-middle" />
          Live · updated {updatedAt.toLocaleTimeString()}
        </p>
      )}

      {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}

      {!board && !error && <p role="status" className="text-sm text-[#5b6476]">Loading the exam rooms…</p>}

      {board && board.exams.length === 0 && (
        <div className={`${card} p-10 text-center`}>
          <p className="text-base font-medium text-[#111827]">No exams in this session</p>
          <p className="text-sm text-[#5b6476] mt-1">Pick another date or session.</p>
        </div>
      )}

      {board && board.exams.length > 0 && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3 mb-6">
            <Stat label="Help requests" value={board.summary.openAlerts} tone={board.summary.openAlerts ? 'text-red-700' : 'text-[#111827]'} meta="Not yet resolved" />
            <Stat label="Rooms in use" value={board.summary.rooms} />
            <Stat label="Students" value={board.summary.students} />
            <Stat label="Absent" value={board.summary.absent} meta={`${Math.max(0, board.summary.students - board.summary.marked)} not marked yet`} />
            <Stat label="Malpractice" value={board.summary.malpractice} tone={board.summary.malpractice ? 'text-red-700' : 'text-[#111827]'} />
            <Stat label="Spare rooms" value={board.summary.spareRooms} meta="Free for a room swap" />
            <Stat label="Exams" value={board.exams.length} meta={board.exams.map((e) => e.subjectCode).join(', ')} />
          </div>

          <section className={`${card} mb-6`} aria-labelledby="alerts-heading">
            <div className="px-5 py-4 border-b border-gray-900/8 flex items-center gap-2">
              <BellRing className="h-4 w-4 text-[#4b5565]" strokeWidth={1.5} />
              <h2 id="alerts-heading" className="text-base font-medium text-[#111827]">Help requests</h2>
            </div>
            {openAlerts.length === 0 ? (
              <p className="px-5 py-6 text-sm text-[#5b6476]">No open requests. Invigilators send them from their phones.</p>
            ) : (
              <ul className="divide-y divide-gray-900/8">
                {openAlerts.map((a) => (
                  <li key={a._id} className="px-5 py-3.5 flex flex-col md:flex-row md:items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-[#111827]">
                        <span className="font-mono-tabular font-semibold">Room {a.room?.room_no}</span>
                        <span className="text-[#5b6476]"> · {a.room?.block}, floor {a.room?.floor_no}</span>
                        <span className="font-medium"> · {alertLabel(a.type)}</span>
                      </p>
                      <p className="text-xs text-[#5b6476] mt-0.5">
                        {a.facultyName} ({a.facultyId}) · {timeAgo(a.createdAt)}
                        {a.note && <span className="text-[#111827]"> · “{a.note}”</span>}
                      </p>
                    </div>
                    <span className={`self-start md:self-auto text-xs px-2 py-0.5 rounded border ${ALERT_STATUS[a.status].className}`}>
                      {ALERT_STATUS[a.status].label}
                    </span>
                    <div className="flex gap-2">
                      {a.status === 'open' && (
                        <button type="button" className={btnPlain} disabled={busyAlert === a._id} onClick={() => setAlertStatus(a, 'acknowledged')}>
                          On my way
                        </button>
                      )}
                      <button type="button" className={btnPrimary} disabled={busyAlert === a._id} onClick={() => setAlertStatus(a, 'resolved')}>
                        Resolved
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {resolvedAlerts.length > 0 && (
              <details className="px-5 py-3 border-t border-gray-900/8 text-sm">
                <summary className="cursor-pointer text-[#4b5565]">{resolvedAlerts.length} resolved</summary>
                <ul className="mt-2 space-y-1 text-xs text-[#5b6476]">
                  {resolvedAlerts.map((a) => (
                    <li key={a._id}>Room {a.room?.room_no} · {alertLabel(a.type)} · {a.facultyName} · {timeAgo(a.createdAt)}</li>
                  ))}
                </ul>
              </details>
            )}
          </section>

          <h2 className="text-base font-medium text-[#111827] mb-3">Rooms</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 mb-6">
            {board.rooms.map((r) => {
              const needsHelp = r.openAlerts > 0;
              const noInvigilator = r.invigilators.length === 0;
              return (
                <article
                  key={r.room._id}
                  className={`${card} p-5 ${needsHelp ? 'ring-2 ring-red-400' : ''}`}
                  aria-label={`Room ${r.room.room_no}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-mono-tabular text-xl font-medium text-[#111827]">{r.room.room_no}</p>
                      <p className="text-xs text-[#5b6476]">{r.room.block} · Floor {r.room.floor_no}</p>
                    </div>
                    {needsHelp ? (
                      <span className="text-xs px-2 py-0.5 rounded border bg-red-50 text-red-800 border-red-200">
                        Help needed ({r.openAlerts})
                      </span>
                    ) : noInvigilator ? (
                      <span className="text-xs px-2 py-0.5 rounded border bg-amber-50 text-amber-900 border-amber-200">No invigilator</span>
                    ) : (
                      <span className={`text-xs px-2 py-0.5 rounded border ${EXAM_STATUS_CLASS[sessionStatus]}`}>{sessionStatus}</span>
                    )}
                  </div>

                  <p className="text-sm text-[#111827] mt-3">{r.exams.map((e) => `${e.subject} (${e.subjectCode})`).join(', ')}</p>
                  <p className="text-xs text-[#4b5565] mt-1">
                    {noInvigilator ? 'No invigilator assigned' : r.invigilators.map((i) => i.facultyName).join(', ')}
                  </p>

                  <dl className="grid grid-cols-3 gap-2 mt-4 text-center">
                    <div className="rounded-lg bg-[#f5f7fa] py-2">
                      <dt className="text-[11px] text-[#5b6476]">Students</dt>
                      <dd className="font-medium tabular-nums">{r.students}</dd>
                    </div>
                    <div className="rounded-lg bg-[#f5f7fa] py-2">
                      <dt className="text-[11px] text-[#5b6476]">Absent</dt>
                      <dd className="font-medium tabular-nums">{r.absent}</dd>
                    </div>
                    <div className="rounded-lg bg-[#f5f7fa] py-2">
                      <dt className="text-[11px] text-[#5b6476]">Malpractice</dt>
                      <dd className={`font-medium tabular-nums ${r.malpractice ? 'text-red-700' : ''}`}>{r.malpractice}</dd>
                    </div>
                  </dl>

                  <button type="button" className={`${btnPlain} w-full mt-4`} onClick={() => setSwapFor(r)}>
                    <ArrowRightLeft className="h-4 w-4" strokeWidth={1.5} />
                    Move to another room
                  </button>
                </article>
              );
            })}
          </div>

          {board.swaps.length > 0 && (
            <section className={`${card} p-5`}>
              <h2 className="text-base font-medium text-[#111827] mb-2">Room changes this session</h2>
              <ul className="text-sm space-y-1.5">
                {board.swaps.map((sw) => (
                  <li key={sw._id} className="text-[#111827]">
                    <span className="font-mono-tabular">{sw.fromRoom?.room_no}</span> → <span className="font-mono-tabular">{sw.toRoom?.room_no}</span>
                    <span className="text-[#5b6476]">
                      {' '}· {sw.studentsMoved} students · {timeAgo(sw.createdAt)}{sw.reason ? ` · ${sw.reason}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {swapFor && (
        <SwapRoomModal
          entry={swapFor}
          date={date}
          time={time}
          onClose={() => setSwapFor(null)}
          onDone={(message) => {
            setSwapFor(null);
            showToast(message, 'success', 8000);
            load({ quiet: true });
          }}
        />
      )}
    </div>
  );
};

const SwapRoomModal = ({ entry, date, time, onClose, onDone }) => {
  const [options, setOptions] = useState(null);
  const [needed, setNeeded] = useState(0);
  const [target, setTarget] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    axios
      .get(`${API}/api/exam-day/swap-options`, { params: { date, time, roomId: entry.room._id } })
      .then(({ data }) => {
        setOptions(data.options);
        setNeeded(data.studentsToMove);
        setTarget(data.options[0]?._id ?? '');
      })
      .catch((e) => setError(e.response?.data?.message || 'Could not find spare rooms'));
  }, [date, time, entry.room._id]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const chosen = options?.find((o) => o._id === target);

  const confirm = async () => {
    setSaving(true);
    setError(null);
    try {
      const { data } = await axios.post(`${API}/api/exam-day/swap`, {
        date, time, fromRoomId: entry.room._id, toRoomId: target, reason,
      });
      onDone(data.message);
    } catch (e) {
      setError(e.response?.data?.message || 'Room swap failed');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="swap-title"
        className="bg-white rounded-xl border border-gray-900/12 w-full max-w-lg shadow-[0_8px_24px_rgba(0,0,0,0.12)] max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 pt-5 pb-3 flex items-start justify-between gap-4">
          <div>
            <h2 id="swap-title" className="text-lg font-medium text-[#111827]">Move room {entry.room.room_no}</h2>
            <p className="text-sm text-[#4b5565] mt-0.5">
              {needed} students and {entry.invigilators.length} invigilator(s) move together. Seat numbers stay the same,
              and attendance already taken moves with them.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1 rounded hover:bg-[#eceff4]">
            <X className="h-5 w-5 text-[#4b5565]" strokeWidth={1.5} />
          </button>
        </div>

        <div className="px-6 overflow-y-auto">
          {!options && !error && <p className="text-sm text-[#5b6476] py-4">Finding spare rooms…</p>}
          {options && options.length === 0 && (
            <p className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg px-3 py-2.5">
              No free room in this session can seat {needed} students.
            </p>
          )}
          {options && options.length > 0 && (
            <fieldset>
              <legend className="text-xs font-medium text-[#4b5565] mb-2">Move to (nearest first)</legend>
              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                {options.map((o) => (
                  <label
                    key={o._id}
                    className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 cursor-pointer text-sm ${
                      target === o._id ? 'border-[#1e3a8a] bg-blue-50/60' : 'border-gray-900/12 hover:bg-[#f5f7fa]'
                    }`}
                  >
                    <input type="radio" name="target" value={o._id} checked={target === o._id} onChange={() => setTarget(o._id)} />
                    <span className="font-mono-tabular font-medium w-16">{o.room_no}</span>
                    <span className="flex-1 text-[#4b5565]">
                      {o.block} · Floor {o.floor_no} · seats {o.capacity}
                    </span>
                    {o.sameBlock && <span className="text-[11px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">Same block</span>}
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          <label className="block text-xs font-medium text-[#4b5565] mt-4">
            Reason (shown to students and the invigilator)
            <input
              type="text"
              value={reason}
              maxLength={200}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Power cut"
              className="mt-1 w-full h-10 px-3 border border-gray-900/15 rounded-lg text-sm text-[#111827] bg-white focus:outline-none focus:border-[#1e3a8a]"
            />
          </label>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {SWAP_REASONS.map((r) => (
              <button key={r} type="button" onClick={() => setReason(r)} className="text-xs px-2.5 py-1 rounded-full border border-gray-900/12 hover:bg-[#eceff4]">
                {r}
              </button>
            ))}
          </div>

          {error && <p role="alert" className="mt-4 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg px-3 py-2.5">{error}</p>}
        </div>

        <div className="px-6 py-4 mt-4 border-t border-gray-900/8 flex justify-end gap-2">
          <button type="button" className={btnPlain} onClick={onClose}>Cancel</button>
          <button type="button" className={btnPrimary} disabled={!chosen || saving} onClick={confirm}>
            {saving ? 'Moving…' : chosen ? `Move ${needed} students to ${chosen.room_no}` : 'Move'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ExamDay;
