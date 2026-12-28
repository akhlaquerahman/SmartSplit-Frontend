import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import useAuthStore from '../store/useAuthStore';
import {
  Mail,
  Lock,
  Loader2,
  ArrowRight,
  Sun,
  Moon,
  Eye,
  EyeOff,
  FileSearch,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { GoogleLogin } from '@react-oauth/google';
import { useTheme } from '../context/ThemeContext';
import api from '../utils/api';

// Validation Schemas
const passwordSchema = z.object({
  email: z.string()
    .min(1, 'Email is required.')
    .email('Please enter a valid email address.')
    .max(100, 'Maximum 100 characters allowed.'),
  password: z.string()
    .min(6, 'Password must contain at least 6 characters.')
    .max(72, 'Maximum 72 characters allowed.')
});

const requestOtpSchema = z.object({
  email: z.string()
    .min(1, 'Email is required.')
    .email('Please enter a valid email address.')
    .max(100, 'Maximum 100 characters allowed.')
});

const Login = () => {
  const [loginMethod, setLoginMethod] = useState('password'); // 'password' | 'otp'
  const [otpStep, setOtpStep] = useState('request'); // 'request' | 'verify'
  const [otpValue, setOtpValue] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);
  const [resendAttempts, setResendAttempts] = useState(0);

  // Public 6-digit Report ID quick lookup
  const [reportQuery, setReportQuery] = useState('');
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState('');

  const { login, googleLogin, sendLoginOTP, verifyLoginOTP, setError, loading, error, clearError } = useAuthStore();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();

  const currentSchema = loginMethod === 'password' ? passwordSchema : requestOtpSchema;

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isValid },
    getValues
  } = useForm({
    resolver: zodResolver(currentSchema),
    mode: 'onChange',
    defaultValues: {
      email: '',
      password: ''
    }
  });

  const emailValue = watch('email');
  const passwordValue = watch('password');

  useEffect(() => {
    let interval;
    if (resendTimer > 0) {
      interval = setInterval(() => setResendTimer((prev) => prev - 1), 1000);
    }
    return () => clearInterval(interval);
  }, [resendTimer]);

  const handlePasswordLogin = async (data) => {
    const result = await login(data.email, data.password);
    if (result === true) {
      navigate('/dashboard');
    } else if (result && result.requiresVerification) {
      navigate('/verify-email', { state: { email: result.email } });
    }
  };

  const handleRequestOTP = async (data) => {
    if (resendAttempts >= 3) {
      setError('Maximum OTP request attempts reached. Please try again later.');
      return;
    }
    const success = await sendLoginOTP(data.email);
    if (success) {
      setOtpStep('verify');
      setResendTimer(60);
      setResendAttempts((prev) => prev + 1);
    }
  };

  const handleVerifyOTP = async (e) => {
    e.preventDefault();
    if (otpValue.length !== 6) {
      setError('Please enter a valid 6-digit OTP.');
      return;
    }
    const success = await verifyLoginOTP(getValues('email'), otpValue);
    if (success) {
      navigate('/dashboard');
    }
  };

  const handleGoogleSuccess = async (credentialResponse) => {
    const idToken = credentialResponse?.credential;
    if (!idToken) {
      setError('Google login failed: no credential returned by Google');
      return;
    }
    const success = await googleLogin(idToken);
    if (success) navigate('/dashboard');
  };

  const switchMethod = (method) => {
    clearError();
    setLoginMethod(method);
    setOtpStep('request');
    setOtpValue('');
  };

  const handleQuickReportLookup = async (e) => {
    e.preventDefault();
    const code = reportQuery.trim().replace(/^#/, '').replace(/\s+/g, '').toUpperCase();
    if (!code || code.length < 4) {
      setReportError('Enter a valid 6-digit Report ID.');
      return;
    }
    setReportLoading(true);
    setReportError('');
    try {
      const res = await api.get(`/groups/search-report/${encodeURIComponent(code)}`);
      const targetId = res.data?.reportId || code;
      navigate(`/report/${encodeURIComponent(targetId)}`);
    } catch (err) {
      setReportError(err.response?.data?.message || `No report found for ID "${code}".`);
    } finally {
      setReportLoading(false);
    }
  };

  return (
    <div
      className={`min-h-screen lg:h-screen lg:overflow-hidden w-full grid grid-cols-1 lg:grid-cols-12 transition-colors duration-300 ${
        theme === 'dark'
          ? 'bg-[#0f1115] lg:bg-[#0b0d11] text-slate-200 lg:text-slate-100'
          : 'bg-[#f7f9fc] lg:bg-white text-slate-900'
      }`}
    >
      {/* ================================================================= */}
      {/* LEFT SIMPLE ILLUSTRATION PANEL (Laptop / Desktop Split View Only) */}
      {/* ================================================================= */}
      <aside className="hidden lg:flex lg:col-span-6 h-full min-h-0 relative overflow-hidden bg-[#0f8ed5] text-white flex-col justify-between p-5 [@media(min-height:760px)]:p-8">
        {/* Top Minimal Brand */}
        <div className="relative z-10 flex items-center gap-2.5 shrink-0">
          <div className="w-9 h-9 rounded-full bg-white p-1 shadow-sm flex items-center justify-center shrink-0">
            <img src="/logo.png" alt="SmartSplit" className="w-full h-full object-contain" />
          </div>
          <span className="text-[17px] font-bold tracking-tight text-white">SmartSplit</span>
        </div>

        {/* Center Clean Flat Illustration — auto-scales cleanly to any screen height */}
        <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center py-2 overflow-hidden">
          <img
            src="/login-illustration.jpg"
            alt="SmartSplit Secure Login Illustration"
            className="max-h-full max-w-[460px] w-full h-auto object-contain select-none pointer-events-none"
          />
        </div>

        {/* Bottom Compact Shared Report Lookup */}
        <div className="relative z-10 max-w-md w-full mx-auto shrink-0">
          <div className="p-2.5 [@media(min-height:760px)]:p-3 rounded-2xl bg-white/15 border border-white/25 backdrop-blur-sm">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
                <FileSearch size={12} />
                Find Report by ID
              </span>
              <span className="text-[10px] font-medium text-white/80">No login needed</span>
            </div>
            <form onSubmit={handleQuickReportLookup} className="flex items-center gap-2">
              <div className="relative flex-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-white/75">#</span>
                <input
                  type="text"
                  value={reportQuery}
                  onChange={(e) => {
                    setReportQuery(e.target.value);
                    if (reportError) setReportError('');
                  }}
                  placeholder="Enter 6-digit Report ID"
                  className="w-full h-8 [@media(min-height:760px)]:h-9 pl-7 pr-3 rounded-xl bg-white/15 border border-white/30 text-xs font-bold text-white placeholder:text-white/70 outline-none focus:bg-white/25 focus:border-white transition-all"
                />
              </div>
              <button
                type="submit"
                disabled={reportLoading}
                className="h-8 [@media(min-height:760px)]:h-9 px-3.5 rounded-xl bg-white hover:bg-sky-50 text-[#0f8ed5] text-xs font-black inline-flex items-center gap-1 transition-all cursor-pointer shrink-0 disabled:opacity-60 shadow-xs"
              >
                {reportLoading ? <Loader2 size={13} className="animate-spin" /> : <>View <ArrowRight size={12} /></>}
              </button>
            </form>
            {reportError && (
              <p className="text-[11px] font-semibold text-white bg-rose-500/80 rounded-lg px-2.5 py-1 mt-1.5 flex items-center gap-1">
                <AlertCircle size={12} className="shrink-0" />
                <span className="truncate">{reportError}</span>
              </p>
            )}
          </div>
        </div>
      </aside>

      {/* ================================================================= */}
      {/* RIGHT AUTH PANEL — IDENTICAL SIMPLE LOGIN ON MOBILE & DESKTOP     */}
      {/* ================================================================= */}
      <main className="lg:col-span-6 h-full min-h-0 overflow-y-auto relative flex flex-col items-center p-4 lg:py-3 lg:px-6">
        {/* Soft background orbs for mobile view (original login style) */}
        <div className="lg:hidden absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full bg-primary-500/10 blur-[120px]" />
          <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] rounded-full bg-blue-500/10 blur-[120px]" />
        </div>

        {/* Theme Toggle */}
        <div className="absolute top-4 right-4 [@media(min-height:760px)]:top-6 [@media(min-height:760px)]:right-6 z-20">
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 [@media(min-height:760px)]:p-2.5 rounded-full hover:bg-slate-200 dark:hover:bg-slate-800 bg-white dark:bg-slate-900 shadow-sm border border-slate-200 dark:border-slate-800 transition-colors cursor-pointer"
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            aria-label="Toggle color theme"
          >
            {theme === 'dark' ? <Sun size={18} className="text-slate-200" /> : <Moon size={18} className="text-slate-600" />}
          </button>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.23, 1, 0.32, 1] }}
          className="w-full max-w-[410px] bg-white dark:bg-[#16181d] p-6 sm:p-8 lg:p-5 [@media(min-height:760px)]:p-7 rounded-[24px] shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.2)] border border-slate-100 dark:border-slate-800/60 relative z-10 my-auto"
        >
          {/* Header — Same Simple Login on Mobile & Desktop */}
          <div className="text-center mb-6 lg:mb-3 [@media(min-height:760px)]:mb-5">
            <div className="flex justify-center mb-4 lg:mb-1.5 [@media(min-height:760px)]:mb-3">
              <img src="/logo.png" alt="SmartSplit Logo" className="h-14 sm:h-16 lg:h-11 [@media(min-height:760px)]:h-14 w-auto object-contain" />
            </div>
            <h1 className="text-xl sm:text-2xl lg:text-[22px] [@media(min-height:760px)]:text-2xl font-bold text-slate-900 dark:text-white leading-tight mb-0.5 tracking-tight">Login</h1>
            <p className="text-xs sm:text-sm lg:text-xs [@media(min-height:760px)]:text-sm text-slate-500 dark:text-slate-400">Choose login method</p>
          </div>

          {/* Segmented Method Switcher */}
          <div className="flex p-1 bg-slate-100 dark:bg-slate-800/50 rounded-xl mb-6 lg:mb-3 [@media(min-height:760px)]:mb-5 relative">
            <button
              type="button"
              onClick={() => switchMethod('password')}
              className={`flex-1 py-2 lg:py-1.5 [@media(min-height:760px)]:py-2 text-sm font-medium rounded-lg transition-all duration-300 z-10 cursor-pointer ${
                loginMethod === 'password'
                  ? 'text-slate-900 dark:text-white'
                  : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
            >
              Password
            </button>
            <button
              type="button"
              onClick={() => switchMethod('otp')}
              className={`flex-1 py-2 lg:py-1.5 [@media(min-height:760px)]:py-2 text-sm font-medium rounded-lg transition-all duration-300 z-10 cursor-pointer ${
                loginMethod === 'otp'
                  ? 'text-slate-900 dark:text-white'
                  : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
            >
              OTP
            </button>
            <div
              className="absolute top-1 bottom-1 w-[calc(50%-4px)] bg-white dark:bg-slate-700 rounded-lg shadow-sm transition-transform duration-300 ease-out z-0 border border-slate-200/50 dark:border-slate-600/50"
              style={{ transform: loginMethod === 'password' ? 'translateX(0)' : 'translateX(100%)' }}
            />
          </div>

          {/* Error Banner */}
          {error && (
            <motion.div
              role="alert"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 p-3 rounded-xl mb-3 text-xs flex justify-between items-center border border-red-100 dark:border-red-900/30"
            >
              <span>{error}</span>
              <button type="button" onClick={clearError} className="text-red-800 dark:text-red-300 hover:opacity-70 ml-3 cursor-pointer">×</button>
            </motion.div>
          )}

          {/* Forms */}
          <AnimatePresence mode="wait">
            {loginMethod === 'password' || (loginMethod === 'otp' && otpStep === 'request') ? (
              <motion.form
                key={`primary-form-${loginMethod}`}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                transition={{ duration: 0.2 }}
                onSubmit={handleSubmit(loginMethod === 'password' ? handlePasswordLogin : handleRequestOTP)}
                className="space-y-4 sm:space-y-5 lg:space-y-2.5 [@media(min-height:760px)]:space-y-4"
              >
                <div>
                  <div className="flex justify-between mb-1.5 lg:mb-1 [@media(min-height:760px)]:mb-1.5">
                    <label className="text-sm lg:text-[13px] [@media(min-height:760px)]:text-sm font-medium text-slate-700 dark:text-slate-300">
                      Email Address<span className="text-red-500 ml-1">*</span>
                    </label>
                    <span className="text-[10px] text-slate-400">{emailValue?.length || 0} / 100</span>
                  </div>
                  <div className="relative group">
                    <Mail
                      className={`absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors ${
                        errors.email ? 'text-red-400' : 'text-slate-400 group-focus-within:text-primary-500'
                      }`}
                      size={17}
                    />
                    <input
                      type="email"
                      autoComplete="email"
                      {...register('email')}
                      className={`w-full pl-10 pr-4 py-3 lg:py-2 [@media(min-height:760px)]:py-3 bg-white dark:bg-[#0f1115] border ${
                        errors.email
                          ? 'border-red-300 dark:border-red-500/50 focus:ring-red-500/20'
                          : 'border-slate-200 dark:border-slate-700/80 focus:border-primary-500 focus:ring-primary-500/20'
                      } rounded-xl focus:ring-4 transition-all outline-none text-sm`}
                      placeholder="name@example.com"
                    />
                  </div>
                  {errors.email && (
                    <p className="text-red-500 text-xs mt-1">{errors.email.message}</p>
                  )}
                </div>

                {loginMethod === 'password' && (
                  <div>
                    <div className="flex justify-between items-center mb-1.5 lg:mb-1 [@media(min-height:760px)]:mb-1.5">
                      <label className="text-sm lg:text-[13px] [@media(min-height:760px)]:text-sm font-medium text-slate-700 dark:text-slate-300">
                        Password<span className="text-red-500 ml-1">*</span>
                      </label>
                      <span className="text-[10px] text-slate-400">{passwordValue?.length || 0} / 72</span>
                    </div>
                    <div className="relative group">
                      <Lock
                        className={`absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors ${
                          errors.password ? 'text-red-400' : 'text-slate-400 group-focus-within:text-primary-500'
                        }`}
                        size={17}
                      />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        {...register('password')}
                        className={`w-full pl-10 pr-11 py-3 lg:py-2 [@media(min-height:760px)]:py-3 bg-white dark:bg-[#0f1115] border ${
                          errors.password
                            ? 'border-red-300 dark:border-red-500/50 focus:ring-red-500/20'
                            : 'border-slate-200 dark:border-slate-700/80 focus:border-primary-500 focus:ring-primary-500/20'
                        } rounded-xl focus:ring-4 transition-all outline-none text-sm`}
                        placeholder="••••••••"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                    </div>
                    {errors.password && (
                      <p className="text-red-500 text-xs mt-1">{errors.password.message}</p>
                    )}

                    <div className="flex justify-between items-center mt-3 lg:mt-2 [@media(min-height:760px)]:mt-3">
                      <label className="flex items-center gap-2 cursor-pointer group">
                        <input
                          type="checkbox"
                          className="w-4 h-4 rounded text-primary-600 focus:ring-primary-500 border-slate-300 dark:border-slate-700 dark:bg-[#0f1115]"
                        />
                        <span className="text-xs text-slate-600 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-slate-200 transition-colors">
                          Remember me
                        </span>
                      </label>
                      <Link
                        to="/forgot-password"
                        className="text-xs text-primary-600 dark:text-primary-400 hover:text-primary-700 dark:hover:text-primary-300 font-medium transition-colors"
                      >
                        Forgot Password?
                      </Link>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!isValid || loading}
                  className={`w-full py-3.5 lg:py-2.5 [@media(min-height:760px)]:py-3 rounded-xl flex items-center justify-center gap-2 font-medium text-sm transition-all duration-300 cursor-pointer ${
                    !isValid || loading
                      ? 'bg-primary-100 dark:bg-primary-900/30 text-primary-400 dark:text-primary-700 cursor-not-allowed'
                      : 'bg-primary-600 hover:bg-primary-700 text-white shadow-lg shadow-primary-500/25 active:scale-[0.98]'
                  }`}
                >
                  {loading ? <Loader2 className="animate-spin" size={18} /> : (
                    <>
                      <span>{loginMethod === 'password' ? 'Sign In' : 'Send OTP'}</span>
                      <ArrowRight size={16} />
                    </>
                  )}
                </button>
              </motion.form>
            ) : (
              <motion.form
                key="otp-form"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.2 }}
                onSubmit={handleVerifyOTP}
                className="space-y-4 sm:space-y-5"
              >
                <div className="text-center mb-4">
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    We sent a 6-digit code to <br />
                    <span className="font-medium text-slate-900 dark:text-white">{emailValue}</span>
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5 text-center">
                    Enter OTP<span className="text-red-500 ml-1">*</span>
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpValue}
                    onChange={(e) => setOtpValue(e.target.value.replace(/\D/g, ''))}
                    className="w-full text-center tracking-[0.5em] text-2xl font-semibold py-3 bg-white dark:bg-[#0f1115] border border-slate-200 dark:border-slate-700/80 rounded-xl focus:border-primary-500 focus:ring-4 focus:ring-primary-500/20 transition-all outline-none"
                    placeholder="------"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={otpValue.length !== 6 || loading}
                  className={`w-full py-3.5 rounded-xl flex items-center justify-center gap-2 font-medium text-sm transition-all duration-300 cursor-pointer ${
                    otpValue.length !== 6 || loading
                      ? 'bg-primary-100 dark:bg-primary-900/30 text-primary-400 dark:text-primary-700 cursor-not-allowed'
                      : 'bg-primary-600 hover:bg-primary-700 text-white shadow-lg shadow-primary-500/25 active:scale-[0.98]'
                  }`}
                >
                  {loading ? <Loader2 className="animate-spin" size={18} /> : 'Verify & Login'}
                </button>

                <div className="text-center mt-4">
                  <button
                    type="button"
                    disabled={resendTimer > 0 || loading || resendAttempts >= 3}
                    onClick={handleSubmit(handleRequestOTP)}
                    className={`text-xs font-medium ${
                      resendTimer > 0 || resendAttempts >= 3
                        ? 'text-slate-400 cursor-not-allowed'
                        : 'text-primary-600 hover:text-primary-700 dark:text-primary-400 dark:hover:text-primary-300 transition-colors cursor-pointer'
                    }`}
                  >
                    {resendAttempts >= 3 ? 'Max attempts reached' : resendTimer > 0 ? `Resend code in ${resendTimer}s` : 'Resend Code'}
                  </button>
                </div>

                <div className="text-center mt-2">
                  <button
                    type="button"
                    onClick={() => setOtpStep('request')}
                    className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors cursor-pointer"
                  >
                    Change Email
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>

          {/* Divider */}
          <div className="my-6 lg:my-2.5 [@media(min-height:760px)]:my-4 flex items-center gap-4">
            <div className="h-px bg-slate-200 dark:bg-slate-800 flex-1" />
            <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">OR</span>
            <div className="h-px bg-slate-200 dark:bg-slate-800 flex-1" />
          </div>

          {/* Google SSO */}
          <div className="flex justify-center">
            <GoogleLogin
              onSuccess={handleGoogleSuccess}
              onError={() => setError('Google login failed')}
              theme={theme === 'dark' ? 'filled_black' : 'outline'}
              shape="rectangular"
              size="large"
              width={300}
              text="continue_with"
              use_fedcm_for_prompt={true}
            />
          </div>

          {/* Register Link */}
          <p className="text-center mt-6 lg:mt-3 [@media(min-height:760px)]:mt-5 text-slate-600 dark:text-slate-400 text-sm lg:text-[13px] [@media(min-height:760px)]:text-sm">
            Don&apos;t have an account?{' '}
            <Link
              to="/register"
              className="text-primary-600 dark:text-primary-400 font-medium hover:text-primary-700 dark:hover:text-primary-300 transition-colors"
            >
              Create Account
            </Link>
          </p>

          {/* Mobile Quick Report ID Lookup */}
          <div className="lg:hidden mt-6 pt-5 border-t border-slate-100 dark:border-slate-800/80">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <FileSearch size={13} className="text-primary-600 dark:text-primary-400" />
                Find Report by ID
              </span>
              <span className="text-[10px] font-medium text-slate-400">No login needed</span>
            </div>
            <form onSubmit={handleQuickReportLookup} className="flex items-center gap-2">
              <div className="relative flex-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">#</span>
                <input
                  type="text"
                  value={reportQuery}
                  onChange={(e) => {
                    setReportQuery(e.target.value);
                    if (reportError) setReportError('');
                  }}
                  placeholder="e.g. 482910"
                  className="w-full h-10 pl-7 pr-3 rounded-xl bg-slate-50 dark:bg-[#0f1115] border border-slate-200 dark:border-slate-700/80 text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-primary-500 transition-colors"
                />
              </div>
              <button
                type="submit"
                disabled={reportLoading}
                className="h-10 px-4 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 shrink-0 transition-colors"
              >
                {reportLoading ? <Loader2 size={13} className="animate-spin" /> : <>View <ArrowRight size={12} /></>}
              </button>
            </form>
            {reportError && (
              <p className="text-[11px] font-medium text-red-500 mt-1.5 flex items-center gap-1">
                <AlertCircle size={12} className="shrink-0" />
                <span>{reportError}</span>
              </p>
            )}
          </div>
        </motion.div>
      </main>
    </div>
  );
};

export default Login;
