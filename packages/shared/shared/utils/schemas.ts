// oxlint-disable unicorn/max-nested-calls
import { z } from 'zod'

export interface ImageValidatorConfig {
  minDimensions?: { width: number; height: number }
  maxDimensions?: { width: number; height: number }
  maxFileSize?: number
  acceptedTypes?: string[]
  maxFilesCount?: number
  existFilesLength?: number
}

export type ImageValidateFn = (
  files: File[],
  config: ImageValidatorConfig
) => Promise<{ validFiles: File[]; errors: string[] }>

export function createImageFilesSchema(
  config: ImageValidatorConfig,
  options?: {
    required?: boolean
    existingCount?: () => number
    validateFn?: ImageValidateFn
  }
) {
  return z.unknown().superRefine(async (val, ctx) => {
    const existing = options?.existingCount?.() ?? 0
    const files = Array.isArray(val)
      ? val.filter((f): f is File => typeof File !== 'undefined' && f instanceof File)
      : typeof File !== 'undefined' && val instanceof File
        ? [val]
        : []

    if (files.length === 0 && existing === 0) {
      if (options?.required !== false) {
        ctx.addIssue({
          code: 'custom',
          message: 'Please select at least one image.'
        })
      }
      return
    }

    if (files.length === 0) {
      return
    }

    if (options?.validateFn) {
      const { errors } = await options.validateFn(files, {
        ...config,
        existFilesLength: existing
      })

      for (const msg of errors) {
        ctx.addIssue({
          code: 'custom',
          message: msg
        })
      }
    }
  })
}

export function createWithdrawAmountSchema(minPayout: () => number, maxAvailable: () => number) {
  return z.object({
    amount: z
      .number({ error: 'Enter a valid withdrawal amount' })
      .refine(val => val >= minPayout(), {
        message: 'Amount is below the minimum withdrawal threshold'
      })
      .refine(val => val <= maxAvailable(), {
        message: 'Amount exceeds your available balance'
      })
  })
}

export const storeSettingsSchema = z.object({
  businessName: z
    .string()
    .trim()
    .min(2, 'Store / business name must be at least 2 characters')
    .max(80, 'Store / business name is too long'),
  slug: z
    .string()
    .trim()
    .min(3, 'Store handle must be at least 3 characters')
    .max(50, 'Store handle must be 50 characters or less')
    .regex(/^[a-z0-9-]+$/, 'Only lowercase letters, numbers, and hyphens are allowed'),
  description: z
    .string()
    .trim()
    .max(500, 'Store description must be 500 characters or less')
    .optional()
    .or(z.literal('')),
  supportPhone: z
    .string()
    .trim()
    .regex(/^(?:\+234|0)[789][01]\d{8}$/, 'Enter a valid Nigerian phone number (e.g. 08012345678)'),
  supportEmail: z.string().trim().email('Enter a valid support email address'),
  state: z.union([z.string().min(1), z.number()]).refine(val => String(val).trim().length > 0, {
    message: 'Please select your state'
  }),
  city: z.string().trim().min(2, 'Please enter your city or town'),
  isActive: z.boolean()
})

export const rentalListingSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Listing title must be at least 3 characters')
    .max(120, 'Listing title is too long'),
  category: z.enum(['car', 'motorcycle', 'equipment', 'event_gear', 'property', 'other'], {
    message: 'Please select a valid rental category'
  }),
  description: z
    .string()
    .trim()
    .max(1500, 'Description must be 1,500 characters or less')
    .optional()
    .or(z.literal('')),
  images: createImageFilesSchema(
    {
      minDimensions: { width: 300, height: 200 },
      maxDimensions: { width: 8000, height: 8000 },
      maxFileSize: 5 * 1024 * 1024,
      acceptedTypes: ['image/jpeg', 'image/png', 'image/webp'],
      maxFilesCount: 5
    },
    { required: true }
  ),
  rate_amount: z
    .number({ error: 'Enter a valid rental rate' })
    .min(100, 'Rental rate must be at least 100'),
  rate_unit: z.enum(['hour', 'day', 'week', 'month', 'year']),
  security_deposit: z
    .number({ error: 'Enter a valid deposit amount' })
    .min(0, 'Security deposit cannot be negative'),
  state: z.string().trim().min(2, 'Please enter an island or state'),
  city: z.string().trim().min(2, 'Please enter a city or area'),
  pickup_address: z
    .string()
    .trim()
    .min(5, 'Please provide a pickup address or landmark')
    .max(250, 'Pickup address is too long'),
  specifications: z.array(
    z.object({
      name: z.string(),
      value: z.string()
    })
  ),
  is_available: z.boolean(),
  published: z.boolean()
})

