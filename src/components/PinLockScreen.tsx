import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, Delete, Lock } from 'lucide-react';
import { verifyPin } from '../utils/security';

interface PinLockScreenProps {
  profileName: string;
  pinHash: string;
  onUnlock: () => void;
}

export const PinLockScreen: React.FC<PinLockScreenProps> = ({
  profileName,
  pinHash,
  onUnlock,
}) => {
  const [digits, setDigits] = useState('');
  const [errorShake, setErrorShake] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const submitPin = useCallback(
    (candidate: string) => {
      if (verifyPin(candidate, pinHash)) {
        setErrorMsg('');
        setDigits('');
        onUnlock();
      } else {
        setErrorShake(true);
        setErrorMsg('Incorrect PIN. Please try again.');
        setTimeout(() => {
          setErrorShake(false);
          setDigits('');
        }, 420);
      }
    },
    [pinHash, onUnlock]
  );

  const handleDigitPress = useCallback(
    (digit: string) => {
      if (digits.length >= 4) return;
      const next = `${digits}${digit}`;
      setDigits(next);
      setErrorMsg('');
      if (next.length === 4) {
        submitPin(next);
      }
    },
    [digits, submitPin]
  );

  const handleBackspace = useCallback(() => {
    setDigits((prev) => prev.slice(0, -1));
    setErrorMsg('');
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) {
        handleDigitPress(e.key);
      } else if (e.key === 'Backspace') {
        handleBackspace();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDigitPress, handleBackspace]);

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-8 text-center space-y-6">
        {/* Branding */}
        <div className="flex flex-col items-center gap-2">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-crimson-500 to-crimson-700 text-white flex items-center justify-center shadow-lg shadow-crimson-500/25">
            <BookOpen className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-extrabold tracking-tight">
            {profileName ? `${profileName}'s Khata` : 'Mero Khata (मेरो खाता)'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-crimson-500" />
            <span>Enter your 4-digit PIN to unlock</span>
          </p>
        </div>

        {/* 4 PIN Dot Indicators */}
        <div
          className={`flex items-center justify-center gap-4 py-2 ${
            errorShake ? 'animate-shake' : ''
          }`}
        >
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < digits.length;
            return (
              <div
                key={idx}
                className={`w-4 h-4 rounded-full border-2 transition-all duration-150 ${
                  filled
                    ? 'bg-crimson-600 border-crimson-600 scale-110'
                    : 'border-slate-300 dark:border-slate-700 bg-transparent'
                }`}
              />
            );
          })}
        </div>

        {errorMsg ? (
          <p className="text-xs font-semibold text-rose-500 h-4">{errorMsg}</p>
        ) : (
          <div className="h-4" />
        )}

        {/* Numeric Keypad */}
        <div className="grid grid-cols-3 gap-3 max-w-[260px] mx-auto">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => handleDigitPress(num)}
              className="h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 text-lg font-bold text-slate-900 dark:text-white transition"
            >
              {num}
            </button>
          ))}
          <div />
          <button
            type="button"
            onClick={() => handleDigitPress('0')}
            className="h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 text-lg font-bold text-slate-900 dark:text-white transition"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            className="h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 flex items-center justify-center text-slate-600 dark:text-slate-300 transition"
            aria-label="Backspace"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
