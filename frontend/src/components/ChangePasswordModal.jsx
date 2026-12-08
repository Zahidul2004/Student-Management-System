import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, KeyRound, X } from 'lucide-react';
import { authAPI } from '../services/api';
import './ChangePasswordModal.css';

export default function ChangePasswordModal({ onClose, onPasswordChanged }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [complete, setComplete] = useState(false);

  const handleClose = () => {
    if (complete) onPasswordChanged();
    else onClose();
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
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
      await authAPI.changePassword({ currentPassword, newPassword });
      setComplete(true);
    } catch (requestError) {
      setError(requestError.message || 'Password could not be changed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="change-password-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loading) handleClose();
      }}
    >
      <section className="change-password-dialog" role="dialog" aria-modal="true" aria-labelledby="change-password-title">
        <div className="change-password-header">
          <div className="change-password-heading">
            <span className="change-password-icon"><KeyRound size={20} /></span>
            <div>
              <h2 id="change-password-title">Change Password</h2>
              <p>Choose a strong password to protect your account.</p>
            </div>
          </div>
          <button type="button" className="change-password-close" onClick={handleClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        {complete ? (
          <div className="change-password-success">
            <div className="alert alert-success">
              <CheckCircle2 size={18} />
              <span>Password changed. Sign in again with your new password.</span>
            </div>
            <button type="button" className="btn btn-primary btn-block" onClick={onPasswordChanged}>
              Return to sign in
            </button>
          </div>
        ) : (
          <form className="change-password-form" onSubmit={handleSubmit}>
            {error && (
              <div className="alert alert-error">
                <AlertCircle size={18} />
                <span>{error}</span>
              </div>
            )}
            <div className="form-group">
              <label htmlFor="current-account-password">Current password</label>
              <input
                id="current-account-password"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="new-account-password">New password</label>
              <input
                id="new-account-password"
                type="password"
                autoComplete="new-password"
                minLength={16}
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                required
              />
              <span className="field-hint">Use at least 16 characters; a unique passphrase is recommended.</span>
            </div>
            <div className="form-group">
              <label htmlFor="confirm-account-password">Confirm new password</label>
              <input
                id="confirm-account-password"
                type="password"
                autoComplete="new-password"
                minLength={16}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
              />
            </div>
            <div className="change-password-actions">
              <button type="button" className="btn btn-secondary" onClick={onClose} disabled={loading}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading ? 'Updating…' : 'Update password'}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