export type SchemaRentalListing = z.output<typeof rentalListingSchema>

export function createProductFormSchema(existingImagesCount: () => number) {
  return z.object({
    name: z
      .string()
      .trim()
      .min(3, 'Product name must be at least 3 characters')
      .max(140, 'Product name is too long'),
    price: z
      .number({ error: 'Enter a valid product price' })
      .min(1, 'Price must be greater than 0'),
    discount_percent: z
      .number({ error: 'Discount must be a number' })
      .min(0, 'Discount cannot be negative')
      .max(95, 'Maximum discount is 95%'),
    qty_in_store: z
      .number({ error: 'Enter available stock quantity' })
      .int('Stock quantity must be a whole number')
      .min(0, 'Stock quantity cannot be negative'),
    condition: z.enum(['new', 'fairly_used', 'refurbished']),
    condition_note: z.string().trim().max(250, 'Condition note is too long').optional(),
    maker: z.union([z.string().min(1), z.number()]).refine(val => String(val).trim().length > 0, {
      message: 'Please select or add a manufacturer / maker'
    }),
    category_id: z
      .union([z.string().min(1), z.number()])
      .refine(val => String(val).trim().length > 0, {
        message: 'Please select a category'
      }),
    sub_category_id: z.union([z.string(), z.number()]).optional(),
    group_category_id: z.number().optional(),
    overview: z.string().refine(val => val.replace(/<[^>]*>/g, '').trim().length >= 5, {
      message: 'Please enter a short overview (at least 5 characters)'
    }),
    description: z.string().refine(val => val.replace(/<[^>]*>/g, '').trim().length >= 10, {
      message: 'Please enter a detailed product description (at least 10 characters)'
    }),
    pendingFiles: createImageFilesSchema(
      {
        minDimensions: { width: 250, height: 250 },
        maxDimensions: { width: 8000, height: 8000 },
        maxFileSize: 5 * 1024 * 1024,
        acceptedTypes: ['image/jpeg', 'image/png', 'image/webp'],
        maxFilesCount: 6
      },
      {
        required: true,
        existingCount: existingImagesCount
      }
    )
  })
}

export function createRentalBookingSchema(options: {
  isLongTermLease: () => boolean
  hasOverlapConflict: () => boolean
}) {
  return z
    .object({
      moveInDate: z.string(),
      leaseTermCount: z.number().int().min(1, 'Minimum lease term is 1').max(24),
      pickupDateTime: z.string(),
      dropoffDateTime: z.string(),
      renterNotes: z
        .string()
        .trim()
        .max(400, 'Notes must be 400 characters or less')
        .optional()
        .or(z.literal(''))
    })
    .superRefine((val, ctx) => {
      if (options.isLongTermLease()) {
        if (!val.moveInDate) {
          ctx.addIssue({
            code: 'custom',
            path: ['moveInDate'],
            message: 'Please select a preferred move-in date'
          })
        }
      } else {
        const start = new Date(val.pickupDateTime)
        const end = new Date(val.dropoffDateTime)

        if (Number.isNaN(start.getTime())) {
          ctx.addIssue({
            code: 'custom',
            path: ['pickupDateTime'],
            message: 'Please choose a valid pickup date & time'
          })
          return
        }

        if (Number.isNaN(end.getTime()) || end.getTime() <= start.getTime()) {
          ctx.addIssue({
            code: 'custom',
            path: ['dropoffDateTime'],
            message: 'Drop-off date & time must be after pickup date & time'
          })
          return
        }

        if (options.hasOverlapConflict()) {
          ctx.addIssue({
            code: 'custom',
            path: ['dropoffDateTime'],
            message: 'Selected dates overlap with an existing booking'
          })
        }
      }
    })
}

