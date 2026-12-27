<script setup lang="ts">
definePageMeta({
  middleware: ['seller-auth', 'reset-page-title'],
  layout: 'auth'
})

const { pageTitle, setPageTitle } = usePageTitle()
const supabase = useSupabaseClient<Database>()
const user = useSupabaseUser()
const { sellerProfile, refresh: fetchSellerProfile } = useSellerProfile()
const { pay, closeModal } = useFlutterwave()
const formatPrice = (price: number) => usePriceFormatter(price)

const uid = computed(() => user.value?.sub ?? user.value?.id ?? null)
const paying = ref(false)

const form = reactive<Partial<SchemaKycVerify>>({
  governmentIdType: 'NIN' as 'NIN' | 'PASSPORT' | 'DRIVERS_LICENSE' | 'VOTERS_CARD',
  governmentIdNumber: '',
  cacNumber: '',
  businessAddress: '',
  notes: '',
  idDocument: undefined as File | undefined
})

const idTypeOptions = [
  { label: 'National Identification Number (NIN)', value: 'NIN' },
  { label: 'International Passport', value: 'PASSPORT' },
  { label: 'Driver’s License', value: 'DRIVERS_LICENSE' },
  { label: 'Voter’s Card (VIN)', value: 'VOTERS_CARD' }
]

const {
  data: verifyData,
  status,
  refresh
} = await useAsyncData(
  () => `seller-verify-${uid.value ?? 'anon'}`,
  async () => {
    if (!uid.value) {
      return { fee: 5000, requests: [] }
    }
    const [settingsRes, reqRes] = await Promise.all([
      supabase.from('platform_settings').select('verification_fee_ngn').eq('id', 1).maybeSingle(),
      supabase
        .from('verification_requests')
        .select('*')
        .eq('seller_id', uid.value)
        .order('created_at', { ascending: false })
    ])

    return {
      fee: Number(settingsRes.data?.verification_fee_ngn ?? 5000),
      requests: reqRes.data ?? []
    }
  },
  { default: () => ({ fee: 5000, requests: [] }), watch: [uid] }
)

const hasPendingReview = computed(() =>
  verifyData.value.requests.some(r => r.review_status === 'pending')
)

const kycStage = computed(() => {
  if (sellerProfile.value?.is_verified) {
    return 3
  }
  if (hasPendingReview.value) {
    return 2
  }
  return 1
})

