import React from 'react';
import '../Styles/Settings.css';
import { Settings as SettingsIcon, Shield, Bell, User } from 'lucide-react';

const Settings = () => {
  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-description">Manage your application preferences and account details.</p>
        </div>
      </div>

      <div className="settings-grid" style={{ display: 'grid', gridTemplateColumns: '250px 1fr', gap: '24px' }}>
        <div className="settings-sidebar card" style={{ padding: '16px' }}>
            <div className="settings-tab active" style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px', borderRadius: 'var(--radius-md)', background: 'var(--primary-light)', color: 'var(--primary)', fontWeight: 500, cursor: 'pointer', marginBottom: '8px', transition: 'all 0.2s' }}>
                <User size={18} />
                Profile
            </div>
            <div className="settings-tab" style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px', borderRadius: 'var(--radius-md)', color: 'var(--text-secondary)', cursor: 'pointer', marginBottom: '8px', transition: 'all 0.2s' }}>
                <SettingsIcon size={18} />
                Preferences
            </div>
            <div className="settings-tab" style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px', borderRadius: 'var(--radius-md)', color: 'var(--text-secondary)', cursor: 'pointer', marginBottom: '8px', transition: 'all 0.2s' }}>
                <Shield size={18} />
                Security
            </div>
            <div className="settings-tab" style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px', borderRadius: 'var(--radius-md)', color: 'var(--text-secondary)', cursor: 'pointer', transition: 'all 0.2s' }}>
                <Bell size={18} />
                Notifications
            </div>
        </div>
        
        <div className="settings-content card" style={{ padding: '24px' }}>
            <h3 style={{ marginBottom: '24px', fontSize: '1.25rem', fontWeight: 600, color: 'var(--text-primary)' }}>Profile Information</h3>
            <form style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <label style={{ fontSize: '0.875rem', fontWeight: 500, color: 'var(--text-secondary)' }}>First Name</label>
                        <input type="text" defaultValue="John" style={{ padding: '10px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', background: 'var(--bg-main)', color: 'var(--text-primary)' }} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <label style={{ fontSize: '0.875rem', fontWeight: 500, color: 'var(--text-secondary)' }}>Last Name</label>
                        <input type="text" defaultValue="Doe" style={{ padding: '10px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', background: 'var(--bg-main)', color: 'var(--text-primary)' }} />
                    </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <label style={{ fontSize: '0.875rem', fontWeight: 500, color: 'var(--text-secondary)' }}>Email</label>
                    <input type="email" defaultValue="john.doe@example.com" style={{ padding: '10px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', background: 'var(--bg-main)', color: 'var(--text-primary)' }} />
                </div>
                <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-end' }}>
                    <button type="button" className="primary-btn">Save Changes</button>
                </div>
            </form>
        </div>
      </div>
    </div>
  );
};

export default Settings;