export const userProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(100, 'Full name is too long'),
  phoneNumber: z
    .string()
    .trim()
    .min(7, 'Phone number is required')
    .regex(/^\+?[\d\s()-]{7,20}$/, 'Enter a valid phone number'),
  state: z.string().trim().min(1, 'Please select your state / island'),
  city: z.string().trim().min(2, 'Please enter your city or town').max(80, 'City name is too long'),
  address: z
    .string()
    .trim()
    .min(5, 'Please enter your street address or landmark')
    .max(250, 'Address is too long')
})

export const jobPostingSchema = z
  .object({
    company_name: z
      .string()
      .trim()
      .min(2, 'Company or organization name must be at least 2 characters')
      .max(120, 'Company name is too long'),
    title: z
      .string()
      .trim()
      .min(3, 'Job title must be at least 3 characters')
      .max(120, 'Job title is too long'),
    job_track: z.enum(['corporate', 'blue_collar']),
    require_cv: z.boolean().default(false),
    is_featured: z.boolean().default(false),
    category: z.string().min(1, 'Please select a category or trade'),
    job_type: z.string().min(1, 'Please select an employment type'),
    work_mode: z.string().min(1, 'Please select a work mode'),
    state: z.string().trim().min(1, 'Please select a state'),
    city: z.string().trim().min(2, 'Please enter a city or area'),
    openings_count: z
      .number({ error: 'Enter number of openings' })
      .int('Must be a whole number')
      .min(1, 'At least 1 opening is required')
      .max(500, 'Maximum 500 openings'),
    hide_salary: z.boolean(),
    salary_min: z.number().min(0, 'Minimum salary cannot be negative').nullable().optional(),
    salary_max: z.number().min(0, 'Maximum salary cannot be negative').nullable().optional(),
    salary_period: z.string(),
    description: z
      .string()
      .trim()
      .min(20, 'Role description must be at least 20 characters')
      .max(4000, 'Description is too long'),
    requirementsText: z.string().max(2500, 'Requirements list is too long').optional(),
    application_email: z
      .string()
      .trim()
      .refine(val => val === '' || z.string().email().safeParse(val).success, {
        message: 'Enter a valid application email address'
      })
      .optional(),
    application_whatsapp: z
      .string()
      .trim()
      .refine(val => val === '' || /^\+?[\d\s()-]{7,20}$/.test(val), {
        message: 'Enter a valid WhatsApp phone number'
      })
      .optional(),
    pendingLogoFile: createImageFilesSchema(
      {
        minDimensions: { width: 150, height: 150 },
        maxDimensions: { width: 6000, height: 6000 },
        maxFileSize: 5 * 1024 * 1024,
        acceptedTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
        maxFilesCount: 1
      },
      { required: false }
    )
      .nullable()
      .optional()
  })
  .superRefine((val, ctx) => {
    if (
      !val.hide_salary &&
      val.salary_min !== null &&
      val.salary_min !== undefined &&
      val.salary_max !== null &&
      val.salary_max !== undefined &&
      val.salary_max > 0 &&
      val.salary_max < val.salary_min
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['salary_max'],
        message: 'Max salary cannot be less than min salary'
      })
    }
  })

