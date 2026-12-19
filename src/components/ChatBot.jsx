import React, { useState } from 'react';
import roomData from './Data/roomData.json';
import { Send } from 'lucide-react';

function ChatBot() {
  const [input, setInput] = useState('');
  const [chat, setChat] = useState([
    { sender: 'bot', text: 'Ask for any campus building to get walking directions.' },
    { sender: 'bot', text: `Available blocks: ${roomData.map((b) => b.bhavan).join(', ')}` },
  ]);

  const findBhavan = (searchTerm) => {
    const lowerSearch = searchTerm.toLowerCase();

    const exactMatch = roomData.find((b) => b.bhavan.toLowerCase() === lowerSearch);
    if (exactMatch) return exactMatch;

    const containsMatch = roomData.find((b) => b.bhavan.toLowerCase().includes(lowerSearch));
    if (containsMatch) return containsMatch;

    const fuzzyMatch = roomData.find((b) =>
      b.bhavan.toLowerCase().split(' ').some((word) => word.startsWith(lowerSearch))
    );
    return fuzzyMatch || null;
  };

  const handleSend = () => {
    if (!input.trim()) return;

    const query = input.trim();
    setChat((prev) => [...prev, { sender: 'user', text: query }]);

    const found = findBhavan(query);

    setTimeout(() => {
      const botMsg = {
        sender: 'bot',
        text: found
          ? `${found.bhavan}\n\n${found.way}`
          : `No match found for "${query}".\n\nAvailable blocks: ${roomData.map((b) => b.bhavan).join(', ')}`,
      };
      setChat((prev) => [...prev, botMsg]);
    }, 250);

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
                {msg.text.split('\n').map((line, i) => (
                  <p key={i} className={i > 0 ? 'mt-1.5 text-[#4b5565]' : ''}>
                    {line}
                  </p>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="border-t border-gray-900/8 bg-white p-3">
        <div className="flex items-center gap-2">
          <input
            type="text"
            className="flex-1 h-9 px-3 rounded-lg border border-gray-900/15 text-sm text-[#111827] placeholder:text-[#6b7487] focus:outline-none focus:border-[#1e3a8a] bg-white"
            placeholder="Block name (e.g. Ramanujan)"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
          />
          <button
            onClick={handleSend}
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
