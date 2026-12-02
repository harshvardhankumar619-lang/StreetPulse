import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import { useAuth } from '../lib/auth';

export default function AdminRoute({ children }: { children: ReactNode }) {
  const {
    session,
    isAdmin,
    loading,
    role,
    profile,
  } = useAuth();

  const location = useLocation();

  // Debug authentication and admin role
  console.log('ADMIN ROUTE CHECK:', {
    sessionExists: !!session,
    userId: session?.user?.id,
    loading,
    role,
    isAdmin,
    profile,
  });

  // Show loading spinner while authentication is being checked
  if (loading) {
    return (
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          minHeight: '100vh',
          bgcolor: 'grey.100',
        }}
      >
        <CircularProgress sx={{ color: 'primary.main' }} />
      </Box>
    );
  }

  // Redirect unauthenticated users to sign in
  if (!session) {
    return (
      <Navigate
        to={`/signin?redirect=${encodeURIComponent(location.pathname)}`}
        replace
      />
    );
  }

  // Redirect citizens to their dashboardSSS
  if (!isAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  // Allow administrators to access the page
  return <>{children}</>;
}