async function handlePayAndSubmit(event: FormSubmitEvent<SchemaKycVerify>) {
  if (!uid.value || !sellerProfile.value || !form.idDocument) {
    return
  }

  const email = user.value?.email
  if (!email) {
    notify({ message: 'Missing account email for payment receipt', type: 'negative' })
    return
  }

  paying.value = true
  const txRef = `VERIFY-${uid.value.slice(0, 8)}-${Date.now()}`

  try {
    const formData = event.data
    const { validFiles, errors } = await useValidateUploadedImages([formData.idDocument as File], {
      minDimensions: { width: 200, height: 200 },
      maxDimensions: { width: 8000, height: 8000 },
      maxFileSize: 5 * 1024 * 1024,
      acceptedTypes: ['image/jpeg', 'image/png', 'image/webp'],
      maxFilesCount: 1
    })

    const [compressedDoc] = validFiles
    if (errors.length > 0 || !compressedDoc) {
      paying.value = false
      notify({ message: errors[0] || 'Invalid ID document image', type: 'warning' })
      return
    }

    await pay({
      tx_ref: txRef,
      amount: verifyData.value.fee,
      currency: 'NGN',
      customerEmail: email,
      customerPhone: sellerProfile.value.support_phone || '',
      customerName: sellerProfile.value.business_name || 'Trove Merchant',
      meta: {
        purpose: 'seller_verification',
        seller_id: uid.value,
        title: 'Trove Verified Merchant Badge',
        description: `Store Verification KYC for ${sellerProfile.value.business_name}`
      },
      onSuccess: async response => {
        try {
          const filePath = `${uid.value}/${txRef}.jpg`
          const { error: uploadErr } = await supabase.storage
            .from('kyc-documents')
            .upload(filePath, compressedDoc, { upsert: true, contentType: 'image/jpeg' })

          if (uploadErr) {
            throw uploadErr
          }

          await $fetch('/api/seller/verify-payment', {
            method: 'POST',
            body: {
              transactionId: String(response.transaction_id),
              txRef,
              cacNumber: form.cacNumber,
              governmentIdType: form.governmentIdType,
              governmentIdNumber: form.governmentIdNumber,
              businessAddress: form.businessAddress,
              notes: form.notes,
              idDocumentUrl: filePath
            }
          })

          closeModal()
          notify({
            message: 'Payment confirmed! Your verification request is now under review.',
            type: 'positive'
          })
          await Promise.all([refresh(), fetchSellerProfile()])
        } catch (error) {
          notify({
            message: error instanceof Error ? error.message : 'Verification submission failed',
            type: 'negative'
          })
        } finally {
          paying.value = false
        }
      },

      onClose: () => {
        paying.value = false
      }
    })
  } catch (error) {
    paying.value = false
    notify({
      message: error instanceof Error ? error.message : 'Could not launch payment',
      type: 'negative'
    })
  }
}

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: 'Get Verified Badge',
    caption: 'Build buyer trust and boost conversion with an official Trove Verified Merchant badge'
  })
})
</script>
<template>
  <div class="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
    <!-- Dark Trust & Verification Hero Banner -->
    <section
      class="relative overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-lg sm:p-7"
    >
      <div class="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
        <div class="space-y-2">
          <div class="flex flex-wrap items-center gap-2">
            <UBadge
              :color="sellerProfile?.is_verified ? 'success' : 'primary'"
              variant="subtle"
              size="sm"
              icon="i-mdi-check-decagram"
              :label="sellerProfile?.is_verified ? 'OFFICIALLY VERIFIED' : 'TROVE TRUST & KYC'"
              class="font-extrabold"
            />
          </div>

          <h2 class="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            {{
              sellerProfile?.is_verified
                ? 'Your Store is Officially Verified!'
                : 'Earn the Verified Merchant Badge'
            }}
          </h2>

          <p class="max-w-xl text-xs leading-relaxed text-slate-300 sm:text-sm">
            {{
              sellerProfile?.is_verified
                ? 'Your Verified Checkmark is live across your storefront, kitchen dishes, retail items, and rentals.'
                : 'Complete a one-time identity & address check to unlock higher buyer confidence and priority trust signals.'
            }}
          </p>
        </div>

        <div
          v-if="!sellerProfile?.is_verified"
          class="shrink-0 rounded-2xl border border-white/15 bg-white/10 px-5 py-3.5 text-left sm:text-right"
        >
          <div class="text-[11px] font-semibold text-slate-300">One-Time Screening Fee</div>
          <div class="mt-0.5 text-2xl font-extrabold text-white">
            {{ formatPrice(verifyData.fee) }}
          </div>
        </div>
      </div>

      <!-- 3-Step Verification Progress Bar -->
      <div class="mt-6 grid grid-cols-3 gap-2 rounded-2xl bg-white/10 p-2">
        <div
          v-for="(stepLabel, idx) in [
            '1. Submit KYC',
            '2. Admin Review (24h)',
            '3. Verified Badge'
          ]"
          :key="stepLabel"
          class="rounded-xl py-2 text-center text-[11px] font-extrabold transition sm:text-xs"
          :class="kycStage >= idx + 1 ? 'bg-primary text-white shadow-xs' : 'text-slate-300'"
        >
          {{ stepLabel }}
        </div>
      </div>
    </section>

    <!-- Pending Review Status Card -->
    <UAlert
      v-if="hasPendingReview && !sellerProfile?.is_verified"
      color="info"
      variant="subtle"
      icon="i-mdi-clock-check-outline"
      title="Verification Under Super Admin Review"
      description="We have received your verification payment and KYC details. Review typically completes within 24 hours."
    />
    <!-- Application & Payment Form -->
    <div
      v-if="!sellerProfile?.is_verified && !hasPendingReview"
      class="space-y-5 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6"
    >
      <div class="border-b border-default pb-4">
        <h3 class="text-base font-extrabold text-highlighted sm:text-lg">
          Identity & Business Verification Form
        </h3>
        <p class="mt-0.5 text-xs text-muted">
          Your ID document is encrypted and stored privately for compliance review only.
        </p>
      </div>

      <UForm
        :schema="kycVerificationSchema"
        :state="form"
        class="space-y-4"
        @submit="handlePayAndSubmit"
      >
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <UFormField label="Government ID Type *" name="governmentIdType">
            <USelect
              v-model="form.governmentIdType"
              size="lg"
              :items="idTypeOptions"
              value-key="value"
              class="w-full"
            />
          </UFormField>

          <UFormField label="ID Number *" name="governmentIdNumber">
            <UInput
              v-model="form.governmentIdNumber"
              size="lg"
              placeholder="Enter NIN / Passport / License number"
              class="w-full font-mono"
            />
          </UFormField>

          <UFormField
            name="idDocument"
            label="Upload Government ID Photo *"
            description="Clear photo of your ID card or passport biodata page (JPG, PNG, WebP • Max 5MB)"
            class="col-span-full"
          >
            <UFileUpload
              v-model="form.idDocument as File"
              accept="image/jpeg,image/png,image/webp"
              label="Tap to select or drop your ID document image"
              description="JPG, PNG, or WebP • Max 5MB"
            />
          </UFormField>
        </div>

        <UFormField label="CAC Registration Number (Optional)" name="cacNumber">
          <UInput
            v-model="form.cacNumber"
            size="lg"
            placeholder="e.g., RC 1234567"
            class="w-full font-mono"
          />
        </UFormField>

        <UFormField label="Physical Store / Kitchen Address *" name="businessAddress">
          <UTextarea
            v-model="form.businessAddress"
            :rows="2"
            placeholder="Full street address, city/LGA, and state..."
            class="w-full"
          />
        </UFormField>

        <UButton
          type="submit"
          block
          size="xl"
          color="primary"
          variant="solid"
          icon="i-mdi-shield-check-outline"
          :label="`Pay ${formatPrice(verifyData.fee)} & Submit for Verification`"
          class="min-h-12 rounded-2xl font-extrabold"
          :loading="paying"
        />
      </UForm>
    </div>

    <!-- Submission History -->
    <div
      v-if="verifyData.requests.length > 0"
      class="space-y-3 rounded-3xl border border-default bg-default p-4 shadow-xs sm:p-6"
    >
      <div class="flex items-center justify-between border-b border-default pb-3">
        <h3 class="text-base font-extrabold text-highlighted">Verification Submissions</h3>
        <UButton
          size="md"
          color="neutral"
          variant="outline"
          icon="i-mdi-refresh"
          label="Refresh"
          class="min-h-10 rounded-full px-4 font-bold"
          :loading="status === 'pending'"
          @click="refresh()"
        />
      </div>

      <div class="divide-y divide-default">
        <div
          v-for="req in verifyData.requests"
          :key="req.id"
          class="flex flex-wrap items-center justify-between gap-3 py-3.5 text-xs first:pt-1 last:pb-1"
        >
          <div class="space-y-1">
            <div class="text-sm font-extrabold text-highlighted">
              {{ req.government_id_type }} • {{ formatPrice(Number(req.amount_paid)) }}
              <span class="font-mono text-xs font-normal text-muted">({{ req.tx_ref }})</span>
            </div>
            <div class="text-muted">{{ req.business_address }}</div>
            <div
              v-if="req.admin_note"
              class="rounded-xl bg-warning/10 px-2.5 py-1 font-medium text-warning"
            >
              Admin Note: {{ req.admin_note }}
            </div>
          </div>

          <UBadge
            :color="
              req.review_status === 'approved'
                ? 'success'
                : req.review_status === 'rejected'
                  ? 'error'
                  : 'warning'
            "
            variant="subtle"
            size="md"
            class="font-extrabold uppercase"
          >
            {{ req.review_status }}
          </UBadge>
        </div>
      </div>
    </div>
  </div>
</template>
