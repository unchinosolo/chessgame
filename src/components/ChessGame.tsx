import React, { useState, useEffect, useCallback } from 'react';
import { Chess } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import { doc, onSnapshot, updateDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { calculateElo } from '../lib/elo';
import Chat from './Chat';
import { Trophy, Flag, Handshake } from 'lucide-react';

interface GameData {
  id: string;
  whitePlayerId: string;
  blackPlayerId: string;
  whitePlayerName: string;
  blackPlayerName: string;
  whitePlayerRating: number;
  blackPlayerRating: number;
  fen: string;
  pgn: string;
  status: 'waiting' | 'waiting_friend' | 'playing' | 'finished';
  winner: 'white' | 'black' | 'draw' | 'none';
}

interface ChessGameProps {
  gameId: string;
  onLeave: () => void;
}

export default function ChessGame({ gameId, onLeave }: ChessGameProps) {
  const [game, setGame] = useState(new Chess());
  const [gameData, setGameData] = useState<GameData | null>(null);
  const [playerColor, setPlayerColor] = useState<'white' | 'black' | 'spectator'>('spectator');

  useEffect(() => {
    if (!gameId) return;

    const unsubscribe = onSnapshot(doc(db, 'games', gameId), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data() as GameData;
        setGameData(data);
        
        // Update local game state if it differs from server
        const newGame = new Chess();
        try {
          newGame.loadPgn(data.pgn || '');
          setGame(newGame);
        } catch (e) {
          console.error("Invalid PGN", e);
        }

        // Determine player color
        if (auth.currentUser) {
          if (data.whitePlayerId === auth.currentUser.uid) setPlayerColor('white');
          else if (data.blackPlayerId === auth.currentUser.uid) setPlayerColor('black');
          else setPlayerColor('spectator');
        }
      }
    });

    return () => unsubscribe();
  }, [gameId]);

  const makeMove = async (move: { from: string; to: string; promotion?: string }) => {
    if (!gameData || gameData.status !== 'playing' || playerColor === 'spectator') return false;
    if (game.turn() !== playerColor[0]) return false; // Not player's turn

    const gameCopy = new Chess();
    gameCopy.loadPgn(game.pgn());
    
    try {
      const result = gameCopy.move(move);
      if (result) {
        setGame(gameCopy);
        
        // Check for game over
        let status = gameData.status;
        let winner = gameData.winner;
        
        if (gameCopy.isGameOver()) {
          status = 'finished';
          if (gameCopy.isCheckmate()) {
            winner = gameCopy.turn() === 'w' ? 'black' : 'white';
          } else {
            winner = 'draw';
          }
        }

        // Update Firestore
        const gameRef = doc(db, 'games', gameId);
        await updateDoc(gameRef, {
          fen: gameCopy.fen(),
          pgn: gameCopy.pgn(),
          status,
          winner,
          updatedAt: serverTimestamp()
        });

        // If game just finished, update ratings
        if (status === 'finished' && gameData.status === 'playing') {
          await handleGameOver(winner);
        }

        return true;
      }
    } catch (e) {
      return false;
    }
    return false;
  };

  const onDrop = (sourceSquare: string, targetSquare: string, piece: string) => {
    const promotion = piece[1].toLowerCase() ?? 'q';
    return makeMove({
      from: sourceSquare,
      to: targetSquare,
      promotion
    }).then(res => res);
  };

  const handleGameOver = async (winner: 'white' | 'black' | 'draw') => {
    if (!gameData || playerColor === 'spectator') return;

    try {
      // Each player updates their own stats to respect Firestore security rules
      const myRef = doc(db, 'users', auth.currentUser!.uid);
      const mySnap = await getDoc(myRef);
      
      if (mySnap.exists()) {
        const myData = mySnap.data();
        
        let myOutcome: 'win' | 'loss' | 'draw' = 'draw';
        if (winner === playerColor) {
          myOutcome = 'win';
        } else if (winner !== 'draw' && winner !== 'none') {
          myOutcome = 'loss';
        }

        const opponentRating = playerColor === 'white' ? gameData.blackPlayerRating : gameData.whitePlayerRating;
        const newRating = calculateElo(myData.rating, opponentRating, myOutcome);

        await updateDoc(myRef, {
          rating: newRating,
          gamesPlayed: (myData.gamesPlayed || 0) + 1,
          gamesWon: (myData.gamesWon || 0) + (myOutcome === 'win' ? 1 : 0),
          gamesLost: (myData.gamesLost || 0) + (myOutcome === 'loss' ? 1 : 0),
          gamesDrawn: (myData.gamesDrawn || 0) + (myOutcome === 'draw' ? 1 : 0),
        });
      }
    } catch (error) {
      console.error("Error updating ratings:", error);
    }
  };

  const handleResign = async () => {
    if (!gameData || gameData.status !== 'playing' || playerColor === 'spectator') return;
    
    const winner = playerColor === 'white' ? 'black' : 'white';
    const gameRef = doc(db, 'games', gameId);
    
    await updateDoc(gameRef, {
      status: 'finished',
      winner,
      updatedAt: serverTimestamp()
    });
    
    await handleGameOver(winner);
  };

  if (!gameData) return <div className="flex items-center justify-center h-full">Loading game...</div>;

  const isMyTurn = game.turn() === playerColor[0];
  const opponentName = playerColor === 'white' ? gameData.blackPlayerName : gameData.whitePlayerName;
  const opponentRating = playerColor === 'white' ? gameData.blackPlayerRating : gameData.whitePlayerRating;
  const myName = playerColor === 'white' ? gameData.whitePlayerName : gameData.blackPlayerName;
  const myRating = playerColor === 'white' ? gameData.whitePlayerRating : gameData.blackPlayerRating;

  return (
    <div className="w-full h-[calc(100vh-64px)] flex flex-col md:flex-row gap-[1px] bg-white/5 overflow-hidden">
      {/* Left Column: Board */}
      <div className="flex-1 flex flex-col items-center justify-center bg-bg-deep p-4 relative overflow-y-auto">
        <div className="w-full max-w-[600px] flex flex-col gap-6">
          
          {/* Opponent Info */}
          <div className={`flex items-center justify-between bg-bg-card p-3 rounded-sm border-l-4 ${!isMyTurn && gameData.status === 'playing' ? 'border-accent-gold' : 'border-transparent'}`}>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-bg-deep rounded-sm flex items-center justify-center font-bold text-text-secondary">
                {opponentName ? opponentName[0].toUpperCase() : '?'}
              </div>
              <div>
                <div className="font-semibold text-text-primary">
                  {opponentName || (gameData.status === 'waiting_friend' ? `Waiting for friend (Code: ${gameId})` : 'Waiting for opponent...')}
                </div>
                <div className="text-[11px] text-text-secondary opacity-60 uppercase tracking-wider">{opponentRating || '?'} ELO</div>
              </div>
            </div>
            {!isMyTurn && gameData.status === 'playing' && playerColor !== 'spectator' && (
              <div className="text-xs text-accent-gold uppercase tracking-wider animate-pulse">
                Thinking...
              </div>
            )}
          </div>

          {/* Chess Board */}
          <div className="bg-bg-surface p-2 rounded-sm shadow-[0_20px_40px_rgba(0,0,0,0.5)] border-8 border-bg-surface">
            <Chessboard 
              position={game.fen()} 
              onPieceDrop={onDrop}
              boardOrientation={playerColor === 'black' ? 'black' : 'white'}
              arePiecesDraggable={gameData.status === 'playing' && playerColor !== 'spectator' && isMyTurn}
              customDarkSquareStyle={{ backgroundColor: 'var(--color-board-dark)' }}
              customLightSquareStyle={{ backgroundColor: 'var(--color-board-light)' }}
            />
          </div>

          {/* Player Info */}
          <div className={`flex items-center justify-between bg-bg-card p-3 rounded-sm border-l-4 ${isMyTurn && gameData.status === 'playing' ? 'border-accent-gold' : 'border-transparent'}`}>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-accent-gold text-black rounded-sm flex items-center justify-center font-bold">
                {myName ? myName[0].toUpperCase() : '?'}
              </div>
              <div>
                <div className="font-semibold text-text-primary">{myName || 'You'}</div>
                <div className="text-[11px] text-text-secondary opacity-60 uppercase tracking-wider">{myRating || '?'} ELO</div>
              </div>
            </div>
            {isMyTurn && gameData.status === 'playing' && playerColor !== 'spectator' && (
              <div className="text-xs text-accent-gold uppercase tracking-wider">
                Your turn
              </div>
            )}
          </div>

          {/* Game Over Message */}
          {gameData.status === 'finished' && (
            <div className="bg-bg-card border border-accent-gold/30 p-4 rounded-sm text-center mt-2">
              <Trophy className="mx-auto text-accent-gold mb-2" size={32} />
              <h3 className="text-xl font-bold text-accent-gold mb-1">Game Over</h3>
              <p className="text-text-primary">
                {gameData.winner === 'draw' ? "It's a draw!" : 
                 gameData.winner === playerColor ? "You won!" : 
                 gameData.winner === 'none' ? "Game aborted." : "You lost."}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Right Column: Sidebar */}
      <aside className="w-full md:w-[340px] h-[400px] md:h-full bg-bg-surface flex flex-col border-l border-white/5">
        <div className="px-4 py-3 bg-white/5 border-b border-white/5">
          <h3 className="text-[11px] uppercase tracking-wider text-text-secondary">Controles</h3>
        </div>
        <div className="flex gap-3 p-4 bg-bg-deep">
          {gameData.status === 'playing' && playerColor !== 'spectator' && (
            <button 
              onClick={handleResign}
              className="flex-1 bg-transparent border border-white/10 text-text-secondary px-4 py-2 text-[11px] uppercase tracking-wider cursor-pointer rounded-sm hover:border-accent-gold hover:text-accent-gold transition-colors"
            >
              Resign
            </button>
          )}
          <button 
            onClick={onLeave}
            className="flex-1 bg-transparent border border-white/10 text-text-secondary px-4 py-2 text-[11px] uppercase tracking-wider cursor-pointer rounded-sm hover:border-accent-gold hover:text-accent-gold transition-colors"
          >
            Leave Game
          </button>
        </div>
        <Chat gameId={gameId} />
      </aside>
    </div>
  );
}
