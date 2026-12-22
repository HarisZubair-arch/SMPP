// src/context/AuthContext.js
import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as authApi from '../api/authApi';

// Session save karne ke liye mobile ki local storage ki key define ki hai
const STORAGE_KEY = 'biit_portal_session';

// AuthContext create kar rahe hain taake poori app mein user ki login details share ho sakein
const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  // session shape: { user: {id,name,email,role}, student?: {...}, admin?: {...} }
  const [session, setSession] = useState(null); // User ki active session details yahan save hongi
  const [isLoading, setIsLoading] = useState(true); // Jab tak local storage se data parh rahe hain, tab tak loading true rahegi

  // App khulte hi check karte hain ke kya pehle se koi user login tha (Persistent Login)
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) setSession(JSON.parse(raw)); // Agar session mil jaye toh state mein set kar do
      } catch (e) {
        console.warn('Failed to restore session', e);
      } finally {
        setIsLoading(false); // Check mukammal hone ke baad loading khatam
      }
    })();
  }, []);

  // Login function: Backend API call karta hai aur successful hone par local storage mein session save kar leta hai
  const login = async (email, password, role) => {
    const data = await authApi.login(email, password, role); // Agar ghalat hua toh error throw karega
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    setSession(data);
    return data;
  };

  // Logout function: Local storage se session hata deta hai aur state clear kar deta hai
  const logout = async () => {
    await AsyncStorage.removeItem(STORAGE_KEY);
    setSession(null);
  };

  // Call after StudentEditProfile / OTP verification updates local fields
  // Jab student apni profile update kare ya OTP verify kare, toh session ka data yahan update hota hai
  const updateSession = async (patch) => {
    setSession((prev) => {
      const next = { ...prev, ...patch };
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  return (
    <AuthContext.Provider value={{ session, isLoading, login, logout, updateSession }}>
      {children}
    </AuthContext.Provider>
  );
};

// Custom Hook: Dusri files mein asani se AuthContext use karne ke liye
export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};