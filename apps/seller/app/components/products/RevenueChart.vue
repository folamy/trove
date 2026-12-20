<script setup lang="ts">
// oxlint-disable no-duplicate-imports
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip
} from 'chart.js'
import type { ChartData, ChartOptions, TooltipItem } from 'chart.js'
import { Bar, Line } from 'vue-chartjs'

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  Filler,
  Tooltip,
  Legend
)

export interface TrendPoint {
  date: string
  retailRevenue: number
  rentalRevenue: number
  revenue: number
  orders: number
}

const { trend, formatDate, formatPrice } = defineProps<{
  trend: TrendPoint[]
  formatPrice: (amount: number) => string
  formatDate: (dateStr: string) => string
}>()

const colorMode = useColorMode()
const chartType = ref<'bar' | 'line'>('bar')

const labels = computed(() => trend.map(p => formatDate(p.date)))
const retailValues = computed(() => trend.map(p => Number(p.retailRevenue ?? 0)))
const rentalValues = computed(() => trend.map(p => Number(p.rentalRevenue ?? 0)))
const totalValues = computed(() => trend.map(p => Number(p.revenue ?? 0)))

const barData = computed<ChartData<'bar'>>(() => ({
  labels: labels.value,
  datasets: [
    {
      label: 'Retail Revenue',
      data: retailValues.value,
      backgroundColor: '#ff4900',
      borderRadius: 6,
      maxBarThickness: 20
    },
    {
      label: 'Rental Revenue',
      data: rentalValues.value,
      backgroundColor: '#00b4d8',
      borderRadius: 6,
      maxBarThickness: 20
    },
    {
      label: 'Total Revenue',
      data: totalValues.value,
      backgroundColor: '#21ba45',
      borderRadius: 6,
      maxBarThickness: 20
    }
  ]
}))

const lineData = computed<ChartData<'line'>>(() => {
  const radius = trend.length > 35 ? 0 : 3
  return {
    labels: labels.value,
    datasets: [
      {
        label: 'Retail Revenue',
        data: retailValues.value,
        borderColor: '#ff4900',
        backgroundColor: 'rgba(255, 73, 0, 0.12)',
        fill: false,
        tension: 0.35,
        pointRadius: radius,
        pointHoverRadius: 5,
        pointBackgroundColor: '#ff4900',
        borderWidth: 2
      },
      {
        label: 'Rental Revenue',
        data: rentalValues.value,
        borderColor: '#00b4d8',
        backgroundColor: 'rgba(0, 180, 216, 0.12)',
        fill: false,
        tension: 0.35,
        pointRadius: radius,
        pointHoverRadius: 5,
        pointBackgroundColor: '#00b4d8',
        borderWidth: 2
      },
      {
        label: 'Total Revenue',
        data: totalValues.value,
        borderColor: '#21ba45',
        backgroundColor: 'rgba(33, 186, 69, 0.14)',
        fill: true,
        tension: 0.35,
        pointRadius: radius,
        pointHoverRadius: 5,
        pointBackgroundColor: '#21ba45',
        borderWidth: 2.5
      }
    ]
  }
})

const sharedOptions = computed(() => {
  const isDark = colorMode.value === 'dark'
  const textColor = isDark ? 'rgba(255, 255, 255, 0.65)' : 'rgba(0, 0, 0, 0.6)'
  const gridColor = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)'

  return {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: 'index' as const,
      intersect: false
    },
    plugins: {
      legend: {
        display: true,
        position: 'top' as const,
        labels: {
          color: textColor,
          usePointStyle: true,
          boxWidth: 8,
          font: { size: 11 }
        }
      },
      tooltip: {
        callbacks: {
          label: (ctx: TooltipItem<'bar' | 'line'>) => {
            const seriesName = ctx.dataset.label ?? 'Revenue'
            const rev = formatPrice(Number(ctx.raw ?? 0))
            if (seriesName === 'Total Revenue') {
              const point = trend[ctx.dataIndex]
              const countText = point
                ? ` (${point.orders} ${point.orders === 1 ? 'entry' : 'entries'})`
                : ''
              return ` ${seriesName}: ${rev}${countText}`
            }
            return ` ${seriesName}: ${rev}`
          }
        }
      }
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: {
          color: textColor,
          maxTicksLimit: 8,
          font: { size: 11 }
        }
      },
      y: {
        beginAtZero: true,
        border: { display: false },
        grid: { color: gridColor },
        ticks: {
          color: textColor,
          maxTicksLimit: 5,
          font: { size: 11 },
          callback: (value: string | number) => formatPrice(Number(value))
        }
      }
    }
  }
})

const barOptions = computed(() => sharedOptions.value as ChartOptions<'bar'>)
const lineOptions = computed(() => sharedOptions.value as ChartOptions<'line'>)
</script>

<template>
  <div class="space-y-2">
    <div class="flex justify-end">
      <div class="inline-flex rounded-full border border-default bg-elevated/40 p-1">
        <UButton
          size="xs"
          :color="chartType === 'bar' ? 'primary' : 'neutral'"
          :variant="chartType === 'bar' ? 'solid' : 'ghost'"
          icon="i-mdi-chart-bar"
          aria-label="Bar chart"
          class="rounded-full"
          @click="chartType = 'bar'"
        />
        <UButton
          size="xs"
          :color="chartType === 'line' ? 'primary' : 'neutral'"
          :variant="chartType === 'line' ? 'solid' : 'ghost'"
          icon="i-mdi-chart-areaspline"
          aria-label="Line chart"
          class="rounded-full"
          @click="chartType = 'line'"
        />
      </div>
    </div>

    <div class="relative h-60 w-full">
      <ClientOnly>
        <Bar v-if="chartType === 'bar'" :data="barData" :options="barOptions" />
        <Line v-else :data="lineData" :options="lineOptions" />

        <template #fallback>
          <USkeleton class="h-60 w-full rounded-xl" />
        </template>
      </ClientOnly>
    </div>
  </div>
</template>
