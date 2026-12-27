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
const statusFilter = ref<'all' | 'active' | 'paused' | 'expired'>('all')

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

function isCampaignExpired(ad: (typeof adsData.value.campaigns)[number]): boolean {
  return new Date(ad.ends_at).getTime() <= Date.now()
}

const campaignStats = computed(() => {
  const list = adsData.value.campaigns
  const activeCount = list.filter(a => !isCampaignExpired(a) && a.status === 'active').length
  const totalClicks = list.reduce((sum, a) => sum + Number(a.clicks_count ?? 0), 0)
  const totalSpend = list.reduce((sum, a) => sum + Number(a.total_paid ?? 0), 0)
  return { activeCount, totalClicks, totalSpend }
})

const filteredCampaigns = computed(() =>
  adsData.value.campaigns.filter(ad => {
    const expired = isCampaignExpired(ad)
    if (statusFilter.value === 'expired') {
      return expired
    }
    if (statusFilter.value === 'active') {
      return !expired && ad.status === 'active'
    }
    if (statusFilter.value === 'paused') {
      return !expired && ad.status !== 'active'
    }
    return true
  })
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

function resolveCampaignMeta(ad: (typeof adsData.value.campaigns)[number]): {
  title: string
  image: string
} {
  if (ad.target_type === 'item') {
    const found = adsData.value.items.find(i => i.item_id === ad.item_id)
    const imgs = found?.images
    return {
      title: found?.name || 'Sponsored Product',
      image:
        Array.isArray(imgs) && typeof imgs[0] === 'string' && imgs[0] ? imgs[0] : '/store/bg-1.jpg'
    }
  }
  if (ad.target_type === 'rental') {
    const found = adsData.value.rentals.find(r => r.id === ad.rental_id)
    const imgs = found?.images
    return {
      title: found?.title || 'Sponsored Rental',
      image:
        Array.isArray(imgs) && typeof imgs[0] === 'string' && imgs[0] ? imgs[0] : '/store/bg-1.jpg'
    }
  }
  const found = adsData.value.kitchenItems.find(k => k.id === ad.kitchen_item_id)
  const imgs = found?.images
  return {
    title: found?.name || 'Sponsored Kitchen Dish',
    image:
      Array.isArray(imgs) && typeof imgs[0] === 'string' && imgs[0] ? imgs[0] : '/store/bg-1.jpg'
  }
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
  <div class="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
    <!-- Dark Growth & Ad Studio Banner -->
    <section
      class="relative overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-lg sm:p-7"
    >
      <div class="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
        <div class="space-y-1.5">
          <UBadge
            color="warning"
            variant="subtle"
            size="sm"
            icon="i-mdi-bullhorn-outline"
            label="TROVE AD STUDIO"
            class="font-extrabold"
          />
          <h2 class="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Boost Your Visibility Across Trove
          </h2>
          <p class="max-w-xl text-xs text-slate-300 sm:text-sm">
            Standard placement:
            <strong class="text-white">{{ formatPrice(adsData.standardRate) }}/day</strong>
            • Homepage Featured:
            <strong class="text-amber-400">{{ formatPrice(adsData.featuredRate) }}/day</strong>
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <UButton
            size="lg"
            color="neutral"
            variant="ghost"
            icon="i-mdi-refresh"
            aria-label="Refresh campaigns"
            class="min-h-11 min-w-11 justify-center rounded-2xl border border-white/25 bg-white/10 text-white hover:bg-white/20"
            :loading="status === 'pending'"
            @click="refresh()"
          />
          <UButton
            size="lg"
            color="primary"
            variant="solid"
            icon="i-mdi-rocket-launch-outline"
            label="Promote a Listing"
            class="min-h-11 flex-1 justify-center rounded-2xl px-5 font-extrabold sm:flex-initial"
            :disabled="!hasAnyPromotableListing"
            @click="openCreateModal"
          />
        </div>
      </div>

      <!-- 3 Campaign Performance KPI Tiles -->
      <div class="mt-5 grid grid-cols-3 gap-2.5 sm:gap-4">
        <div class="rounded-2xl border border-white/15 bg-white/5 p-3.5 sm:p-4">
          <div class="text-[11px] font-semibold text-emerald-300 sm:text-xs">Live Campaigns</div>
          <div class="mt-1 text-xl font-extrabold text-emerald-400 sm:text-2xl">
            {{ campaignStats.activeCount }}
          </div>
        </div>

        <div class="rounded-2xl border border-white/15 bg-white/5 p-3.5 sm:p-4">
          <div class="text-[11px] font-semibold text-sky-300 sm:text-xs">Total Ad Clicks</div>
          <div class="mt-1 text-xl font-extrabold text-sky-400 sm:text-2xl">
            {{ campaignStats.totalClicks }}
          </div>
        </div>

        <div class="rounded-2xl border border-white/15 bg-white/5 p-3.5 sm:p-4">
          <div class="text-[11px] font-semibold text-slate-300 sm:text-xs">Total Invested</div>
          <div class="mt-1 truncate text-lg font-extrabold text-white sm:text-2xl">
            {{ formatPrice(campaignStats.totalSpend) }}
          </div>
        </div>
      </div>
    </section>

    <!-- Status Filter Chips -->
    <section
      v-if="adsData.campaigns.length > 0"
      class="flex flex-wrap items-center justify-between gap-2 rounded-3xl border border-default bg-default p-3.5 shadow-xs sm:px-5"
    >
      <div class="flex flex-wrap gap-2">
        <UButton
          v-for="pill in [
            { label: `All (${adsData.campaigns.length})`, value: 'all' },
            { label: 'Active', value: 'active' },
            { label: 'Paused', value: 'paused' },
            { label: 'Expired', value: 'expired' }
          ]"
          :key="pill.value"
          size="md"
          :color="statusFilter === pill.value ? 'primary' : 'neutral'"
          :variant="statusFilter === pill.value ? 'solid' : 'outline'"
          :label="pill.label"
          class="min-h-10 rounded-full px-4 font-bold"
          @click="statusFilter = pill.value as typeof statusFilter"
        />
      </div>
    </section>
    <!-- Empty State -->
    <div
      v-if="filteredCampaigns.length === 0"
      class="flex flex-col items-center justify-center gap-3 rounded-3xl border border-default bg-default px-4 py-16 text-center shadow-xs"
    >
      <span class="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
        <UIcon name="i-mdi-bullhorn-outline" class="size-8" />
      </span>
      <h3 class="text-base font-extrabold text-highlighted">
        {{ adsData.campaigns.length === 0 ? 'No ad campaigns yet' : 'No campaigns in this view' }}
      </h3>
      <p class="max-w-md text-xs text-muted">
        Boost any published retail product, rental listing, or kitchen dish to appear in top
        Sponsored slots across Trove.
      </p>
      <UButton
        size="lg"
        color="primary"
        icon="i-mdi-rocket-launch-outline"
        label="Launch Your First Ad"
        class="mt-1 min-h-11 rounded-full px-6 font-extrabold"
        :disabled="!hasAnyPromotableListing"
        @click="openCreateModal"
      />
    </div>

    <!-- Campaigns Grid -->
    <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2">
      <article
        v-for="ad in filteredCampaigns"
        :key="ad.id"
        class="flex flex-col justify-between gap-4 rounded-3xl border border-default bg-default p-4 shadow-xs transition hover:border-primary/40 sm:p-5"
      >
        <div class="flex items-start gap-3.5">
          <img
            :src="resolveCampaignMeta(ad).image"
            :alt="resolveCampaignMeta(ad).title"
            class="size-16 shrink-0 rounded-2xl border border-default object-cover"
          />

          <div class="min-w-0 flex-1 space-y-1">
            <div class="flex flex-wrap items-center justify-between gap-1.5">
              <div class="flex flex-wrap items-center gap-1.5">
                <UBadge
                  :color="ad.tier === 'featured' ? 'warning' : 'primary'"
                  variant="solid"
                  size="xs"
                  class="font-extrabold uppercase"
                >
                  {{ ad.tier }}
                </UBadge>
                <UBadge color="neutral" variant="subtle" size="xs" class="uppercase">
                  {{ ad.target_type }}
                </UBadge>
              </div>

              <UBadge
                :color="
                  isCampaignExpired(ad) ? 'neutral' : ad.status === 'active' ? 'success' : 'warning'
                "
                variant="subtle"
                size="xs"
                class="font-bold uppercase"
              >
                {{ isCampaignExpired(ad) ? 'Expired' : ad.status }}
              </UBadge>
            </div>

            <h3 class="truncate text-sm font-extrabold text-highlighted sm:text-base">
              {{ resolveCampaignMeta(ad).title }}
            </h3>
          </div>
        </div>

        <!-- Performance Metrics Strip -->
        <div
          class="grid grid-cols-3 gap-2 rounded-2xl border border-default bg-elevated/40 p-3 text-center text-xs"
        >
          <div>
            <div class="text-[11px] text-muted">Clicks</div>
            <div class="mt-0.5 text-sm font-extrabold text-primary">{{ ad.clicks_count }}</div>
          </div>
          <div>
            <div class="text-[11px] text-muted">Duration</div>
            <div class="mt-0.5 text-sm font-extrabold text-highlighted">
              {{ ad.duration_days }}d
            </div>
          </div>
          <div>
            <div class="text-[11px] text-muted">Budget</div>
            <div class="mt-0.5 text-sm font-extrabold text-success">
              {{ formatPrice(Number(ad.total_paid)) }}
            </div>
          </div>
        </div>

        <!-- Bottom Expiry & Touch Toggle -->
        <div
          class="flex flex-wrap items-center justify-between gap-2 border-t border-default pt-3 text-xs text-muted"
        >
          <div>
            <div class="font-semibold text-highlighted">
              Ends {{ new Date(ad.ends_at).toLocaleDateString() }}
            </div>
            <div v-if="!isCampaignExpired(ad)" class="text-[11px] text-dimmed">
              Expiry timer continues running while paused
            </div>
          </div>

          <div v-if="!isCampaignExpired(ad)" class="flex items-center gap-2">
            <span class="text-xs font-bold text-highlighted">
              {{ ad.status === 'active' ? 'Live' : 'Paused' }}
            </span>
            <USwitch
              :model-value="ad.status === 'active'"
              size="md"
              :color="ad.status === 'active' ? 'success' : undefined"
              :disabled="togglingId === ad.id"
              @update:model-value="toggleCampaignStatus(ad)"
            />
          </div>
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
          <!-- Touch-Friendly Vertical Selector -->
          <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <UButton
              v-if="sellerProfile?.has_retail ?? true"
              type="button"
              size="md"
              class="min-h-11 justify-center rounded-2xl font-bold"
              :color="form.targetType === 'item' ? 'primary' : 'neutral'"
              :variant="form.targetType === 'item' ? 'solid' : 'outline'"
              icon="i-mdi-shopping-outline"
              label="Retail"
              :disabled="adsData.items.length === 0"
              @click="form.targetType = 'item'"
            />
            <UButton
              v-if="sellerProfile?.has_rentals ?? true"
              type="button"
              size="md"
              class="min-h-11 justify-center rounded-2xl font-bold"
              :color="form.targetType === 'rental' ? 'primary' : 'neutral'"
              :variant="form.targetType === 'rental' ? 'solid' : 'outline'"
              icon="i-mdi-car-key"
              label="Rental"
              :disabled="adsData.rentals.length === 0"
              @click="form.targetType = 'rental'"
            />
            <UButton
              v-if="sellerProfile?.has_kitchen"
              type="button"
              size="md"
              class="min-h-11 justify-center rounded-2xl font-bold"
              :color="form.targetType === 'kitchen' ? 'primary' : 'neutral'"
              :variant="form.targetType === 'kitchen' ? 'solid' : 'outline'"
              icon="i-mdi-silverware-fork-knife"
              label="Kitchen"
              :disabled="adsData.kitchenItems.length === 0"
              @click="form.targetType = 'kitchen'"
            />
          </div>

          <UFormField label="Select Listing to Promote *" name="targetId">
            <USelect
              v-model="form.targetId"
              size="lg"
              :items="listingOptions"
              value-key="value"
              class="w-full"
            />
          </UFormField>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <UFormField label="Ad Placement Tier *" name="tier">
              <USelect
                v-model="form.tier"
                size="lg"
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
                size="lg"
                type="number"
                min="1"
                max="60"
                class="w-full"
              />
            </UFormField>
          </div>

          <div
            class="flex items-center justify-between rounded-2xl border border-primary/30 bg-primary/10 p-4 text-sm"
          >
            <span class="font-bold text-highlighted">Total Ad Budget</span>
            <span class="text-xl font-extrabold text-primary">
              {{ formatPrice(totalCampaignCost) }}
            </span>
          </div>

          <div class="flex justify-end gap-2 pt-1">
            <UButton
              size="md"
              color="neutral"
              variant="ghost"
              label="Cancel"
              class="min-h-11 rounded-full px-4"
              @click="showCreateModal = false"
            />
            <UButton
              type="submit"
              size="lg"
              color="primary"
              variant="solid"
              icon="i-mdi-rocket-launch-outline"
              :label="`Pay ${formatPrice(totalCampaignCost)} & Launch`"
              class="min-h-11 rounded-full px-6 font-extrabold"
              :loading="launching"
            />
          </div>
        </UForm>
      </template>
    </UModal>
  </div>
</template>
