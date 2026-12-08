import React, { useState } from 'react';
import {
  GraduationCap,
  LayoutDashboard,
  Users,
  BookOpen,
  UserCheck,
  CreditCard,
  PhoneCall,
  KeyRound,
  LogOut,
  ShieldCheck,
  Menu,
  X
} from 'lucide-react';

export default function Navbar({
  user,
  currentTab,
  setCurrentTab,
  onChangePassword,
  onLogout
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const role = (user?.role || 'student').toLowerCase();

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'students', label: role === 'student' ? 'My Record' : 'Students', icon: Users },
    { id: 'faculty', label: 'Faculty', icon: UserCheck },
    { id: 'academics', label: 'Academics', icon: BookOpen },
    { id: 'fees', label: 'Fees & Payments', icon: CreditCard },
    { id: 'contact', label: 'Connect Info', icon: PhoneCall }
  ];

  const handleNavClick = (tabId) => {
    setCurrentTab(tabId);
    setMobileMenuOpen(false);
  };

  return (
    <header className="main-navbar">
      <div className="navbar-top-row">
        <div className="nav-brand" onClick={() => handleNavClick('dashboard')} style={{ cursor: 'pointer' }}>
          <div className="brand-icon">
            <GraduationCap size={25} />
          </div>
          <div className="brand-titles">
            <span className="brand-main">Student Management System</span>
            <span className="brand-sub">Academic &amp; Administrative Portal</span>
          </div>
        </div>

        <button
          type="button"
          className="mobile-menu-toggle"
          aria-label="Toggle navigation menu"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
        >
          {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {/* Tab Navigation */}
      <nav className={`nav-links ${mobileMenuOpen ? 'mobile-open' : ''}`}>
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              className={`nav-btn ${currentTab === item.id ? 'active' : ''}`}
              onClick={() => handleNavClick(item.id)}
            >
              <Icon size={17} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className={`navbar-right ${mobileMenuOpen ? 'mobile-open' : ''}`}>
        {role === 'admin' && (
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => {
              onChangePassword();
              setMobileMenuOpen(false);
            }}
          >
            <KeyRound size={16} />
            <span>Change Password</span>
          </button>
        )}

        {/* Logged in User Pill */}
        <div className="user-profile-pill">
          <div className="user-avatar-sm">
            {user?.name ? user.name[0].toUpperCase() : 'U'}
          </div>
          <div className="user-text">
            <span className="user-name">
              {user?.name || 'User'}{' '}
              <span className={`role-tag role-${role}`}>
                <ShieldCheck size={10} /> {role.toUpperCase()}
              </span>
            </span>
            <span className="user-role">{user?.email || 'Logged in'}</span>
          </div>
        </div>

        {/* Logout */}
        <button className="btn-logout" title="Sign Out" onClick={onLogout}>
          <LogOut size={18} />
        </button>
      </div>
    </header>
  );
}
