// src/context/AuthContext.jsx
// React Context for user authentication, maintaining 100% interoperability with js/auth.js

import React, { createContext, useContext, useState, useEffect } from 'react';
import { authService } from '../services/authService.js';

const AuthContext = createContext(null);

const STORAGE_KEYS = {
  session: 'readx-session',
  currentUser: 'readx-current-user',
  activeUser: 'readx_active_user'
};

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.session) ||
                    localStorage.getItem(STORAGE_KEYS.currentUser) ||
                    localStorage.getItem(STORAGE_KEYS.activeUser) ||
                    (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(STORAGE_KEYS.session) : null);
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  });

  // Keep in sync with external storage events (e.g. login from legacy pages)
  useEffect(() => {
    function handleStorageChange(e) {
      if (e.key === STORAGE_KEYS.session || e.key === STORAGE_KEYS.currentUser || e.key === STORAGE_KEYS.activeUser) {
        try {
          const user = e.newValue ? JSON.parse(e.newValue) : null;
          setCurrentUser(user);
        } catch (err) {
          setCurrentUser(null);
        }
      }
    }

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  const login = (user) => {
    try {
      localStorage.setItem(STORAGE_KEYS.session, JSON.stringify(user));
      localStorage.setItem(STORAGE_KEYS.currentUser, JSON.stringify(user));
      localStorage.setItem(STORAGE_KEYS.activeUser, JSON.stringify(user));
    } catch (e) {}
    setCurrentUser(user);
  };

  const loginAsGuest = () => {
    const guestUser = {
      id: 'usr_guest',
      name: 'Guest Learner',
      email: 'guest@readx.org',
      role: 'guest',
      isGuest: true
    };
    login(guestUser);
    return guestUser;
  };

  const logout = () => {
    try {
      authService.logout({ redirectUrl: null });
    } catch (e) {}
    try {
      localStorage.removeItem(STORAGE_KEYS.session);
      localStorage.removeItem(STORAGE_KEYS.currentUser);
      localStorage.removeItem(STORAGE_KEYS.activeUser);
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem(STORAGE_KEYS.session);
      }
    } catch (e) {}
    setCurrentUser(null);
  };

  const updateProfile = ({ name, email, bio }) => {
    const cleanName = typeof name === 'string' ? name.trim() : undefined;
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : undefined;
    const cleanBio = bio !== undefined ? String(bio).trim() : undefined;

    if (!currentUser) return null;

    if (!currentUser.isGuest && currentUser.id !== 'usr_guest') {
      const updated = authService.updateCurrentUserProfile({
        name: cleanName,
        email: cleanEmail,
        bio: cleanBio
      });
      if (updated) {
        setCurrentUser(updated);
        return updated;
      }
    }

    const updated = {
      ...currentUser,
      ...(cleanName ? { name: cleanName } : {}),
      ...(cleanEmail ? { email: cleanEmail } : {}),
      ...(cleanBio !== undefined ? { bio: cleanBio } : {})
    };
    try {
      localStorage.setItem(STORAGE_KEYS.session, JSON.stringify(updated));
      localStorage.setItem(STORAGE_KEYS.currentUser, JSON.stringify(updated));
      localStorage.setItem(STORAGE_KEYS.activeUser, JSON.stringify(updated));
    } catch (e) {}
    setCurrentUser(updated);
    return updated;
  };

  const getAvatarInitial = () => {
    if (!currentUser) return 'R';
    const raw = currentUser.name || currentUser.email || 'User';
    const nameStr = typeof raw === 'string' ? raw.trim() : String(raw);
    return (nameStr.charAt(0) || 'U').toUpperCase();
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        isLoggedIn: !!currentUser,
        login,
        loginAsGuest,
        logout,
        updateProfile,
        getAvatarInitial
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
