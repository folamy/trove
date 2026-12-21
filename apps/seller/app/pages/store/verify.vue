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
    // 1. Compress & validate image before payment so upload is guaranteed ready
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
          // 2. Upload compressed ID document to private Supabase Storage bucket
          const filePath = `${uid.value}/${txRef}.jpg`
          const { error: uploadErr } = await supabase.storage
            .from('kyc-documents')
            .upload(filePath, compressedDoc, { upsert: true, contentType: 'image/jpeg' })

          if (uploadErr) {
            throw uploadErr
          }

          // 3. Submit verification record with private storage path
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
    <!-- Verified Status Banner -->
    <UAlert
      v-if="sellerProfile?.is_verified"
      color="success"
      variant="subtle"
      icon="i-mdi-check-decagram"
      title="Your Store is Officially Verified!"
      description="Your Verified Merchant badge is live across all your products, rentals, and storefront pages."
    />

    <UAlert
      v-else-if="hasPendingReview"
      color="info"
      variant="subtle"
      icon="i-mdi-clock-check-outline"
      title="Verification Under Super Admin Review"
      description="We have received your verification payment and KYC details. Review typically completes within 24 hours."
    />

    <!-- Application & Payment Form -->
    <div
      v-if="!sellerProfile?.is_verified && !hasPendingReview"
      class="space-y-5 rounded-2xl border border-default bg-default p-5 sm:p-6"
    >
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-default pb-4">
        <div>
          <div class="flex items-center gap-2">
            <UIcon name="i-mdi-check-decagram" class="size-6 text-primary" />
            <h2 class="text-lg font-extrabold text-highlighted"
              >Apply for Verified Merchant Badge</h2
            >
          </div>
          <p class="mt-0.5 text-xs text-muted">
            One-time KYC screening fee • Instant trust badge on your store, products & rentals
          </p>
        </div>

        <div class="rounded-xl border border-primary/30 bg-primary/10 px-4 py-2 text-right">
          <div class="text-[11px] font-semibold text-primary">One-Time Fee</div>
          <div class="text-xl font-extrabold text-highlighted">
            {{ formatPrice(verifyData.fee) }}
          </div>
        </div>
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
              :items="idTypeOptions"
              value-key="value"
              class="w-full"
            />
          </UFormField>

          <UFormField label="ID Number *" name="governmentIdNumber">
            <UInput
              v-model="form.governmentIdNumber"
              placeholder="Enter NIN / Passport / License number"
              class="w-full font-mono"
            />
          </UFormField>
          <UFormField
            name="idDocument"
            label="Government ID"
            description="JPG, GIF or PNG. 2MB Max."
            class="col-span-full"
          >
            <UFileUpload
              v-model="form.idDocument as File"
              accept="image/jpeg,image/png,image/webp"
              label="Drop your ID or CAC document image here, or click to browse"
              description="JPG, PNG, or WebP • Max 5MB"
            />
          </UFormField>
        </div>

        <UFormField label="CAC Registration Number (Optional)" name="cacNumber">
          <UInput
            v-model="form.cacNumber"
            placeholder="e.g., RC 1234567"
            class="w-full font-mono"
          />
        </UFormField>

        <UFormField label="Physical Store / Office Address *" name="businessAddress">
          <UTextarea
            v-model="form.businessAddress"
            :rows="2"
            placeholder="Full street address, city, and state..."
            class="w-full"
          />
        </UFormField>

        <UButton
          type="submit"
          block
          size="lg"
          color="primary"
          variant="solid"
          icon="i-mdi-shield-check-outline"
          :label="`Pay ${formatPrice(verifyData.fee)} & Submit for Verification`"
          class="rounded-full font-bold"
          :loading="paying"
        />
      </UForm>
    </div>

    <!-- Submission History -->
    <div
      v-if="verifyData.requests.length > 0"
      class="space-y-3 rounded-2xl border border-default bg-default p-5"
    >
      <div class="flex items-center justify-between">
        <h3 class="text-sm font-bold text-highlighted">Verification Submissions</h3>
        <UButton
          round
          size="xs"
          color="neutral"
          variant="outline"
          icon="i-mdi-refresh"
          :loading="status === 'pending'"
          @click="refresh()"
        />
      </div>

      <div class="divide-y divide-default">
        <div
          v-for="req in verifyData.requests"
          :key="req.id"
          class="flex flex-wrap items-center justify-between gap-2 py-3 text-xs first:pt-0 last:pb-0"
        >
          <div class="space-y-0.5">
            <div class="font-bold text-highlighted">
              {{ req.government_id_type }} • {{ formatPrice(Number(req.amount_paid)) }}
              <span class="font-mono text-muted">({{ req.tx_ref }})</span>
            </div>
            <div class="text-muted">{{ req.business_address }}</div>
            <div v-if="req.admin_note" class="text-warning"> Admin Note: {{ req.admin_note }} </div>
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
            class="uppercase"
          >
            {{ req.review_status }}
          </UBadge>
        </div>
      </div>
    </div>
  </div>
</template>
