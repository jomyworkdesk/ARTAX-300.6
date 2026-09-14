import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Lock, UserPlus, ShieldCheck, X } from 'lucide-react';
import { apiUrl } from '../config/api';
import '../Styles/Login.css';

const Signup = () => {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [toast, setToast] = useState(null);

  // Password validation logic
  const isLengthValid = password.length >= 8;
  const hasUpperCase = /[A-Z]/.test(password);
  const hasNumber = /[0-9]/.test(password);

  useEffect(() => {
    if (toast?.type !== 'success') {
      return undefined;
    }

    const timer = setTimeout(() => {
      setToast(null);
    }, 3000);

    return () => clearTimeout(timer);
  }, [toast]);

  const showToast = (type, message) => {
    setToast({ type, message });
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    setToast(null);

    if (!username.trim()) {
      showToast('error', 'Please enter a username');
      return;
    }
    if (!isLengthValid || !hasUpperCase || !hasNumber) {
      showToast('error', 'Password does not meet all security requirements');
      return;
    }
    if (password !== confirmPassword) {
      showToast('error', 'Passwords do not match');
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch(apiUrl('/api/signup'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          UserName: username.trim(),
          Password: password
        })
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Failed to create signup');
      }

      showToast('success', 'Account created successfully');
      setTimeout(() => navigate('/login'), 3000);
    } catch (signupError) {
      showToast('error', signupError.message || 'Unable to create account');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="login-container">
      {/* Branding Panel */}
      <div className="login-branding-panel">
        <div className="branding-content">
          {/* <div className="brand-logo-large">
            <span style={{ fontSize: '2.5rem', fontWeight: 900, color: '#fff' }}>S<span style={{color: '#22c55e'}}>C</span></span>
          </div> */}
          <h1 className="branding-title">ARTA-300</h1>
          <p className="branding-description">
            Your premium E-Invoicing Connector bridging Sage, and global compliance standards seamlessly.
          </p>
          <div className="branding-stats flex-row gap-6">
            <div className="stat-item">
              <span className="stat-val">99.9%</span>
              <span className="stat-lbl">Uptime</span>
            </div>
            <div className="stat-item">
              <span className="stat-val">100%</span>
              <span className="stat-lbl">Invoices Processed</span>
            </div>
          </div>

          <div className="branding-partners" style={{ marginTop: '48px', borderTop: '1px solid rgba(255,255,255,0.2)', paddingTop: '24px' }}>
            <p style={{ fontSize: '0.85rem', opacity: 0.8, marginBottom: '12px' }}>PROUD PARTNER INTEGRATIONS</p>
            <div className="flex-row gap-4 items-center">
              <span style={{ fontWeight: 600, color: '#22c55e', backgroundColor: 'rgba(0,0,0,0.3)', padding: '6px 12px', borderRadius: '4px' }}>Sage Gold Partner</span>
              <span style={{ fontWeight: 600, color: '#60a5fa', backgroundColor: 'rgba(0,0,0,0.3)', padding: '6px 12px', borderRadius: '4px' }}>Zoho Finance Premium</span>
            </div>
          </div>
        </div>

        <div className="login-branding-footer" style={{ position: 'absolute', bottom: '32px', zIndex: 3, opacity: 0.8, fontSize: '0.9rem' }}>
          <a href="https://alroman.com/" target="_blank" rel="noreferrer" style={{ color: 'white', fontWeight: 700, textDecoration: 'underline' }}>Al Roman Technologies LLC</a>
          <br />
          <span style={{ fontSize: '0.75rem', opacity: 0.7 }}>QUALITY • PASSION • INTEGRITY AT WORK</span>
        </div>

        <div className="branding-bg-overlay"></div>
      </div>

      {/* Form Panel */}
      <div className="login-form-panel">
        <div className="login-form-wrapper">
          <div className="login-header">
            <img src="/logo1.png" alt="ARTAX-300" className="login-logo" />

            <h2 className="login-title">Create Account</h2>
            <p className="login-subtitle">Set up your credentials to begin</p>
          </div>

          <form className="login-form" onSubmit={handleSignup}>
            {toast && (
              <div className={`toast-message ${toast.type === 'success' ? 'toast-success' : 'toast-error'}`}>
                <span>{toast.message}</span>
                <button type="button" className="toast-close-btn" onClick={() => setToast(null)} aria-label="Close toast">
                  <X size={16} />
                </button>
              </div>
            )}

            <div className="form-group">
              <label htmlFor="username">Choose Username</label>
              <div className="input-with-icon">
                <Lock size={18} className="input-icon" />
                <input
                  type="text"
                  id="username"
                  placeholder="Enter a username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="password">Create Password</label>
              <div className="input-with-icon">
                <Lock size={18} className="input-icon" />
                <input
                  type="password"
                  id="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '10px', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: isLengthValid ? '#22c55e' : 'inherit' }}>
                  <ShieldCheck size={16} /> At least 8 characters
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: hasUpperCase ? '#22c55e' : 'inherit' }}>
                  <ShieldCheck size={16} /> At least one uppercase letter
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: hasNumber ? '#22c55e' : 'inherit' }}>
                  <ShieldCheck size={16} /> At least one number
                </div>
              </div>
            </div>

            <div className="form-group" style={{ marginTop: '8px' }}>
              <label htmlFor="confirmPassword">Confirm Password</label>
              <div className="input-with-icon">
                <Lock size={18} className="input-icon" />
                <input
                  type="password"
                  id="confirmPassword"
                  placeholder="••••••••"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  style={{ borderColor: confirmPassword && password !== confirmPassword ? '#ef4444' : undefined }}
                />
              </div>
            </div>

            <button
              type="submit"
              className={`login-btn ${isLoading ? 'loading' : ''}`}
              disabled={isLoading}
              style={{ marginTop: '16px' }}
            >
              {isLoading ? (
                <span className="spinner"></span>
              ) : (
                <>
                  <span>Create Account</span>
                  <UserPlus size={18} />
                </>
              )}
            </button>
          </form>

          <div className="login-footer">
            <p>Already have an account? <Link to="/login">Sign in here</Link></p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Signup;
