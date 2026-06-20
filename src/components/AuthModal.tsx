import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Mail, Lock, User, X, Sparkles, AlertCircle, RefreshCw, Eye, EyeOff } from 'lucide-react';
import { auth, createUserProfile } from '../lib/firebase.js';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthSuccess: (uid: string) => void;
}

export default function AuthModal({ isOpen, onClose, onAuthSuccess }: AuthModalProps) {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [username, setUsername] = useState('');
  const [selectedSkin, setSelectedSkin] = useState('ninja');
  
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    if (!email.trim() || !password || (isSignUp && (!confirmPassword || !username.trim()))) {
      setError("Please fill out all required fields.");
      setLoading(false);
      return;
    }

    if (isSignUp && password !== confirmPassword) {
      setError("Passwords do not match.");
      setLoading(false);
      return;
    }

    if (isSignUp && username.length > 16) {
      setError("Username must be at most 16 characters.");
      setLoading(false);
      return;
    }

    try {
      if (isSignUp) {
        // Create user in firebase auth
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;
        
        // Create matching database profile
        await createUserProfile(user.uid, username, selectedSkin);
        onAuthSuccess(user.uid);
      } else {
        // Sign in user
        const userCredential = await signInWithEmailAndPassword(auth, email, password);
        onAuthSuccess(userCredential.user.uid);
      }
      onClose();
    } catch (err: any) {
      console.error("Auth process error:", err);
      let errMsg = "Authentication failed. Please verify credentials.";
      if (err.code === 'auth/email-already-in-use') {
        errMsg = "This email is already registered.";
      } else if (err.code === 'auth/weak-password') {
        errMsg = "Password must be at least 6 characters.";
      } else if (err.code === 'auth/invalid-email') {
        errMsg = "Invalid email format.";
      } else if (err.code === 'auth/invalid-credential') {
        errMsg = "Incorrect email or password.";
      }
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4 select-none">
      <AnimatePresence>
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-2xl overflow-hidden shadow-2xl relative"
        >
          {/* Header background glow */}
          <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500" />
          
          <div className="p-6">
            {/* Close button */}
            <button
              onClick={onClose}
              className="absolute top-4 right-4 text-slate-400 hover:text-white transition p-1 rounded-lg hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Title */}
            <div className="text-center mb-6">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-400 block mb-1">Secure Surfer Account</span>
              <h2 className="text-2xl font-black uppercase tracking-tight text-white leading-none">
                {isSignUp ? 'Create Runner Profile' : 'Surfer Sign In'}
              </h2>
              <p className="text-xs text-slate-400 mt-1.5 leading-normal">
                {isSignUp 
                  ? 'Join the global leaderboard and start saving score accomplishments.' 
                  : 'Welcome back runner! Prepare your skins for multiplayer dash.'}
              </p>
            </div>

            {/* Error banner */}
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -5 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-rose-950/50 border border-rose-800 p-3 rounded-xl text-xs text-rose-300 flex items-start gap-2 mb-4 leading-normal text-left"
              >
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <span>{error}</span>
              </motion.div>
            )}

            {/* Form */}
            <form onSubmit={handleAuth} className="space-y-4 text-left">
              {isSignUp && (
                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-slate-400 uppercase font-black tracking-wider block">Username (Max 16 chars)</label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value.slice(0, 16))}
                      placeholder="e.g. SpeedRunner"
                      className="w-full bg-black/40 border border-slate-700/85 focus:border-indigo-500 rounded-xl pl-9 pr-4 py-2.5 text-xs text-white outline-none transition"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[10px] font-mono text-slate-400 uppercase font-black tracking-wider block">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="email@domain.com"
                    className="w-full bg-black/40 border border-slate-700/85 focus:border-indigo-500 rounded-xl pl-9 pr-4 py-2.5 text-xs text-white outline-none transition"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-mono text-slate-400 uppercase font-black tracking-wider block">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full bg-black/40 border border-slate-700/85 focus:border-indigo-500 rounded-xl pl-9 pr-10 py-2.5 text-xs text-white outline-none transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {isSignUp && (
                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-slate-400 uppercase font-black tracking-wider block">Confirm Password</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full bg-black/40 border border-slate-700/85 focus:border-indigo-500 rounded-xl pl-9 pr-4 py-2.5 text-xs text-white outline-none transition"
                    />
                  </div>
                </div>
              )}

              {isSignUp && (
                <div className="space-y-1.5 pt-1">
                  <label className="text-[10px] font-mono text-slate-400 uppercase font-black tracking-wider block">Default Skin Preference</label>
                  <div className="flex gap-2">
                    {['ninja', 'cyber', 'robo', 'hacker', 'glitch'].map((skinId) => (
                      <button
                        key={skinId}
                        type="button"
                        onClick={() => setSelectedSkin(skinId)}
                        className={`flex-1 aspect-square rounded-xl border flex items-center justify-center transition text-base ${
                          selectedSkin === skinId 
                            ? 'border-indigo-500 bg-indigo-500/10' 
                            : 'border-slate-800 bg-slate-950/40 hover:border-slate-700'
                        }`}
                      >
                        {skinId === 'ninja' ? '🥷' : skinId === 'cyber' ? '👾' : skinId === 'robo' ? '🤖' : skinId === 'hacker' ? '⚡' : '🌀'}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-xs font-black uppercase tracking-[0.1em] rounded-xl text-white transition flex items-center justify-center gap-1.5 shadow-lg shadow-indigo-650/15"
              >
                {loading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                {isSignUp ? 'Create Account & Profile' : 'Authenticate Into Game'}
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-slate-800 text-center">
              <span className="text-xs text-slate-400">
                {isSignUp ? 'Already registered?' : 'Brand new to subway multi-run?'}
              </span>{' '}
              <button
                onClick={() => {
                  setIsSignUp(!isSignUp);
                  setError(null);
                }}
                className="text-xs font-bold text-indigo-400 hover:text-indigo-300 underline transition ml-1"
              >
                {isSignUp ? 'Sign In Here' : 'Create Account Now'}
              </button>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
