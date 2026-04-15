import React, { useState, useEffect } from 'react';
import { collection, query, orderBy, limit, onSnapshot, addDoc, serverTimestamp, doc, getDoc, updateDoc, where, getDocs } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { Trophy, Play, Users, LogOut, Loader2 } from 'lucide-react';

interface UserProfile {
  uid: string;
  displayName: string;
  rating: number;
  gamesPlayed: number;
  gamesWon: number;
  gamesLost: number;
  gamesDrawn: number;
}

interface LobbyProps {
  onJoinGame: (gameId: string) => void;
  onLogout: () => void;
}

export default function Lobby({ onJoinGame, onLogout }: LobbyProps) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [leaderboard, setLeaderboard] = useState<UserProfile[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [showShareModal, setShowShareModal] = useState<{show: boolean, code: string}>({show: false, code: ''});

  useEffect(() => {
    if (!auth.currentUser) return;

    // Fetch or create user profile
    const fetchProfile = async () => {
      const userRef = doc(db, 'users', auth.currentUser!.uid);
      const userSnap = await getDoc(userRef);
      
      if (userSnap.exists()) {
        setProfile(userSnap.data() as UserProfile);
      } else {
        const newProfile: UserProfile = {
          uid: auth.currentUser!.uid,
          displayName: auth.currentUser!.displayName || 'Anonymous Player',
          rating: 1200,
          gamesPlayed: 0,
          gamesWon: 0,
          gamesLost: 0,
          gamesDrawn: 0
        };
        await updateDoc(userRef, newProfile as any).catch(async () => {
           // If update fails because it doesn't exist, set it
           const { setDoc } = await import('firebase/firestore');
           await setDoc(userRef, newProfile);
        });
        setProfile(newProfile);
      }
    };

    fetchProfile();

    // Listen to leaderboard
    const q = query(collection(db, 'users'), orderBy('rating', 'desc'), limit(10));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const users: UserProfile[] = [];
      snapshot.forEach((doc) => {
        users.push(doc.data() as UserProfile);
      });
      setLeaderboard(users);
    });

    return () => unsubscribe();
  }, []);

  const handleCreateFriendGame = async () => {
    if (!profile || !auth.currentUser) return;
    setIsSearching(true);

    try {
      const newGameRef = await addDoc(collection(db, 'games'), {
        id: '',
        whitePlayerId: profile.uid,
        blackPlayerId: '',
        whitePlayerName: profile.displayName,
        blackPlayerName: '',
        whitePlayerRating: profile.rating,
        blackPlayerRating: 0,
        fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        pgn: '',
        status: 'waiting_friend',
        winner: 'none',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      await updateDoc(newGameRef, { id: newGameRef.id });
      setIsSearching(false);
      
      setShowShareModal({ show: true, code: newGameRef.id });
    } catch (error) {
      console.error("Error creating friend game:", error);
      setIsSearching(false);
    }
  };

  const handleJoinFriendGameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !auth.currentUser || !joinCode.trim()) return;
    
    setErrorMsg('');
    setIsSearching(true);

    try {
      const gameRef = doc(db, 'games', joinCode.trim());
      const gameSnap = await getDoc(gameRef);

      if (gameSnap.exists()) {
        const gameData = gameSnap.data();
        if (gameData.status === 'waiting_friend' && gameData.whitePlayerId !== profile.uid) {
          await updateDoc(gameRef, {
            blackPlayerId: profile.uid,
            blackPlayerName: profile.displayName,
            blackPlayerRating: profile.rating,
            status: 'playing',
            updatedAt: serverTimestamp()
          });
          setShowJoinModal(false);
          setIsSearching(false);
          onJoinGame(joinCode.trim());
        } else if (gameData.status === 'playing' || gameData.status === 'finished') {
          // Join as spectator or reconnect
          setShowJoinModal(false);
          setIsSearching(false);
          onJoinGame(joinCode.trim());
        } else {
          setErrorMsg("Cannot join this game.");
          setIsSearching(false);
        }
      } else {
        setErrorMsg("Game not found.");
        setIsSearching(false);
      }
    } catch (error) {
      console.error("Error joining friend game:", error);
      setErrorMsg("An error occurred.");
      setIsSearching(false);
    }
  };

  const handlePlayRandom = async () => {
    if (!profile || !auth.currentUser) return;
    setIsSearching(true);

    try {
      // Look for a waiting game
      const q = query(collection(db, 'games'), where('status', '==', 'waiting'), limit(1));
      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        // Join existing game
        const gameDoc = querySnapshot.docs[0];
        const gameData = gameDoc.data();
        
        // Don't join our own game
        if (gameData.whitePlayerId !== profile.uid) {
          await updateDoc(doc(db, 'games', gameDoc.id), {
            blackPlayerId: profile.uid,
            blackPlayerName: profile.displayName,
            blackPlayerRating: profile.rating,
            status: 'playing',
            updatedAt: serverTimestamp()
          });
          setIsSearching(false);
          onJoinGame(gameDoc.id);
          return;
        }
      }

      // Create new game
      const newGameRef = await addDoc(collection(db, 'games'), {
        id: '', // Will update after creation
        whitePlayerId: profile.uid,
        blackPlayerId: '',
        whitePlayerName: profile.displayName,
        blackPlayerName: '',
        whitePlayerRating: profile.rating,
        blackPlayerRating: 0,
        fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        pgn: '',
        status: 'waiting',
        winner: 'none',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      await updateDoc(newGameRef, { id: newGameRef.id });
      setIsSearching(false);
      onJoinGame(newGameRef.id);

    } catch (error) {
      console.error("Error finding game:", error);
      setIsSearching(false);
    }
  };

  if (!profile) {
    return <div className="flex items-center justify-center h-full"><Loader2 className="animate-spin text-accent-gold" size={32} /></div>;
  }

  return (
    <div className="max-w-4xl mx-auto p-6 h-full overflow-y-auto">
      <div className="grid md:grid-cols-3 gap-8">
        {/* Left Column: Profile & Actions */}
        <div className="md:col-span-2 space-y-6">
          {/* Profile Card */}
          <div className="bg-bg-surface p-6 rounded-sm shadow-sm border border-white/5">
            <div className="flex items-center gap-4 mb-6">
              <div className="w-16 h-16 bg-bg-card border border-accent-gold/30 rounded flex items-center justify-center text-2xl font-bold text-accent-gold">
                {profile.displayName[0].toUpperCase()}
              </div>
              <div>
                <h2 className="text-2xl font-bold text-text-primary">{profile.displayName}</h2>
                <div className="text-accent-gold font-semibold text-sm uppercase tracking-wider mt-1">Rating: {profile.rating} ELO</div>
              </div>
            </div>
            
            <div className="grid grid-cols-3 gap-4 text-center">
              <div className="bg-bg-card p-3 rounded-sm border border-white/5">
                <div className="text-2xl font-bold text-text-primary">{profile.gamesPlayed}</div>
                <div className="text-xs text-text-secondary uppercase tracking-wider mt-1">Played</div>
              </div>
              <div className="bg-bg-card p-3 rounded-sm border border-white/5">
                <div className="text-2xl font-bold text-accent-gold">{profile.gamesWon}</div>
                <div className="text-xs text-text-secondary uppercase tracking-wider mt-1">Won</div>
              </div>
              <div className="bg-bg-card p-3 rounded-sm border border-white/5">
                <div className="text-2xl font-bold text-red-400">{profile.gamesLost}</div>
                <div className="text-xs text-text-secondary uppercase tracking-wider mt-1">Lost</div>
              </div>
            </div>
          </div>

          {/* Action Cards */}
          <div className="grid sm:grid-cols-2 gap-4">
            <button 
              onClick={handlePlayRandom}
              disabled={isSearching}
              className="flex flex-col items-center justify-center p-8 bg-transparent border border-accent-gold hover:bg-accent-gold/10 text-accent-gold rounded-sm shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSearching ? (
                <Loader2 className="animate-spin mb-3" size={40} />
              ) : (
                <Play className="mb-3" size={40} />
              )}
              <span className="text-sm font-bold uppercase tracking-wider">{isSearching ? 'Finding...' : 'Play Random'}</span>
              <span className="text-text-secondary text-xs mt-2">Match with anyone</span>
            </button>

            <div className="flex flex-col gap-4">
              <button 
                onClick={handleCreateFriendGame}
                disabled={isSearching}
                className="flex-1 flex flex-col items-center justify-center p-4 bg-bg-card border border-white/10 hover:border-accent-gold text-text-primary hover:text-accent-gold rounded-sm transition-all"
              >
                <Users className="mb-2" size={24} />
                <span className="text-xs font-bold uppercase tracking-wider">Create Friend Game</span>
              </button>
              <button 
                onClick={() => setShowJoinModal(true)}
                disabled={isSearching}
                className="flex-1 flex flex-col items-center justify-center p-4 bg-bg-card border border-white/10 hover:border-accent-gold text-text-primary hover:text-accent-gold rounded-sm transition-all"
              >
                <span className="text-xs font-bold uppercase tracking-wider">Join with Code</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Leaderboard */}
        <div className="bg-bg-surface rounded-sm shadow-sm border border-white/5 overflow-hidden flex flex-col">
          <div className="bg-white/5 px-6 py-4 border-b border-white/5">
            <h3 className="font-bold text-text-secondary text-xs uppercase tracking-wider flex items-center gap-2">
              <Trophy size={16} className="text-accent-gold" /> Top Ranking Global
            </h3>
          </div>
          <div className="divide-y divide-white/5 flex-1 overflow-y-auto">
            {leaderboard.map((user, index) => (
              <div key={user.uid} className="flex items-center justify-between p-4 hover:bg-white/5 transition-colors text-sm">
                <div className="flex items-center gap-3">
                  <span className={`font-bold w-6 text-center ${index === 0 ? 'text-accent-gold' : index === 1 ? 'text-gray-300' : index === 2 ? 'text-amber-700' : 'text-text-secondary'}`}>
                    {index + 1}.
                  </span>
                  <span className="font-medium text-text-primary">{user.displayName}</span>
                </div>
                <span className="font-bold text-accent-gold">{user.rating}</span>
              </div>
            ))}
            {leaderboard.length === 0 && (
              <div className="p-8 text-center text-text-secondary text-sm">No players yet</div>
            )}
          </div>
        </div>
      </div>

      {/* Modals */}
      {showShareModal.show && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
          <div className="bg-bg-surface rounded-sm p-6 max-w-sm w-full shadow-2xl border border-white/10">
            <h3 className="text-xl font-bold mb-4 text-text-primary">Share Game Code</h3>
            <p className="text-text-secondary mb-4 text-sm">Send this code to your friend so they can join:</p>
            <div className="bg-bg-deep border border-white/10 p-3 rounded-sm text-center font-mono text-lg font-bold mb-6 select-all text-accent-gold">
              {showShareModal.code}
            </div>
            <button 
              onClick={() => {
                setShowShareModal({show: false, code: ''});
                onJoinGame(showShareModal.code);
              }}
              className="w-full py-3 bg-transparent border border-accent-gold text-accent-gold rounded-sm font-semibold hover:bg-accent-gold/10 uppercase text-xs tracking-wider transition-colors"
            >
              Go to Game
            </button>
          </div>
        </div>
      )}

      {showJoinModal && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
          <div className="bg-bg-surface rounded-sm p-6 max-w-sm w-full shadow-2xl border border-white/10">
            <h3 className="text-xl font-bold mb-4 text-text-primary">Join Friend's Game</h3>
            <form onSubmit={handleJoinFriendGameSubmit}>
              <input 
                type="text" 
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                placeholder="Enter game code"
                className="w-full px-4 py-3 bg-bg-deep border border-white/10 text-text-primary rounded-sm mb-2 focus:outline-none focus:border-accent-gold transition-colors"
                autoFocus
              />
              {errorMsg && <p className="text-red-400 text-sm mb-4">{errorMsg}</p>}
              <div className="flex gap-3 mt-6">
                <button 
                  type="button"
                  onClick={() => {
                    setShowJoinModal(false);
                    setErrorMsg('');
                    setJoinCode('');
                  }}
                  className="flex-1 py-3 bg-transparent border border-white/10 text-text-secondary rounded-sm font-semibold hover:border-white/30 uppercase text-xs tracking-wider transition-colors"
                >
                  Cancel
                </button>
                <button 
                  type="submit"
                  disabled={isSearching || !joinCode.trim()}
                  className="flex-1 py-3 bg-transparent border border-accent-gold text-accent-gold rounded-sm font-semibold hover:bg-accent-gold/10 disabled:opacity-50 flex justify-center items-center uppercase text-xs tracking-wider transition-colors"
                >
                  {isSearching ? <Loader2 className="animate-spin" size={16} /> : 'Join'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
