import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Eye, EyeOff, GraduationCap, Lock, Mail, LogIn, HelpCircle } from 'lucide-react';
import { getDashboardPathForRole, useRole } from '@/context/RoleContext';
import { api, extractErrorMessage } from '@/services/api';
import { useToast } from '@/components/shared/Toast';
import { Button, Input, Label, Modal } from '@/components/ui/Primitives';
import { DashboardContent } from '@/types';

export function LoginPage() {
  const { login } = useRole();
  const navigate = useNavigate();
  const { notify } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotResponse, setForgotResponse] = useState<string | null>(null);
  const [forgotLoading, setForgotLoading] = useState(false);

  const brandingQuery = useQuery({
    queryKey: ['public-branding'],
    queryFn: async () => (await api.get('/public/branding')).data.data as DashboardContent,
    retry: 1,
  });

  const branding = brandingQuery.data;
  const heroImage = branding?.heroImageUrl || '/images/campus-hero.jpg';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!email.trim() || !password) {
      setErrorMsg('Please enter both your registered email address and password.');
      return;
    }
    setSubmitting(true);
    try {
      const persona = await login(email.trim(), password);
      notify(`Welcome back, ${persona.displayName}!`, 'success');
      navigate(getDashboardPathForRole(persona.role), { replace: true });
    } catch (err) {
      setErrorMsg(extractErrorMessage(err, 'Invalid email address or password.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotLoading(true);
    setForgotResponse(null);
    try {
      const res = await api.post('/auth/forgot-password', { email: forgotEmail.trim() });
      const msg = res.data?.message;
      setForgotResponse(typeof msg === 'string' && msg.trim() ? msg : 'Password reset instructions have been sent. Contact your Campus Administrator if you need immediate access.');
    } catch (err) {
      setForgotResponse(extractErrorMessage(err));
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-slate-50 lg:grid-cols-2">
      {/* Left: Campus Branding & Photograph */}
      <div className="relative hidden overflow-hidden bg-navy-950 lg:flex lg:flex-col lg:justify-between">
        <img
          src={heroImage}
          alt="Campus360"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-navy-950 via-navy-950/55 to-navy-950/70" />

        <div className="relative z-10 p-10">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-navy-900 shadow-lg">
              <GraduationCap className="h-6 w-6" />
            </div>
            <div>
              <p className="text-2xl font-extrabold tracking-tight text-white">
                Campus<span className="text-sky-400">360</span>
              </p>
              <p className="text-xs text-slate-300">
                {branding?.campusName || 'Campus360 Institute of Technology'}
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10 p-10 text-white">
          <span className="inline-block rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-semibold backdrop-blur-sm">
            Unified Smart Campus Portal
          </span>
          <h1 className="mt-4 text-4xl font-extrabold leading-tight tracking-tight">
            {branding?.tagline || 'Everything on Campus, Connected in One Place.'}
          </h1>
          <p className="mt-3 max-w-md text-sm text-slate-200/90">
            Sign in with your college-issued credentials. Your role dashboard—Student, Teacher, Admin, Warden, or Security Guard—is assigned automatically from your account.
          </p>
        </div>
      </div>

      {/* Right: Login Form */}
      <div className="flex flex-col items-center justify-center p-6 sm:p-10">
        {/* Mobile Branding Banner */}
        <div className="mb-6 flex w-full max-w-md items-center gap-3 lg:hidden">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-white">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xl font-extrabold text-navy-900">
              Campus<span className="text-sky-600">360</span>
            </p>
            <p className="text-xs text-slate-500">Everything on Campus, Connected in One Place.</p>
          </div>
        </div>

        <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-elevated">
          {/* Small campus photo strip on mobile */}
          <img
            src={heroImage}
            alt="Campus"
            className="h-28 w-full object-cover lg:hidden"
          />

          <div className="p-7 sm:p-8">
            <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
              Sign in to Campus360
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Enter your registered email address and password.
            </p>

            {errorMsg && (
              <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <Label htmlFor="login-email">Email Address</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your college email address"
                    className="pl-9"
                    required
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <Label htmlFor="login-password" className="mb-0">Password</Label>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotOpen(true);
                      setForgotResponse(null);
                      setForgotEmail(email);
                    }}
                    className="text-xs font-semibold text-navy-700 hover:underline"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="pl-9 pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <Button type="submit" size="lg" className="w-full py-2.5" disabled={submitting}>
                <LogIn className="h-4 w-4" />
                {submitting ? 'Signing in...' : 'Login'}
              </Button>
            </form>

            <div className="mt-6 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-[11px] leading-relaxed text-slate-600">
              <p className="font-bold text-slate-800">College-Issued Accounts Only</p>
              <p className="mt-0.5">
                Public signup is disabled. Your dashboard role is determined strictly by your registered account in the database.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Forgot Password Modal */}
      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Forgot Password"
        subtitle="Password resets are managed securely by the Campus Administrator."
      >
        <form onSubmit={handleForgotSubmit} className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900">
            <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
            <p>
              Enter your registered email to see instructions. For security, existing plaintext passwords are never stored or sent via email.
            </p>
          </div>
          <div>
            <Label htmlFor="forgot-email">Registered Email Address</Label>
            <Input
              id="forgot-email"
              type="email"
              value={forgotEmail}
              onChange={(e) => setForgotEmail(e.target.value)}
              placeholder="Enter your college email address"
              required
            />
          </div>
          {forgotResponse && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
              {forgotResponse}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setForgotOpen(false)}>
              Close
            </Button>
            <Button type="submit" disabled={forgotLoading}>
              {forgotLoading ? 'Submitting...' : 'Submit Request'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
