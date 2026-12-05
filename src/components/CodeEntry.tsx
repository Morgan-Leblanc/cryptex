import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertCircle, Loader2 } from 'lucide-react';
import { useGameStore } from '../stores/gameStore';

// Symboles mystérieux décoratifs
const mysterySymbols = ['𓂀', '𓃭', '𓆣', '𓇳', '𓊽', '𓋹', '𓌙', '𓍯'];

function DustParticle({ delay }: { delay: number }) {
  const [{ x, size }] = useState(() => ({ x: Math.random() * 100, size: 2 + Math.random() * 3 }));
  
  return (
    <motion.div
      className="absolute rounded-full bg-amber-200/30"
      aria-hidden="true"
      style={{ 
        width: size, 
        height: size, 
        left: `${x}%`,
        bottom: '10%',
      }}
      initial={{ opacity: 0, y: 0 }}
      animate={{ 
        opacity: [0, 0.6, 0.6, 0],
        y: -150,
        x: [0, 20, -10, 30],
      }}
      transition={{
        duration: 8,
        delay,
        repeat: Infinity,
        ease: 'linear',
      }}
    />
  );
}

export function CodeEntry() {
  const [code, setCode] = useState(['', '', '', '', '', '']);
  const [error, setError] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const validateCode = useGameStore((s) => s.validateCode);

  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  const submitIfComplete = (newCode: string[]) => {
    // Code complet (6 caractères) ou « ADMIN » (5 caractères)
    const fullCode = newCode.join('');
    const isComplete = newCode.every((c) => c !== '');
    const isAdminCode = fullCode.toUpperCase() === 'ADMIN';
    if (!isComplete && !(isAdminCode && newCode.slice(0, 5).every((c) => c !== ''))) return;

    const codeToValidate = isAdminCode ? 'ADMIN' : fullCode;
    setIsLoading(true);
    setTimeout(async () => {
      const result = await validateCode(codeToValidate);
      setIsLoading(false);
      if (result.error) {
        setError(true);
        setErrorMessage(result.message || 'Code invalide');
        setShake(true);
        setTimeout(() => {
          setShake(false);
          setCode(['', '', '', '', '', '']);
          inputRefs.current[0]?.focus();
        }, 600);
      }
    }, 200);
  };

  // Répartit une saisie de plusieurs caractères (collage, remplissage auto) à partir de `index`
  const fillFrom = (index: number, raw: string) => {
    const chars = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6 - index).split('');
    if (chars.length === 0) return;
    const newCode = [...code];
    chars.forEach((c, i) => {
      newCode[index + i] = c;
    });
    setCode(newCode);
    setError(false);
    setErrorMessage(null);
    inputRefs.current[Math.min(index + chars.length, 5)]?.focus();
    submitIfComplete(newCode);
  };

  const handleChange = (index: number, value: string) => {
    // Accepter lettres et chiffres
    if (!/^[a-zA-Z0-9]*$/.test(value)) return;
    if (value.length > 1 && !code[index]) {
      fillFrom(index, value);
      return;
    }

    const newCode = [...code];
    newCode[index] = value.slice(-1).toUpperCase();
    setCode(newCode);
    setError(false);
    setErrorMessage(null);

    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
    submitIfComplete(newCode);
  };

  const handlePaste = (index: number, e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    fillFrom(index, e.clipboardData.getData('text'));
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !code[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  };

  return (
    <div className="min-h-screen min-h-[100dvh] flex flex-col items-center justify-center p-6 relative overflow-hidden bg-stone-texture">
      {/* Torch light effect */}
      <div className="torch-glow absolute inset-0 pointer-events-none" aria-hidden="true" />
      
      {/* Dust particles */}
      {[...Array(12)].map((_, i) => (
        <DustParticle key={i} delay={i * 0.8} />
      ))}
      
      {/* Decorative corner symbols */}
      <div className="absolute top-8 left-8 text-3xl text-amber-600/20 font-runes" aria-hidden="true">𓊽</div>
      <div className="absolute top-8 right-8 text-3xl text-amber-600/20 font-runes" aria-hidden="true">𓋹</div>
      <div className="absolute bottom-8 left-8 text-3xl text-amber-600/20 font-runes" aria-hidden="true">𓂀</div>
      <div className="absolute bottom-8 right-8 text-3xl text-amber-600/20 font-runes" aria-hidden="true">𓆣</div>

      {/* Content */}
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, ease: 'easeOut' }}
        className="relative z-10 flex flex-col items-center w-full max-w-md"
      >
        {/* Cryptex Lock Icon */}
        <motion.div
          initial={{ scale: 0, rotate: -180 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ delay: 0.2, type: 'spring', stiffness: 150 }}
          className="mb-8 float-gentle"
          aria-hidden="true"
        >
          <div className="relative">
            {/* Outer ring */}
            <div 
              className="w-28 h-28 sm:w-32 sm:h-32 rounded-full flex items-center justify-center"
              style={{
                background: 'conic-gradient(from 0deg, #8b4513, #cd7f32, #d4af37, #cd7f32, #8b4513)',
                boxShadow: '0 0 40px rgba(212, 175, 55, 0.3), 0 15px 40px rgba(0,0,0,0.6), inset 0 0 30px rgba(0,0,0,0.4)',
              }}
            >
              {/* Inner circle */}
              <div 
                className="w-20 h-20 sm:w-24 sm:h-24 rounded-full flex items-center justify-center"
                style={{
                  background: 'radial-gradient(circle at 30% 30%, #3d2e1f, #1a1510)',
                  boxShadow: 'inset 0 4px 20px rgba(0,0,0,0.8)',
                }}
              >
                {/* Keyhole */}
                <div className="relative">
                  <div 
                    className="w-6 h-6 rounded-full bg-stone-950"
                    style={{ boxShadow: 'inset 0 2px 8px rgba(0,0,0,0.9)' }}
                  />
                  <div 
                    className="absolute top-5 left-1/2 -translate-x-1/2 w-2.5 h-6 bg-stone-950"
                    style={{ boxShadow: 'inset 0 2px 8px rgba(0,0,0,0.9)' }}
                  />
                </div>
              </div>
            </div>
            
            {/* Rotating symbols around the lock */}
            <motion.div 
              className="absolute inset-0"
              animate={{ rotate: 360 }}
              transition={{ duration: 60, repeat: Infinity, ease: 'linear' }}
            >
              {mysterySymbols.map((symbol, i) => (
                <span
                  key={i}
                  className="absolute text-lg text-amber-600/40"
                  style={{
                    left: '50%',
                    top: '50%',
                    transform: `rotate(${i * 45}deg) translateY(-70px) rotate(-${i * 45}deg) translate(-50%, -50%)`,
                  }}
                >
                  {symbol}
                </span>
              ))}
            </motion.div>
          </div>
        </motion.div>

        {/* Title */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
          className="text-center mb-2"
        >
          <h1 
            className="font-display text-4xl sm:text-5xl md:text-6xl font-bold tracking-[0.15em]"
            style={{
              background: 'linear-gradient(180deg, #f5ede0 0%, #d4af37 50%, #8b6914 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              textShadow: '0 0 60px rgba(212, 175, 55, 0.4)',
              filter: 'drop-shadow(0 4px 8px rgba(0,0,0,0.5))',
            }}
          >
            CRYPTEX
          </h1>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scaleX: 0 }}
          animate={{ opacity: 1, scaleX: 1 }}
          transition={{ delay: 0.5 }}
          className="w-32 h-px mb-4"
          style={{
            background: 'linear-gradient(90deg, transparent, #d4af37, transparent)',
          }}
        />

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.6 }}
          className="text-amber-200/80 text-center mb-8 text-base sm:text-lg font-body italic"
        >
          Le secret doit être mérité
        </motion.p>

        <label id="code-label" htmlFor="code-0" className="mb-3 text-amber-100 font-display text-base sm:text-lg">
          Code de la partie
        </label>

        {/* Code Input */}
        <motion.div
          animate={shake ? { x: [-10, 10, -10, 10, 0] } : {}}
          transition={{ duration: 0.5 }}
          className="flex gap-2 sm:gap-3 mb-6"
          role="group"
          aria-labelledby="code-label"
          aria-describedby="code-help"
        >
          {code.map((digit, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 20, rotateX: 90 }}
              animate={{ opacity: 1, y: 0, rotateX: 0 }}
              transition={{ delay: 0.7 + index * 0.08, type: 'spring' }}
              className="relative"
            >
              {/* Decorative frame */}
              <div 
                className="absolute -inset-1 rounded-xl opacity-50"
                style={{
                  background: 'linear-gradient(135deg, #8b4513 0%, #d4af37 50%, #8b4513 100%)',
                }}
              />
              <input
                ref={(el) => { inputRefs.current[index] = el; }}
                id={`code-${index}`}
                type="text"
                inputMode="text"
                autoComplete="off"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                aria-label={`Caractère ${index + 1} sur 6`}
                aria-invalid={error || undefined}
                maxLength={1}
                value={digit}
                onChange={(e) => handleChange(index, e.target.value)}
                onKeyDown={(e) => handleKeyDown(index, e)}
                onPaste={(e) => handlePaste(index, e)}
                onFocus={(e) => e.currentTarget.select()}
                disabled={isLoading}
                className={`
                  relative w-11 h-14 sm:w-12 sm:h-16 text-center text-2xl sm:text-3xl font-display font-bold
                  rounded-lg transition-all duration-300 outline-none uppercase
                  ${error
                    ? 'bg-red-950 border-2 border-red-500 text-red-400'
                    : digit
                      ? 'bg-stone-900 border-2 border-amber-500 text-amber-200'
                      : 'bg-stone-900/90 border-2 border-stone-500 text-stone-300'
                  }
                  focus:border-amber-300 focus:ring-4 focus:ring-amber-400/40
                  disabled:opacity-50
                `}
                style={{
                  boxShadow: digit 
                    ? '0 0 30px rgba(212, 175, 55, 0.3), inset 0 0 20px rgba(212, 175, 55, 0.1)' 
                    : 'inset 0 4px 12px rgba(0,0,0,0.5)',
                }}
              />
            </motion.div>
          ))}
        </motion.div>

        {/* Loading indicator */}
        {isLoading && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex items-center gap-2 text-amber-300 mb-4"
            role="status"
          >
            <Loader2 className="w-4 h-4 animate-spin" />
            <span className="text-sm">Vérification du code…</span>
          </motion.div>
        )}

        {/* Error Message */}
        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="flex items-center gap-2 text-red-100 mb-4 text-sm bg-red-950/70 px-4 py-2 rounded-lg border border-red-700 max-w-xs text-center"
              role="alert"
            >
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span className="font-body">{errorMessage || 'Le mécanisme se bloque...'}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Hint */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.2 }}
          id="code-help"
          className="text-amber-300/90 text-sm text-center font-body mt-2 max-w-xs"
        >
          6 lettres ou chiffres, donnés par le maître du jeu. Vous pouvez aussi coller le code.
        </motion.p>
      </motion.div>
      
      {/* Bottom decorative line */}
      <motion.div
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ delay: 1.5, duration: 1 }}
        className="absolute bottom-16 left-1/2 -translate-x-1/2 w-64 h-px"
        aria-hidden="true"
        style={{
          background: 'linear-gradient(90deg, transparent, #8b4513, #d4af37, #8b4513, transparent)',
        }}
      />
    </div>
  );
}
