// import type { ValidatorConfig } from './useImageUpload'

export const PRODUCT_IMAGE_VALIDATOR: ValidatorConfig = {
  minDimensions: { width: 400, height: 400 },
  maxDimensions: { width: 6000, height: 6000 },
  maxFileSize: 8 * 1024 * 1024, // 8 MB
  acceptedTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/avif'],
  maxFilesCount: 6
}

export const LOGO_VALIDATOR: ValidatorConfig = {
  minDimensions: { width: 150, height: 150 },
  maxDimensions: { width: 6000, height: 6000 },
  maxFileSize: 5 * 1024 * 1024,
  acceptedTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
  maxFilesCount: 1,
  existFilesLength: 0
}

export const RENTAL_IMAGE_VALIDATOR: ValidatorConfig = {
  ...PRODUCT_IMAGE_VALIDATOR,
  maxFilesCount: 5
}

export const STORE_LOGO_VALIDATOR: ValidatorConfig = {
  minDimensions: { width: 200, height: 200 },
  maxDimensions: { width: 2000, height: 2000 },
  maxFileSize: 2 * 1024 * 1024, // 2 MB
  acceptedTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/avif'],
  maxFilesCount: 1
}

export const STORE_BANNER_VALIDATOR: ValidatorConfig = {
  minDimensions: { width: 1000, height: 250 },
  maxDimensions: { width: 6000, height: 3000 },
  maxFileSize: 5 * 1024 * 1024, // 5 MB
  acceptedTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/avif'],
  maxFilesCount: 1
}
