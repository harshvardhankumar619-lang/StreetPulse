/**
 * CategoryIcon — renders the correct MUI icon for a given category slug.
 * Keeps icon imports centralised so the report form and dashboard cards
 * don't each import the full MUI icon set independently.
 */
import type { SvgIconProps } from '@mui/material/SvgIcon';
import BlockIcon from '@mui/icons-material/Block';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import EcoOutlinedIcon from '@mui/icons-material/ForestOutlined';
import LightbulbOutlinedIcon from '@mui/icons-material/LightbulbOutlined';
import OpacityOutlinedIcon from '@mui/icons-material/OpacityOutlined';
import ParkOutlinedIcon from '@mui/icons-material/ParkOutlined';
import PetsOutlinedIcon from '@mui/icons-material/PetsOutlined';
import ReportProblemOutlinedIcon from '@mui/icons-material/ReportProblemOutlined';
import RoadOutlinedIcon from '@mui/icons-material/AddRoadOutlined';
import SecurityOutlinedIcon from '@mui/icons-material/SecurityOutlined';
import WcOutlinedIcon from '@mui/icons-material/WcOutlined';
import WeekendOutlinedIcon from '@mui/icons-material/WeekendOutlined';
import WaterOutlinedIcon from '@mui/icons-material/WaterOutlined';

const ICON_MAP: Record<string, React.ComponentType<SvgIconProps>> = {
  roads: RoadOutlinedIcon,
  garbage: DeleteOutlineIcon,
  water: OpacityOutlinedIcon,
  drainage: WaterOutlinedIcon,
  streetlight: LightbulbOutlinedIcon,
  public_property: WeekendOutlinedIcon,
  parks: ParkOutlinedIcon,
  public_toilets: WcOutlinedIcon,
  environment: EcoOutlinedIcon,
  stray_animals: PetsOutlinedIcon,
  encroachment: BlockIcon,
  public_safety: SecurityOutlinedIcon,
};

interface Props extends SvgIconProps {
  categorySlug: string;
}

export default function CategoryIcon({ categorySlug, ...rest }: Props) {
  const Icon = ICON_MAP[categorySlug] ?? ReportProblemOutlinedIcon;
  return <Icon {...rest} />;
}
