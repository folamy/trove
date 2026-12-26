<script setup lang="ts">
definePageMeta({
  middleware: ['seller-auth', 'reset-page-title'],
  layout: 'auth'
})

const { pageTitle, setPageTitle } = usePageTitle()
const supabase = useSupabaseClient<Database>()
const user = useSupabaseUser()
const { sellerProfile } = useSellerProfile()
const { pay, closeModal } = useFlutterwave()
const formatPrice = (price: number) => usePriceFormatter(price)

const uid = computed(() => user.value?.sub ?? user.value?.id ?? null)
const showCreateModal = ref(false)
const launching = ref(false)
const togglingId = ref<string | null>(null)

const form = reactive({
  targetType: 'item' as 'item' | 'rental' | 'kitchen',
  targetId: '',
  tier: 'standard' as 'standard' | 'featured',
  durationDays: 3
})

const {
  data: adsData,
  status,
  refresh
} = await useAsyncData(
  () => `seller-ads-${uid.value ?? 'anon'}`,
  async () => {
    if (!uid.value) {
      return {
        standardRate: 1500,
        featuredRate: 3500,
        items: [],
        rentals: [],
        kitchenItems: [],
        campaigns: []
      }
    }

    const [settingsRes, itemsRes, rentalsRes, kitchenRes, campaignsRes] = await Promise.all([
      supabase
        .from('platform_settings')
        .select('ad_daily_rate_ngn, ad_featured_daily_rate_ngn')
        .eq('id', 1)
        .maybeSingle(),
      supabase
        .from('items')
        .select('item_id, name, price, images')
        .eq('seller_id', uid.value)
        .eq('published', true)
        .order('created_at', { ascending: false }),
      supabase
        .from('rental_listings')
        .select('id, title, rate_amount, rate_unit, images')
        .eq('seller_id', uid.value)
        .eq('published', true)
        .order('created_at', { ascending: false }),
      supabase
        .from('kitchen_menu_items')
        .select('id, name, price, images')
        .eq('seller_id', uid.value)
        .eq('published', true)
        .order('created_at', { ascending: false }),
      supabase
        .from('sponsored_ads')
        .select('*')
        .eq('seller_id', uid.value)
        .order('created_at', { ascending: false })
    ])

    return {
      standardRate: Number(settingsRes.data?.ad_daily_rate_ngn ?? 1500),
      featuredRate: Number(settingsRes.data?.ad_featured_daily_rate_ngn ?? 3500),
      items: itemsRes.data ?? [],
      rentals: rentalsRes.data ?? [],
      kitchenItems: kitchenRes.data ?? [],
      campaigns: campaignsRes.data ?? []
    }
  },
  {
    default: () => ({
      standardRate: 1500,
      featuredRate: 3500,
      items: [],
      rentals: [],
      kitchenItems: [],
      campaigns: []
    }),
    watch: [uid]
  }
)

const hasAnyPromotableListing = computed(
  () =>
    adsData.value.items.length > 0 ||
    adsData.value.rentals.length > 0 ||
    adsData.value.kitchenItems.length > 0
)

const listingOptions = computed(() => {
  if (form.targetType === 'item') {
    return adsData.value.items.map(i => ({
      label: `${i.name} (${formatPrice(Number(i.price))})`,
      value: i.item_id
    }))
  }
  if (form.targetType === 'rental') {
    return adsData.value.rentals.map(r => ({
      label: `${r.title} (${formatPrice(Number(r.rate_amount))}/${r.rate_unit})`,
      value: r.id
    }))
  }
  return adsData.value.kitchenItems.map(k => ({
    label: `${k.name} (${formatPrice(Number(k.price))})`,
    value: k.id
  }))
})

watch(
  () => form.targetType,
  () => {
    const [firstOption] = listingOptions.value
    form.targetId = firstOption?.value ?? ''
  }
)

