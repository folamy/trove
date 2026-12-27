export const buyerAuthenticatedNavs = [
  {
    label: 'My Profile',
    caption: 'Personal & delivery details',
    ogTitle: 'Manage your personal details, delivery address, and account preferences',
    icon: 'mdi-account-outline',
    to: '/users/profile'
  },
  {
    label: 'My Orders',
    caption: 'Order history & tracking',
    ogTitle: 'Track your purchases, delivery status, and order history',
    icon: 'mdi-package-variant-closed',
    to: '/users/orders'
  },
  {
    label: 'My Kitchen Orders',
    caption: 'Kitchen Order history & tracking',
    ogTitle: 'Track your kitchen orders, delivery status, and order history',
    icon: 'mdi-cart-outline',
    to: '/users/orders/kitchen-orders'
  },
  {
    label: 'Rentals (Catalog)',
    caption: 'Bookings & active timers',
    ogTitle: 'Rent cars, homes, and equipment from verified hosts',
    icon: 'mdi-calendar-clock',
    to: '/rentals/booking'
  },
  {
    label: 'Wishlist',
    caption: 'Saved products',
    ogTitle: "Products you've saved to buy later",
    icon: 'mdi-cart-outline',
    to: '/users/wishlist'
  },
  {
    label: 'My Applications',
    to: '/users/jobs/applications',
    icon: 'i-mdi-file-document-check-outline',
    caption: 'Track your job applications'
  },
  {
    label: 'Employer Hub',
    to: '/users/jobs/manage',
    icon: 'i-mdi-briefcase-edit-outline',
    caption: 'Post jobs & review applicants'
  },
  {
    label: 'Shopping Cart',
    caption: 'Items ready to buy',
    ogTitle: 'Review your items, adjust quantities, and proceed to checkout',
    icon: 'mdi-cart-outline',
    to: '/users/cart'
  }
]

export const sellerAuthenticatedNavs = [
  {
    label: 'Dashboard',
    caption: 'Store overview',
    icon: 'i-mdi-view-dashboard-outline',
    to: '/store'
  },
  {
    label: 'Products',
    caption: 'Catalog & stock',
    icon: 'i-mdi-package-variant-closed',
    to: '/store/products'
  },
  {
    label: 'Orders',
    caption: 'Customer fulfillment',
    icon: 'i-mdi-shopping-outline',
    to: '/store/orders'
  },
  { label: 'Rentals', caption: 'Listings & bookings', icon: 'i-mdi-car-key', to: '/store/rentals' },
  {
    label: 'Analytics',
    caption: 'Revenue & trends',
    icon: 'i-mdi-chart-line',
    to: '/store/analytics'
  },
  {
    label: 'Promo Codes',
    caption: 'Coupons & store discounts',
    icon: 'i-mdi-ticket-percent-outline',
    to: '/store/promos'
  },
  {
    label: 'Sponsored Ads',
    to: '/store/ads',
    icon: 'i-mdi-bullhorn-outline',
    caption: 'Make your items more visible'
  },
  {
    label: 'Get Verified',
    to: '/store/verify',
    icon: 'i-mdi-check-decagram',
    caption: 'Get a verify badge, become more trusted on trove '
  },
  {
    label: 'Payouts & Escrow',
    to: '/store/payouts',
    icon: 'i-mdi-bank-transfer-out',
    caption: 'Bank account & withdrawals'
  },
  {
    label: 'Settings',
    caption: 'Store preferences',
    icon: 'i-mdi-cog-outline',
    to: '/store/settings'
  }
]