export const checkoutFormSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(100, 'Full name is too long'),
  email: z.string().trim().email('Enter a valid email address').optional().or(z.literal('')),
  phoneNumber: z
    .string()
    .trim()
    .min(7, 'Phone number is required')
    .regex(/^\+?[\d\s()-]{7,20}$/, 'Enter a valid phone number'),
  state: z.string().trim().min(1, 'Please select a delivery state'),
  city: z
    .string()
    .trim()
    .min(2, 'Please enter your delivery city or town')
    .max(80, 'City name is too long'),
  address: z
    .string()
    .trim()
    .min(5, 'Please enter a street address or landmark')
    .max(250, 'Address is too long'),
  notes: z.string().trim().max(400, 'Delivery notes must be 400 characters or less').optional()
})

export function createSellerAuthSchema(mode: () => 'signin' | 'signup') {
  return z
    .object({
      fullName: z.string().trim().max(100, 'Full name is too long'),
      email: z.string().trim().email('Enter a valid email address'),
      password: z.string().min(6, 'Password must be at least 6 characters')
    })
    .superRefine((val, ctx) => {
      if (mode() === 'signup' && val.fullName.length < 2) {
        ctx.addIssue({
          code: 'custom',
          path: ['fullName'],
          message: 'Please enter your full name (at least 2 characters)'
        })
      }
    })
}

export const sellerOnboardingStep1Schema = z.object({
  businessName: z
    .string()
    .trim()
    .min(2, 'Store / business name must be at least 2 characters')
    .max(80, 'Store / business name is too long'),
  slug: z
    .string()
    .trim()
    .min(3, 'Store handle must be at least 3 characters')
    .max(50, 'Store handle is too long')
    .regex(/^[a-z0-9-]+$/, 'Only lowercase letters, numbers, and hyphens are allowed'),
  description: z.string().trim().max(500, 'Bio must be 500 characters or less').optional()
})

export const sellerOnboardingStep2Schema = z.object({
  state: z.string().trim().min(1, 'Please select an island or state'),
  city: z.string().trim().min(2, 'Please enter your city or town'),
  supportPhone: z
    .string()
    .trim()
    .min(7, 'Customer support phone is required')
    .regex(/^\+?[\d\s()-]{7,20}$/, 'Enter a valid phone number'),
  supportEmail: z.string().trim().email('Enter a valid customer support email')
})

export function createAdminAuthSchema(mode: () => 'signin' | 'signup') {
  return z
    .object({
      fullName: z.string().trim().max(100, 'Full name is too long'),
      email: z.string().trim().email('Enter a valid staff email address'),
      password: z.string().min(6, 'Password must be at least 6 characters')
    })
    .superRefine((val, ctx) => {
      if (mode() === 'signup' && val.fullName.length < 2) {
        ctx.addIssue({
          code: 'custom',
          path: ['fullName'],
          message: 'Please enter your full name (at least 2 characters)'
        })
      }
    })
}

export const adminForgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid authorized staff email address')
})

export const adminResetPasswordSchema = z
  .object({
    newPassword: z.string().min(8, 'New Admin password must be at least 8 characters long'),
    confirmPassword: z.string().min(1, 'Please confirm your new password')
  })
  .refine(val => val.newPassword === val.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match'
  })

export function createAdminVerifyPasswordSchema(isNewSetup: () => boolean) {
  return z
    .object({
      fullName: z.string().trim().max(100, 'Display name is too long'),
      password: z.string().min(1, 'Admin password is required'),
      confirmPassword: z.string()
    })
    .superRefine((val, ctx) => {
      if (isNewSetup()) {
        if (val.fullName.length < 2) {
          ctx.addIssue({
            code: 'custom',
            path: ['fullName'],
            message: 'Please enter your desired display name (at least 2 characters)'
          })
        }
        if (val.password.length < 8) {
          ctx.addIssue({
            code: 'custom',
            path: ['password'],
            message: 'Your new Admin password must be at least 8 characters'
          })
        }
        if (val.password !== val.confirmPassword) {
          ctx.addIssue({
            code: 'custom',
            path: ['confirmPassword'],
            message: 'Passwords do not match'
          })
        }
      }
    })
}
