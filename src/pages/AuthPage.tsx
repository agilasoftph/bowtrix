import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function AuthPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { signIn, signUp } = useAuth();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    if (mode === 'login') {
      const { error } = await signIn(email, password);
      if (error) setError(error);
    } else {
      if (!username.trim()) { setError('Username is required'); setLoading(false); return; }
      if (username.length < 3) { setError('Username must be at least 3 characters'); setLoading(false); return; }
      const { error } = await signUp(email, password, username.toLowerCase().trim(), fullName);
      if (error) setError(error);
    }
    setLoading(false);
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-stone-950 flex">
      {/* Left panel */}
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden">
        <img
          src="https://images.pexels.com/photos/163219/archery-sport-competition-bow-163219.jpeg"
          alt="Archery"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-stone-950/80 via-stone-900/60 to-orange-900/40" />
        <div className="relative z-10 flex flex-col justify-between p-12 w-full">
          <div className="flex items-center gap-3">
            <img src="/20260509_172657_0000.png" alt="BowTrix" className="w-10 h-10 rounded-xl object-cover" />
            <span className="text-white text-2xl font-bold tracking-tight">BowTrix</span>
          </div>
          <div>
            <h2 className="text-white text-4xl font-bold leading-tight mb-4">
              Your Archery<br />Training Platform
            </h2>
            <p className="text-stone-300 text-lg leading-relaxed">
              Track training sessions, find ranges, join clubs, discover coaches, and compete in tournaments.
            </p>
            <div className="mt-8 flex gap-6">
              {[['10K+', 'Archers'], ['500+', 'Ranges'], ['200+', 'Clubs']].map(([n, l]) => (
                <div key={l}>
                  <div className="text-orange-400 text-2xl font-bold">{n}</div>
                  <div className="text-stone-400 text-sm">{l}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Right panel */}
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-md">
          <div className="flex items-center gap-3 mb-8 lg:hidden">
            <img src="/20260509_172657_0000.png" alt="BowTrix" className="w-9 h-9 rounded-xl object-cover" />
            <span className="text-gray-900 dark:text-white text-xl font-bold">BowTrix</span>
          </div>

          <div className="mb-8">
            <h1 className="text-gray-900 dark:text-white text-3xl font-bold mb-2">
              {mode === 'login' ? 'Welcome back' : 'Join BowTrix'}
            </h1>
            <p className="text-gray-500 dark:text-stone-400">
              {mode === 'login' ? "Sign in to your account to continue" : "Create your archer profile today"}
            </p>
          </div>

          <div className="flex bg-gray-100 dark:bg-stone-900 rounded-xl p-1 mb-6">
            {(['login', 'register'] as const).map((m) => (
              <button
                key={m}
                onClick={() => { setMode(m); setError(''); }}
                className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition-all ${
                  mode === m ? 'bg-orange-500 text-white' : 'text-gray-500 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white'
                }`}
              >
                {m === 'login' ? 'Sign In' : 'Create Account'}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-gray-700 dark:text-stone-300 text-sm font-medium mb-1.5">Full Name</label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={e => setFullName(e.target.value)}
                    placeholder="John Smith"
                    className="w-full bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-3 text-sm placeholder:text-gray-400 dark:placeholder:text-stone-500 focus:outline-none focus:border-orange-500 transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-gray-700 dark:text-stone-300 text-sm font-medium mb-1.5">Username <span className="text-orange-500">*</span></label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 dark:text-stone-500 text-sm">@</span>
                    <input
                      type="text"
                      value={username}
                      onChange={e => setUsername(e.target.value)}
                      placeholder="yourusername"
                      required
                      className="w-full bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl pl-8 pr-4 py-3 text-sm placeholder:text-gray-400 dark:placeholder:text-stone-500 focus:outline-none focus:border-orange-500 transition-colors"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-gray-700 dark:text-stone-300 text-sm font-medium mb-1.5">Email</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                className="w-full bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-3 text-sm placeholder:text-gray-400 dark:placeholder:text-stone-500 focus:outline-none focus:border-orange-500 transition-colors"
              />
            </div>

            <div>
              <label className="block text-gray-700 dark:text-stone-300 text-sm font-medium mb-1.5">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  minLength={6}
                  className="w-full bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 pr-12 py-3 text-sm placeholder:text-gray-400 dark:placeholder:text-stone-500 focus:outline-none focus:border-orange-500 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 dark:text-stone-500 hover:text-gray-700 dark:hover:text-stone-300 transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-red-600 dark:text-red-400 rounded-xl px-4 py-3 text-sm">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-orange-500 hover:bg-orange-400 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-xl py-3 text-sm transition-colors flex items-center justify-center gap-2"
            >
              {loading ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <img src="/20260509_172657_0000.png" alt="" className="w-4 h-4 rounded object-cover" />
                  {mode === 'login' ? 'Sign In' : 'Create Account'}
                </>
              )}
            </button>
          </form>

          <p className="text-gray-400 dark:text-stone-500 text-xs text-center mt-6">
            By continuing, you agree to BowTrix's Terms of Service and Privacy Policy
          </p>
        </div>
      </div>
    </div>
  );
}
