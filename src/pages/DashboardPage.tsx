import { useCallback, useEffect, useMemo, useState, type SyntheticEvent } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Collapse from '@mui/material/Collapse';
import Container from '@mui/material/Container';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import LinearProgress from '@mui/material/LinearProgress';
import Paper from '@mui/material/Paper';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Step from '@mui/material/Step';
import StepButton from '@mui/material/StepButton';
import StepLabel from '@mui/material/StepLabel';
import Stepper from '@mui/material/Stepper';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import AddAPhotoOutlinedIcon from '@mui/icons-material/AddAPhotoOutlined';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import ClearIcon from '@mui/icons-material/Clear';
import CloseIcon from '@mui/icons-material/Close';
import EmojiEventsOutlinedIcon from '@mui/icons-material/EmojiEventsOutlined';
import FiberManualRecordIcon from '@mui/icons-material/FiberManualRecord';
import GpsFixedOutlinedIcon from '@mui/icons-material/GpsFixedOutlined';
import LightbulbOutlinedIcon from '@mui/icons-material/LightbulbOutlined';
import LocationOnOutlinedIcon from '@mui/icons-material/LocationOnOutlined';
import NavigateNextIcon from '@mui/icons-material/NavigateNext';
import RefreshIcon from '@mui/icons-material/Refresh';
import ReportProblemOutlinedIcon from '@mui/icons-material/ReportProblemOutlined';
import SearchIcon from '@mui/icons-material/Search';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import TipsAndUpdatesOutlinedIcon from '@mui/icons-material/TipsAndUpdatesOutlined';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import ReportCard from '../components/ReportCard';
import StatusChip from '../components/StatusChip';
import { useAuth } from '../lib/auth';
import {
  formatCategory,
  formatDate,
  locationLabel,
  statusBackground,
  statusText,
} from '../lib/reportUtils';
import { supabase } from '../lib/supabase';
import type { Report, ReportStatus } from '../lib/types';

type DashboardFilter = 'all' | 'active' | 'resolved' | 'rejected';

const ACTIVE_STATUSES: ReportStatus[] = ['submitted', 'under_review', 'in_progress'];

const INCIDENT_STEPS: Array<{
  key: ReportStatus;
  label: string;
  guidance: string;
}> = [
  {
    key: 'submitted',
    label: 'Submitted',
    guidance: 'Logged in StreetPulse and queued for municipal triage.',
  },
  {
    key: 'under_review',
    label: 'Under Review',
    guidance: 'Dispatchers are verifying your photo, GPS pin, and pole location.',
  },
  {
    key: 'in_progress',
    label: 'In Progress',
    guidance: 'A lighting crew is assigned and on-site repair is underway.',
  },
  {
    key: 'resolved',
    label: 'Resolved',
    guidance: 'Streetlight restored and verified operational.',
  },
];

const SAFETY_TIPS: Array<{ title: string; body: string }> = [
  {
    title: 'Include a street sign or pole number',
    body: 'Framing a nearby landmark helps maintenance crews pinpoint the exact fixture faster.',
  },
  {
    title: 'Flag dark crossings early',
    body: 'Flickering or unlit pedestrian intersections are prioritized when pinned accurately at dusk.',
  },
  {
    title: 'Stay clear of damaged poles',
    body: 'Take photos from the sidewalk and avoid exposed wiring or fallen fixtures.',
  },
];

const COLORS = {
  primary: '#FFB547',
  secondary: '#101C2C',
  background: '#FAFAF7',
  paper: '#FFFFFF',
  success: '#16845B',
  warning: '#B66A08',
  error: '#C94343',
};

function isValidFilter(value: string | null): value is DashboardFilter {
  return value === 'all' || value === 'active' || value === 'resolved' || value === 'rejected';
}

function getActiveStepIndex(status: ReportStatus): number {
  switch (status) {
    case 'submitted':
      return 0;
    case 'under_review':
      return 1;
    case 'in_progress':
      return 2;
    case 'resolved':
      return 3;
    case 'rejected':
    default:
      return 0;
  }
}

