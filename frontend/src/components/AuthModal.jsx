import React, { useState } from 'react';
import { authAPI, setAuthSession } from '../services/api';
import { GraduationCap, Mail, Lock, User, ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react';

export default function AuthModal({ onLoginSuccess }) {
  const [isRegister, setIsRegister] = useState(false);
  const [passwordResetStep, setPasswordResetStep] = useState('');
  const [formData, setFormData] = useState({ name: '', email: '', password: '' });
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);

    try {
      if (isRegister) {
        if (!formData.name.trim()) throw new Error('Please enter your full name.');
        if (!formData.email.trim()) throw new Error('Please enter your email.');
        if (formData.password.length < 6) throw new Error('Password must be at least 6 characters.');

        const res = await authAPI.register(formData);
        setAuthSession(res.token, res.user);
        setSuccessMsg('Account created successfully! Logging you in...');
        setTimeout(() => {
          onLoginSuccess(res.user);
        }, 800);
      } else {
        if (!formData.email.trim() || !formData.password) {
          throw new Error('Please enter your email and password.');
        }

        const res = await authAPI.login({
          email: formData.email,
          password: formData.password
        });
        setAuthSession(res.token, res.user);
        setSuccessMsg('Logged in successfully!');
        setTimeout(() => {
          onLoginSuccess(res.user);
        }, 500);
      }
    } catch (err) {
      setError(err.message || 'Authentication failed. Please verify MySQL backend connection.');
    } finally {
      setLoading(false);
    }
  };

  const sendResetCode = async () => {
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      const res = await authAPI.requestPasswordReset({ email: resetEmail });
      setPasswordResetStep('verify');
      setSuccessMsg(res.message);
    } catch (err) {
      setError(err.message || 'Password reset request failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestReset = async (e) => {
    e.preventDefault();
    await sendResetCode();
  };

  const handleCompleteReset = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    if (Array.from(newPassword).length < 16) {
      setError('Use a new password with at least 16 characters.');
      return;
    }

    setLoading(true);
    try {
      const res = await authAPI.resetPassword({
        email: resetEmail,
        code: resetCode,
        newPassword
      });
      setFormData({ name: '', email: resetEmail, password: '' });
      setPasswordResetStep('');
      setIsRegister(false);
      setNewPassword('');
      setConfirmPassword('');
      setResetCode('');
      setSuccessMsg(res.message);
    } catch (err) {
      setError(err.message || 'Password could not be reset.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = () => {
    setResetEmail(formData.email.trim());
    setResetCode('');
    setNewPassword('');
    setConfirmPassword('');
    setPasswordResetStep('request');
    setIsRegister(false);
    setError('');
    setSuccessMsg('');
  };

  const handleBackToLogin = () => {
    setPasswordResetStep('');
    setIsRegister(false);
    setError('');
    setSuccessMsg('');
  };

  const isRequestingReset = passwordResetStep === 'request';
  const isVerifyingReset = passwordResetStep === 'verify';

  return (
    <div className="auth-wrapper">
      <div className="auth-card">
        <div className="auth-header">
          <div className="auth-icon-badge">
            <GraduationCap size={34} />
          </div>
          <h2>
            {isRequestingReset
              ? 'Forgot Password?'
              : isVerifyingReset
                ? 'Reset Password'
                : isRegister
                  ? 'Create an Account'
                  : 'Student Management System'}
          </h2>
          <p className="auth-subtitle">
            {isRequestingReset
              ? 'Enter your registered email to receive a reset code.'
              : isVerifyingReset
                ? 'Enter the 6-digit code and choose a new password.'
                : isRegister
                  ? 'Register for your Student Management System account'
                  : 'Sign in to access the Student Management System portal'}
          </p>
        </div>

        {error && (
          <div className="alert alert-error">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="alert alert-success">
            <CheckCircle2 size={18} />
            <span>{successMsg}</span>
          </div>
        )}

        <form
          onSubmit={isRequestingReset ? handleRequestReset : isVerifyingReset ? handleCompleteReset : handleSubmit}
          className="auth-form"
        >
          {isRequestingReset && (
            <div className="form-group">
              <label htmlFor="reset-email">Email Address</label>
              <div className="input-with-icon">
                <Mail size={18} className="input-icon" />
                <input
                  id="reset-email"
                  type="email"
                  placeholder="name@example.com"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  autoComplete="email"
                  required
                />
              </div>
            </div>
          )}

          {isVerifyingReset && (
            <>
              <div className="form-group">
                <label htmlFor="reset-code">Email reset code</label>
                <input
                  id="reset-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  placeholder="6-digit code"
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="reset-new-password">New password</label>
                <input
                  id="reset-new-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={16}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
                <span className="field-hint">Use at least 16 characters.</span>
              </div>
              <div className="form-group">
                <label htmlFor="reset-confirm-password">Confirm new password</label>
                <input
                  id="reset-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={16}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>
              <div className="forgot-password-row">
                <button type="button" className="link-btn" onClick={sendResetCode} disabled={loading}>
                  Resend code
                </button>
              </div>
            </>
          )}

          {!passwordResetStep && isRegister && (
            <div className="form-group">
              <label>Full Name</label>
              <div className="input-with-icon">
                <User size={18} className="input-icon" />
                <input
                  type="text"
                  name="name"
                  placeholder="e.g. John Doe"
                  value={formData.name}
                  onChange={handleChange}
                  required
                />
              </div>
            </div>
          )}

          {!passwordResetStep && (
            <>
              <div className="form-group">
                <label>Email Address</label>
                <div className="input-with-icon">
                  <Mail size={18} className="input-icon" />
                  <input
                    type="email"
                    name="email"
                    placeholder="name@sms.edu"
                    value={formData.email}
                    onChange={handleChange}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Password</label>
                <div className="input-with-icon">
                  <Lock size={18} className="input-icon" />
                  <input
                    type="password"
                    name="password"
                    placeholder="••••••••"
                    value={formData.password}
                    onChange={handleChange}
                    required
                    minLength={6}
                  />
                </div>
                {isRegister && <span className="field-hint">Must be at least 6 characters</span>}
              </div>
              {!isRegister && (
                <div className="forgot-password-row">
                  <button type="button" className="link-btn" onClick={handleForgotPassword}>
                    Forgot Password?
                  </button>
                </div>
              )}
            </>
          )}

          <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
            {loading ? (
              <span className="spinner-sm"></span>
            ) : (
              <>
                {isRequestingReset
                  ? 'Send reset code'
                  : isVerifyingReset
                    ? 'Reset Password'
                    : isRegister
                      ? 'Complete Registration'
                      : 'Log In to Portal'}
                <ArrowRight size={18} />
              </>
            )}
          </button>
        </form>

        <div className="auth-toggle">
          {passwordResetStep ? (
            <p>
              Remember your password?{' '}
              <button type="button" className="link-btn" onClick={handleBackToLogin}>
                Back to Login
              </button>
            </p>
          ) : isRegister ? (
            <p>
              Already have an account?{' '}
              <button
                type="button"
                className="link-btn"
                onClick={() => {
                  setIsRegister(false);
                  setError('');
                }}
              >
                Log in here
              </button>
            </p>
          ) : (
            <>
              <p>
                Don't have an account yet?{' '}
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => {
                    setIsRegister(true);
                    setError('');
                  }}
                >
                  Register as a Student
                </button>
              </p>
              <div className="demo-role-box">
                <span className="demo-role-label">Quick Role Sign-In (Demo):</span>
                <div className="demo-role-buttons">
                  <button
                    type="button"
                    className="demo-role-chip chip-admin"
                    onClick={() => setFormData({ name: '', email: 'admin@sms.edu', password: 'admin123' })}
                  >
                    Admin
                  </button>
                  <button
                    type="button"
                    className="demo-role-chip chip-teacher"
                    onClick={() => setFormData({ name: '', email: 'teacher@sms.edu', password: 'teacher123' })}
                  >
                    Teacher
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