function openCreateModal() {
  form.targetType =
    adsData.value.items.length > 0
      ? 'item'
      : adsData.value.rentals.length > 0
        ? 'rental'
        : 'kitchen'
  const [firstOption] = listingOptions.value
  form.targetId = firstOption?.value ?? ''
  form.tier = 'standard'
  form.durationDays = 3
  showCreateModal.value = true
}

const activeDailyRate = computed(() =>
  form.tier === 'featured' ? adsData.value.featuredRate : adsData.value.standardRate
)

const totalCampaignCost = computed(
  () => Math.max(1, Math.floor(Number(form.durationDays) || 1)) * activeDailyRate.value
)

function resolveCampaignTitle(ad: (typeof adsData.value.campaigns)[number]) {
  if (ad.target_type === 'item') {
    return adsData.value.items.find(i => i.item_id === ad.item_id)?.name || 'Sponsored Product'
  }
  if (ad.target_type === 'rental') {
    return adsData.value.rentals.find(r => r.id === ad.rental_id)?.title || 'Sponsored Rental'
  }
  return (
    adsData.value.kitchenItems.find(k => k.id === ad.kitchen_item_id)?.name ||
    'Sponsored Kitchen Dish'
  )
}

async function handleLaunchCampaign() {
  if (!uid.value || !form.targetId) {
    return
  }

  const email = user.value?.email
  if (!email) {
    notify({ message: 'Missing account email', type: 'negative' })
    return
  }

  launching.value = true
  showCreateModal.value = false
  const txRef = `AD-${uid.value.slice(0, 8)}-${Date.now()}`

  try {
    await pay({
      tx_ref: txRef,
      amount: totalCampaignCost.value,
      currency: 'NGN',
      customerEmail: email,
      customerPhone: sellerProfile.value?.support_phone || '',
      customerName: sellerProfile.value?.business_name || 'Trove Advertiser',
      meta: {
        purpose: 'sponsored_ad',
        seller_id: uid.value,
        title: 'Trove Sponsored Ad',
        description: `${form.tier.toUpperCase()} Ad (${form.durationDays} days)`
      },
      onSuccess: async response => {
        try {
          await $fetch('/api/seller/ads-payment', {
            method: 'POST',
            body: {
              transactionId: String(response.transaction_id),
              txRef,
              targetType: form.targetType,
              targetId: form.targetId,
              tier: form.tier,
              durationDays: form.durationDays
            }
          })
          closeModal()
          showCreateModal.value = false
          notify({ message: 'Sponsored ad campaign is now LIVE!', type: 'positive' })
          await refresh()
        } catch (error) {
          launching.value = false
          showCreateModal.value = true
          notify({
            message: error instanceof Error ? error.message : 'Payment initialization failed',
            type: 'negative'
          })
        } finally {
          launching.value = false
        }
      },
      onClose: () => {
        launching.value = false
        showCreateModal.value = true
      }
    })
  } catch (error) {
    launching.value = false
    notify({
      message: error instanceof Error ? error.message : 'Payment initialization failed',
      type: 'negative'
    })
  }
}

async function toggleCampaignStatus(ad: (typeof adsData.value.campaigns)[number]) {
  const nextStatus = ad.status === 'active' ? 'paused' : 'active'
  togglingId.value = ad.id
  try {
    const { error } = await supabase
      .from('sponsored_ads')
      .update({ status: nextStatus, updated_at: new Date().toISOString() })
      .eq('id', ad.id)

    if (error) {
      throw error
    }
    await refresh()
  } finally {
    togglingId.value = null
  }
}

useSeoMeta({
  title: () => pageTitle.value.title,
  ogTitle: () => pageTitle.value.caption
})

