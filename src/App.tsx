/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, signInWithGoogle, logOut } from './lib/firebase';
import Lobby from './components/Lobby';
import ChessGame from './components/ChessGame';
import { Loader2 } from 'lucide-react';

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeGameId, setActiveGameId] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-bg-deep flex items-center justify-center">
        <Loader2 className="animate-spin text-accent-gold" size={48} />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-bg-deep flex flex-col items-center justify-center p-4 font-sans text-text-primary">
        <div className="max-w-md w-full bg-bg-surface p-8 rounded-sm shadow-2xl border border-white/5 text-center">
          <div className="w-20 h-20 bg-bg-card rounded-full flex items-center justify-center mx-auto mb-6 border border-accent-gold/20">
            <span className="text-4xl text-accent-gold">♞</span>
          </div>
          <h1 className="text-3xl font-serif italic text-accent-gold mb-2 tracking-wide">Checkmate Elite</h1>
          <p className="text-text-secondary mb-8 text-sm">Play chess online, chat with opponents, and climb the leaderboard.</p>
          <button
            onClick={signInWithGoogle}
            className="w-full flex items-center justify-center gap-3 bg-transparent border border-accent-gold text-accent-gold font-semibold py-3 px-4 rounded-sm hover:bg-accent-gold/10 transition-colors uppercase text-xs tracking-wider"
          >
            <img src="https://www.google.com/favicon.ico" alt="Google" className="w-5 h-5 opacity-80" />
            Sign in with Google
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-bg-deep text-text-primary font-sans overflow-hidden">
      <header className="h-16 bg-bg-surface border-b border-accent-gold/20 flex items-center justify-between px-8 shrink-0">
        <div className="font-serif text-2xl italic text-accent-gold tracking-wide">Checkmate Elite</div>
        <div className="flex gap-6 items-center">
          <button 
            onClick={logOut} 
            className="bg-transparent border border-accent-gold text-accent-gold px-4 py-2 text-[11px] uppercase tracking-wider rounded-sm hover:bg-accent-gold/10 transition-colors"
          >
            Sign Out
          </button>
        </div>
      </header>
      <main className="flex-1 overflow-hidden">
        {activeGameId ? (
          <ChessGame gameId={activeGameId} onLeave={() => setActiveGameId(null)} />
        ) : (
          <Lobby onJoinGame={setActiveGameId} onLogout={logOut} />
        )}
      </main>
    </div>
  );
}
