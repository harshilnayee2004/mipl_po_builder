import React, { createContext, useContext, useState, useEffect } from 'react';
import type { UserProfile } from '../types/inventory';
import { inventoryApi } from '../services/inventoryApi';

interface AuthContextType {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  setupRequired: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  performSetup: (name: string, email: string, password: string) => Promise<boolean>;
  checkAuth: () => Promise<void>;
}

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [setupRequired, setSetupRequired] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const checkAuth = async () => {
    setIsLoading(true);
    try {
      // 1. Check if first time setup is needed
      const setupStatus = await inventoryApi.checkSetupStatus();
      if (setupStatus.setupRequired) {
        setSetupRequired(true);
        setUser(null);
        setIsLoading(false);
        return;
      } else {
        setSetupRequired(false);
      }

      // 2. Fetch authenticated user
      const me = await inventoryApi.getMe();
      setUser(me);
      setError(null);
    } catch (err) {
      console.warn('[AuthContext] Auth check failed:', err);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    checkAuth();
  }, []);

  const login = async (email: string, password: string): Promise<boolean> => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        setUser(data.user);
        setError(null);
        setIsLoading(false);
        return true;
      } else {
        setError(data.error || 'Login failed. Invalid credentials.');
        setIsLoading(false);
        return false;
      }
    } catch (err: any) {
      console.error('[AuthContext] Login error:', err);
      setError('Server unreachable. Please ensure backend server is running.');
      setIsLoading(false);
      return false;
    }
  };

  const performSetup = async (name: string, email: string, password: string): Promise<boolean> => {
    setIsLoading(true);
    setError(null);
    try {
      const adminUser = await inventoryApi.performSetup(name, email, password);
      setUser(adminUser);
      setSetupRequired(false);
      setError(null);
      return true;
    } catch (err: any) {
      console.error('[AuthContext] Setup error:', err);
      setError(err.message || 'First-time setup failed.');
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    setIsLoading(true);
    try {
      await fetch(`${API_BASE_URL}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
    } catch (err) {
      console.warn('[AuthContext] Logout fetch failed:', err);
    } finally {
      setUser(null);
      setError(null);
      setIsLoading(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        setupRequired,
        error,
        login,
        logout,
        performSetup,
        checkAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
