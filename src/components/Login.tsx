import { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Loader2, Compass, Map, ScrollText, AlertTriangle, Camera, User, Lock, Shield } from 'lucide-react';
import { useGameStore } from '../stores/gameStore';
import { GiphyPicker } from './GiphyPicker';

const ADMIN_USERNAME = 'admin2026';

export function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [avatar, setAvatar] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showGiphyPicker, setShowGiphyPicker] = useState(false);
  
  const login = useGameStore((s) => s.login);
  const adminLogin = useGameStore((s) => s.adminLogin);

  // Détecter si l'utilisateur entre le nom admin
  const isAdminLogin = username.toLowerCase() === ADMIN_USERNAME.toLowerCase();

  // Reset password quand le nom saisi n'est plus celui de l'admin
  const handleUsernameChange = (value: string) => {
    setUsername(value);
    if (value.toLowerCase() !== ADMIN_USERNAME.toLowerCase()) {
      setPassword('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (username.trim().length >= 2 && !isLoading) {
      // Si c'est l'admin, vérifier qu'il y a un mot de passe
      if (isAdminLogin && !password) {
        setError('Mot de passe requis pour l\'administrateur');
        return;
      }
      
      setIsLoading(true);
      setError(null);
      
      try {
        let result;
        
        if (isAdminLogin) {
          // Authentification admin avec JWT
          result = await adminLogin(password);
        } else {
          // Login normal pour les joueurs
          result = await login(username.trim(), avatar);
        }
        
        if (result && 'error' in result) {
          setError(result.message || 'Impossible de rejoindre la partie');
        }
      } catch {
        setError('Erreur de connexion au serveur');
      } finally {
        setIsLoading(false);
      }
    }
  };

  const isValid = username.trim().length >= 2 && (!isAdminLogin || password.length >= 4);

  return (
    <div className="min-h-screen min-h-[100dvh] flex flex-col items-center justify-center p-6 relative overflow-hidden bg-stone-texture">
      {/* Torch glow effect */}
      <div className="torch-glow absolute inset-0 pointer-events-none" aria-hidden="true" />
      
      {/* Decorative map lines */}
      <svg className="absolute inset-0 w-full h-full opacity-5" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <pattern id="map-lines" width="100" height="100" patternUnits="userSpaceOnUse">
            <path d="M0 50 Q 25 30 50 50 T 100 50" fill="none" stroke="#d4af37" strokeWidth="0.5"/>
            <path d="M50 0 Q 30 25 50 50 T 50 100" fill="none" stroke="#d4af37" strokeWidth="0.5"/>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#map-lines)" />
      </svg>

      {/* Corner decorations */}
      <div className="absolute top-6 left-6 text-amber-700/30" aria-hidden="true">
        <Compass className="w-8 h-8" />
      </div>
      <div className="absolute top-6 right-6 text-amber-700/30" aria-hidden="true">
        <Map className="w-8 h-8" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8 }}
        className="relative z-10 w-full max-w-md"
      >
        {/* Header */}
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="text-center mb-8"
        >
          {/* Scroll/Journal Icon */}
          <motion.div 
            className="inline-block mb-6"
            aria-hidden="true"
            animate={{ y: [0, -5, 0] }}
            transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
          >
            <div 
              className="relative w-20 h-20 rounded-2xl flex items-center justify-center"
              style={{
                background: 'linear-gradient(135deg, #5c2e0d 0%, #3d1f08 100%)',
                boxShadow: '0 10px 40px rgba(0,0,0,0.6), inset 0 1px 0 rgba(212, 175, 55, 0.2)',
                border: '2px solid #8b4513',
              }}
            >
              <ScrollText className="w-10 h-10 text-amber-400" />
              
              {/* Gold corners */}
              <div className="absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-amber-500 rounded-tl" />
              <div className="absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-amber-500 rounded-tr" />
              <div className="absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 border-amber-500 rounded-bl" />
              <div className="absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-amber-500 rounded-br" />
            </div>
          </motion.div>
          
          <h1 
            className="font-display text-3xl sm:text-4xl font-bold mb-3 tracking-wide"
            style={{
              background: 'linear-gradient(180deg, #f5ede0 0%, #d4af37 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}
          >
            Journal de l'Explorateur
          </h1>
          
          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ delay: 0.4 }}
            className="w-24 h-px mx-auto mb-4"
            style={{ background: 'linear-gradient(90deg, transparent, #d4af37, transparent)' }}
          />
          
          <p className="text-amber-200/90 text-base sm:text-lg font-body italic">
            Inscrivez votre nom dans les annales
          </p>
        </motion.div>

        {/* Form Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="card-parchment p-6 sm:p-8"
        >
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Avatar Picker */}
            <div className="flex flex-col items-center">
              <span id="avatar-label" className="block text-amber-300 text-sm font-display mb-3 text-center">
                Avatar (facultatif)
              </span>
              <motion.button
                type="button"
                onClick={() => setShowGiphyPicker(true)}
                aria-labelledby="avatar-label avatar-help"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="relative w-20 h-20 rounded-full overflow-hidden border-[3px] border-amber-600 hover:border-amber-400 transition-colors group"
                style={{
                  background: avatar ? 'transparent' : 'linear-gradient(135deg, #3d1f08 0%, #1a0f04 100%)',
                  boxShadow: '0 4px 20px rgba(0,0,0,0.5), inset 0 0 20px rgba(212, 175, 55, 0.1)',
                }}
              >
                {avatar ? (
                  <img src={avatar} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <User className="w-8 h-8 text-amber-700" />
                  </div>
                )}
                
                {/* Hover overlay */}
                <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity flex items-center justify-center" aria-hidden="true">
                  <Camera className="w-6 h-6 text-amber-400" />
                </div>
              </motion.button>
              <p id="avatar-help" className="text-sm text-amber-300/90 mt-2">
                {avatar ? 'Touchez pour changer de GIF' : 'Touchez pour choisir un GIF'}
              </p>
            </div>

            <div className="relative">
              <label htmlFor="username" className="block text-amber-300 text-sm font-display mb-2">
                Votre nom d'explorateur
              </label>
              <motion.div
                animate={{
                  boxShadow: isFocused
                    ? '0 0 30px rgba(212, 175, 55, 0.2)'
                    : '0 0 0px rgba(212, 175, 55, 0)',
                }}
                className="rounded-lg overflow-hidden"
              >
                <input
                  id="username"
                  type="text"
                  value={username}
                  aria-describedby={username && !isAdminLogin && username.trim().length < 2 ? 'username-hint' : undefined}
                  onChange={(e) => handleUsernameChange(e.target.value)}
                  onFocus={() => setIsFocused(true)}
                  onBlur={() => setIsFocused(false)}
                  placeholder="Léonard, Mona, Salaì…"
                  disabled={isLoading}
                  className="input-ancient w-full text-lg"
                  autoFocus
                  autoComplete="off"
                  autoCapitalize="off"
                />
              </motion.div>
              
              {username && !isAdminLogin && username.trim().length < 2 && (
                <motion.p
                  id="username-hint"
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-2 text-sm text-amber-300"
                >
                  Au moins 2 caractères requis
                </motion.p>
              )}
            </div>

            {/* Admin password field */}
            {isAdminLogin && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="relative"
              >
                <label htmlFor="admin-password" className="text-sm font-display text-amber-300 mb-2 flex items-center gap-2">
                  <Shield className="w-4 h-4" aria-hidden="true" />
                  <span>Mot de passe administrateur</span>
                </label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-amber-500/70 pointer-events-none" aria-hidden="true" />
                  <input
                    id="admin-password"
                    aria-describedby="admin-password-help"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    disabled={isLoading}
                    className="input-ancient w-full text-lg pl-12"
                    autoComplete="current-password"
                  />
                </div>
                <p id="admin-password-help" className="text-sm text-amber-300/90 mt-2">
                  Accès réservé à l'administrateur de la partie
                </p>
              </motion.div>
            )}

            {/* Error message */}
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="p-4 rounded-lg bg-red-950/70 border border-red-700 flex items-start gap-3"
                role="alert"
              >
                <AlertTriangle className="w-5 h-5 text-red-300 flex-shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="text-red-100 text-sm font-medium">Accès refusé</p>
                  <p className="text-red-200 text-sm mt-1">{error}</p>
                </div>
              </motion.div>
            )}

            <motion.button
              type="submit"
              disabled={!isValid || isLoading}
              whileHover={isValid && !isLoading ? { scale: 1.02, y: -2 } : {}}
              whileTap={isValid && !isLoading ? { scale: 0.98 } : {}}
              className={`
                w-full py-4 px-6 rounded-lg font-display text-base sm:text-lg font-bold
                flex items-center justify-center gap-3
                transition-all duration-300 uppercase tracking-wider
                ${isValid && !isLoading
                  ? 'btn-adventure'
                  : 'bg-stone-800 text-stone-400 cursor-not-allowed border-2 border-stone-600'
                }
              `}
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>{isAdminLogin ? 'Connexion…' : 'Inscription…'}</span>
                </>
              ) : (
                <>
                  <span>Partir à l'Aventure</span>
                  <ArrowRight className="w-5 h-5" aria-hidden="true" />
                </>
              )}
            </motion.button>
          </form>
        </motion.div>

        {/* Footer */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
          className="text-center mt-8 space-y-2"
        >
          <div className="flex items-center justify-center gap-4 text-amber-300/80">
            <p className="text-sm font-body">
              6 énigmes vous attendent dans le cryptex
            </p>
          </div>
        </motion.div>
      </motion.div>

      {/* Giphy Picker Modal */}
      <GiphyPicker
        isOpen={showGiphyPicker}
        onClose={() => setShowGiphyPicker(false)}
        onSelect={setAvatar}
        currentAvatar={avatar}
      />
    </div>
  );
}
