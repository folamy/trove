import { z } from 'zod'

// 1. Seller Bank Payout Account Setup
export const bankAccountSchema = z.object({
  bankCode: z.string().min(2, 'Please select your bank'),
  accountNumber: z.string().regex(/^\d{10}$/, 'Account number must be exactly 10 digits (NUBAN)'),
  accountName: z
    .string()
    .trim()
    .min(3, 'Account holder name must be at least 3 characters')
    .max(100, 'Account holder name is too long')
})

export type SchemaBankAccount = z.output<typeof bankAccountSchema>

// 2. Merchant KYC Verification Submission (/store/verify)
export const kycVerificationSchema = z.object({
  governmentIdType: z.enum(['NIN', 'PASSPORT', 'DRIVERS_LICENSE', 'VOTERS_CARD'], {
    message: 'Select a valid Government ID type'
  }),
  governmentIdNumber: z
    .string()
    .trim()
    .min(6, 'Government ID number must be at least 6 characters')
    .max(30, 'Government ID number is too long'),
  cacNumber: z.string().trim().max(20, 'CAC number is too long').optional().or(z.literal('')),
  businessAddress: z
    .string()
    .trim()
    .min(10, 'Please enter your complete street address, city, and state')
    .max(250, 'Business address is too long'),
  notes: z.string().trim().max(300, 'Notes must be 300 characters or less').optional(),
  idDocument: createImageFilesSchema(
    {
      minDimensions: { width: 200, height: 200 },
      maxDimensions: { width: 8000, height: 8000 },
      maxFileSize: 5 * 1024 * 1024,
      acceptedTypes: ['image/jpeg', 'image/png', 'image/webp'],
      maxFilesCount: 1
    },
    { required: true }
  )
})

export type SchemaKycVerify = z.output<typeof kycVerificationSchema>

// 3. Sponsored Ad Campaign Launch (/store/ads)
export const sponsoredAdSchema = z.object({
  targetType: z.enum(['item', 'rental', 'kitchen']),
  targetId: z.string().uuid('Please select a valid listing to promote'),
  tier: z.enum(['standard', 'featured']),
  durationDays: z
    .number({ error: 'Duration must be a number' })
    .int('Duration must be whole days')
    .min(1, 'Minimum campaign duration is 1 day')
    .max(60, 'Maximum campaign duration is 60 days')
})

// 4. Buyer Checkout Shipping Form (/cart/checkout)
export const checkoutShippingSchema = z.object({
  fullName: z.string().trim().min(3, 'Full name is required'),
  email: z.string().trim().email('Enter a valid email address'),
  phone: z
    .string()
    .trim()
    .regex(/^(?:\+234|0)[789][01]\d{8}$/, 'Enter a valid Nigerian phone number (e.g. 08012345678)'),
  state: z.string().trim().min(2, 'Select a delivery state'),
  city: z.string().trim().min(2, 'Enter your delivery city'),
  streetAddress: z.string().trim().min(8, 'Enter a detailed street address')
})

// 5. Admin Login Form (/admin/login)
export const adminLoginSchema = z.object({
  email: z.string().trim().email('Enter a valid staff email address'),
  password: z.string().min(6, 'Password must be at least 6 characters')
})
