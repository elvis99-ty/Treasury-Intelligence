import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import API from '../api/axios';
import { Eye, EyeOff, User, Mail, Lock, Loader2, CheckCircle2 } from 'lucide-react';
import Logo from '../components/Logo';
import LoadingScreen from '../components/LoadingScreen';

const Register = () => {
  const [searchParams] = useSearchParams();
  const [step, setStep] = useState('auth');
  const [isLogin, setIsLogin] = useState(searchParams.get('mode') === 'login');

  useEffect(() => {
    const mode = searchParams.get('mode');
    if (mode === 'login') {
      setStep('auth');
      setIsLogin(true);
    } else if (mode === 'register') {
      setStep('auth');
      setIsLogin(false);
    }
  }, [searchParams]);

  const [showPassword, setShowPassword] = useState(false);
  const [formData, setFormData] = useState({ fullName: '', email: '', password: '', confirmPassword: '' });
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingAction, setLoadingAction] = useState(null);
  const [onboarded, setOnboarded] = useState(false);

  const otpRefs = useRef([]);
  const clearOtp = () => setOtp(['', '', '', '', '', '']);

  const [validations, setValidations] = useState({
    length: false,
    specialChar: false,
    uppercase: false,
    match: false,
  });

  useEffect(() => {
    const pass = formData.password;
    setValidations({
      length: pass.length >= 6,
      specialChar: /[!@#$%^&*(),.?":{}|<>]/.test(pass),
      uppercase: /[A-Z]/.test(pass),
      match: pass === formData.confirmPassword && pass.length > 0,
    });
  }, [formData.password, formData.confirmPassword]);

  const handleOtpChange = (value, index) => {
    if (isNaN(value)) return;
    const newOtp = [...otp];
    newOtp[index] = value.substring(value.length - 1);
    setOtp(newOtp);
    if (value && index < 5) otpRefs.current[index + 1].focus();
  };

  const handleAction = async (e) => {
    e.preventDefault();
    if (!isLogin && (!validations.length || !validations.specialChar || !validations.uppercase)) {
      setMessage('Password security requirements not met.');
      return;
    }
    setLoading(true);
    setMessage('');
    setLoadingAction({
      message: isLogin ? 'Signing In...' : 'Creating Your Workspace...',
      submessage: isLogin
        ? 'Verifying your credentials and loading your ledger...'
        : 'Setting up your isolated account and sending your verification code...',
    });

    const endpoint = isLogin ? 'login' : 'register';
    try {
      const res = await API.post(`/auth/${endpoint}`, formData);
      if (!isLogin) {
        setMessage('Account created! Preparing verification...');
        setTimeout(() => {
          clearOtp();
          setStep('otp');
          setLoading(false);
          setLoadingAction(null);
          setMessage(
            res.data?.message ||
              'Check your email inbox (and spam folder) for the 6-digit verification code.'
          );
        }, 1000);
      } else {
        localStorage.clear();
        localStorage.setItem('userInfo', JSON.stringify(res.data));
        setMessage('Signed in! Opening your workspace...');
        setTimeout(() => {
          window.location.href = res.data?.isOnboarded ? '/dashboard' : '/dashboard/setup';
        }, 1200);
      }
    } catch (err) {
      const serverMsg = err.response?.data?.message;
      if (serverMsg) {
        setMessage(serverMsg);
      } else if (err.code === 'ERR_NETWORK' || !err.response) {
        setMessage('Could not reach the server. It may be waking up — please wait 20 seconds and try again.');
      } else {
        setMessage('Action could not be completed. Please try again.');
      }
      setLoading(false);
      setLoadingAction(null);
    }
  };

  const verifyOtp = async (e) => {
    e.preventDefault();
    setLoading(true);
    setLoadingAction({
      message: 'Verifying Code...',
      submessage: 'Confirming your 6-digit email verification code...',
    });
    try {
      const { data } = await API.post(`/auth/verify-otp`, {
        email: formData.email,
        otp: otp.join(''),
      });

      setMessage('Account verified! Launching onboarding wizard...');

      setTimeout(() => {
        clearOtp();
        if (data?.token) {
          localStorage.clear();
          localStorage.setItem('userInfo', JSON.stringify(data));
          window.location.href = data.isOnboarded ? '/dashboard' : '/dashboard/setup';
        } else {
          setStep('auth');
          setIsLogin(true);
          setLoading(false);
          setLoadingAction(null);
          setMessage('Account verified! Please sign in to start onboarding.');
        }
      }, 1200);
    } catch (err) {
      setMessage(err.response?.data?.message || 'Invalid or expired code.');
      setLoading(false);
      setLoadingAction(null);
    }
  };

  // --- RECOVERY FUNCTIONS (COMBINED RESET PAGE) ---
  const handleForgotRequest = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');
    setLoadingAction({
      message: 'Sending Recovery Code...',
      submessage: 'Generating a 6-digit password reset code for your email...',
    });
    try {
      await API.post(`/auth/forgot-password`, { email: formData.email });
      setStep('reset');
      setMessage('Verification code sent to your email address.');
    } catch (err) {
      setMessage(err.response?.data?.message || 'Account not found for that email address.');
    } finally {
      setLoading(false);
      setLoadingAction(null);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!validations.length || !validations.specialChar || !validations.uppercase) {
      setMessage('Password rules must be met before resetting.');
      return;
    }
    if (otp.join('').length < 6) {
      setMessage('Please enter the 6-digit verification code.');
      return;
    }

    setLoading(true);
    setLoadingAction({
      message: 'Updating Password...',
      submessage: 'Securing your new password and refreshing account access...',
    });
    try {
      await API.post(`/auth/reset-password`, {
        email: formData.email,
        otp: otp.join(''),
        newPassword: formData.password,
      });
      setMessage('Password updated successfully. Redirecting to sign in...');
      setTimeout(() => {
        clearOtp();
        setStep('auth');
        setIsLogin(true);
        setLoading(false);
        setLoadingAction(null);
        setMessage('Password updated. Please sign in with your new password.');
      }, 1500);
    } catch (err) {
      setMessage(err.response?.data?.message || 'Invalid code or reset failed.');
      setLoading(false);
      setLoadingAction(null);
    }
  };

  if (loadingAction) {
    return (
      <LoadingScreen
        message={loadingAction.message}
        submessage={loadingAction.submessage}
        isDarkMode={false}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 sm:p-6 text-slate-900 font-sans">
      <div className="h-16 w-full" />
      <div className="w-full max-w-3xl bg-white border border-slate-200 rounded-3xl sm:rounded-[2rem] overflow-hidden flex flex-col md:flex-row shadow-xl shadow-slate-900/5 md:min-h-[520px]">
        {/* LEFT SIDE PANEL */}
        <div
          className={`hidden md:flex md:w-5/12 p-8 flex-col justify-between transition-all duration-500 border-r border-slate-200 text-white ${
            isLogin ? 'bg-slate-900' : 'bg-blue-600'
          }`}
        >
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <Logo size="md" variant="icon" />
              <h1 className="text-2xl font-black leading-none tracking-tighter uppercase text-white">
                TREASURY
                <br />
                INTELLIGENCE
              </h1>
            </div>
            <p className="text-slate-100/90 text-[13px] font-normal leading-relaxed">
              {step === 'forgot'
                ? 'Enter your registered email to receive a 6-digit password recovery code.'
                : step === 'reset'
                ? 'Enter the 6-digit verification code from your email and choose a new password.'
                : step === 'otp'
                ? 'Verify your email address with the 6-digit code to activate your private ledger.'
                : isLogin
                ? 'Sign in to access your double-entry ledger, bank reconciliation, and live financial statements.'
                : 'Create your free Treasury Intelligence workspace and start managing your finances on real accounting standards.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setStep('auth');
              setIsLogin(!isLogin);
              setMessage('');
              setOnboarded(false);
            }}
            className="text-[11px] font-bold uppercase tracking-wider border border-white/25 text-white px-6 py-2.5 rounded-xl hover:bg-white/10 transition-all active:scale-95"
            disabled={loading}
          >
            {isLogin ? 'Create Free Account' : 'Already have an account? Sign In'}
          </button>
        </div>

        {/* RIGHT SIDE CONTENT */}
        <div className="w-full md:w-7/12 p-5 sm:p-8 flex flex-col justify-center bg-white">
          <div className="max-w-[320px] mx-auto w-full">
            {/* Mobile Brand Header (< md) */}
            <div className="md:hidden mb-5 pb-4 border-b border-slate-100 flex justify-center">
              <Logo size="sm" variant="full" isDarkMode={false} />
            </div>
            {/* 1. AUTH SCREEN */}
            {step === 'auth' && (
              <>
                <h2 className="text-xl font-bold mb-1 tracking-tight text-slate-900">
                  {isLogin ? 'Sign In' : 'Create Account'}
                </h2>
                <p className="text-slate-500 text-xs mb-6 font-medium">
                  {isLogin ? 'Enter your credentials to continue' : 'Start with V1 Core free forever'}
                </p>

                {onboarded && isLogin && (
                  <div className="mb-6 p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-3 animate-in zoom-in-95 duration-500">
                    <CheckCircle2 className="text-emerald-600" size={20} />
                    <span className="text-emerald-700 text-[11px] font-bold leading-tight uppercase tracking-tight">
                      Onboarded successfully. Access allowed.
                    </span>
                  </div>
                )}

                <form onSubmit={handleAction} className="space-y-3">
                  {!isLogin && (
                    <div className="relative group">
                      <User
                        className="absolute left-3 top-3.5 text-slate-400 group-focus-within:text-blue-600 transition-colors"
                        size={16}
                      />
                      <input
                        type="text"
                        placeholder="Full Name"
                        className="w-full bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 pl-10 pr-4 py-3 rounded-xl text-sm focus:border-blue-600 focus:bg-white outline-none transition-all"
                        required
                        onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                      />
                    </div>
                  )}
                  <div className="relative group">
                    <Mail
                      className="absolute left-3 top-3.5 text-slate-400 group-focus-within:text-blue-600 transition-colors"
                      size={16}
                    />
                    <input
                      type="email"
                      placeholder="Email Address"
                      className="w-full bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 pl-10 pr-4 py-3 rounded-xl text-sm focus:border-blue-600 focus:bg-white outline-none transition-all"
                      required
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    />
                  </div>
                  <div className="relative group">
                    <Lock
                      className="absolute left-3 top-3.5 text-slate-400 group-focus-within:text-blue-600 transition-colors"
                      size={16}
                    />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Password"
                      className="w-full bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 pl-10 pr-10 py-3 rounded-xl text-sm focus:border-blue-600 focus:bg-white outline-none transition-all"
                      required
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-3.5 text-slate-400 hover:text-slate-700"
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  {isLogin && (
                    <button
                      type="button"
                      onClick={() => {
                        setStep('forgot');
                        setMessage('');
                      }}
                      className="text-[11px] font-medium text-slate-500 hover:text-blue-600 mt-1"
                    >
                      Forgot Password?
                    </button>
                  )}
                  {!isLogin && (
                    <div className="pt-2 space-y-1.5 px-1">
                      <ValidationItem label="At least 6 characters" isValid={validations.length} />
                      <ValidationItem label="Special character (@, #, $)" isValid={validations.specialChar} />
                      <ValidationItem label="Uppercase letter" isValid={validations.uppercase} />
                    </div>
                  )}
                  <button
                    disabled={loading}
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3.5 rounded-xl mt-4 transition-all text-xs tracking-wider uppercase flex items-center justify-center disabled:opacity-70"
                  >
                    {loading ? <Loader2 className="animate-spin" size={18} /> : isLogin ? 'Sign In' : 'Create Account'}
                  </button>

                  {/* Mobile Switch Toggle */}
                  <button
                    type="button"
                    onClick={() => {
                      setStep('auth');
                      setIsLogin(!isLogin);
                      setMessage('');
                    }}
                    className="md:hidden w-full text-center text-xs font-semibold text-slate-600 hover:text-blue-600 pt-2"
                  >
                    {isLogin ? "Don't have an account? Create Free Account" : 'Already have an account? Sign In'}
                  </button>
                </form>
              </>
            )}

            {/* 2. FORGOT PASSWORD (EMAIL INPUT ONLY) */}
            {step === 'forgot' && (
              <div className="animate-in slide-in-from-bottom-2 duration-500">
                <h2 className="text-xl font-bold mb-1 tracking-tight text-slate-900">Recover Access</h2>
                <p className="text-blue-600 text-[11px] mb-8 font-semibold uppercase tracking-wider">
                  Step 1: Verify Your Email
                </p>
                <form onSubmit={handleForgotRequest} className="space-y-4">
                  <div className="relative group">
                    <Mail className="absolute left-3 top-3.5 text-slate-400" size={16} />
                    <input
                      type="email"
                      placeholder="Registered Email"
                      className="w-full bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 pl-10 pr-4 py-3 rounded-xl text-sm focus:border-blue-600 focus:bg-white outline-none transition-all"
                      required
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    />
                  </div>
                  <button
                    disabled={loading}
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3.5 rounded-xl uppercase text-xs tracking-wider flex items-center justify-center transition-all"
                  >
                    {loading ? <Loader2 className="animate-spin" size={18} /> : 'Send Recovery Code'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep('auth')}
                    className="w-full text-[11px] text-slate-500 font-semibold uppercase tracking-wider hover:text-slate-900 mt-2"
                  >
                    Cancel
                  </button>
                </form>
              </div>
            )}

            {/* 3. RESET SCREEN (OTP + NEW PASS COMBINED) */}
            {step === 'reset' && (
              <div className="animate-in slide-in-from-right-4 duration-500">
                <h2 className="text-xl font-bold mb-1 tracking-tight text-slate-900">Set New Password</h2>
                <p className="text-emerald-600 text-[11px] mb-6 font-semibold uppercase tracking-wider">
                  Step 2: Code &amp; New Password
                </p>

                <div className="flex justify-between gap-2 mb-6">
                  {otp.map((data, index) => (
                    <input
                      key={index}
                      type="text"
                      maxLength="1"
                      ref={(el) => (otpRefs.current[index] = el)}
                      value={data}
                      onChange={(e) => handleOtpChange(e.target.value, index)}
                      className="w-10 h-12 bg-slate-50 border border-slate-200 text-center text-lg font-bold rounded-lg focus:border-blue-600 focus:bg-white outline-none text-slate-900 transition-all"
                    />
                  ))}
                </div>

                <form onSubmit={handleResetPassword} className="space-y-3">
                  <div className="relative group">
                    <Lock className="absolute left-3 top-3.5 text-slate-400" size={16} />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Set New Password"
                      className="w-full bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 pl-10 pr-10 py-3 rounded-xl text-sm focus:border-blue-600 focus:bg-white outline-none transition-all"
                      required
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    />
                  </div>

                  <div className="px-1 space-y-1.5">
                    <ValidationItem
                      label="Password Rules Met"
                      isValid={validations.length && validations.specialChar && validations.uppercase}
                    />
                  </div>

                  <button
                    disabled={loading}
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3.5 rounded-xl uppercase text-xs tracking-wider flex items-center justify-center mt-4 transition-all"
                  >
                    {loading ? <Loader2 className="animate-spin" size={18} /> : 'Update Password'}
                  </button>
                </form>
              </div>
            )}

            {/* 4. REGISTER OTP VERIFICATION */}
            {step === 'otp' && (
              <div className="animate-in fade-in slide-in-from-right-4 duration-500">
                <h2 className="text-xl font-bold mb-1 tracking-tight text-slate-900">Verify Account</h2>
                <p className="text-slate-500 text-[11px] mb-8 font-medium uppercase tracking-wider">
                  6-Digit Email Code Required
                </p>
                <div className="flex justify-between gap-2 mb-8">
                  {otp.map((data, index) => (
                    <input
                      key={index}
                      type="text"
                      maxLength="1"
                      ref={(el) => (otpRefs.current[index] = el)}
                      value={data}
                      onChange={(e) => handleOtpChange(e.target.value, index)}
                      className="w-10 h-12 bg-slate-50 border border-slate-200 text-center text-lg font-bold rounded-lg focus:border-blue-600 focus:bg-white outline-none text-slate-900"
                    />
                  ))}
                </div>
                <button
                  onClick={verifyOtp}
                  disabled={loading}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3.5 rounded-xl text-xs tracking-wider uppercase flex items-center justify-center transition-all"
                >
                  {loading ? <Loader2 className="animate-spin" size={18} /> : 'Verify & Activate'}
                </button>
              </div>
            )}

            {message && (
              <div className="mt-4 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-[11px] text-center font-medium">
                {message}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const ValidationItem = ({ label, isValid }) => (
  <div className="flex items-center gap-2">
    <div
      className={`w-1.5 h-1.5 rounded-full transition-all duration-300 ${
        isValid ? 'bg-emerald-600' : 'bg-slate-300'
      }`}
    />
    <span
      className={`text-[10px] tracking-tight transition-colors duration-300 ${
        isValid ? 'text-emerald-700 font-semibold' : 'text-slate-500'
      }`}
    >
      {label}
    </span>
  </div>
);

export default Register;
