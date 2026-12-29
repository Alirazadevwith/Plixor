import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import api from "../api/api";

const AppContext = createContext(null);

const avatarStorageKey = (userId) => (userId ? `plixor-avatar-${userId}` : null);

const readStoredAvatar = (userId) => {
  const key = avatarStorageKey(userId);
  if (!key) return "";
  try {
    return localStorage.getItem(key) || "";
  } catch {
    return "";
  }
};

export const AppProvider = ({ children }) => {
  const queryClient = useQueryClient();
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem("user");
    return saved ? JSON.parse(saved) : null;
  });
  const [avatarUrl, setAvatarUrl] = useState(() => {
    try {
      const saved = localStorage.getItem("user");
      const parsed = saved ? JSON.parse(saved) : null;
      return parsed?.id ? readStoredAvatar(parsed.id) : "";
    } catch {
      return "";
    }
  });
  const [loading, setLoading] = useState(() => {
    const token = localStorage.getItem("token");
    const saved = localStorage.getItem("user");
    return Boolean(token && !saved);
  });

  const syncUser = useCallback((userData) => {
    setUser(userData);
    if (userData) {
      localStorage.setItem("user", JSON.stringify(userData));
      setAvatarUrl(readStoredAvatar(userData.id));
    } else {
      localStorage.removeItem("user");
      setAvatarUrl("");
    }
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
    setAvatarUrl("");
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    let active = true;
    const fetchUser = async () => {
      const token = localStorage.getItem("token");
      if (token) {
        try {
          const res = await api.get("/auth/me");
          if (active) syncUser(res.data);
        } catch (err) {
          if (active && err?.response?.status === 401) {
            logout();
          }
        }
      }
      if (active) setLoading(false);
    };
    fetchUser();
    return () => {
      active = false;
    };
  }, [logout, syncUser]);

  const startSession = ({ access_token, user: userData }) => {
    queryClient.clear();
    localStorage.setItem("token", access_token);
    syncUser(userData);
    return userData;
  };

  const login = async (email, password) => {
    const res = await api.post("/auth/login", { email, password });
    return startSession(res.data);
  };

  const verifyEmail = async (email, code) => {
    const res = await api.post("/auth/verify-email", { email, code });
    return startSession(res.data);
  };

  const register = async (email, password, role, fullName) => {
    const res = await api.post("/auth/register", {
      email,
      password,
      role,
      full_name: fullName,
    });
    return res.data;
  };

  const updateUser = useCallback((userData) => {
    setUser(userData);
    if (userData) {
      localStorage.setItem("user", JSON.stringify(userData));
    }
  }, []);

  const updateAvatar = useCallback(
    (dataUrl) => {
      const key = avatarStorageKey(user?.id);
      if (key) {
        try {
          if (dataUrl) {
            localStorage.setItem(key, dataUrl);
          } else {
            localStorage.removeItem(key);
          }
        } catch {
          return false;
        }
      }
      setAvatarUrl(dataUrl || "");
      return true;
    },
    [user?.id]
  );

  const removeAvatar = useCallback(() => {
    return updateAvatar("");
  }, [updateAvatar]);

  const isTeacher = user?.role === "teacher" || user?.role === "admin";
  const isStudent = user?.role === "student";
  const isAdmin = user?.role === "admin";

  return (
    <AppContext.Provider
      value={{
        user,
        loading,
        avatarUrl,
        login,
        verifyEmail,
        register,
        logout,
        updateUser,
        updateAvatar,
        removeAvatar,
        isTeacher,
        isStudent,
        isAdmin,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useApp must be used within an AppProvider");
  }
  return context;
};
