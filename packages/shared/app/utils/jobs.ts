export const JOB_CATEGORIES = [
  { label: 'Retail & Sales', value: 'retail_sales' },
  { label: 'Logistics & Delivery', value: 'logistics' },
  { label: 'Hospitality & Food', value: 'hospitality' },
  { label: 'Technology & IT', value: 'tech' },
  { label: 'Admin & Operations', value: 'admin' },
  { label: 'Construction & Trades', value: 'trades' },
  { label: 'Finance & Accounting', value: 'finance' },
  { label: 'Marketing & Media', value: 'marketing' },
  { label: 'Healthcare', value: 'healthcare' },
  { label: 'Other', value: 'other' }
] as const

export const JOB_TYPES = [
  { label: 'Full-time', value: 'full_time' },
  { label: 'Part-time', value: 'part_time' },
  { label: 'Contract', value: 'contract' },
  { label: 'Internship', value: 'internship' },
  { label: 'Temporary', value: 'temporary' }
] as const

export const WORK_MODES = [
  { label: 'On-site', value: 'on_site' },
  { label: 'Hybrid', value: 'hybrid' },
  { label: 'Remote', value: 'remote' }
] as const

export const APPLICATION_STATUSES = [
  { label: 'Applied', value: 'applied', color: 'info' },
  { label: 'Under Review', value: 'reviewing', color: 'primary' },
  { label: 'Interview', value: 'interview', color: 'warning' },
  { label: 'Offered', value: 'offered', color: 'success' },
  { label: 'Rejected', value: 'rejected', color: 'error' }
] as const

export const JOB_TRACKS = [
  {
    label: 'Corporate & Office',
    value: 'corporate',
    icon: 'i-mdi-domain',
    description: 'Office, tech, finance, marketing & management roles'
  },
  {
    label: 'Skilled Trades & Blue-Collar',
    value: 'blue_collar',
    icon: 'i-mdi-hard-hat',
    description: 'Drivers, artisans, technicians, hospitality, security & field staff'
  }
] as const

export type JobTrack = (typeof JOB_TRACKS)[number]['value']

export const BLUE_COLLAR_CATEGORIES = [
  { label: 'Drivers & Dispatch Riders', value: 'drivers_dispatch' },
  { label: 'Electricians & AC Technicians', value: 'electrical_ac' },
  { label: 'Plumbers & Carpenters', value: 'plumbing_carpentry' },
  { label: 'Construction, Mason & Painting', value: 'construction_mason' },
  { label: 'Auto Mechanic & Panel Beating', value: 'auto_mechanic' },
  { label: 'Security & Facility Guard', value: 'security_facility' },
  { label: 'Domestic, Nanny & Cleaning', value: 'domestic_cleaning' },
  { label: 'Chefs, Bakers & Kitchen Staff', value: 'chefs_catering' },
  { label: 'Tailoring, Hair & Beauty', value: 'tailoring_beauty' },
  { label: 'Factory, Warehouse & Loader', value: 'warehouse_factory' },
  { label: 'Sales Attendant & Cashier', value: 'store_attendant' },
  { label: 'Other Skilled Trade', value: 'other_trade' }
] as const

export function getJobCategoryLabel(value?: string | null): string {
  return JOB_CATEGORIES.find(c => c.value === value)?.label ?? 'General'
}

export function getJobTypeLabel(value?: string | null): string {
  return JOB_TYPES.find(t => t.value === value)?.label ?? 'Full-time'
}

export function getWorkModeLabel(value?: string | null): string {
  return WORK_MODES.find(m => m.value === value)?.label ?? 'On-site'
}

export function formatJobSalary(job: {
  salary_min?: number | null
  salary_max?: number | null
  salary_period?: string | null
  hide_salary?: boolean | null
}): string {
  if (job.hide_salary || (!job.salary_min && !job.salary_max)) {
    return 'Competitive Salary'
  }
  const fmt = (n: number) =>
    new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      maximumFractionDigits: 0
    }).format(n)

  const period = job.salary_period || 'month'
  if (job.salary_min && job.salary_max && job.salary_max > job.salary_min) {
    return `${fmt(Number(job.salary_min))} – ${fmt(Number(job.salary_max))} / ${period}`
  }
  const single = Number(job.salary_min || job.salary_max || 0)
  return `${fmt(single)} / ${period}`
}

export function getJobListingStatusBadge(status?: string | null) {
  switch (status) {
    case 'closed': {
      return {
        label: 'Position Filled',
        color: 'error' as const,
        icon: 'i-mdi-account-check-outline'
      }
    }
    case 'paused': {
      return {
        label: 'Applications Paused',
        color: 'warning' as const,
        icon: 'i-mdi-pause-circle-outline'
      }
    }
    default: {
      return {
        label: 'Open',
        color: 'success' as const,
        icon: 'i-mdi-check-decagram-outline'
      }
    }
  }
}

export function formatJobOpenings(job: {
  openings_count?: number | null
  filled_count?: number | null
  status?: string | null
}): string {
  const total = Math.max(1, Number(job.openings_count ?? 1))
  const filled = Math.max(0, Number(job.filled_count ?? 0))
  const remaining = Math.max(0, total - filled)

  if (job.status === 'closed' || remaining === 0) {
    return total === 1 ? '1 position filled' : `All ${total} positions filled`
  }

  if (total === 1) {
    return '1 opening'
  }

  if (filled === 0) {
    return `${total} openings`
  }

  return `${remaining} of ${total} spots left`
}

export function getJobTrackBadge(track?: string | null) {
  if (track === 'blue_collar') {
    return {
      label: 'Skilled Trade / Blue-Collar',
      shortLabel: 'Blue-Collar',
      color: 'warning' as const,
      icon: 'i-mdi-hard-hat'
    }
  }
  return {
    label: 'Corporate & Office',
    shortLabel: 'Corporate',
    color: 'info' as const,
    icon: 'i-mdi-domain'
  }
}

export function getAnyJobCategoryLabel(value?: string | null): string {
  if (!value) {
    return 'General'
  }
  const trade = BLUE_COLLAR_CATEGORIES.find(c => c.value === value)
  if (trade) {
    return trade.label
  }
  return getJobCategoryLabel(value)
}
