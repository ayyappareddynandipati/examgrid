import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Shuffle } from 'lucide-react';
import { useToast } from '../pages/ToastProvider';

const ROOM_TYPE_LABEL = { classroom: 'classrooms', lab: 'labs', drawinghall: 'drawing halls' };

// Seat the selected exam together with other exams of the same session, so
// students writing the same paper never sit next to each other.
const MixedSeatingPanel = ({ exam, otherExams, roomType, onDone }) => {
  const { showToast } = useToast();
  const [chosen, setChosen] = useState(() => new Set(otherExams.map((e) => String(e.id))));
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);

  // A different exam or session: start with all the other papers ticked.
  const otherKey = otherExams.map((e) => e.id).join(',');
  useEffect(() => {
    setChosen(new Set(otherKey ? otherKey.split(',') : []));
    setResult(null);
  }, [exam._id, otherKey]);

  const toggle = (id) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const run = async () => {
    const examIds = [exam._id, ...chosen];
    const names = otherExams.filter((e) => chosen.has(String(e.id))).map((e) => e.subjectCode).join(', ');
    if (!window.confirm(`Seat ${exam.subjectCode} together with ${names} in ${ROOM_TYPE_LABEL[roomType] ?? roomType}?\n\nAny existing seating for these exams will be replaced.`)) {
      return;
    }
    setRunning(true);
    setResult(null);
    try {
      const { data } = await axios.post(`${import.meta.env.VITE_API_URL}/api/allocate-session`, { examIds, roomType });
      setResult(data);
      showToast(data.message, data.stats.sameNeighbours ? 'warning' : 'success', 8000);
      await onDone?.();
    } catch (error) {
      showToast(error.response?.data?.message || 'Mixed seating failed', 'error');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="p-4 bg-indigo-50 rounded-lg border-l-4 border-indigo-500">
      <div className="flex items-center gap-2 mb-1">
        <Shuffle className="h-5 w-5 text-indigo-700" />
        <h4 className="font-semibold text-indigo-900">Mixed seating (stops copying)</h4>
      </div>
      <p className="text-sm text-indigo-800 mb-3">
        Seat {exam.subjectCode} together with other papers in this session. Students are alternated so that nobody
        sits beside or behind someone writing the same paper. Spare seats are left empty where that helps.
      </p>

      <fieldset className="mb-3">
        <legend className="text-xs font-medium text-indigo-900 mb-1.5">Mix with</legend>
        <div className="flex flex-wrap gap-2">
          {otherExams.map((e) => {
            const id = String(e.id);
            return (
              <label key={id} className="inline-flex items-center gap-2 text-sm bg-white border border-indigo-200 rounded-lg px-3 py-1.5 cursor-pointer">
                <input type="checkbox" checked={chosen.has(id)} onChange={() => toggle(id)} />
                {e.subject} ({e.subjectCode}) · {e.department} Sem {e.semester}
              </label>
            );
          })}
        </div>
      </fieldset>

      <button
        type="button"
        onClick={run}
        disabled={running || chosen.size === 0}
        className="px-5 py-2 bg-indigo-700 text-white rounded-lg hover:bg-indigo-800 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
      >
        {running ? 'Seating…' : `Seat ${chosen.size + 1} papers together in ${ROOM_TYPE_LABEL[roomType] ?? roomType}`}
      </button>

      {result && (
        <div className="mt-4 text-sm" aria-live="polite">
          <p className={result.stats.sameNeighbours ? 'text-amber-800 font-medium' : 'text-emerald-800 font-medium'}>
            {result.message}
          </p>
          <ul className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-2">
            {result.rooms.map((r) => (
              <li key={r.room_no} className="bg-white rounded-lg border border-indigo-200 px-3 py-2">
                <span className="font-mono font-semibold">{r.room_no}</span>
                <span className="text-gray-600"> · {r.block} · {r.students}/{r.capacity} seats</span>
                <span className="block text-gray-700">
                  {r.papers.map((p) => `${p.subjectCode} × ${p.count}`).join(', ')}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

export default MixedSeatingPanel;
