import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';

function Signup() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const navigate = useNavigate();

  const handleSignup = (e) => {
    e.preventDefault();
    // Mock signup - navigate to chat
    navigate('/chat');
  };

  return (
    <div className="min-h-screen bg-black text-white flex items-center justify-center p-4 font-sans">
      <div className="w-full max-w-md bg-zinc-950 p-8 rounded-2xl border border-zinc-800 shadow-2xl backdrop-blur-sm relative overflow-hidden">
        {/* Subtle background glow effect */}
        <div className="absolute top-[-50px] right-[-50px] w-40 h-40 bg-indigo-500 rounded-full blur-[100px] opacity-20"></div>
        <div className="absolute bottom-[-50px] left-[-50px] w-40 h-40 bg-purple-500 rounded-full blur-[100px] opacity-20"></div>

        <div className="relative z-10">
          <h2 className="text-3xl font-bold text-center mb-2 bg-gradient-to-r from-white to-zinc-400 bg-clip-text text-transparent">
            Create an Account
          </h2>
          <p className="text-zinc-400 text-center mb-8 text-sm">
            Join Local AI today
          </p>

          <form className="space-y-5" onSubmit={handleSignup}>
            <div className="space-y-2">
              <label className="text-sm font-medium text-zinc-300 block">
                Full Name
              </label>
              <input 
                type="text" 
                className="w-full bg-zinc-900/50 border border-zinc-800 text-white rounded-lg px-4 py-3 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all duration-200 placeholder:text-zinc-600"
                placeholder="John Doe" 
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            
            <div className="space-y-2">
              <label className="text-sm font-medium text-zinc-300 block">
                Email Address
              </label>
              <input 
                type="email" 
                className="w-full bg-zinc-900/50 border border-zinc-800 text-white rounded-lg px-4 py-3 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all duration-200 placeholder:text-zinc-600"
                placeholder="you@example.com" 
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            
            <div className="space-y-2">
              <label className="text-sm font-medium text-zinc-300 block">
                Password
              </label>
              <input 
                type="password" 
                className="w-full bg-zinc-900/50 border border-zinc-800 text-white rounded-lg px-4 py-3 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all duration-200 placeholder:text-zinc-600"
                placeholder="••••••••" 
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            
            <button 
              type="submit" 
              className="w-full mt-2 bg-white text-black font-semibold rounded-lg px-4 py-3 hover:bg-zinc-200 focus:ring-4 focus:ring-white/20 transition-all duration-200 active:scale-[0.98] shadow-[0_0_20px_rgba(255,255,255,0.1)] hover:shadow-[0_0_25px_rgba(255,255,255,0.2)]"
            >
              Sign Up
            </button>
          </form>
          
          <p className="text-center text-sm text-zinc-500 mt-8">
            Already have an account?{' '}
            <Link to="/" className="text-white hover:text-indigo-400 font-medium transition-colors">
              Log in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default Signup;
