import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Users, Phone, ArrowRight, ArrowLeft, Loader2 } from 'lucide-react';
import { AuthUser } from '../types';
import { authApi } from '../api/authApi';
import { PasswordInput } from '../components/PasswordInput';

interface TeamLoginPageProps {
  onLogin: (user: AuthUser) => void;
}

export const TeamLoginPage: React.FC<TeamLoginPageProps> = ({ onLogin }) => {
  const navigate = useNavigate();
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await authApi.login('team', mobile, password);
      onLogin(user);
      navigate('/team');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 flex flex-col justify-center items-center p-4 sm:p-6 lg:p-8">
      {/* Back to Portal Hub */}
      <div className="w-full max-w-md mb-4 flex justify-between items-center text-xs">
        <Link to="/" className="inline-flex items-center space-x-1 text-slate-400 hover:text-white transition">
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>← Back to Portal Gateway</span>
        </Link>
        <span className="text-purple-400 font-bold bg-purple-950/80 px-2.5 py-1 rounded-full border border-purple-800">
          Team URL: /team/login
        </span>
      </div>

      <div className="w-full max-w-md bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-8 backdrop-blur-2xl shadow-2xl space-y-6">
        <div className="text-center">
          <div className="inline-flex p-3 bg-purple-600/20 border border-purple-500/30 rounded-2xl mb-3">
            <Users className="w-7 h-7 text-purple-400" />
          </div>
          <h1 className="text-2xl font-black text-white tracking-tight">Social Media Team Login</h1>
          <p className="text-xs text-slate-400 mt-1">Designers, editors & managers workspace</p>
        </div>

        {error && (
          <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-400 text-xs font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block font-bold text-slate-300 mb-1.5">Registered Mobile Number</label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
              <input
                type="tel"
                inputMode="numeric"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                required
                autoComplete="username"
                placeholder="10-digit mobile number"
                className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white text-sm focus:ring-2 focus:ring-purple-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-300 mb-1.5">Password</label>
            <PasswordInput value={password} onChange={setPassword} ringClass="focus:ring-purple-500" />
            <p className="text-[10px] text-slate-500 mt-1">Forgot password? Ask your admin to reset it.</p>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-purple-600 hover:bg-purple-500 disabled:opacity-60 text-white font-bold rounded-xl shadow-lg shadow-purple-600/30 transition flex items-center justify-center space-x-2 cursor-pointer text-sm"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Login to Team Workspace</span>}
            {!loading && <ArrowRight className="w-4 h-4" />}
          </button>
        </form>
      </div>
    </div>
  );
};