export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [liveConnected, setLiveConnected] = useState<boolean>(false);
  const [inspectedStepData, setInspectedStepData] = useState<{ reportId: string; step: number } | null>(null);
  const [tipDismissed, setTipDismissed] = useState<boolean>(false);
  const [tipIndex, setTipIndex] = useState<number>(0);

  const rawFilter = searchParams.get('filter');
  const activeFilter: DashboardFilter = isValidFilter(rawFilter) ? rawFilter : 'all';
  const userId = user?.id;
  const searchQuery = searchParams.get('q') ?? '';

  const load = useCallback(async () => {
    let query = supabase
      .from('reports')
      .select('*')
      .order('created_at', { ascending: false });

    if (userId) {
      query = query.eq('user_id', userId);
    }

    const { data, error: requestError } = await query;

    if (requestError) {
      console.error('dashboard reports request failed', requestError);
      setError('We could not load your reports. Please try again.');
      setReports([]);
    } else {
      setError('');
      setReports((data ?? []) as Report[]);
    }
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  useEffect(() => {
    if (!userId) {
      return;
    }

    const channel = supabase
      .channel('citizen-reports-live')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'reports',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const inserted = payload.new as Report;
          setReports((prev) => {
            if (prev.some((report) => report.id === inserted.id)) {
              return prev;
            }
            return [inserted, ...prev];
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'reports',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const updated = payload.new as Report;
          setReports((prev) =>
            prev.map((report) => (report.id === updated.id ? updated : report))
          );
        }
      )
      .subscribe((status) => {
        setLiveConnected(status === 'SUBSCRIBED');
      });

    return () => {
      setLiveConnected(false);
      void supabase.removeChannel(channel);
    };
  }, [userId]);

  const counts = useMemo(() => {
    const submitted = reports.filter((report) => report.status === 'submitted').length;
    const underReview = reports.filter((report) => report.status === 'under_review').length;
    const inProgress = reports.filter((report) => report.status === 'in_progress').length;
    const resolved = reports.filter((report) => report.status === 'resolved').length;
    const rejected = reports.filter((report) => report.status === 'rejected').length;
    const active = submitted + underReview + inProgress;

    return {
      total: reports.length,
      submitted,
      underReview,
      inProgress,
      resolved,
      rejected,
      active,
    };
  }, [reports]);

  const featuredActiveReport = useMemo(
    () => reports.find((report) => ACTIVE_STATUSES.includes(report.status)) ?? null,
    [reports]
  );

  const inspectedStep =
    inspectedStepData && inspectedStepData.reportId === featuredActiveReport?.id
      ? inspectedStepData.step
      : null;

  const communityImpact = useMemo(() => {
    const fixedLights = counts.resolved;
    const totalReports = counts.total;
    const impactScore = fixedLights * 25 + counts.active * 10;

    if (fixedLights >= 5) {
      return {
        badge: 'Civic Champion',
        nextLabel: 'Top civic tier unlocked',
        progress: 100,
        fixedLights,
        impactScore,
      };
    }

    if (totalReports >= 3) {
      const remaining = Math.max(0, 5 - fixedLights);
      return {
        badge: 'Street Guardian',
        nextLabel: `${remaining} more resolved to Civic Champion`,
        progress: Math.min(100, Math.round((fixedLights / 5) * 100)),
        fixedLights,
        impactScore,
      };
    }

    if (totalReports > 0) {
      const remaining = Math.max(0, 3 - totalReports);
      return {
        badge: 'Active Watcher',
        nextLabel: `${remaining} more report${remaining === 1 ? '' : 's'} to Street Guardian`,
        progress: Math.min(100, Math.round((totalReports / 3) * 100)),
        fixedLights,
        impactScore,
      };
    }

    return {
      badge: 'New Neighbor',
      nextLabel: '1 report to unlock Active Watcher',
      progress: 0,
      fixedLights,
      impactScore,
    };
  }, [counts]);

  const filteredReports = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();

    return reports.filter((report) => {
      const matchesFilter =
        activeFilter === 'all'
          ? true
          : activeFilter === 'active'
            ? ACTIVE_STATUSES.includes(report.status)
            : report.status === activeFilter;

      if (!matchesFilter) {
        return false;
      }

      if (!normalizedQuery) {
        return true;
      }

      const refMatch = report.reference_number.toLowerCase().includes(normalizedQuery);
      const descLocMatch = (report.location_description ?? '')
        .toLowerCase()
        .includes(normalizedQuery);
      const formattedLocMatch = locationLabel(report).toLowerCase().includes(normalizedQuery);
      const categoryMatch = formatCategory(report.fault_category)
        .toLowerCase()
        .includes(normalizedQuery);

      return refMatch || descLocMatch || formattedLocMatch || categoryMatch;
    });
  }, [reports, activeFilter, searchQuery]);

  const handleFilterChange = (_event: SyntheticEvent, nextFilter: DashboardFilter) => {
    const nextParams = new URLSearchParams(searchParams);
    if (nextFilter === 'all') {
      nextParams.delete('filter');
    } else {
      nextParams.set('filter', nextFilter);
    }
    setSearchParams(nextParams, { replace: true });
  };

  const handleSearchChange = (value: string) => {
    const nextParams = new URLSearchParams(searchParams);
    if (value.trim() === '') {
      nextParams.delete('q');
    } else {
      nextParams.set('q', value);
    }
    setSearchParams(nextParams, { replace: true });
  };

  const handleClearFilters = () => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('filter');
    nextParams.delete('q');
    setSearchParams(nextParams, { replace: true });
  };

  const userName =
    (user?.user_metadata?.full_name as string | undefined) ??
    user?.email?.split('@')[0] ??
    'there';
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const stats = [
    { label: 'Total Reports', value: counts.total, filter: 'all', color: COLORS.secondary },
    { label: 'Under Review', value: counts.underReview, filter: 'under_review', color: COLORS.warning },
    { label: 'In Progress', value: counts.inProgress, filter: 'in_progress', color: COLORS.primary },
    { label: 'Resolved', value: counts.resolved, filter: 'resolved', color: COLORS.success },
  ];

  const activeStep = featuredActiveReport
    ? getActiveStepIndex(featuredActiveReport.status)
    : 0;
  const displayedStepIndex = inspectedStep !== null ? inspectedStep : activeStep;
  const currentTip = SAFETY_TIPS[tipIndex];

  return (
    <Box sx={{ bgcolor: COLORS.background, minHeight: '100vh' }}>
      <Navbar />
      <Container maxWidth="lg" sx={{ py: { xs: 3, md: 4.5 } }}>
        {/* Clean Minimal Header */}
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="flex-end"
          spacing={2}
          sx={{ mb: 3 }}
        >
          <Box>
            <Stack direction="row" alignItems="center" spacing={0.75} sx={{ mb: 0.5 }}>
              <FiberManualRecordIcon
                sx={{
                  fontSize: 9,
                  color: liveConnected ? COLORS.success : 'text.disabled',
                }}
              />
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                {liveConnected ? 'Live updates active' : 'Citizen dashboard'}
              </Typography>
            </Stack>
            <Typography
              variant="h4"
              sx={{
                color: COLORS.secondary,
                fontWeight: 800,
                fontSize: { xs: '1.6rem', md: '2rem' },
                letterSpacing: '-0.02em',
              }}
            >
              {greeting}, {userName}
            </Typography>
          </Box>

          <Tooltip title="Refresh reports">
            <Button
              size="small"
              variant="text"
              onClick={() => {
                setLoading(true);
                void load();
              }}
              disabled={loading}
              startIcon={<RefreshIcon fontSize="small" />}
              sx={{ color: 'text.secondary', fontWeight: 600 }}
            >
              Refresh
            </Button>
          </Tooltip>
        </Stack>

        {/* Single Consolidated KPI Summary Bar */}
        <Paper
          elevation={0}
          sx={{
            mb: 3,
            borderRadius: 3,
            border: '1px solid',
            borderColor: 'divider',
            bgcolor: COLORS.paper,
            overflow: 'hidden',
          }}
        >
          <Grid container>
            {stats.map((stat, index) => (
              <Grid
                key={stat.label}
                size={{ xs: 6, md: 3 }}
                sx={{
                  borderRight: {
                    xs: index % 2 === 0 ? '1px solid' : 'none',
                    md: index < stats.length - 1 ? '1px solid' : 'none',
                  },
                  borderBottom: {
                    xs: index < 2 ? '1px solid' : 'none',
                    md: 'none',
                  },
                  borderColor: 'divider',
                }}
              >
                <Box
                  component={RouterLink}
                  to={`/reports?status=${stat.filter}`}
                  sx={{
                    display: 'block',
                    px: { xs: 2, sm: 3 },
                    py: 2.25,
                    textDecoration: 'none',
                    transition: 'background-color 0.15s ease',
                    '&:hover': { bgcolor: COLORS.background },
                  }}
                >
                  <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 0.5 }}>
                    <Box
                      sx={{
                        width: 7,
                        height: 7,
                        borderRadius: '50%',
                        bgcolor: stat.color,
                      }}
                    />
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                      {stat.label}
                    </Typography>
                  </Stack>
                  {loading ? (
                    <Skeleton variant="text" width={48} height={38} />
                  ) : (
                    <Typography
                      variant="h4"
                      sx={{ color: COLORS.secondary, fontWeight: 800, lineHeight: 1.2 }}
                    >
                      {stat.value}
                    </Typography>
                  )}
                </Box>
              </Grid>
            ))}
          </Grid>
        </Paper>

        {error && (
          <Alert
            severity="error"
            action={
              <Button
                color="inherit"
                size="small"
                startIcon={<RefreshIcon />}
                onClick={() => {
                  setLoading(true);
                  void load();
                }}
              >
                Retry
              </Button>
            }
            sx={{ mb: 3, borderRadius: 2 }}
          >
            {error}
          </Alert>
        )}

        {/* Organized 2-Column Workspace */}
        <Grid container spacing={3} alignItems="flex-start">
          {/* Primary Column: Active Incident Stepper + Recent Reports */}
          <Grid size={{ xs: 12, lg: 8 }}>
            <Stack spacing={3}>
              {/* Featured Active Incident Stepper */}
              {loading ? (
                <Paper
                  elevation={0}
                  sx={{
                    p: 3,
                    borderRadius: 3,
                    border: '1px solid',
                    borderColor: 'divider',
                    bgcolor: COLORS.paper,
                  }}
                >
                  <Skeleton variant="text" width={160} height={24} sx={{ mb: 1 }} />
                  <Skeleton variant="text" width="55%" height={32} sx={{ mb: 2 }} />
                  <Skeleton variant="rectangular" height={72} sx={{ borderRadius: 2 }} />
                </Paper>
              ) : featuredActiveReport ? (
                <Paper
                  elevation={0}
                  sx={{
                    p: { xs: 2.5, md: 3 },
                    borderRadius: 3,
                    border: '1px solid',
                    borderColor: 'divider',
                    bgcolor: COLORS.paper,
                  }}
                >
                  <Stack
                    direction="row"
                    justifyContent="space-between"
                    alignItems="center"
                    spacing={1}
                    sx={{ mb: 2 }}
                  >
                    <Stack direction="row" alignItems="center" spacing={1}>
                      <Typography
                        variant="caption"
                        sx={{
                          color: 'text.secondary',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.06em',
                        }}
                      >
                        Active Incident
                      </Typography>
                      <Chip
                        size="small"
                        label={featuredActiveReport.reference_number}
                        sx={{
                          bgcolor: statusBackground(featuredActiveReport.status),
                          color: statusText(featuredActiveReport.status),
                          fontWeight: 700,
                          fontFamily: 'monospace',
                          height: 22,
                        }}
                      />
                    </Stack>
                    <StatusChip status={featuredActiveReport.status} />
                  </Stack>

                  <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 3 }}>
                    {featuredActiveReport.photo_url ? (
                      <Box
                        component="img"
                        src={featuredActiveReport.photo_url}
                        alt={formatCategory(featuredActiveReport.fault_category)}
                        sx={{
                          width: 64,
                          height: 64,
                          borderRadius: 2,
                          objectFit: 'cover',
                          border: '1px solid',
                          borderColor: 'divider',
                          flexShrink: 0,
                        }}
                      />
                    ) : (
                      <Box
                        sx={{
                          width: 64,
                          height: 64,
                          borderRadius: 2,
                          bgcolor: '#FFF5E4',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <LightbulbOutlinedIcon sx={{ fontSize: 28, color: COLORS.warning }} />
                      </Box>
                    )}

                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Typography
                        variant="subtitle1"
                        sx={{ color: COLORS.secondary, fontWeight: 700, lineHeight: 1.3 }}
                      >
                        {formatCategory(featuredActiveReport.fault_category)}
                      </Typography>
                      <Stack direction="row" alignItems="center" spacing={0.5} sx={{ mt: 0.25 }}>
                        <LocationOnOutlinedIcon
                          sx={{ fontSize: 15, color: 'text.secondary', flexShrink: 0 }}
                        />
                        <Typography variant="body2" color="text.secondary" noWrap>
                          {locationLabel(featuredActiveReport)}
                        </Typography>
                      </Stack>
                      <Typography variant="caption" color="text.secondary">
                        Reported {formatDate(featuredActiveReport.created_at)}
                      </Typography>
                    </Box>
                  </Stack>

                  {/* Clean Horizontal Stepper without overflow clipping */}
                  <Box sx={{ py: 0.5, mb: 2 }}>
                    <Stepper
                      nonLinear
                      activeStep={activeStep}
                      alternativeLabel
                      sx={{
                        '& .MuiStep-root': { px: { xs: 0.25, sm: 1 } },
                        '& .MuiStepIcon-root.Mui-active': { color: COLORS.primary },
                        '& .MuiStepIcon-root.Mui-completed': { color: COLORS.success },
                      }}
                    >
                      {INCIDENT_STEPS.map((step, index) => (
                        <Step key={step.key} completed={index < activeStep}>
                          <StepButton
                            disableRipple
                            onClick={() => {
                              if (!featuredActiveReport) return;
                              setInspectedStepData((prev) =>
                                prev?.reportId === featuredActiveReport.id && prev.step === index
                                  ? null
                                  : { reportId: featuredActiveReport.id, step: index }
                              );
                            }}
                          >
                            <StepLabel
                              slotProps={{
                                label: {
                                  sx: {
                                    mt: 0.75,
                                    fontSize: { xs: '0.7rem', sm: '0.78rem' },
                                    fontWeight: index === displayedStepIndex ? 700 : 500,
                                    color:
                                      index === displayedStepIndex
                                        ? COLORS.secondary
                                        : 'text.secondary',
                                  },
                                },
                              }}
                            >
                              {step.label}
                            </StepLabel>
                          </StepButton>
                        </Step>
                      ))}
                    </Stepper>
                  </Box>

                  <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    justifyContent="space-between"
                    alignItems={{ xs: 'flex-start', sm: 'center' }}
                    spacing={1.5}
                    sx={{
                      p: 1.5,
                      borderRadius: 2,
                      bgcolor: COLORS.background,
                    }}
                  >
                    <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.5 }}>
                      <Box
                        component="span"
                        sx={{ color: COLORS.secondary, fontWeight: 700, mr: 0.5 }}
                      >
                        {INCIDENT_STEPS[displayedStepIndex].label}:
                      </Box>
                      {INCIDENT_STEPS[displayedStepIndex].guidance}
                    </Typography>
                    <Button
                      size="small"
                      endIcon={<ArrowForwardIcon />}
                      component={RouterLink}
                      to={`/reports/${featuredActiveReport.id}`}
                      sx={{
                        color: COLORS.secondary,
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                        flexShrink: 0,
                      }}
                    >
                      View Full Status &amp; History
                    </Button>
                  </Stack>
                </Paper>
              ) : null}

              {/* Reports Feed with Filter Tabs & Search */}
              <Box>
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                  sx={{ mb: 1.5 }}
                >
                  <Typography variant="h6" sx={{ color: COLORS.secondary, fontWeight: 800 }}>
                    Recent Reports
                  </Typography>
                  {reports.length > 0 && (
                    <Button
                      size="small"
                      component={RouterLink}
                      to="/reports"
                      endIcon={<ArrowForwardIcon fontSize="small" />}
                      sx={{ color: COLORS.secondary, fontWeight: 700 }}
                    >
                      View all
                    </Button>
                  )}
                </Stack>

                {!loading && reports.length > 0 && (
                  <Paper
                    elevation={0}
                    sx={{
                      px: 2,
                      py: 1.25,
                      mb: 2,
                      borderRadius: 3,
                      border: '1px solid',
                      borderColor: 'divider',
                      bgcolor: COLORS.paper,
                    }}
                  >
                    <Stack
                      direction={{ xs: 'column', sm: 'row' }}
                      justifyContent="space-between"
                      alignItems={{ xs: 'stretch', sm: 'center' }}
                      spacing={1.5}
                    >
                      <Tabs
                        value={activeFilter}
                        onChange={handleFilterChange}
                        variant="scrollable"
                        scrollButtons="auto"
                        sx={{
                          minHeight: 38,
                          '& .MuiTabs-indicator': {
                            bgcolor: COLORS.primary,
                            height: 2.5,
                            borderRadius: 2,
                          },
                          '& .MuiTab-root': {
                            minHeight: 38,
                            py: 0.5,
                            px: 1.5,
                            minWidth: 'auto',
                            textTransform: 'none',
                            fontSize: '0.85rem',
                            fontWeight: 600,
                            color: 'text.secondary',
                            '&.Mui-selected': { color: COLORS.secondary, fontWeight: 700 },
                          },
                        }}
                      >
                        <Tab value="all" label={`All (${counts.total})`} />
                        <Tab value="active" label={`Active (${counts.active})`} />
                        <Tab value="resolved" label={`Resolved (${counts.resolved})`} />
                        <Tab value="rejected" label={`Rejected (${counts.rejected})`} />
                      </Tabs>

                      <TextField
                        size="small"
                        value={searchQuery}
                        onChange={(event) => handleSearchChange(event.target.value)}
                        placeholder="Search ref # or street..."
                        sx={{ minWidth: { xs: '100%', sm: 220 } }}
                        slotProps={{
                          input: {
                            startAdornment: (
                              <InputAdornment position="start">
                                <SearchIcon fontSize="small" sx={{ color: 'text.secondary' }} />
                              </InputAdornment>
                            ),
                            endAdornment: searchQuery ? (
                              <InputAdornment position="end">
                                <IconButton
                                  size="small"
                                  aria-label="Clear search"
                                  onClick={() => handleSearchChange('')}
                                >
                                  <ClearIcon fontSize="small" />
                                </IconButton>
                              </InputAdornment>
                            ) : null,
                          },
                        }}
                      />
                    </Stack>
                  </Paper>
                )}

                {loading ? (
                  <Stack spacing={2}>
                    {[1, 2, 3].map((item) => (
                      <Skeleton
                        key={item}
                        variant="rectangular"
                        height={108}
                        sx={{ borderRadius: 3 }}
                      />
                    ))}
                  </Stack>
                ) : reports.length === 0 && !error ? (
                  <Paper
                    elevation={0}
                    sx={{
                      p: { xs: 4, md: 5 },
                      borderRadius: 3,
                      border: '1px solid',
                      borderColor: 'divider',
                      bgcolor: COLORS.paper,
                      textAlign: 'center',
                    }}
                  >
                    <Box
                      sx={{
                        width: 72,
                        height: 72,
                        borderRadius: '50%',
                        bgcolor: '#FFF5E4',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        mb: 2,
                      }}
                    >
                      <LightbulbOutlinedIcon sx={{ fontSize: 36, color: COLORS.warning }} />
                    </Box>
                    <Typography
                      variant="h6"
                      sx={{ color: COLORS.secondary, fontWeight: 800, mb: 0.75 }}
                    >
                      Your first report starts here
                    </Typography>
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{ mb: 3, maxWidth: 420, mx: 'auto', lineHeight: 1.6 }}
                    >
                      Help keep your neighborhood safe at night by submitting a photo and GPS pin
                      for any faulty or unlit streetlight.
                    </Typography>
                    <Button
                      variant="contained"
                      startIcon={<ReportProblemOutlinedIcon />}
                      component={RouterLink}
                      to="/report"
                      sx={{
                        bgcolor: COLORS.primary,
                        color: COLORS.secondary,
                        fontWeight: 700,
                        boxShadow: 'none',
                        '&:hover': { bgcolor: '#F3A530' },
                      }}
                    >
                      Report a Fault
                    </Button>
                  </Paper>
                ) : filteredReports.length === 0 ? (
                  <Paper
                    elevation={0}
                    sx={{
                      p: 4,
                      borderRadius: 3,
                      border: '1px solid',
                      borderColor: 'divider',
                      bgcolor: COLORS.paper,
                      textAlign: 'center',
                    }}
                  >
                    <Typography
                      variant="subtitle1"
                      sx={{ color: COLORS.secondary, fontWeight: 700, mb: 0.5 }}
                    >
                      No matching reports
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      Try another status filter or search query.
                    </Typography>
                    <Button
                      size="small"
                      variant="outlined"
                      onClick={handleClearFilters}
                      sx={{ borderColor: 'divider', color: COLORS.secondary, fontWeight: 600 }}
                    >
                      Reset filters
                    </Button>
                  </Paper>
                ) : (
                  <Stack spacing={1.75}>
                    {filteredReports.slice(0, 5).map((report) => (
                      <ReportCard key={report.id} report={report} />
                    ))}
                    {filteredReports.length > 5 && (
                      <Box sx={{ pt: 0.5, textAlign: 'center' }}>
                        <Button
                          size="small"
                          onClick={() => navigate('/reports')}
                          endIcon={<ArrowForwardIcon fontSize="small" />}
                          sx={{ color: COLORS.secondary, fontWeight: 700 }}
                        >
                          See all {filteredReports.length} matching reports
                        </Button>
                      </Box>
                    )}
                  </Stack>
                )}
              </Box>
            </Stack>
          </Grid>

          {/* Secondary Sidebar Column: Impact + Checklist + Safety Tip */}
          <Grid size={{ xs: 12, lg: 4 }}>
            <Stack spacing={2.5}>
              {/* Community Impact Widget */}
              <Paper
                elevation={0}
                sx={{
                  p: 2.5,
                  borderRadius: 3,
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: COLORS.paper,
                }}
              >
                {loading ? (
                  <Box>
                    <Skeleton variant="text" width={140} height={24} />
                    <Skeleton variant="text" width="80%" height={20} sx={{ mb: 1.5 }} />
                    <Skeleton variant="rectangular" height={8} sx={{ borderRadius: 4 }} />
                  </Box>
                ) : (
                  <Stack spacing={2}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center">
                      <Stack direction="row" spacing={1} alignItems="center">
                        <EmojiEventsOutlinedIcon sx={{ color: COLORS.warning, fontSize: 20 }} />
                        <Typography
                          variant="subtitle2"
                          sx={{ color: COLORS.secondary, fontWeight: 700 }}
                        >
                          Community Impact
                        </Typography>
                      </Stack>
                      <Chip
                        size="small"
                        label={communityImpact.badge}
                        sx={{
                          bgcolor: '#FFF5E4',
                          color: COLORS.secondary,
                          fontWeight: 700,
                          fontSize: '0.72rem',
                        }}
                      />
                    </Stack>

                    <Stack direction="row" divider={<Divider orientation="vertical" flexItem />} spacing={2}>
                      <Box sx={{ flex: 1 }}>
                        <Typography variant="h5" sx={{ color: COLORS.success, fontWeight: 800 }}>
                          {communityImpact.fixedLights}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Lights Fixed
                        </Typography>
                      </Box>
                      <Box sx={{ flex: 1 }}>
                        <Typography variant="h5" sx={{ color: COLORS.secondary, fontWeight: 800 }}>
                          {communityImpact.impactScore}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Impact Score
                        </Typography>
                      </Box>
                    </Stack>

                    <Box>
                      <LinearProgress
                        variant="determinate"
                        value={communityImpact.progress}
                        sx={{
                          height: 6,
                          borderRadius: 3,
                          bgcolor: '#EFECE4',
                          mb: 0.75,
                          '& .MuiLinearProgress-bar': {
                            borderRadius: 3,
                            bgcolor: COLORS.primary,
                          },
                        }}
                      />
                      <Typography variant="caption" color="text.secondary">
                        {communityImpact.nextLabel}
                      </Typography>
                    </Box>
                  </Stack>
                )}
              </Paper>

              {/* Minimal Submission Checklist (replaces redundant "Report a Fault" hero CTA) */}
              <Paper
                elevation={0}
                sx={{
                  p: 2.5,
                  borderRadius: 3,
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: COLORS.paper,
                }}
              >
                <Typography
                  variant="subtitle2"
                  sx={{ color: COLORS.secondary, fontWeight: 700, mb: 1.5 }}
                >
                  Faster Dispatch Checklist
                </Typography>
                <Stack spacing={1.25} sx={{ mb: 2 }}>
                  <Stack direction="row" spacing={1.25} alignItems="flex-start">
                    <AddAPhotoOutlinedIcon
                      sx={{ color: COLORS.warning, fontSize: 18, mt: 0.2 }}
                    />
                    <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.5 }}>
                      Attach a clear photo of the unlit lamp or pole damage.
                    </Typography>
                  </Stack>
                  <Stack direction="row" spacing={1.25} alignItems="flex-start">
                    <GpsFixedOutlinedIcon
                      sx={{ color: COLORS.warning, fontSize: 18, mt: 0.2 }}
                    />
                    <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.5 }}>
                      Confirm the GPS pin and add a nearby cross-street.
                    </Typography>
                  </Stack>
                </Stack>
                <Button
                  fullWidth
                  size="small"
                  variant="outlined"
                  component={RouterLink}
                  to="/report"
                  endIcon={<ArrowForwardIcon fontSize="small" />}
                  sx={{
                    borderColor: 'divider',
                    color: COLORS.secondary,
                    fontWeight: 700,
                    '&:hover': { borderColor: COLORS.secondary, bgcolor: COLORS.background },
                  }}
                >
                  Create submission
                </Button>
              </Paper>

              {/* Dismissible Neighborhood Safety Tip */}
              {!tipDismissed ? (
                <Collapse in={!tipDismissed}>
                  <Paper
                    elevation={0}
                    sx={{
                      p: 2.5,
                      borderRadius: 3,
                      border: '1px solid #FFE0AE',
                      bgcolor: '#FFF9EF',
                    }}
                  >
                    <Stack
                      direction="row"
                      justifyContent="space-between"
                      alignItems="center"
                      sx={{ mb: 1 }}
                    >
                      <Stack direction="row" spacing={0.75} alignItems="center">
                        <ShieldOutlinedIcon sx={{ color: COLORS.warning, fontSize: 18 }} />
                        <Typography
                          variant="caption"
                          sx={{ color: COLORS.warning, fontWeight: 800, letterSpacing: '0.04em' }}
                        >
                          SAFETY TIP
                        </Typography>
                      </Stack>
                      <IconButton
                        size="small"
                        aria-label="Dismiss safety tip"
                        onClick={() => setTipDismissed(true)}
                        sx={{ color: 'text.secondary', p: 0.25 }}
                      >
                        <CloseIcon sx={{ fontSize: 16 }} />
                      </IconButton>
                    </Stack>

                    <Typography
                      variant="body2"
                      sx={{ color: COLORS.secondary, fontWeight: 700, mb: 0.5 }}
                    >
                      {currentTip.title}
                    </Typography>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ display: 'block', lineHeight: 1.55, mb: 1.5 }}
                    >
                      {currentTip.body}
                    </Typography>

                    <Stack direction="row" justifyContent="space-between" alignItems="center">
                      <Typography variant="caption" color="text.secondary">
                        {tipIndex + 1} / {SAFETY_TIPS.length}
                      </Typography>
                      <Button
                        size="small"
                        endIcon={<NavigateNextIcon fontSize="small" />}
                        onClick={() => setTipIndex((prev) => (prev + 1) % SAFETY_TIPS.length)}
                        sx={{ color: COLORS.secondary, fontWeight: 700, minWidth: 0, px: 1 }}
                      >
                        Next
                      </Button>
                    </Stack>
                  </Paper>
                </Collapse>
              ) : (
                <Button
                  size="small"
                  startIcon={<TipsAndUpdatesOutlinedIcon fontSize="small" />}
                  onClick={() => setTipDismissed(false)}
                  sx={{ alignSelf: 'flex-start', color: 'text.secondary', fontWeight: 600 }}
                >
                  Show safety tip
                </Button>
              )}
            </Stack>
          </Grid>
        </Grid>
      </Container>
    </Box>
  );
}
