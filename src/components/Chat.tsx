import React, { useState, useEffect, useRef } from 'react';
import { collection, query, where, orderBy, onSnapshot, addDoc, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { Send } from 'lucide-react';

interface ChatProps {
  gameId: string;
}

interface Message {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: any;
}

export default function Chat({ gameId }: ChatProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!gameId) return;

    const q = query(
      collection(db, 'messages'),
      where('gameId', '==', gameId),
      orderBy('createdAt', 'asc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const msgs: Message[] = [];
      snapshot.forEach((doc) => {
        msgs.push({ id: doc.id, ...doc.data() } as Message);
      });
      setMessages(msgs);
    }, (error) => {
      console.error('Error fetching messages:', error);
    });

    return () => unsubscribe();
  }, [gameId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !auth.currentUser) return;

    try {
      await addDoc(collection(db, 'messages'), {
        id: crypto.randomUUID(),
        gameId,
        senderId: auth.currentUser.uid,
        senderName: auth.currentUser.displayName || 'Anonymous',
        text: newMessage.trim(),
        createdAt: serverTimestamp()
      });
      setNewMessage('');
    } catch (error) {
      console.error('Error sending message:', error);
    }
  };

  return (
    <div className="flex flex-col h-full bg-bg-surface border-l border-white/5 overflow-hidden">
      <div className="px-4 py-3 bg-white/5 border-b border-white/5">
        <h3 className="text-[11px] uppercase tracking-wider text-text-secondary">Chat de Partida</h3>
      </div>
      
      <div className="flex-1 p-4 overflow-y-auto flex flex-col gap-2">
        <div className="space-y-1">
          {messages.map((msg) => {
            return (
              <div key={msg.id} className="mb-1 text-[13px] leading-relaxed">
                <span className="text-accent-gold font-bold mr-2">{msg.senderName}:</span>
                <span className="text-text-primary">{msg.text}</span>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>
      </div>

      <form onSubmit={handleSendMessage} className="p-3 border-t border-white/5 flex gap-2">
        <input
          type="text"
          value={newMessage}
          onChange={(e) => setNewMessage(e.target.value)}
          placeholder="Escribe un mensaje..."
          className="flex-1 bg-bg-deep border border-white/10 px-3 py-2 text-text-primary rounded-sm focus:outline-none focus:border-accent-gold text-[13px]"
        />
        <button
          type="submit"
          disabled={!newMessage.trim()}
          className="px-4 py-2 bg-transparent border border-accent-gold text-accent-gold rounded-sm hover:bg-accent-gold/10 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-[11px] uppercase tracking-wider"
        >
          <Send size={16} />
        </button>
      </form>
    </div>
  );
}
