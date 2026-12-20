export interface ImageDimensions {
  width: number
  height: number
}

export interface ValidatorConfig {
  minDimensions: ImageDimensions
  maxDimensions: ImageDimensions
  maxFileSize: number
  acceptedTypes: string[]
  existFilesLength?: number
  maxFilesCount?: number
}

export interface ValidationResult {
  validFiles: File[]
  errors: string[]
}

function defaultFormatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

async function readImageDimensions(file: File): Promise<ImageDimensions | null> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file)
      const dims = { width: bitmap.width, height: bitmap.height }
      bitmap.close()
      return dims
    } catch {
      // Fall through to HTMLImageElement.decode()
    }
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = objectUrl
    await img.decode()
    return { width: img.naturalWidth, height: img.naturalHeight }
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

export async function compressImageForUpload(
  file: File,
  targetSize = 1000,
  targetMaxBytes = 800 * 1024
): Promise<File> {
  if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas === 'undefined') {
    return file
  }

  let bitmap: ImageBitmap | null = null
  try {
    bitmap = await createImageBitmap(file)
    const baseName = file.name.replace(/\.[^.]+$/, '')

    const attempts = [
      { size: targetSize, quality: 0.85 },
      { size: targetSize, quality: 0.72 },
      { size: 800, quality: 0.65 }
    ]

    let finalBlob: Blob | null = null

    for (const attempt of attempts) {
      const box = attempt.size
      // Leave a subtle 4% margin so edges never feel cramped
      const maxInner = Math.round(box * 0.92)
      const scale = Math.min(maxInner / bitmap.width, maxInner / bitmap.height)

      const drawW = Math.max(1, Math.round(bitmap.width * scale))
      const drawH = Math.max(1, Math.round(bitmap.height * scale))
      const offsetX = Math.round((box - drawW) / 2)
      const offsetY = Math.round((box - drawH) / 2)

      const canvas = new OffscreenCanvas(box, box)
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        return file
      }

      // Clean white studio canvas so any aspect ratio fits uniformly
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, box, box)
      ctx.drawImage(bitmap, offsetX, offsetY, drawW, drawH)

      const blob = await canvas.convertToBlob({
        type: 'image/jpeg',
        quality: attempt.quality
      })

      finalBlob = blob
      if (blob.size <= targetMaxBytes) {
        break
      }
    }

    if (!finalBlob) {
      return file
    }
    console.log({ old: defaultFormatBytes(file.size), new: defaultFormatBytes(finalBlob.size) })
    return new File([finalBlob], `${baseName}.jpg`, {
      type: 'image/jpeg',
      lastModified: Date.now()
    })
  } catch {
    return file
  } finally {
    bitmap?.close()
  }
}

export async function useValidateUploadedImages(
  files: File[],
  config: ValidatorConfig,
  formatBytesFn: (bytes: number) => string = defaultFormatBytes
): Promise<ValidationResult> {
  if (!files?.length) {
    return { validFiles: [], errors: [] }
  }

  const errors = new Set<string>()
  const maxFiles = config.maxFilesCount ?? 6
  const existFilesLength = Math.max(0, config.existFilesLength ?? 0)
  const remainingSlots = Math.max(0, maxFiles - existFilesLength)

  if (remainingSlots === 0) {
    return {
      validFiles: [],
      errors: [`Maximum of ${maxFiles} images already reached.`]
    }
  }

  // Deduplicate by name + size + lastModified so distinct files with generic names aren't dropped
  const seen = new Set<string>()
  let uniqueFiles = files.filter(file => {
    const key = `${file.name}:${file.size}:${file.lastModified}`
    if (seen.has(key)) {
      return false
    }
    seen.add(key)
    return true
  })

  if (uniqueFiles.length > remainingSlots) {
    errors.add(
      `Only ${remainingSlots} more ${remainingSlots === 1 ? 'image' : 'images'} can be added (max ${maxFiles} total). Extra files were skipped.`
    )
    uniqueFiles = uniqueFiles.slice(0, remainingSlots)
  }

  const allowedFormatsLabel = config.acceptedTypes
    .map(type => type.replace('image/', '').toUpperCase())
    .join(', ')

  const checks = await Promise.all(
    uniqueFiles.map(async (file): Promise<{ file: File; error?: string }> => {
      if (!config.acceptedTypes.includes(file.type)) {
        return {
          file,
          error: `"${file.name}" is not a supported format (${allowedFormatsLabel}).`
        }
      }

      if (file.size > config.maxFileSize) {
        return {
          file,
          error: `"${file.name}" exceeds the ${formatBytesFn(config.maxFileSize)} size limit.`
        }
      }

      const dims = await readImageDimensions(file)
      if (!dims) {
        return {
          file,
          error: `"${file.name}" could not be read as a valid image.`
        }
      }

      const { minDimensions: min, maxDimensions: max } = config
      const withinBounds =
        dims.width >= min.width &&
        dims.height >= min.height &&
        dims.width <= max.width &&
        dims.height <= max.height

      if (!withinBounds) {
        return {
          file,
          error: `"${file.name}" (${dims.width}×${dims.height}px) must be between ${min.width}×${min.height}px and ${max.width}×${max.height}px.`
        }
      }

      return { file }
    })
  )

  const validFiles: File[] = []
  for (const result of checks) {
    if (result.error) {
      errors.add(result.error)
    } else {
      // validFiles.push(result.file)
      validFiles.push(await compressImageForUpload(result.file))
    }
  }

  return {
    validFiles,
    errors: [...errors]
  }
}
