import React, { useState, useRef } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Alert from '@mui/material/Alert';
import CircularProgress from '@mui/material/CircularProgress';
import Stepper from '@mui/material/Stepper';
import Step from '@mui/material/Step';
import StepLabel from '@mui/material/StepLabel';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Grid from '@mui/material/Grid';
import Tooltip from '@mui/material/Tooltip';
import Divider from '@mui/material/Divider';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import CameraAltOutlinedIcon from '@mui/icons-material/CameraAltOutlined';
import FileUploadOutlinedIcon from '@mui/icons-material/FileUploadOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import MyLocationIcon from '@mui/icons-material/MyLocation';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import LocationMap from '../components/LocationMap';
import CategoryIcon from '../components/CategoryIcon';
import AIAnalysisCard from '../components/AIAnalysisCard';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { ISSUE_CATEGORIES, type IssueCategory, getCategoryLabel, getSubcategoryLabel } from '../lib/categories';
import { analysePhoto, type AIAnalysisResult } from '../lib/aiAnalysis';

const STEPS = ['Photograph', 'Category', 'Location', 'Review & Submit'];

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'];
const MAX_DESC = 500;

interface FormData {
  photo: File | null;
  photoPreview: string;
  categorySlug: string;
  subcategorySlug: string;
  description: string;
  lat: number | null;
  lng: number | null;
  locationDescription: string;
  confirmed: boolean;
}

const INITIAL_FORM: FormData = {
  photo: null,
  photoPreview: '',
  categorySlug: '',
  subcategorySlug: '',
  description: '',
  lat: null,
  lng: null,
  locationDescription: '',
  confirmed: false,
};

