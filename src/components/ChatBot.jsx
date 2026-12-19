import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import roomData from './Data/roomData.json';
import { Send } from 'lucide-react';

const floorName = (floor) => {
  const n = Number(floor);
  if (!Number.isFinite(n)) return '';
  if (n === 0) return 'ground floor';
  const suffix = n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th';
  return `${n}${suffix} floor`;
};

const sameName = (a = '', b = '') => a.trim().toLowerCase() === b.trim().toLowerCase();
const directionsFor = (block) => roomData.find((b) => sameName(b.bhavan, block));

const findBhavan = (searchTerm) => {
  const lowerSearch = searchTerm.toLowerCase();
  return (
    roomData.find((b) => b.bhavan.toLowerCase() === lowerSearch) ||
    roomData.find((b) => b.bhavan.toLowerCase().includes(lowerSearch)) ||
    roomData.find((b) => b.bhavan.toLowerCase().split(' ').some((word) => word.startsWith(lowerSearch))) ||
    null
  );
};

// Directions to a room: the room, its block and floor, then the walk to the block.
const roomAnswer = (room, heading) => {
  const where = [room.block, floorName(room.floor_no)].filter(Boolean).join(', ');
  const block = directionsFor(room.block);
  return `${heading}Room ${room.room_no}: ${where}\n\n${block ? block.way : 'Walking directions for this block are not available yet. Ask at the main gate.'}`;
};

// myExam: the student's exam today (or next one), with its room, so the guide can
// start with their own hall instead of making them search for it.
function ChatBot({ myExam = null, isToday = false }) {
  const [input, setInput] = useState('');
  const [rooms, setRooms] = useState([]);
  const [chat, setChat] = useState(() => {
    if (myExam?.room) {
      const when = isToday ? 'today' : `on ${new Date(myExam.exam.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}`;
      return [
        { sender: 'bot', text: roomAnswer(myExam.room, `Your ${myExam.exam.subject} exam ${when} is in\n`) },
        { sender: 'bot', text: 'Need another building? Tap one below or type a block name or room number.' },
      ];
    }
    return [{ sender: 'bot', text: 'Tap a building below, or type a block name or room number, to get walking directions.' }];
  });
  const endRef = useRef(null);

  // Room list lets students search by room number (G001, A101, ...).
  useEffect(() => {
    axios.get(`${import.meta.env.VITE_API_URL}/api/rooms`)
      .then((res) => setRooms(Array.isArray(res.data) ? res.data : res.data?.rooms || []))
      .catch(() => {});
  }, []);

  // Scroll to new answers, but open at the top so the student's own hall is seen first.
  const firstCount = useRef(chat.length);
  useEffect(() => {
    if (chat.length <= firstCount.current) return;
    endRef.current?.scrollIntoView?.({ block: 'end', behavior: 'smooth' });
  }, [chat]);

  const ask = (text) => {
    const query = text.trim();
    if (!query) return;
    setChat((prev) => [...prev, { sender: 'user', text: query }]);

    const room = rooms.find((r) => sameName(r.room_no, query));
    const found = room ? null : findBhavan(query);
    const answer = room
      ? roomAnswer(room, '')
      : found
        ? `${found.bhavan}\n\n${found.way}`
        : `No match found for "${query}". Try a block name from the list below, or a room number like ${rooms[0]?.room_no || 'G001'}.`;

    setTimeout(() => setChat((prev) => [...prev, { sender: 'bot', text: answer }]), 250);
    setInput('');
  };

  return (
    <div className="w-full h-full flex flex-col">
      <div className="flex-1 p-4 overflow-y-auto bg-[#f5f7fa] space-y-3">
        {chat.map((msg, index) => (
          <div
            key={index}
            className={`flex ${msg.sender === 'bot' ? 'justify-start' : 'justify-end'}`}
          >
            <div
              className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm ${
                msg.sender === 'bot'
                  ? 'bg-white border border-gray-900/8 text-[#111827]'
                  : 'bg-[#1e3a8a] text-white'
              }`}
            >
              <div className="whitespace-pre-wrap">
                {msg.text.split('\n').filter((line, i) => line || i === 0).map((line, i, lines) => (
                  <p key={i} className={i > 0 ? 'mt-1.5 text-[#4b5565]' : lines.length > 1 ? 'font-medium' : ''}>
                    {line}
                  </p>
                ))}
              </div>
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <div className="border-t border-gray-900/8 bg-white px-3 pt-2.5 pb-3">
        <div className="flex flex-wrap gap-1.5 pb-2">
          {roomData.map((b) => (
            <button
              key={b.bhavan}
              type="button"
              onClick={() => ask(b.bhavan)}
              className="shrink-0 h-7 px-2.5 rounded-full border border-gray-900/12 bg-[#f5f7fa] text-xs text-[#111827] hover:border-[#1e3a8a] hover:text-[#1e3a8a] transition-colors"
            >
              {b.bhavan.replace(/ Bhavan$/, '')}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            className="flex-1 h-9 px-3 rounded-lg border border-gray-900/15 text-sm text-[#111827] placeholder:text-[#6b7487] focus:outline-none focus:border-[#1e3a8a] bg-white"
            placeholder="Block or room (e.g. Ramanujan, G001)"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && ask(input)}
          />
          <button
            onClick={() => ask(input)}
            disabled={!input.trim()}
            className="h-9 w-9 bg-[#1e3a8a] text-white rounded-lg hover:bg-[#172554] transition-colors flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed"
            aria-label="Send message"
          >
            <Send className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>
      </div>
    </div>
  );
}

export default ChatBot;
