import React, { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { X } from 'lucide-react';

/**
 * Scans a hall ticket and shows whose it is. Attendance is recorded only when
 * the invigilator has checked the person and presses the button.
 * onMark({ studentId, examId, roomId }) resolves to true when saved.
 */
const TicketScanner = ({ date, time, onMark, onClose }) => {
  const videoRef = useRef(null);
  const busyRef = useRef(false); // stops the camera sending the same code again and again
  const [ticket, setTicket] = useState(null);
  const [message, setMessage] = useState('');
  const [cameraError, setCameraError] = useState('');
  const [saving, setSaving] = useState(false);
  const [justMarked, setJustMarked] = useState(false);

  const checkCode = useCallback(async (code) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setMessage('');
    try {
      const { data } = await axios.post(`${import.meta.env.VITE_API_URL}/api/attendance/scan`, { code, date, time });
      setTicket(data);
    } catch (error) {
      setMessage(error.response?.data?.message || 'Could not check this ticket. Try again.');
    }
  }, [date, time]);

  const scanNext = () => {
    setTicket(null);
    setJustMarked(false);
    setMessage('');
    busyRef.current = false;
  };

  useEffect(() => {
    let scanner;
    let closed = false;
    (async () => {
      try {
        const { default: QrScanner } = await import('qr-scanner');
        if (closed) return;
        scanner = new QrScanner(videoRef.current, (result) => checkCode(result.data), {
          returnDetailedScanResult: true,
          highlightScanRegion: true,
        });
        await scanner.start();
      } catch {
        if (!closed) setCameraError('The camera could not be opened. Allow camera access, or choose a photo of the QR code.');
      }
    })();
    return () => {
      closed = true;
      scanner?.destroy();
    };
  }, [checkCode]);

  useEffect(() => {
    const closeOnEscape = (event) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  const scanPhoto = async (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    scanNext();
    try {
      const { default: QrScanner } = await import('qr-scanner');
      const { data } = await QrScanner.scanImage(file, { returnDetailedScanResult: true });
      await checkCode(data);
    } catch {
      setMessage('No QR code was found in that photo.');
    }
  };

  const markPresent = async () => {
    setSaving(true);
    const saved = await onMark({ studentId: ticket.student._id, examId: ticket.exam._id, roomId: ticket.room._id });
    setSaving(false);
    // Stay on this student until "Scan next": the ticket is still in front of the camera.
    if (saved) setJustMarked(true);
  };

  const status = ticket?.attendance?.status;
  const canMark = status !== 'present' && !justMarked;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="scanner-title"
      className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4"
    >
      <div className="bg-white rounded-xl border border-gray-900/12 p-6 w-full max-w-md max-h-full overflow-y-auto shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h2 id="scanner-title" className="text-lg font-medium text-[#111827]">Scan hall ticket</h2>
            <p className="text-xs text-[#5b6476] mt-1">Scan the QR code printed next to today&apos;s exam</p>
          </div>
          <button type="button" autoFocus onClick={onClose} aria-label="Close scanner" className="p-1 text-[#5b6476] hover:text-[#111827]">
            <X className="h-5 w-5" strokeWidth={1.5} />
          </button>
        </div>

        <div className={ticket || cameraError ? 'hidden' : ''}>
          <video ref={videoRef} muted playsInline className="w-full aspect-square object-cover rounded-lg bg-[#0f172a]" />
        </div>
        {cameraError && !ticket && <p className="text-sm text-[#4b5565] bg-[#f5f7fa] rounded-lg p-4">{cameraError}</p>}

        <div aria-live="polite">
          {message && (
            <p className="mt-4 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg p-3">{message}</p>
          )}
          {ticket && (
            <div className="bg-[#f5f7fa] rounded-lg p-4 border border-gray-900/8">
              <p className="text-lg font-medium text-[#111827]">{ticket.student.name}</p>
              <p className="font-mono-tabular text-sm text-[#4b5565]">{ticket.student.regNo.toUpperCase()}</p>
              <p className="text-sm text-[#111827] mt-3">
                {ticket.exam.subject} ({ticket.exam.subjectCode})
              </p>
              <p className="text-sm text-[#111827]">
                Seat <span className="font-mono-tabular font-medium">{ticket.seatNumber}</span>
              </p>
              {justMarked && <p className="text-sm font-medium text-emerald-800 mt-3">Marked present.</p>}
              {status && !justMarked && (
                <p className="text-sm font-medium text-amber-800 mt-3">
                  Already marked {status}. {status === 'present' && 'Check that this ticket is not being used twice.'}
                </p>
              )}
            </div>
          )}
        </div>

        {ticket ? (
          <div className="mt-4">
            {canMark && (
              <p className="text-xs text-[#4b5565] mb-3">Check the student&apos;s ID card before marking.</p>
            )}
            <div className="flex gap-3">
              {canMark && (
                <button
                  type="button"
                  onClick={markPresent}
                  disabled={saving}
                  className="flex-1 h-10 px-4 bg-[#1e3a8a] text-white text-sm font-medium rounded-lg hover:bg-[#172554] disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Mark present'}
                </button>
              )}
              <button
                type="button"
                onClick={scanNext}
                disabled={saving}
                className="flex-1 h-10 px-4 bg-[#eceff4] text-[#111827] text-sm font-medium rounded-lg border border-gray-900/8 hover:bg-gray-200/70"
              >
                Scan next
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {message && !cameraError && (
              <button type="button" onClick={scanNext} className="h-10 px-4 bg-[#1e3a8a] text-white text-sm font-medium rounded-lg hover:bg-[#172554]">
                Scan again
              </button>
            )}
            <label className="text-sm text-[#1e3a8a] cursor-pointer hover:underline focus-within:underline">
              Choose a photo instead
              <input type="file" accept="image/*" onChange={scanPhoto} className="sr-only" />
            </label>
          </div>
        )}
      </div>
    </div>
  );
};

export default TicketScanner;