export default function ReportPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [activeStep, setActiveStep] = useState(0);
  const [form, setForm] = useState<FormData>(INITIAL_FORM);

  // AI state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<AIAnalysisResult | null>(null);
  const [aiError, setAiError] = useState('');
  const [aiApplied, setAiApplied] = useState(false);

  // Step errors
  const [photoError, setPhotoError] = useState('');
  const [categoryError, setCategoryError] = useState('');
  const [locationError, setLocationError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);

  const selectedCategory: IssueCategory | undefined = ISSUE_CATEGORIES.find(
    (c) => c.slug === form.categorySlug,
  );

  // ─── Photo handlers ───────────────────────────────────────────────────────
  const validateAndSetPhoto = (file: File) => {
    setPhotoError('');
    setAiResult(null);
    setAiError('');
    setAiApplied(false);

    if (!ALLOWED_TYPES.includes(file.type)) {
      setPhotoError('Please upload a JPEG, PNG, WebP or HEIC image.');
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setPhotoError('File is too large. Maximum size is 10 MB.');
      return;
    }
    const url = URL.createObjectURL(file);
    setForm((f) => ({ ...f, photo: file, photoPreview: url }));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) validateAndSetPhoto(file);
  };

  const removePhoto = () => {
    if (form.photoPreview) URL.revokeObjectURL(form.photoPreview);
    setForm((f) => ({ ...f, photo: null, photoPreview: '' }));
    setAiResult(null);
    setAiError('');
    setAiApplied(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  // ─── AI Analysis handler ──────────────────────────────────────────────────
  const handleAnalyse = async () => {
    if (!form.photo) return;
    setAiLoading(true);
    setAiError('');
    setAiResult(null);

    const outcome = await analysePhoto(form.photo);

    setAiLoading(false);

    if (!outcome.ok) {
      setAiError(outcome.message);
      return;
    }

    setAiResult(outcome.analysis);
  };

  /** Apply AI suggestions to the form fields (citizen can still edit after). */
  const applyAiSuggestions = () => {
    if (!aiResult) return;
    setForm((f) => ({
      ...f,
      categorySlug: aiResult.category,
      subcategorySlug: aiResult.subcategory,
      description: aiResult.description || f.description,
    }));
    setAiApplied(true);
    setCategoryError('');
  };

  // ─── GPS handler ──────────────────────────────────────────────────────────
  const requestGps = () => {
    setLocationError('');
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((f) => ({ ...f, lat: pos.coords.latitude, lng: pos.coords.longitude }));
        setGpsLoading(false);
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setLocationError('Location permission was denied. Please select the location manually on the map.');
        } else {
          setLocationError('Could not retrieve your location. You can select it manually on the map.');
        }
      },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  };

  const handleMapClick = (lat: number, lng: number) => {
    setLocationError('');
    setForm((f) => ({ ...f, lat, lng }));
  };

  // ─── Step navigation ──────────────────────────────────────────────────────
  const handleNext = () => {
    if (activeStep === 0) {
      if (!form.photo) { setPhotoError('Please add a photograph before continuing.'); return; }
      if (photoError) return;
    }
    if (activeStep === 1) {
      if (!form.categorySlug) { setCategoryError('Please select a category.'); return; }
      if (!form.subcategorySlug) { setCategoryError('Please select a subcategory.'); return; }
      setCategoryError('');
    }
    if (activeStep === 2) {
      if (form.lat === null || form.lng === null) {
        setLocationError('Please capture or select a location before continuing.');
        return;
      }
    }
    setActiveStep((s) => s + 1);
  };

  const handleBack = () => setActiveStep((s) => Math.max(0, s - 1));

  // ─── Submit ───────────────────────────────────────────────────────────────
  const handleSubmit = async () => {
    if (!form.photo || form.lat === null || form.lng === null || !user) return;
    setSubmitError('');
    setSubmitting(true);

    try {
      // 1. Upload photo
      const ext = form.photo.name.split('.').pop()?.toLowerCase() ?? 'jpg';
      const filePath = `${user.id}/${Date.now()}.${ext}`;
      const { error: uploadErr } = await supabase.storage
        .from('report-photos')
        .upload(filePath, form.photo, { upsert: false });

      if (uploadErr) throw new Error(`Photo upload failed: ${uploadErr.message}`);

      const { data: urlData } = supabase.storage.from('report-photos').getPublicUrl(filePath);
      const photoUrl = urlData.publicUrl;

      // 2. Insert report
      const { data: report, error: insertErr } = await supabase
        .from('reports')
        .insert({
          photo_url: photoUrl,
          latitude: form.lat,
          longitude: form.lng,
          location_description: form.locationDescription || null,
          category_slug: form.categorySlug,
          subcategory: form.subcategorySlug,
          fault_category: getCategoryLabel(form.categorySlug),
          description: form.description || null,
          status: 'submitted',
        })
        .select('id')
        .single();

      if (insertErr) throw new Error(`Failed to save report: ${insertErr.message}`);
      if (!report) throw new Error('Report was not saved. Please try again.');

      // 3. Insert initial status history
      await supabase.from('report_status_history').insert({
        report_id: report.id,
        status: 'submitted',
        note: 'Report received',
      });

      // 4. If we have AI analysis, save it linked to the report
      if (aiResult) {
        await supabase.from('report_ai_analysis').insert({
          report_id: report.id,
          detected_category: aiResult.category,
          detected_subcategory: aiResult.subcategory,
          generated_title: aiResult.title,
          generated_description: aiResult.description,
          suggested_severity: aiResult.severity,
          suggested_department: aiResult.suggested_department,
          confidence: aiResult.confidence,
          is_civic_issue: aiResult.is_civic_issue,
          model_name: 'gemini-1.5-flash',
          // Store what the citizen actually chose
          citizen_confirmed_category: form.categorySlug,
          citizen_confirmed_subcategory: form.subcategorySlug,
          citizen_confirmed_description: form.description || null,
        });
      }

      navigate(`/success/${report.id}`);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      setSubmitting(false);
    }
  };

  // ─── Render ───────────────────────────────────────────────────────────────
  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#F0F3F6', pb: 8 }}>
      {/* Top bar */}
      <Box sx={{ bgcolor: 'secondary.main', py: 2, px: { xs: 2, md: 4 } }}>
        <Container maxWidth="md" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Button
            component={RouterLink}
            to="/dashboard"
            startIcon={<ArrowBackIcon />}
            sx={{ color: 'rgba(250,250,247,0.7)', '&:hover': { color: '#FAFAF7' } }}
          >
            Back to Dashboard
          </Button>
          <Typography variant="body2" sx={{ color: 'rgba(250,250,247,0.5)' }}>
            Step {activeStep + 1} of {STEPS.length}
          </Typography>
        </Container>
      </Box>

      <Container maxWidth="md" sx={{ pt: 5 }}>
        {/* Stepper */}
        <Stepper activeStep={activeStep} sx={{ mb: 5 }}>
          {STEPS.map((label) => (
            <Step key={label}>
              <StepLabel
                sx={{
                  '& .MuiStepLabel-label': { fontWeight: 600, fontSize: { xs: '0.75rem', sm: '0.875rem' } },
                  '& .MuiStepIcon-root.Mui-active': { color: 'primary.main' },
                  '& .MuiStepIcon-root.Mui-completed': { color: 'success.main' },
                }}
              >
                {label}
              </StepLabel>
            </Step>
          ))}
        </Stepper>

        {/* ── Step 1: Photo + AI Analysis ───────────────────────────────────── */}
        {activeStep === 0 && (
          <Paper elevation={0} sx={{ p: { xs: 3, md: 5 }, borderRadius: 3, border: '1px solid', borderColor: 'divider' }}>
            <Typography variant="h4" sx={{ color: 'secondary.main', mb: 1, fontWeight: 700 }}>
              Photograph the issue
            </Typography>
            <Typography variant="body1" sx={{ color: 'text.secondary', mb: 4 }}>
              A clear photograph helps authorities understand the problem. Use AI to auto-detect the issue category.
            </Typography>

            {/* Photo upload area */}
            {!form.photo ? (
              <Box
                sx={{
                  border: '2px dashed',
                  borderColor: photoError ? 'error.main' : 'divider',
                  borderRadius: 3,
                  p: { xs: 4, md: 6 },
                  textAlign: 'center',
                  cursor: 'pointer',
                  bgcolor: 'background.default',
                  transition: 'border-color 0.2s, background 0.2s',
                  '&:hover': { borderColor: 'primary.main', bgcolor: 'rgba(255,181,71,0.04)' },
                }}
                onClick={() => fileInputRef.current?.click()}
              >
                <CameraAltOutlinedIcon sx={{ fontSize: 48, color: 'text.disabled', mb: 2 }} />
                <Typography variant="h6" sx={{ color: 'text.secondary', mb: 1 }}>
                  Add a photograph
                </Typography>
                <Typography variant="body2" sx={{ color: 'text.disabled', mb: 3 }}>
                  JPEG, PNG, WebP or HEIC · Up to 10 MB
                </Typography>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} justifyContent="center">
                  <Button
                    variant="contained"
                    color="primary"
                    startIcon={<CameraAltOutlinedIcon />}
                    onClick={(e) => { e.stopPropagation(); cameraInputRef.current?.click(); }}
                  >
                    Take Photo
                  </Button>
                  <Button
                    variant="outlined"
                    startIcon={<FileUploadOutlinedIcon />}
                    onClick={(e) => { e.stopPropagation(); fileInputRef.current?.click(); }}
                  >
                    Upload Image
                  </Button>
                </Stack>
              </Box>
            ) : (
              <Box>
                {/* Photo preview */}
                <Box sx={{ position: 'relative', mb: 3 }}>
                  <Box
                    component="img"
                    src={form.photoPreview}
                    alt="Selected issue photo"
                    sx={{ width: '100%', maxHeight: 360, objectFit: 'cover', borderRadius: 2, display: 'block' }}
                  />
                  <Box sx={{ position: 'absolute', top: 12, right: 12, display: 'flex', gap: 1 }}>
                    <Button
                      variant="contained"
                      size="small"
                      startIcon={<FileUploadOutlinedIcon />}
                      onClick={() => fileInputRef.current?.click()}
                      sx={{ bgcolor: 'rgba(16,28,44,0.85)', color: '#FAFAF7', '&:hover': { bgcolor: 'secondary.main' } }}
                    >
                      Replace
                    </Button>
                    <IconButton
                      onClick={removePhoto}
                      sx={{ bgcolor: 'rgba(201,67,67,0.85)', color: '#FAFAF7', '&:hover': { bgcolor: 'error.main' } }}
                      size="small"
                    >
                      <DeleteOutlineIcon fontSize="small" />
                    </IconButton>
                  </Box>
                  <Chip
                    icon={<CheckCircleOutlinedIcon />}
                    label="Photo added"
                    color="success"
                    size="small"
                    sx={{ position: 'absolute', bottom: 12, left: 12 }}
                  />
                </Box>

                {/* AI Analysis section */}
                <Divider sx={{ mb: 3 }}>
                  <Chip
                    icon={<AutoAwesomeIcon sx={{ fontSize: 14 }} />}
                    label="AI-Powered Analysis"
                    size="small"
                    sx={{ fontWeight: 600, fontSize: '0.75rem', color: 'secondary.main' }}
                  />
                </Divider>

                {/* Analyse button — only shown if no result yet */}
                {!aiResult && !aiLoading && (
                  <Box sx={{ textAlign: 'center', mb: 2 }}>
                    <Button
                      variant="contained"
                      size="large"
                      startIcon={<AutoAwesomeIcon />}
                      onClick={handleAnalyse}
                      disabled={aiLoading}
                      sx={{
                        fontWeight: 700,
                        bgcolor: 'secondary.main',
                        color: '#FAFAF7',
                        px: 4,
                        '&:hover': { bgcolor: '#1a2d47' },
                      }}
                    >
                      Analyse with AI
                    </Button>
                    <Typography variant="caption" sx={{ display: 'block', color: 'text.disabled', mt: 1 }}>
                      Automatically detect the issue type, severity and department
                    </Typography>
                  </Box>
                )}

                {/* Loading state */}
                {aiLoading && (
                  <Box sx={{ textAlign: 'center', py: 3 }}>
                    <CircularProgress size={36} sx={{ color: 'primary.main', mb: 2 }} />
                    <Typography variant="body2" color="text.secondary">
                      Analysing photograph with AI…
                    </Typography>
                    <Typography variant="caption" color="text.disabled">
                      This usually takes a few seconds
                    </Typography>
                  </Box>
                )}

                {/* AI error */}
                {aiError && !aiLoading && (
                  <Box sx={{ mb: 2 }}>
                    <Alert
                      severity="warning"
                      action={
                        <Button color="inherit" size="small" onClick={handleAnalyse}>
                          Retry
                        </Button>
                      }
                    >
                      {aiError}
                    </Alert>
                    <Typography variant="caption" sx={{ color: 'text.disabled', mt: 1, display: 'block', textAlign: 'center' }}>
                      You can continue without AI analysis and select the category manually.
                    </Typography>
                  </Box>
                )}

                {/* AI Result */}
                {aiResult && !aiLoading && (
                  <Box>
                    <AIAnalysisCard analysis={aiResult} />

                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mt: 2 }}>
                      {!aiApplied ? (
                        <Button
                          variant="contained"
                          color="primary"
                          startIcon={<CheckCircleIcon />}
                          onClick={applyAiSuggestions}
                          sx={{ fontWeight: 700, flex: 1 }}
                        >
                          Apply AI Suggestions
                        </Button>
                      ) : (
                        <Button
                          variant="outlined"
                          color="success"
                          startIcon={<CheckCircleOutlinedIcon />}
                          disabled
                          sx={{ flex: 1 }}
                        >
                          AI Suggestions Applied
                        </Button>
                      )}
                      <Button
                        variant="outlined"
                        startIcon={<EditOutlinedIcon />}
                        onClick={() => {
                          setActiveStep(1);
                        }}
                        sx={{ color: 'text.secondary', borderColor: 'divider' }}
                      >
                        Edit Manually
                      </Button>
                      <Button
                        size="small"
                        onClick={handleAnalyse}
                        sx={{ color: 'text.disabled' }}
                      >
                        Re-analyse
                      </Button>
                    </Stack>
                  </Box>
                )}
              </Box>
            )}

            <input ref={fileInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleFileChange} />
            <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" style={{ display: 'none' }} onChange={handleFileChange} />

            {photoError && <Alert severity="error" sx={{ mt: 2 }}>{photoError}</Alert>}

            <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 4 }}>
              <Button
                variant="contained"
                color="primary"
                size="large"
                endIcon={<ArrowForwardIcon />}
                onClick={handleNext}
                sx={{ fontWeight: 700 }}
              >
                Continue
              </Button>
            </Box>
          </Paper>
        )}

        {/* ── Step 2: Category ──────────────────────────────────────────────── */}
        {activeStep === 1 && (
          <Paper elevation={0} sx={{ p: { xs: 3, md: 5 }, borderRadius: 3, border: '1px solid', borderColor: 'divider' }}>
            <Typography variant="h4" sx={{ color: 'secondary.main', mb: 1, fontWeight: 700 }}>
              What type of issue is this?
            </Typography>
            <Typography variant="body1" sx={{ color: 'text.secondary', mb: 1 }}>
              Select the category that best describes the problem.
            </Typography>

            {/* AI suggestion banner */}
            {aiApplied && aiResult && (
              <Alert
                icon={<AutoAwesomeIcon fontSize="small" />}
                severity="info"
                sx={{ mb: 3, bgcolor: 'rgba(255,181,71,0.08)', color: 'secondary.main', border: '1px solid rgba(255,181,71,0.3)', '& .MuiAlert-icon': { color: 'primary.main' } }}
              >
                AI suggested <strong>{getCategoryLabel(aiResult.category)}</strong> — you can change this below.
              </Alert>
            )}

            {categoryError && <Alert severity="error" sx={{ mb: 3 }}>{categoryError}</Alert>}

            {/* Category grid */}
            <Grid container spacing={1.5} sx={{ mb: 4 }}>
              {ISSUE_CATEGORIES.map((cat) => {
                const isSelected = form.categorySlug === cat.slug;
                const isAiSuggested = aiResult?.category === cat.slug;
                return (
                  <Grid key={cat.slug} size={{ xs: 6, sm: 4, md: 3 }}>
                    <Tooltip title={cat.description} placement="top" arrow>
                      <Paper
                        elevation={0}
                        onClick={() => {
                          setCategoryError('');
                          setForm((f) => ({
                            ...f,
                            categorySlug: cat.slug,
                            subcategorySlug: f.categorySlug !== cat.slug ? '' : f.subcategorySlug,
                          }));
                        }}
                        sx={{
                          p: 2,
                          borderRadius: 2,
                          border: '2px solid',
                          borderColor: isSelected ? 'primary.main' : 'divider',
                          bgcolor: isSelected ? 'rgba(255,181,71,0.08)' : 'background.paper',
                          cursor: 'pointer',
                          textAlign: 'center',
                          position: 'relative',
                          transition: 'border-color 0.15s, background 0.15s',
                          '&:hover': {
                            borderColor: isSelected ? 'primary.main' : 'rgba(255,181,71,0.5)',
                            bgcolor: 'rgba(255,181,71,0.04)',
                          },
                          userSelect: 'none',
                        }}
                      >
                        {isAiSuggested && !isSelected && (
                          <Box
                            sx={{
                              position: 'absolute',
                              top: 6,
                              right: 6,
                              width: 8,
                              height: 8,
                              borderRadius: '50%',
                              bgcolor: 'primary.main',
                            }}
                          />
                        )}
                        <CategoryIcon
                          categorySlug={cat.slug}
                          sx={{ fontSize: 28, color: isSelected ? 'primary.main' : 'text.secondary', mb: 0.75 }}
                        />
                        <Typography
                          variant="caption"
                          sx={{
                            fontWeight: isSelected ? 700 : 500,
                            color: isSelected ? 'secondary.main' : 'text.secondary',
                            display: 'block',
                            lineHeight: 1.3,
                          }}
                        >
                          {cat.label}
                        </Typography>
                        {isSelected && <CheckCircleIcon sx={{ fontSize: 14, color: 'primary.main', mt: 0.5 }} />}
                      </Paper>
                    </Tooltip>
                  </Grid>
                );
              })}
            </Grid>

            {/* Subcategory */}
            {selectedCategory && (
              <Box sx={{ mb: 3 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'secondary.main', mb: 1.5 }}>
                  Specify the issue within {selectedCategory.label}
                </Typography>
                <Stack direction="row" flexWrap="wrap" gap={1}>
                  {selectedCategory.subcategories.map((sub) => {
                    const isSelected = form.subcategorySlug === sub.slug;
                    return (
                      <Chip
                        key={sub.slug}
                        label={sub.label}
                        onClick={() => {
                          setCategoryError('');
                          setForm((f) => ({ ...f, subcategorySlug: sub.slug }));
                        }}
                        variant={isSelected ? 'filled' : 'outlined'}
                        color={isSelected ? 'primary' : 'default'}
                        sx={{
                          fontWeight: isSelected ? 700 : 500,
                          borderColor: isSelected ? 'primary.main' : 'divider',
                          cursor: 'pointer',
                        }}
                      />
                    );
                  })}
                </Stack>
              </Box>
            )}

            {/* Description */}
            <TextField
              label="Describe the problem (optional)"
              fullWidth
              multiline
              rows={3}
              value={form.description}
              onChange={(e) => {
                if (e.target.value.length <= MAX_DESC) {
                  setForm((f) => ({ ...f, description: e.target.value }));
                }
              }}
              placeholder="e.g. The pothole has been here for over two weeks and is very deep. Vehicles are swerving to avoid it."
              helperText={`${form.description.length} / ${MAX_DESC} characters${aiApplied ? ' · Pre-filled by AI — feel free to edit' : ''}`}
              sx={{ mt: 1 }}
            />

            <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 4 }}>
              <Button startIcon={<ArrowBackIcon />} onClick={handleBack} sx={{ color: 'text.secondary' }}>
                Back
              </Button>
              <Button
                variant="contained"
                color="primary"
                size="large"
                endIcon={<ArrowForwardIcon />}
                onClick={handleNext}
                sx={{ fontWeight: 700 }}
              >
                Continue
              </Button>
            </Box>
          </Paper>
        )}

        {/* ── Step 3: Location ──────────────────────────────────────────────── */}
        {activeStep === 2 && (
          <Paper elevation={0} sx={{ p: { xs: 3, md: 5 }, borderRadius: 3, border: '1px solid', borderColor: 'divider' }}>
            <Typography variant="h4" sx={{ color: 'secondary.main', mb: 1, fontWeight: 700 }}>
              Where is the issue?
            </Typography>
            <Typography variant="body1" sx={{ color: 'text.secondary', mb: 4 }}>
              Use your GPS location or select a point on the map. You can adjust the pin by clicking or dragging.
            </Typography>

            <Button
              variant="contained"
              color="primary"
              size="large"
              startIcon={
                gpsLoading
                  ? <CircularProgress size={18} sx={{ color: 'secondary.main' }} />
                  : <MyLocationIcon />
              }
              onClick={requestGps}
              disabled={gpsLoading}
              sx={{ mb: 3, fontWeight: 700 }}
              fullWidth
            >
              {gpsLoading ? 'Capturing location…' : 'Use My Current Location'}
            </Button>

            {locationError && <Alert severity="warning" sx={{ mb: 2 }}>{locationError}</Alert>}

            <Box sx={{ mb: 2 }}>
              <Typography variant="caption" sx={{ color: 'text.secondary', mb: 1, display: 'block' }}>
                {form.lat && form.lng
                  ? 'Click anywhere or drag the pin to adjust the location.'
                  : 'Click on the map to set a location manually.'}
              </Typography>
              <LocationMap
                lat={form.lat ?? 20.5937}
                lng={form.lng ?? 78.9629}
                onLocationChange={handleMapClick}
                interactive
                height={320}
              />
            </Box>

            {form.lat !== null && form.lng !== null && (
              <Paper
                elevation={0}
                sx={{ p: 2, bgcolor: '#F0F3F6', borderRadius: 2, display: 'flex', alignItems: 'center', gap: 1.5, mb: 3 }}
              >
                <CheckCircleOutlinedIcon sx={{ color: 'success.main' }} />
                <Box>
                  <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
                    Location captured
                  </Typography>
                  <Typography variant="body2" sx={{ fontFamily: 'monospace', fontWeight: 600, color: 'secondary.main' }}>
                    {form.lat.toFixed(6)}°, {form.lng.toFixed(6)}°
                  </Typography>
                </Box>
              </Paper>
            )}

            <TextField
              label="Nearby landmark or street name (optional)"
              fullWidth
              value={form.locationDescription}
              onChange={(e) => setForm((f) => ({ ...f, locationDescription: e.target.value }))}
              placeholder="e.g. Near Rajiv Chowk Metro Station, Main Bazaar Road"
              helperText="Help authorities identify the exact spot."
              sx={{ mb: 1 }}
            />

            <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 4 }}>
              <Button startIcon={<ArrowBackIcon />} onClick={handleBack} sx={{ color: 'text.secondary' }}>
                Back
              </Button>
              <Button
                variant="contained"
                color="primary"
                size="large"
                endIcon={<ArrowForwardIcon />}
                onClick={handleNext}
                sx={{ fontWeight: 700 }}
              >
                Continue
              </Button>
            </Box>
          </Paper>
        )}

        {/* ── Step 4: Review & Submit ───────────────────────────────────────── */}
        {activeStep === 3 && (
          <Paper elevation={0} sx={{ p: { xs: 3, md: 5 }, borderRadius: 3, border: '1px solid', borderColor: 'divider' }}>
            <Typography variant="h4" sx={{ color: 'secondary.main', mb: 1, fontWeight: 700 }}>
              Review your report
            </Typography>
            <Typography variant="body1" sx={{ color: 'text.secondary', mb: 4 }}>
              Check the details below before submitting.
            </Typography>

            <Stack spacing={2.5} sx={{ mb: 4 }}>
              {/* Photo */}
              <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start' }}>
                <Box
                  component="img"
                  src={form.photoPreview}
                  alt="Issue photo"
                  sx={{ width: 88, height: 88, objectFit: 'cover', borderRadius: 2, flexShrink: 0, border: '1px solid', borderColor: 'divider' }}
                />
                <Box>
                  <Typography variant="caption" sx={{ color: 'text.disabled', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                    Photograph
                  </Typography>
                  <Typography variant="body2" sx={{ color: 'text.primary', mt: 0.25 }}>
                    {form.photo?.name}
                  </Typography>
                  {aiResult && (
                    <Chip
                      icon={<AutoAwesomeIcon sx={{ fontSize: 12 }} />}
                      label="AI analysed"
                      size="small"
                      sx={{ mt: 0.75, fontSize: '0.7rem', height: 20, bgcolor: 'rgba(255,181,71,0.12)', color: '#B66A08', fontWeight: 600 }}
                    />
                  )}
                </Box>
              </Box>

              {/* Category */}
              <Box>
                <Typography variant="caption" sx={{ color: 'text.disabled', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  Category
                </Typography>
                <Stack direction="row" alignItems="center" spacing={1} sx={{ mt: 0.5 }}>
                  <CategoryIcon categorySlug={form.categorySlug} sx={{ fontSize: 20, color: 'primary.main' }} />
                  <Typography variant="body2" sx={{ fontWeight: 600, color: 'secondary.main' }}>
                    {getCategoryLabel(form.categorySlug)}
                  </Typography>
                  <Typography variant="body2" sx={{ color: 'text.secondary' }}>·</Typography>
                  <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                    {getSubcategoryLabel(form.categorySlug, form.subcategorySlug)}
                  </Typography>
                </Stack>
              </Box>

              {/* Description */}
              {form.description && (
                <Box>
                  <Typography variant="caption" sx={{ color: 'text.disabled', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                    Description
                  </Typography>
                  <Typography variant="body2" sx={{ color: 'text.primary', mt: 0.25 }}>
                    {form.description}
                  </Typography>
                </Box>
              )}

              {/* AI severity (informational) */}
              {aiResult && aiApplied && (
                <Box>
                  <Typography variant="caption" sx={{ color: 'text.disabled', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                    AI Severity Estimate
                  </Typography>
                  <Typography variant="body2" sx={{ color: 'text.primary', mt: 0.25 }}>
                    {aiResult.severity} — {aiResult.suggested_department}
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'text.disabled' }}>
                    Advisory only. Final severity is determined by an administrator.
                  </Typography>
                </Box>
              )}

              {/* Location */}
              <Box>
                <Typography variant="caption" sx={{ color: 'text.disabled', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  Location
                </Typography>
                <Typography variant="body2" sx={{ fontFamily: 'monospace', color: 'text.primary', mt: 0.25 }}>
                  {form.lat?.toFixed(6)}°, {form.lng?.toFixed(6)}°
                </Typography>
                {form.locationDescription && (
                  <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.25 }}>
                    {form.locationDescription}
                  </Typography>
                )}
              </Box>
            </Stack>

            <FormControlLabel
              control={
                <Checkbox
                  checked={form.confirmed}
                  onChange={(e) => setForm((f) => ({ ...f, confirmed: e.target.checked }))}
                  color="primary"
                />
              }
              label={
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  I confirm that the information above is accurate to the best of my knowledge.
                </Typography>
              }
              sx={{ mb: 3 }}
            />

            {submitError && <Alert severity="error" sx={{ mb: 3 }}>{submitError}</Alert>}

            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Button startIcon={<ArrowBackIcon />} onClick={handleBack} sx={{ color: 'text.secondary' }}>
                Back
              </Button>
              <Button
                variant="contained"
                color="primary"
                size="large"
                onClick={handleSubmit}
                disabled={submitting || !form.confirmed}
                sx={{ fontWeight: 700, px: 5 }}
              >
                {submitting
                  ? <><CircularProgress size={20} sx={{ color: 'secondary.main', mr: 1 }} />Submitting…</>
                  : 'Submit Report'}
              </Button>
            </Box>
          </Paper>
        )}
      </Container>
    </Box>
  );
}
