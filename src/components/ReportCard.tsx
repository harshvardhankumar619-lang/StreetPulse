import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import ImageNotSupportedOutlinedIcon from '@mui/icons-material/ImageNotSupportedOutlined';
import { Link as RouterLink } from 'react-router-dom';
import type { Report } from '../lib/types';
import { formatCategory, formatSubcategory, formatDate, locationLabel } from '../lib/reportUtils';
import CategoryIcon from './CategoryIcon';
import StatusChip from './StatusChip';

export default function ReportCard({ report }: { report: Report }) {
  const categorySlug = report.category_slug ?? 'streetlight';

  return (
    <Paper
      elevation={0}
      sx={{
        p: { xs: 2, sm: 2.5 },
        borderRadius: 2,
        border: '1px solid',
        borderColor: 'divider',
        display: 'flex',
        gap: 2,
        alignItems: 'center',
        transition: 'box-shadow 0.15s',
        '&:hover': { boxShadow: '0 2px 12px rgba(16,28,44,0.08)' },
      }}
    >
      {/* Photo or category icon fallback */}
      {report.photo_url ? (
        <Box
          component="img"
          src={report.photo_url}
          alt=""
          sx={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 1.5, flexShrink: 0 }}
        />
      ) : (
        <Box
          sx={{
            width: 72,
            height: 72,
            borderRadius: 1.5,
            bgcolor: 'grey.100',
            color: 'text.disabled',
            display: 'grid',
            placeItems: 'center',
            flexShrink: 0,
          }}
        >
          <ImageNotSupportedOutlinedIcon />
        </Box>
      )}

      {/* Text content */}
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Stack direction="row" alignItems="center" spacing={0.75} sx={{ mb: 0.25 }}>
          <CategoryIcon categorySlug={categorySlug} sx={{ fontSize: 15, color: 'primary.main', flexShrink: 0 }} />
          <Typography
            variant="subtitle2"
            sx={{
              fontWeight: 700,
              color: 'secondary.main',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {formatCategory(report)}
          </Typography>
        </Stack>

        {/* Subcategory */}
        {formatSubcategory(report) && (
          <Typography
            variant="caption"
            sx={{ color: 'text.secondary', display: 'block', mb: 0.25 }}
          >
            {formatSubcategory(report)}
          </Typography>
        )}

        <Typography
          variant="body2"
          sx={{ color: 'text.secondary', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
        >
          {locationLabel(report)}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.disabled' }}>
          {report.reference_number} · {formatDate(report.created_at)}
        </Typography>
      </Box>

      {/* Status + action */}
      <Stack alignItems={{ xs: 'flex-end', sm: 'center' }} spacing={0.75} flexShrink={0}>
        <StatusChip status={report.status} />
        <Button
          component={RouterLink}
          to={`/reports/${report.id}`}
          size="small"
          endIcon={<ArrowForwardIcon />}
          sx={{ color: 'primary.dark', minWidth: 0, px: 0 }}
        >
          <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>View Details</Box>
          <Box component="span" sx={{ display: { xs: 'inline', sm: 'none' } }}>View</Box>
        </Button>
      </Stack>
    </Paper>
  );
}
