import { useEffect, useState, useRef } from 'react';
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import { User, Sun, Moon, LogOut, Settings as SettingsIcon, Menu, X } from 'lucide-react';
import { API_BASE_URL, apiFetch } from '../../services/apiService';
import './Header.css';

const Header = () => {
  const [isDark, setIsDark] = useState(() => {
    return localStorage.getItem('theme') === 'dark';
  });
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [userName, setUserName] = useState(() => localStorage.getItem('UserName') || 'User');
  const dropdownRef = useRef(null);
  const mobileNavRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();
  const isConfigureRoute = location.pathname.startsWith('/configure');

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsProfileOpen(false);
      }

      if (mobileNavRef.current && !mobileNavRef.current.contains(event.target)) {
        setIsMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    setIsMobileMenuOpen(false);
    setIsProfileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const syncUserName = () => {
      setUserName(localStorage.getItem('UserName') || 'User');
    };

    window.addEventListener('storage', syncUserName);
    window.addEventListener('focus', syncUserName);

    return () => {
      window.removeEventListener('storage', syncUserName);
      window.removeEventListener('focus', syncUserName);
    };
  }, []);

  useEffect(() => {
    if (isDark) {
      document.documentElement.setAttribute('data-theme', 'dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
      localStorage.setItem('theme', 'light');
    }
  }, [isDark]);

  const toggleTheme = () => setIsDark(prev => !prev);

  const handleLogout = async () => {
    const sessionId = localStorage.getItem("SessionId");
    if (sessionId) {
      try {
        await apiFetch(`${API_BASE_URL}/login-log/logout`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ SessionId: sessionId })
        });
      } catch (error) {
        console.error("Logout error:", error);
      }
    }
    localStorage.removeItem("token");
    localStorage.removeItem("SessionId");
    localStorage.removeItem("UserName");
    localStorage.removeItem("AgentId");
    navigate('/login');
  };

  return (
    <header className="header">
      <div className="header-container">
        <div className="mobile-menu-wrapper" ref={mobileNavRef}>
          <button
            className="mobile-menu-btn"
            onClick={() => setIsMobileMenuOpen(prev => !prev)}
            aria-label={isMobileMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={isMobileMenuOpen}
            type="button"
          >
            {isMobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>

          <nav className={`mobile-nav-links ${isMobileMenuOpen ? 'open' : ''}`}>
            <NavLink to="/" className={({ isActive }) => (isActive ? 'mobile-nav-link active' : 'mobile-nav-link')} end>
              Overview
            </NavLink>
            <NavLink to="/invoices" className={({ isActive }) => (isActive ? 'mobile-nav-link active' : 'mobile-nav-link')}>
              Invoices
            </NavLink>
            <NavLink to="/creditnote" className={({ isActive }) => (isActive ? 'mobile-nav-link active' : 'mobile-nav-link')}>
              CreditNote
            </NavLink>
         <NavLink to="/purchase" className={({ isActive }) => (isActive ? 'mobile-nav-link active' : 'mobile-nav-link')}>
              Purchase
            </NavLink> 
            <NavLink to="/ap-creditnote" className={({ isActive }) => (isActive ? 'mobile-nav-link active' : 'mobile-nav-link')}>
              Purchase Return
            </NavLink>
            <NavLink to="/errors" className={({ isActive }) => (isActive ? 'mobile-nav-link active' : 'mobile-nav-link')}>
              Errors
            </NavLink>
            <NavLink to="/configure/master" className={() => (isConfigureRoute ? 'mobile-nav-link active' : 'mobile-nav-link')}>
              Configure
            </NavLink>
            <NavLink to="/logs" className={({ isActive }) => (isActive ? 'mobile-nav-link active' : 'mobile-nav-link')}>
              Log File
            </NavLink>
          </nav>
        </div>

        {/* Logo and Brand */}
        <Link to="/" className="brand">
          <img src="/logo1.png" alt="ART Gateway" className="brand-logo" />
        </Link>

        {/* Navigation Routes */}
        <nav className="nav-links">
          <NavLink to="/" className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')} end>
            Overview
          </NavLink> 
          <NavLink to="/invoices" className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}>
            Invoices
          </NavLink>
          <NavLink to="/creditnote" className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}>
            CreditNote
          </NavLink>
         <NavLink to="/purchase" className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}>
            Purchase
          </NavLink> 
          <NavLink to="/ap-creditnote" className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}>
            Purchase Return
          </NavLink>
          <NavLink to="/errors" className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}>
            Errors
          </NavLink>
          {/* <NavLink to="/clients" className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}>
            Clients
          </NavLink>
          <NavLink to="/settings" className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}>
            Settings
          </NavLink>  */}
          <NavLink to="/configure/master" className={() => (isConfigureRoute ? 'nav-link active' : 'nav-link')}>
            Configure
          </NavLink>
          <NavLink to="/logs" className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}>
            Log File
          </NavLink>
          {/* <a href="#" className="nav-link">Reports</a> */}
        </nav>

        {/* Actions & Profile */}
        <div className="header-actions">
          <button className="theme-toggle-btn" onClick={toggleTheme} aria-label="Toggle Theme">
            {isDark ? <Sun size={18} /> : <Moon size={18} />}
          </button>

          <div className="profile-section-wrapper" ref={dropdownRef} style={{ position: 'relative' }}>
            <button
              className="profile-section"
              onClick={() => setIsProfileOpen(!isProfileOpen)}
              aria-label="Open user menu"
              aria-expanded={isProfileOpen}
              type="button"
            >
              <div className="profile-avatar">
                <User size={18} className="profile-icon" />
              </div>
              <span className="profile-initials">{userName}</span>
            </button>

            {isProfileOpen && (
              <div className="profile-dropdown">
                <div className="profile-dropdown-header">
                  <span className="profile-name">{userName}</span>
                </div>
                <div className="profile-dropdown-divider"></div>
                <Link to="/settings" className="profile-dropdown-item" onClick={() => setIsProfileOpen(false)}>
                  <SettingsIcon size={16} />
                  <span>Account Settings</span>
                </Link>
                <button className="profile-dropdown-item mobile-theme-item" onClick={toggleTheme}>
                  {isDark ? <Sun size={16} /> : <Moon size={16} />}
                  <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
                </button>
                <div className="profile-dropdown-divider"></div>
                <button className="profile-dropdown-item logout-btn" onClick={handleLogout}>
                  <LogOut size={16} />
                  <span>Logout</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {isConfigureRoute && (
        <div className="sub-navbar">
          <div className="sub-navbar-container">
            <NavLink to="/configure/master" className={({ isActive }) => (isActive ? 'sub-nav-link active' : 'sub-nav-link')}>
              Master
            </NavLink>
            <NavLink to="/configure/seller" className={({ isActive }) => (isActive ? 'sub-nav-link active' : 'sub-nav-link')}>
              Seller
            </NavLink>
            {/* <NavLink to="/configure/buyer" className={({ isActive }) => (isActive ? 'sub-nav-link active' : 'sub-nav-link')}>
              Buyer
            </NavLink> */}
          </div>
        </div>
      )}
    </header>
  );
};

export default Header;