watchEffect(() => {
  setPageTitle({
    title: 'Sponsored Ads',
    caption: 'Promote your products, rentals, and kitchen dishes across Trove'
  })
})
</script>
<template>
  <div class="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
    <!-- Top Banner & CTA -->
    <div
      class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-default bg-default p-4 sm:p-5"
    >
      <div>
        <h2 class="text-base font-bold text-highlighted">
          Sponsored Campaigns ({{ adsData.campaigns.length }})
        </h2>
        <p class="text-xs text-muted">
          Standard: <strong>{{ formatPrice(adsData.standardRate) }}/day</strong> • Homepage
          Featured:
          <strong>{{ formatPrice(adsData.featuredRate) }}/day</strong>
        </p>
      </div>

      <div class="flex items-center gap-2">
        <UButton
          round
          size="md"
          color="neutral"
          variant="outline"
          icon="i-mdi-refresh"
          :loading="status === 'pending'"
          @click="refresh()"
        />
        <UButton
          size="md"
          color="primary"
          variant="solid"
          icon="i-mdi-bullhorn-outline"
          label="Promote a Listing"
          class="rounded-full font-bold"
          :disabled="!hasAnyPromotableListing"
          @click="openCreateModal"
        />
      </div>
    </div>

    <!-- Campaigns List -->
    <div
      v-if="adsData.campaigns.length === 0"
      class="flex flex-col items-center justify-center gap-2 rounded-2xl border border-default bg-default px-4 py-16 text-center"
    >
      <UIcon name="i-mdi-bullhorn-outline" class="size-12 text-dimmed" />
      <h3 class="text-base font-bold text-highlighted">No ad campaigns yet</h3>
      <p class="max-w-md text-xs text-muted">
        Boost any published retail product, rental listing, or kitchen dish to appear in top
        Sponsored slots.
      </p>
      <UButton
        color="primary"
        label="Launch Your First Ad"
        class="mt-2 rounded-full font-bold"
        :disabled="!hasAnyPromotableListing"
        @click="openCreateModal"
      />
    </div>

    <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2">
      <article
        v-for="ad in adsData.campaigns"
        :key="ad.id"
        class="flex flex-col justify-between gap-3 rounded-2xl border border-default bg-default p-4"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-1.5">
              <UBadge
                :color="ad.tier === 'featured' ? 'warning' : 'primary'"
                variant="subtle"
                size="xs"
                class="uppercase"
              >
                {{ ad.tier }}
              </UBadge>
              <UBadge color="neutral" variant="outline" size="xs" class="uppercase">
                {{ ad.target_type }}
              </UBadge>
            </div>
            <h3 class="text-sm font-bold text-highlighted">{{ resolveCampaignTitle(ad) }}</h3>
          </div>

          <UBadge
            :color="
              new Date(ad.ends_at).getTime() <= Date.now()
                ? 'neutral'
                : ad.status === 'active'
                  ? 'success'
                  : 'warning'
            "
            variant="subtle"
            size="xs"
            class="uppercase"
          >
            {{ new Date(ad.ends_at).getTime() <= Date.now() ? 'Expired' : ad.status }}
          </UBadge>
        </div>

        <div
          class="grid grid-cols-3 gap-2 rounded-xl border border-default bg-muted/20 p-2.5 text-center text-xs"
        >
          <div>
            <div class="text-[11px] text-muted">Clicks</div>
            <div class="font-extrabold text-primary">{{ ad.clicks_count }}</div>
          </div>
          <div>
            <div class="text-[11px] text-muted">Duration</div>
            <div class="font-extrabold text-highlighted">{{ ad.duration_days }}d</div>
          </div>
          <div>
            <div class="text-[11px] text-muted">Spent</div>
            <div class="font-extrabold text-success">{{ formatPrice(Number(ad.total_paid)) }}</div>
          </div>
        </div>

        <div
          class="flex flex-wrap items-center justify-between gap-2 border-t border-default pt-2.5 text-xs text-muted"
        >
          <div>
            <div>Ends {{ new Date(ad.ends_at).toLocaleDateString() }}</div>
            <div v-if="new Date(ad.ends_at).getTime() > Date.now()" class="text-[11px] text-dimmed">
              Expiry timer continues running while paused
            </div>
          </div>

          <USwitch
            v-if="new Date(ad.ends_at).getTime() > Date.now()"
            :model-value="ad.status === 'active'"
            :label="ad.status === 'active' ? 'Active' : 'Paused'"
            size="sm"
            :color="ad.status === 'active' ? 'success' : undefined"
            :disabled="togglingId === ad.id"
            @update:model-value="toggleCampaignStatus(ad)"
          />
        </div>
      </article>
    </div>

    <!-- Create Sponsored Ad Modal -->
    <UModal v-model:open="showCreateModal" title="Launch Sponsored Ad Campaign">
      <template #body>
        <UForm
          :schema="sponsoredAdSchema"
          :state="form"
          class="space-y-4"
          @submit="handleLaunchCampaign"
        >
          <div class="flex flex-wrap gap-2">
            <UButton
              v-if="sellerProfile?.has_retail ?? true"
              type="button"
              class="flex-1"
              :color="form.targetType === 'item' ? 'primary' : 'neutral'"
              :variant="form.targetType === 'item' ? 'solid' : 'outline'"
              label="Retail Product"
              :disabled="adsData.items.length === 0"
              @click="form.targetType = 'item'"
            />
            <UButton
              v-if="sellerProfile?.has_rentals ?? true"
              type="button"
              class="flex-1"
              :color="form.targetType === 'rental' ? 'primary' : 'neutral'"
              :variant="form.targetType === 'rental' ? 'solid' : 'outline'"
              label="Rental Listing"
              :disabled="adsData.rentals.length === 0"
              @click="form.targetType = 'rental'"
            />
            <UButton
              v-if="sellerProfile?.has_kitchen"
              type="button"
              class="flex-1"
              :color="form.targetType === 'kitchen' ? 'primary' : 'neutral'"
              :variant="form.targetType === 'kitchen' ? 'solid' : 'outline'"
              label="Kitchen Dish"
              :disabled="adsData.kitchenItems.length === 0"
              @click="form.targetType = 'kitchen'"
            />
          </div>

          <UFormField label="Select Listing to Promote *" name="targetId">
            <USelect
              v-model="form.targetId"
              :items="listingOptions"
              value-key="value"
              class="w-full"
            />
          </UFormField>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <UFormField label="Ad Placement Tier *" name="tier">
              <USelect
                v-model="form.tier"
                :items="[
                  {
                    label: `Standard (${formatPrice(adsData.standardRate)}/day)`,
                    value: 'standard'
                  },
                  {
                    label: `Featured (${formatPrice(adsData.featuredRate)}/day)`,
                    value: 'featured'
                  }
                ]"
                value-key="value"
                class="w-full"
              />
            </UFormField>

            <UFormField label="Duration (Days) *" name="durationDays">
              <UInput
                v-model.number="form.durationDays"
                type="number"
                min="1"
                max="60"
                class="w-full"
              />
            </UFormField>
          </div>

          <div
            class="flex items-center justify-between rounded-xl border border-primary/30 bg-primary/10 p-3.5 text-sm"
          >
            <span class="font-medium text-highlighted">Total Ad Budget</span>
            <span class="text-lg font-extrabold text-primary">
              {{ formatPrice(totalCampaignCost) }}
            </span>
          </div>

          <div class="flex justify-end gap-2 pt-1">
            <UButton
              color="neutral"
              variant="ghost"
              label="Cancel"
              @click="showCreateModal = false"
            />
            <UButton
              type="submit"
              color="primary"
              variant="solid"
              icon="i-mdi-rocket-launch-outline"
              :label="`Pay ${formatPrice(totalCampaignCost)} & Launch`"
              class="rounded-full font-bold"
              :loading="launching"
            />
          </div>
        </UForm>
      </template>
    </UModal>
  </div>
</template>
