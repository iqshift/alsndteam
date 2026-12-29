import { governorateView } from '../utils/governorateView';
import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { authAPI, clearAdminTokens, refreshAdminAccessToken, saveAdminTokens } from '../services/api';

interface User {
  id: string;
  name: string;
  phone: string;
  role: string;
  permissions?: any;
  governorateId?: string | null;
  isSuperAdmin?: boolean;
}

interface AuthContextType {
  user: User | null;
  login: (phone: string, password: string) => Promise<void>;
  logout: () => void;
  updateUser: (updatedFields: Partial<User>) => void;
  activeGovernorateId: string; // 'all' | UUID
  setSelectedGovernorateId: (govId: string) => void;
  loading: boolean;
}

const userStorage = governorateView ? sessionStorage : localStorage;

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    try {
      const cached = userStorage.getItem('admin_user');
      if (!cached) return null;
      const parsed = JSON.parse(cached);
      return { ...parsed, isSuperAdmin: parsed.role === 'admin' && parsed.isSuperAdmin === true };
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);
  const [activeGovernorateId, setActiveGovernorateIdState] = useState<string>(() => {
    try {
      const cachedUser = userStorage.getItem('admin_user');
      if (cachedUser) {
        const u = JSON.parse(cachedUser);
        if (u.governorateId && !u.isSuperAdmin) return u.governorateId;
      }
    } catch {}
    return sessionStorage.getItem('selected_governorate_id') || 'all';
  });

  const setSelectedGovernorateId = (govId: string) => {
    if (governorateView) return;
    if (user?.governorateId && !user?.isSuperAdmin) {
      setActiveGovernorateIdState(user.governorateId);
      sessionStorage.setItem('selected_governorate_id', user.governorateId);
      return;
    }
    if (govId === 'all') {
      sessionStorage.removeItem('selected_governorate_id');
      setActiveGovernorateIdState('all');
    } else {
      sessionStorage.setItem('selected_governorate_id', govId);
      setActiveGovernorateIdState(govId);
    }
  };

  useEffect(() => {
    const applyUserData = (data: any) => {
      const userData = {
        id: data.id,
        phone: data.phone,
        name: data.name,
        role: data.role,
        permissions: data.permissions || {},
        governorateId: data.governorateId ?? null,
        isSuperAdmin: data.role === 'admin' && (data.isSuperAdmin ?? (data.governorateId === null)),
      };
      userStorage.setItem('admin_user', JSON.stringify(userData));
      setUser(userData);
      if (userData.governorateId) {
        setActiveGovernorateIdState(userData.governorateId);
        sessionStorage.setItem('selected_governorate_id', userData.governorateId);
      }
      return userData;
    };

    const initAuth = async () => {
      const token = localStorage.getItem('admin_token');
      const refreshToken = localStorage.getItem('admin_refresh_token');
      if (token || refreshToken) {
        try {
          const { data } = await authAPI.getProfile();
          applyUserData(data);
        } catch {
          try {
            await refreshAdminAccessToken();
            const { data } = await authAPI.getProfile();
            applyUserData(data);
          } catch {
            const cached = userStorage.getItem('admin_user');
            if (cached) {
              try {
                setUser(JSON.parse(cached));
              } catch {
                setUser(null);
              }
            }
          }
        }
      }
      setLoading(false);
    };

    initAuth();
  }, []);

  const login = async (phone: string, password: string) => {
    const { data } = await authAPI.login(phone, password);
    saveAdminTokens(data);
    
    // Fetch profile details
    const profileRes = await authAPI.getProfile();
    const userData = {
      id: profileRes.data.id,
      phone: profileRes.data.phone,
      name: profileRes.data.name,
      role: profileRes.data.role,
      permissions: profileRes.data.permissions || {},
      governorateId: profileRes.data.governorateId ?? null,
      isSuperAdmin: profileRes.data.role === 'admin' && (profileRes.data.isSuperAdmin ?? (profileRes.data.governorateId === null)),
    };
    userStorage.setItem('admin_user', JSON.stringify(userData));
    setUser(userData);
    if (userData.governorateId) {
      setActiveGovernorateIdState(userData.governorateId);
      sessionStorage.setItem('selected_governorate_id', userData.governorateId);
    }
  };

  const logout = () => {
    clearAdminTokens();
    userStorage.removeItem('admin_user');
    sessionStorage.removeItem('selected_governorate_id');
    setUser(null);
  };

  const updateUser = (updatedFields: Partial<User>) => {
    if (user) {
      const nextUser = { ...user, ...updatedFields };
      userStorage.setItem('admin_user', JSON.stringify(nextUser));
      setUser(nextUser);
    }
  };

  return (
    <AuthContext.Provider value={{ user: user && governorateView ? { ...user, governorateId: user.governorateId || governorateView, isSuperAdmin: false } : user, login, logout, updateUser, activeGovernorateId: governorateView || activeGovernorateId, setSelectedGovernorateId, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
