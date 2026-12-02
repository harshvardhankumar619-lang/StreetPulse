import React, { createContext, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { Profile, UserRole } from './types';

interface AuthContextType {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  role: UserRole | null;
  isAdmin: boolean;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  profile: null,
  role: null,
  isAdmin: false,
  loading: true,
  signOut: async () => {},
  refreshProfile: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  // Fetch user profile from Supabase
  const fetchProfile = async (uid: string) => {
    console.log('FETCHING PROFILE:', uid);

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', uid)
      .maybeSingle();

    console.log('PROFILE DATA:', data);
    console.log('PROFILE ERROR:', error);

    if (error) {
      console.error('Profile fetch failed:', error);
      setProfile(null);
    } else {
      setProfile(data as Profile | null);
    }
  };

  // Refresh profile manually
  const refreshProfile = async () => {
    if (session?.user?.id) {
      await fetchProfile(session.user.id);
    }
  };

  // Initialize authentication and listen for changes
  useEffect(() => {
    let mounted = true;

    // Get existing session
    const initializeAuth = async () => {
      const { data, error } = await supabase.auth.getSession();

      if (!mounted) return;

      if (error) {
        console.error('Session fetch failed:', error);
        setLoading(false);
        return;
      }

      setSession(data.session);

      if (data.session?.user?.id) {
        try {
          await fetchProfile(data.session.user.id);
        } finally {
          if (mounted) {
            setLoading(false);
          }
        }
      } else {
        setProfile(null);
        setLoading(false);
      }
    };

    void initializeAuth();

    // Listen for login, logout and session changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (!mounted) return;

      setSession(newSession);

      if (newSession?.user?.id) {
        // Wait until the profile is fetched
        setLoading(true);

        void fetchProfile(newSession.user.id).finally(() => {
          if (mounted) {
            setLoading(false);
          }
        });
      } else {
        setProfile(null);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Sign out
  const signOut = async () => {
    setLoading(true);

    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error('Sign out failed:', error);
    }

    setSession(null);
    setProfile(null);
    setLoading(false);
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        role: profile?.role ?? null,
        isAdmin: profile?.role === 'admin',
        loading,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);